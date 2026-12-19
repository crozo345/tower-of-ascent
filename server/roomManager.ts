import { createHash } from 'node:crypto';
import type { WebSocket } from 'ws';
import {
  DEFAULT_ROOM_MAX_PLAYERS,
  MAX_ROOM_PLAYERS,
  MIN_ROOM_PLAYERS,
  type Frame,
  type RoomState,
  type RoomSummary,
  type RoomVisibility,
} from '../src/social/protocol';
import type { Economy } from './economy';
import {
  BotRunner,
  Runner,
  createObstacleWorld,
  nearStallSafe,
  type ObstacleWorld,
} from './room';
import { BOT_ROSTER, BOT_ROSTER_POOL, type BotRosterProfile } from './botAI';

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_EMPTY_TTL_MS = 20_000;
const EXTRA_PUBLIC_TTL_MS = 30_000;
const TARGET_POPULATED_LOBBY_COUNT = 7; // Smoothly scales up to 6 active bots when 1 human is online, down to 0 at 7+ humans!
const MIN_ORGANIC_BOTS = 2; // Organic room fluctuation floor (2..6 lively bots when alone)

function hashPassword(roomCode: string, raw: string): string {
  return createHash('sha256').update(`${roomCode}:${raw}`).digest('hex');
}

export function sanitizeRoomName(raw: unknown, fallback: string): string {
  if (typeof raw !== 'string') return fallback;
  const cleaned = raw.replace(/[^\p{L}\p{N}\s._#-]/gu, '').trim().replace(/\s+/g, ' ').slice(0, 24);
  return cleaned.length >= 2 ? cleaned : fallback;
}

export function clampMaxPlayers(raw: unknown, fallback = DEFAULT_ROOM_MAX_PLAYERS): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(MIN_ROOM_PLAYERS, Math.min(MAX_ROOM_PLAYERS, Math.round(n)));
}

export class GameRoom {
  public readonly world: ObstacleWorld;
  public readonly clients = new Map<WebSocket, Runner>();
  public readonly bots: BotRunner[] = [];
  public readonly createdAt = Date.now();
  public emptySince: number | null = Date.now();
  public hostId: string | null = null;
  public hostName: string | undefined;
  private readonly passwordHash: string | null;
  private readonly economy: Economy;
  private readonly botsEnabled: boolean;
  private readonly botSessionExpiresAt = new Map<string, number>();
  private nextBotChurnAt = 0;
  private desiredBotWave = 4;
  private nextWaveShiftAt = 0;
  private botSeedCounter = 1;
  private staggeredArrivalsLeft = 0;

  constructor(
    public readonly code: string,
    public readonly name: string,
    public readonly visibility: RoomVisibility,
    public readonly maxPlayers: number,
    economy: Economy,
    options?: { password?: string; enablePublicBots?: boolean; hostId?: string; hostName?: string }
  ) {
    // One shared obstacle simulation per room (10x lower CPU/RAM than per-player worlds!)
    this.world = createObstacleWorld();
    this.economy = economy;
    this.botsEnabled = visibility === 'public' && Boolean(options?.enablePublicBots);
    this.passwordHash =
      options?.password && options.password.trim().length > 0
        ? hashPassword(code, options.password.trim())
        : null;
    this.hostId = options?.hostId ?? null;
    this.hostName = options?.hostName;
  }

  private maxAllowedBots(): number {
    if (!this.botsEnabled || this.clients.size === 0) return 0;
    return Math.max(
      0,
      Math.min(
        BOT_ROSTER.length,
        TARGET_POPULATED_LOBBY_COUNT - this.clients.size,
        this.maxPlayers - this.clients.size
      )
    );
  }

  private spawnBotProfile(profile: BotRosterProfile, nowMs: number, spawnAtLobbyGate = false): BotRunner {
    const bot = new BotRunner(profile, this.economy, this.world, this.botSeedCounter++);
    if (spawnAtLobbyGate && profile.startArea === 'lobby') {
      // Newly arriving players appear naturally around the Lobby Spawn Pad!
      const jitterX = (Math.random() - 0.5) * 4.4;
      const jitterZ = 1.4 + Math.random() * 3.0;
      bot.player.position.set(jitterX, 0.55, jitterZ);
      bot.player.facingYaw = Math.PI + (Math.random() - 0.5) * 0.6;
      bot.yaw = bot.player.facingYaw;
    }
    this.bots.push(bot);
    // Natural random session length: 55s .. 155s before deciding to leave the server!
    const sessionMs = (55 + Math.random() * 100) * 1000;
    this.botSessionExpiresAt.set(bot.id, nowMs + sessionMs);
    return bot;
  }

  private spawnNextOrganicBot(nowMs: number, spawnAtLobbyGate = true): BotRunner | null {
    const activeIds = new Set(this.bots.map((b) => b.id));
    const humanNames = new Set([...this.clients.values()].map((c) => c.name.toLowerCase()));
    const activeTrolls = this.bots.filter((b) => b.profile.personality === 'troll').length;

    let pool = BOT_ROSTER_POOL.filter(
      (p) => !activeIds.has(p.id) && !humanNames.has(p.name.toLowerCase())
    );
    // Keep trolls rare (0..1 usually, max 2) so the lobby stays relaxing & fun!
    if (activeTrolls >= 2 || (activeTrolls >= 1 && Math.random() < 0.78)) {
      const nonTrolls = pool.filter((p) => p.personality !== 'troll');
      if (nonTrolls.length > 0) pool = nonTrolls;
    }
    if (pool.length === 0) return null;
    const chosen = pool[Math.floor(Math.random() * pool.length)];
    return this.spawnBotProfile(chosen, nowMs, spawnAtLobbyGate);
  }

  private seedInitialBots(nowMs: number): void {
    const cap = this.maxAllowedBots();
    if (cap <= 0 || this.bots.length > 0 || this.staggeredArrivalsLeft > 0) return;

    // Staggered ONE-BY-ONE joining:
    // Start with 0 bots on frame 0 for instant buttery Lobby FPS, then bots enter
    // organically one after another every 2.4–4.6s right at the Lobby spawn pad!
    const initialWave = Math.min(cap, 4 + Math.floor(Math.random() * 3)); // 4..6 lively players
    this.desiredBotWave = initialWave;
    this.staggeredArrivalsLeft = initialWave;
    this.nextWaveShiftAt = nowMs + (40 + Math.random() * 40) * 1000;
    // First bot arrives smoothly ~1.8–3.0 seconds after the player enters!
    this.nextBotChurnAt = nowMs + (1800 + Math.random() * 1200);
  }

  /**
   * Organic multiplayer lifecycle:
   * 1) Staggered one-by-one arrival when a player enters (zero spawn-hitch, natural multiplayer feel!)
   * 2) Ongoing spontaneous join/leave churn as players finish sessions or drop in.
   */
  public processBotLifecycle(nowMs: number): { joined: string[]; left: string[] } {
    const joined: string[] = [];
    const left: string[] = [];
    if (!this.botsEnabled || this.clients.size === 0) {
      this.staggeredArrivalsLeft = 0;
      if (this.bots.length > 0) {
        for (const b of this.bots) left.push(b.name);
        this.bots.length = 0;
        this.botSessionExpiresAt.clear();
      }
      return { joined, left };
    }

    const cap = this.maxAllowedBots();

    // Shift organic server busyness wave every 40-80s (quiet 2-3 -> lively 5-6 -> 4)
    if (nowMs >= this.nextWaveShiftAt) {
      this.nextWaveShiftAt = nowMs + (40 + Math.random() * 40) * 1000;
      this.desiredBotWave = Math.min(cap, MIN_ORGANIC_BOTS + Math.floor(Math.random() * 5));
    }

    // 1. Scale down smoothly if real human players took slots
    while (this.bots.length > cap) {
      const idx = this.bots.findIndex((b) => b.ragdoll <= 0 && b.shocked <= 0);
      const removeIdx = idx >= 0 ? idx : this.bots.length - 1;
      const [removed] = this.bots.splice(removeIdx, 1);
      if (removed) {
        this.botSessionExpiresAt.delete(removed.id);
        left.push(removed.name);
      }
    }

    if (nowMs < this.nextBotChurnAt) {
      return { joined, left };
    }

    // 1b. Staggered ONE-BY-ONE arrival phase right after player joins!
    if (this.staggeredArrivalsLeft > 0) {
      this.staggeredArrivalsLeft--;
      if (this.bots.length < cap) {
        const spawned = this.spawnNextOrganicBot(nowMs, true);
        if (spawned) joined.push(spawned.name);
      }
      // Next bot joins 2.4–4.8s later; once wave completes, switch to slower organic churn (14–28s)
      this.nextBotChurnAt =
        this.staggeredArrivalsLeft > 0
          ? nowMs + (2400 + Math.random() * 2400)
          : nowMs + (14 + Math.random() * 14) * 1000;
      return { joined, left };
    }

    // Schedule next sudden join/leave event randomly between 12s and 26s
    this.nextBotChurnAt = nowMs + (12 + Math.random() * 14) * 1000;

    // 2. Organic Sudden Leave (expired session OR spontaneous log-off when above wave target)
    const expiredIdx = this.bots.findIndex(
      (b) => (this.botSessionExpiresAt.get(b.id) ?? Infinity) <= nowMs && b.ragdoll <= 0 && b.shocked <= 0
    );
    const leaveChance = this.bots.length > this.desiredBotWave ? 0.58 : 0.24;
    if (expiredIdx >= 0) {
      const [removed] = this.bots.splice(expiredIdx, 1);
      if (removed) {
        this.botSessionExpiresAt.delete(removed.id);
        left.push(removed.name);
      }
    } else if (this.bots.length > MIN_ORGANIC_BOTS && Math.random() < leaveChance) {
      const candidates = this.bots
        .map((b, idx) => ({ b, idx }))
        .filter(({ b }) => b.ragdoll <= 0 && b.shocked <= 0);
      if (candidates.length > 0) {
        const pick = candidates[Math.floor(Math.random() * candidates.length)];
        const [removed] = this.bots.splice(pick.idx, 1);
        if (removed) {
          this.botSessionExpiresAt.delete(removed.id);
          left.push(removed.name);
        }
      }
    }

    // 3. Organic Sudden Join (fresh customized persona joins one at a time at Lobby spawn!)
    const targetNow = Math.min(cap, this.desiredBotWave);
    const joinChance = this.bots.length < targetNow ? 0.82 : 0.35;
    if (this.bots.length < cap && Math.random() < joinChance) {
      const spawned = this.spawnNextOrganicBot(nowMs, true);
      if (spawned) joined.push(spawned.name);
    }

    return { joined, left };
  }

  public get hasPassword(): boolean {
    return this.passwordHash !== null;
  }

  public verifyPassword(candidate: unknown): boolean {
    if (!this.passwordHash) return true;
    if (typeof candidate !== 'string' || !candidate.trim()) return false;
    return hashPassword(this.code, candidate.trim()) === this.passwordHash;
  }

  public get isFull(): boolean {
    return this.clients.size >= this.maxPlayers;
  }

  public activeBots(): BotRunner[] {
    if (!this.botsEnabled || this.clients.size === 0 || this.bots.length === 0) {
      return [];
    }
    const cap = this.maxAllowedBots();
    return cap > 0 ? this.bots.slice(0, cap) : [];
  }

  public get botsVisible(): boolean {
    return this.activeBots().length > 0;
  }

  public activeRunners(): Runner[] {
    const bots = this.activeBots();
    if (bots.length > 0) {
      return [...this.clients.values(), ...bots];
    }
    return [...this.clients.values()];
  }

  public addClient(ws: WebSocket, runner: Runner): void {
    this.clients.set(ws, runner);
    this.emptySince = null;
    if (!this.hostId) {
      this.hostId = runner.id;
      this.hostName = runner.name;
    }
    if (this.botsEnabled && this.bots.length === 0) {
      this.seedInitialBots(Date.now());
    }
  }

  public removeClient(ws: WebSocket): void {
    const leaving = this.clients.get(ws);
    this.clients.delete(ws);
    if (leaving && this.hostId === leaving.id) {
      const next = this.clients.values().next().value as Runner | undefined;
      this.hostId = next?.id ?? null;
      this.hostName = next?.name;
    }
    if (this.clients.size === 0) {
      this.emptySince = Date.now();
      this.staggeredArrivalsLeft = 0;
      this.bots.length = 0;
      this.botSessionExpiresAt.clear();
    }
  }

  public summary(): RoomSummary {
    return {
      code: this.code,
      name: this.name,
      visibility: this.visibility,
      players: this.clients.size,
      maxPlayers: this.maxPlayers,
      hasPassword: this.hasPassword,
      hostName: this.hostName,
    };
  }

  public stateFor(playerId: string): RoomState {
    return {
      ...this.summary(),
      isHost: this.hostId === playerId,
    };
  }

  public tick(time: number, now: number, shouldBroadcast: boolean): void {
    // 0% CPU when room has no connected human players!
    if (this.clients.size === 0) return;

    // Run organic bot sudden join/leave churn once per broadcast cadence (lightweight!)
    if (shouldBroadcast) {
      this.processBotLifecycle(Date.now());
    }

    // Advance the room's shared moving/rotating/blinking obstacles ONCE per tick
    this.world.advance(time);

    const runners = this.activeRunners();
    for (const [ws, r] of this.clients) {
      try {
        if (now - r.last > 60_000) {
          ws.terminate();
        } else {
          r.tick(time, runners);
        }
      } catch (err) {
        console.error(`[Room ${this.code}] Runner tick error:`, err);
        ws.terminate();
        this.removeClient(ws);
      }
    }

    const activeBotList = this.activeBots();
    for (const b of activeBotList) {
      try {
        b.stepAI(time, runners);
      } catch (err) {
        console.error(`[Room ${this.code}] Bot AI error:`, err);
      }
    }

    if (!shouldBroadcast || this.clients.size === 0) return;

    const avatars = this.activeRunners().map((r) => r.avatar());
    for (const r of this.clients.values()) {
      r.send({
        type: 'frame',
        time,
        players: avatars,
        room: this.stateFor(r.id),
        id: r.id,
        falls: r.player.falls,
        floor: r.player.currentFloor,
        cp: r.player.checkpointFloor,
        near: nearStallSafe(r.pos),
        cooldown: r.cooldown,
        energy: r.energy,
        ready: !r.paused,
      } satisfies Frame);
    }
  }
}

export interface RoomManagerOptions {
  enablePublicBots?: boolean;
  maxRooms?: number;
  maxGlobalClients?: number;
  defaultPublicMaxPlayers?: number;
}

export class RoomManager {
  public readonly rooms = new Map<string, GameRoom>();
  public readonly maxRooms: number;
  public readonly maxGlobalClients: number;
  public readonly defaultPublicMaxPlayers: number;
  private readonly enablePublicBots: boolean;
  private publicCounter = 1;

  constructor(private readonly economy: Economy, options?: RoomManagerOptions) {
    this.enablePublicBots = options?.enablePublicBots ?? true;
    this.maxRooms = options?.maxRooms ?? 40;
    this.maxGlobalClients = options?.maxGlobalClients ?? 180;
    this.defaultPublicMaxPlayers = clampMaxPlayers(
      options?.defaultPublicMaxPlayers ?? DEFAULT_ROOM_MAX_PLAYERS
    );

    // Ensure primary Public Server shard #1 exists immediately (dormant at 0% CPU when empty)
    this.spawnPublicShard(1);
  }

  private spawnPublicShard(num: number): GameRoom {
    const code = `PUB${num}`;
    const room = new GameRoom(
      code,
      `Public Server #${num}`,
      'public',
      this.defaultPublicMaxPlayers,
      this.economy,
      { enablePublicBots: this.enablePublicBots }
    );
    this.rooms.set(code, room);
    if (num >= this.publicCounter) this.publicCounter = num + 1;
    return room;
  }

  private generateCode(): string {
    for (let attempt = 0; attempt < 32; attempt++) {
      let code = '';
      for (let i = 0; i < 6; i++) {
        code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
      }
      if (!this.rooms.has(code)) return code;
    }
    return `RM${Date.now().toString(36).slice(-4).toUpperCase()}`;
  }

  public totalClients(): number {
    let total = 0;
    for (const r of this.rooms.values()) total += r.clients.size;
    return total;
  }

  public hasDuplicatePlayer(playerId: string): boolean {
    for (const r of this.rooms.values()) {
      for (const runner of r.clients.values()) {
        if (runner.id === playerId) return true;
      }
    }
    return false;
  }

  public getRoom(code: string): GameRoom | undefined {
    return this.rooms.get(code.trim().toUpperCase());
  }

  /**
   * Auto-Sharded Public Matchmaking:
   * Picks the most populated non-full Public room so players gather together,
   * and seamlessly opens Public #2, #3, ... once existing shards hit maxPlayers!
   */
  public findOrCreatePublicRoom(): GameRoom | null {
    const publicRooms = [...this.rooms.values()]
      .filter((r) => r.visibility === 'public' && !r.isFull)
      .sort((a, b) => b.clients.size - a.clients.size || a.code.localeCompare(b.code));

    if (publicRooms.length > 0) return publicRooms[0];
    if (this.rooms.size >= this.maxRooms) return null;

    // Pick lowest unused Public shard number (e.g. PUB2)
    let shardNum = 1;
    while (this.rooms.has(`PUB${shardNum}`)) shardNum++;
    return this.spawnPublicShard(shardNum);
  }

  public createCustomRoom(params: {
    name?: unknown;
    visibility?: unknown;
    maxPlayers?: unknown;
    password?: unknown;
    hostId?: string;
    hostName?: string;
  }): GameRoom | null {
    if (this.rooms.size >= this.maxRooms) return null;
    const code = this.generateCode();
    const rawVis = typeof params.visibility === 'string' ? params.visibility : 'open';
    const rawPwd = typeof params.password === 'string' ? params.password.trim().slice(0, 24) : '';
    let visibility: RoomVisibility =
      rawVis === 'private' ? 'private' : rawVis === 'locked' ? 'locked' : 'open';
    // If marked locked without password, fall back to private invite-only; if password set on open, mark locked!
    if (visibility === 'locked' && !rawPwd) visibility = 'private';
    if (visibility === 'open' && rawPwd) visibility = 'locked';

    const maxPlayers = clampMaxPlayers(params.maxPlayers, this.defaultPublicMaxPlayers);
    const defaultName =
      visibility === 'private'
        ? `${params.hostName || 'Private'}'s Room`
        : `Tower Room ${code.slice(0, 3)}`;
    const name = sanitizeRoomName(params.name, defaultName);

    const room = new GameRoom(code, name, visibility, maxPlayers, this.economy, {
      password: rawPwd || undefined,
      enablePublicBots: false,
      hostId: params.hostId,
      hostName: params.hostName,
    });
    this.rooms.set(code, room);
    return room;
  }

  public listRooms(opts?: { query?: string; filter?: string }): {
    totalOnline: number;
    activeRooms: number;
    maxRoomPlayers: number;
    rooms: RoomSummary[];
  } {
    const q = (opts?.query ?? '').trim().toLowerCase();
    const filter = (opts?.filter ?? 'all').trim().toLowerCase();

    const visible: RoomSummary[] = [];
    for (const r of this.rooms.values()) {
      // Unlisted private rooms NEVER leak into the public browser!
      if (r.visibility === 'private') continue;
      if (filter === 'public' && r.visibility !== 'public') continue;
      if (filter === 'open' && r.visibility !== 'open') continue;
      if (filter === 'locked' && r.visibility !== 'locked') continue;
      if (q && !r.name.toLowerCase().includes(q) && !r.code.toLowerCase().includes(q)) continue;
      visible.push(r.summary());
    }

    visible.sort((a, b) => {
      const aFull = a.players >= a.maxPlayers ? 1 : 0;
      const bFull = b.players >= b.maxPlayers ? 1 : 0;
      if (aFull !== bFull) return aFull - bFull;
      if (b.players !== a.players) return b.players - a.players;
      if (a.visibility === 'public' && b.visibility !== 'public') return -1;
      if (b.visibility === 'public' && a.visibility !== 'public') return 1;
      return a.name.localeCompare(b.name);
    });

    return {
      totalOnline: this.totalClients(),
      activeRooms: this.rooms.size,
      maxRoomPlayers: this.defaultPublicMaxPlayers,
      rooms: visible,
    };
  }

  public gcEmptyRooms(now: number): void {
    for (const [code, room] of this.rooms) {
      if (room.clients.size > 0 || room.emptySince === null) continue;
      if (code === 'PUB1') continue; // Always keep primary Public #1 ready (0% CPU when empty)
      const ttl = room.visibility === 'public' ? EXTRA_PUBLIC_TTL_MS : ROOM_EMPTY_TTL_MS;
      if (now - room.emptySince > ttl) {
        this.rooms.delete(code);
      }
    }
  }

  public tickAll(time: number, now: number, shouldBroadcast: boolean): void {
    for (const room of this.rooms.values()) {
      room.tick(time, now, shouldBroadcast);
    }
  }
}
