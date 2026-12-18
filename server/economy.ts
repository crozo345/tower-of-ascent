import type {DatabaseSync} from 'node:sqlite';
import {createRequire} from 'node:module';
const sqlite:typeof import('node:sqlite')=createRequire(import.meta.url)('node:sqlite');
import {randomUUID, randomBytes, createHash, scryptSync, timingSafeEqual} from 'node:crypto';
import {buyableItems,prices,type BuyableItem,type Item,type Account} from '../src/social/protocol';
import {sanitizeOutfit, type CharacterOutfit} from '../src/game/outfit';
import {
  ACHIEVEMENTS,
  ACHIEVEMENT_MAP,
  MISSION_MAP,
  TITLES,
  TITLE_MAP,
  computeLevelFromXp,
  getDailyMissionsForDay,
  getMsUntilNextUtcDay,
  getUtcDayKey,
  isTitleUnlocked,
  type AchievementId,
  type MissionId,
  type ProgressionEventDelta,
  type ProgressionSnapshot,
  type TitleId,
} from '../src/social/progression';

export type ProgressEvent =
  | { type: 'coin' }
  | { type: 'checkpoint'; floor: number }
  | { type: 'floor'; floor: number }
  | { type: 'slap' }
  | { type: 'fire_volcano' }
  | { type: 'victory'; timeSec?: number; falls?: number };

const hash=(token:string)=>createHash('sha256').update(token).digest('hex');

function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(password, salt, 32).toString('hex');
  return `${salt}:${key}`;
}

function verifyPassword(password: string, stored: string): boolean {
  const [salt, keyHex] = stored.split(':');
  if (!salt || !keyHex) return false;
  const derived = scryptSync(password, salt, 32);
  const expected = Buffer.from(keyHex, 'hex');
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

/** Strict English online name: starts with A-Z, 3..16 chars of A-Z, 0-9, _, - */
export const ENGLISH_NAME_RE = /^[A-Za-z][A-Za-z0-9_-]{2,15}$/;

export function isValidEnglishName(raw: string): boolean {
  return ENGLISH_NAME_RE.test(raw.trim());
}

export class Economy {
  db:DatabaseSync;
  constructor(path:string){
    this.db=new sqlite.DatabaseSync(path);
    this.db.exec(`PRAGMA journal_mode=WAL;
      CREATE TABLE IF NOT EXISTS players(id TEXT PRIMARY KEY, identity TEXT UNIQUE NOT NULL,
        coins INTEGER NOT NULL DEFAULT 0 CHECK(coins>=0), lap INTEGER NOT NULL DEFAULT 1, name TEXT);
      CREATE TABLE IF NOT EXISTS inventory(player TEXT REFERENCES players(id), item TEXT, PRIMARY KEY(player,item));
      CREATE TABLE IF NOT EXISTS ledger(player TEXT REFERENCES players(id), ref TEXT, delta INTEGER NOT NULL,
        created INTEGER DEFAULT(unixepoch()), PRIMARY KEY(player,ref));`);
    try {
      this.db.exec('ALTER TABLE players ADD COLUMN name TEXT');
    } catch {
      // Column already exists on migrated databases
    }
    for (const col of ['username TEXT', 'password_hash TEXT', 'outfit_json TEXT']) {
      try {
        this.db.exec(`ALTER TABLE players ADD COLUMN ${col}`);
      } catch {
        // Already exists
      }
    }
    this.db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_players_name_nocase ON players(LOWER(name)) WHERE name IS NOT NULL'
    );
    this.db.exec(
      'CREATE UNIQUE INDEX IF NOT EXISTS idx_players_username_nocase ON players(LOWER(username)) WHERE username IS NOT NULL'
    );
    // TASK 06: Persistent Player Progression, Daily Missions & Achievements (preserves 100% of existing player rows!)
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS progression(
        player TEXT PRIMARY KEY REFERENCES players(id),
        xp INTEGER NOT NULL DEFAULT 0 CHECK(xp>=0),
        level INTEGER NOT NULL DEFAULT 1 CHECK(level>=1),
        total_coins INTEGER NOT NULL DEFAULT 0,
        total_slaps INTEGER NOT NULL DEFAULT 0,
        total_wins INTEGER NOT NULL DEFAULT 0,
        total_checkpoints INTEGER NOT NULL DEFAULT 0,
        best_time_sec REAL,
        visited_fire INTEGER NOT NULL DEFAULT 0,
        max_floor INTEGER NOT NULL DEFAULT 0,
        active_title TEXT NOT NULL DEFAULT 'rookie',
        updated INTEGER DEFAULT(unixepoch())
      );
      CREATE TABLE IF NOT EXISTS mission_progress(
        player TEXT REFERENCES players(id),
        day TEXT NOT NULL,
        mission_id TEXT NOT NULL,
        progress INTEGER NOT NULL DEFAULT 0,
        claimed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(player, day, mission_id)
      );
      CREATE TABLE IF NOT EXISTS achievements(
        player TEXT REFERENCES players(id),
        ach_id TEXT NOT NULL,
        unlocked_at INTEGER DEFAULT(unixepoch()),
        claimed INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY(player, ach_id)
      );
    `);
  }
  private ensureProgressionRow(id: string): void {
    this.db.prepare('INSERT OR IGNORE INTO progression(player) VALUES(?)').run(id);
  }
  private bumpMission(id: string, day: string, missionId: MissionId, amount: number, isSet = false): void {
    const def = MISSION_MAP.get(missionId);
    if (!def) return;
    // Only advance missions active in today's rotation
    if (!getDailyMissionsForDay(day).some((m) => m.id === missionId)) return;
    this.db
      .prepare('INSERT OR IGNORE INTO mission_progress(player, day, mission_id, progress, claimed) VALUES(?,?,?,0,0)')
      .run(id, day, missionId);
    if (isSet) {
      this.db
        .prepare('UPDATE mission_progress SET progress = MAX(progress, MIN(?, ?)) WHERE player=? AND day=? AND mission_id=?')
        .run(def.target, amount, id, day, missionId);
    } else {
      this.db
        .prepare('UPDATE mission_progress SET progress = MIN(?, progress + ?) WHERE player=? AND day=? AND mission_id=?')
        .run(def.target, amount, id, day, missionId);
    }
  }
  private tryUnlockAch(id: string, achId: AchievementId, newlyUnlocked: AchievementId[]): void {
    const res = this.db
      .prepare('INSERT OR IGNORE INTO achievements(player, ach_id, claimed) VALUES(?,?,0)')
      .run(id, achId);
    if (res.changes) newlyUnlocked.push(achId);
  }
  private addXp(id: string, amount: number): { leveledUp: boolean; newLevel: number } {
    const safe = Math.max(0, Math.floor(amount));
    const cur = this.db.prepare('SELECT xp, level FROM progression WHERE player=?').get(id)!;
    const prevLevel = Number(cur.level);
    const nextXp = Number(cur.xp) + safe;
    const calc = computeLevelFromXp(nextXp);
    this.db
      .prepare('UPDATE progression SET xp=?, level=?, updated=unixepoch() WHERE player=?')
      .run(nextXp, calc.level, id);
    return { leveledUp: calc.level > prevLevel, newLevel: calc.level };
  }
  getProgression(id: string, nowMs = Date.now()): ProgressionSnapshot {
    this.ensureProgressionRow(id);
    const day = getUtcDayKey(nowMs);
    const row = this.db.prepare('SELECT * FROM progression WHERE player=?').get(id)!;
    const xp = Number(row.xp);
    const { level, xpIntoLevel, xpForNextLevel } = computeLevelFromXp(xp);
    const totalCoinsCollected = Number(row.total_coins);
    const totalSlaps = Number(row.total_slaps);
    const totalWins = Number(row.total_wins);
    const totalCheckpoints = Number(row.total_checkpoints);
    const bestTimeSec = row.best_time_sec === null || row.best_time_sec === undefined ? null : Number(row.best_time_sec);
    const maxFloor = Number(row.max_floor);
    const visitedFire = Number(row.visited_fire) > 0;

    const mRows = this.db
      .prepare('SELECT mission_id, progress, claimed FROM mission_progress WHERE player=? AND day=?')
      .all(id, day);
    const mById = new Map<string, { progress: number; claimed: boolean }>();
    for (const r of mRows) {
      mById.set(String(r.mission_id), { progress: Number(r.progress), claimed: Number(r.claimed) > 0 });
    }
    const missions = getDailyMissionsForDay(day).map((def) => {
      const st = mById.get(def.id);
      const progress = Math.min(def.target, st?.progress ?? 0);
      const claimed = Boolean(st?.claimed);
      return { id: def.id, progress, target: def.target, completed: progress >= def.target, claimed };
    });

    const aRows = this.db
      .prepare('SELECT ach_id, claimed FROM achievements WHERE player=?')
      .all(id);
    const aById = new Map<string, boolean>();
    for (const r of aRows) {
      aById.set(String(r.ach_id), Number(r.claimed) > 0);
    }
    const unlockedSet = new Set<string>(aById.keys());
    const achievements = ACHIEVEMENTS.map((def) => {
      const unlocked = unlockedSet.has(def.id);
      const claimed = Boolean(aById.get(def.id));
      let progress = 0;
      if (def.id === 'ach_first_coin' || def.id === 'ach_coin_hunter') progress = totalCoinsCollected;
      else if (def.id === 'ach_slap_starter' || def.id === 'ach_slap_master') progress = totalSlaps;
      else if (def.id === 'ach_first_climb' || def.id === 'ach_veteran') progress = totalWins;
      else if (unlocked) progress = def.target;
      return {
        id: def.id,
        progress: Math.min(def.target, progress),
        target: def.target,
        unlocked,
        claimed,
      };
    });

    const unlockedTitles = TITLES.filter((t) => isTitleUnlocked(t, level, unlockedSet)).map((t) => t.id);
    const savedTitle = String(row.active_title || 'rookie') as TitleId;
    const activeTitle = unlockedTitles.includes(savedTitle) ? savedTitle : 'rookie';

    const claimableCount =
      missions.filter((m) => m.completed && !m.claimed).length +
      achievements.filter((a) => a.unlocked && !a.claimed).length;

    return {
      day,
      nextResetMs: getMsUntilNextUtcDay(nowMs),
      xp,
      level,
      xpIntoLevel,
      xpForNextLevel,
      totalCoinsCollected,
      totalSlaps,
      totalWins,
      totalCheckpoints,
      bestTimeSec,
      maxFloor,
      visitedFire,
      activeTitle,
      unlockedTitles,
      missions,
      achievements,
      claimableCount,
    };
  }
  recordProgress(id: string, event: ProgressEvent, nowMs = Date.now()): ProgressionEventDelta {
    this.ensureProgressionRow(id);
    const day = getUtcDayKey(nowMs);
    const unlockedAchievements: AchievementId[] = [];
    let xpGained = 0;
    let leveledUp = false;
    let newLevel = 1;

    this.atomic(() => {
      if (event.type === 'coin') {
        xpGained = 8;
        this.db.prepare('UPDATE progression SET total_coins = total_coins + 1 WHERE player=?').run(id);
        this.bumpMission(id, day, 'daily_coins_10', 1);
      } else if (event.type === 'checkpoint') {
        xpGained = 15;
        this.db
          .prepare('UPDATE progression SET total_checkpoints = total_checkpoints + 1, max_floor = MAX(max_floor, ?) WHERE player=?')
          .run(Math.max(0, Math.min(10, Math.floor(event.floor))), id);
        this.bumpMission(id, day, 'daily_cp_3', 1);
        if (event.floor >= 5) this.bumpMission(id, day, 'daily_floor_5', 1, true);
      } else if (event.type === 'floor') {
        const fl = Math.max(0, Math.min(10, Math.floor(event.floor)));
        this.db.prepare('UPDATE progression SET max_floor = MAX(max_floor, ?) WHERE player=?').run(fl, id);
        if (fl >= 5) this.bumpMission(id, day, 'daily_floor_5', 1, true);
      } else if (event.type === 'slap') {
        xpGained = 20;
        this.db.prepare('UPDATE progression SET total_slaps = total_slaps + 1 WHERE player=?').run(id);
        this.bumpMission(id, day, 'daily_slap_3', 1);
      } else if (event.type === 'fire_volcano') {
        const cur = this.db.prepare('SELECT visited_fire FROM progression WHERE player=?').get(id)!;
        if (!Number(cur.visited_fire)) {
          xpGained = 25;
          this.db.prepare('UPDATE progression SET visited_fire = 1 WHERE player=?').run(id);
        }
        this.bumpMission(id, day, 'daily_fire_zone', 1, true);
      } else if (event.type === 'victory') {
        xpGained = 180;
        const safeTime =
          typeof event.timeSec === 'number' && Number.isFinite(event.timeSec) && event.timeSec > 5
            ? Number(event.timeSec.toFixed(2))
            : null;
        if (safeTime !== null) {
          this.db
            .prepare(
              'UPDATE progression SET total_wins = total_wins + 1, max_floor = 10, best_time_sec = CASE WHEN best_time_sec IS NULL THEN ? ELSE MIN(best_time_sec, ?) END WHERE player=?'
            )
            .run(safeTime, safeTime, id);
        } else {
          this.db.prepare('UPDATE progression SET total_wins = total_wins + 1, max_floor = 10 WHERE player=?').run(id);
        }
        this.bumpMission(id, day, 'daily_tower_win', 1, true);
        if (safeTime !== null && safeTime <= 180) {
          this.tryUnlockAch(id, 'ach_speedrunner', unlockedAchievements);
        }
        if (typeof event.falls === 'number' && event.falls === 0) {
          this.tryUnlockAch(id, 'ach_no_falls', unlockedAchievements);
        }
      }

      // Check cumulative achievement unlocks atomically
      const st = this.db.prepare('SELECT * FROM progression WHERE player=?').get(id)!;
      if (Number(st.total_coins) >= 1) this.tryUnlockAch(id, 'ach_first_coin', unlockedAchievements);
      if (Number(st.total_coins) >= 50) this.tryUnlockAch(id, 'ach_coin_hunter', unlockedAchievements);
      if (Number(st.total_slaps) >= 1) this.tryUnlockAch(id, 'ach_slap_starter', unlockedAchievements);
      if (Number(st.total_slaps) >= 15) this.tryUnlockAch(id, 'ach_slap_master', unlockedAchievements);
      if (Number(st.visited_fire) > 0 && Number(st.max_floor) >= 5) {
        this.tryUnlockAch(id, 'ach_explorer', unlockedAchievements);
      }
      if (Number(st.total_wins) >= 1) this.tryUnlockAch(id, 'ach_first_climb', unlockedAchievements);
      if (Number(st.total_wins) >= 3) this.tryUnlockAch(id, 'ach_veteran', unlockedAchievements);

      const xpRes = this.addXp(id, xpGained);
      leveledUp = xpRes.leveledUp;
      newLevel = xpRes.newLevel;
      return true;
    });

    return {
      xpGained,
      leveledUp,
      newLevel,
      unlockedAchievements,
      snapshot: this.getProgression(id, nowMs),
    };
  }
  claimMission(
    id: string,
    missionId: MissionId,
    nowMs = Date.now()
  ):
    | {
        ok: true;
        xpGained: number;
        coinGained: number;
        leveledUp: boolean;
        newLevel: number;
        snapshot: ProgressionSnapshot;
        account: Account;
      }
    | { ok: false } {
    const def = MISSION_MAP.get(missionId);
    if (!def) return { ok: false };
    const day = getUtcDayKey(nowMs);
    if (!getDailyMissionsForDay(day).some((m) => m.id === missionId)) return { ok: false };
    this.ensureProgressionRow(id);

    let leveledUp = false;
    let newLevel = 1;
    const ok = this.atomic(() => {
      const row = this.db
        .prepare('SELECT progress, claimed FROM mission_progress WHERE player=? AND day=? AND mission_id=?')
        .get(id, day, missionId);
      if (!row || Number(row.claimed) > 0 || Number(row.progress) < def.target) return false;
      const ref = `mission:${day}:${missionId}`;
      const leg = this.db
        .prepare('INSERT OR IGNORE INTO ledger(player, ref, delta) VALUES(?,?,?)')
        .run(id, ref, def.coinReward);
      if (!leg.changes) return false;
      this.db
        .prepare('UPDATE mission_progress SET claimed=1 WHERE player=? AND day=? AND mission_id=?')
        .run(id, day, missionId);
      this.db.prepare('UPDATE players SET coins = coins + ? WHERE id=?').run(def.coinReward, id);
      const xpRes = this.addXp(id, def.xpReward);
      leveledUp = xpRes.leveledUp;
      newLevel = xpRes.newLevel;
      return true;
    });
    if (!ok) return { ok: false };
    return {
      ok: true,
      xpGained: def.xpReward,
      coinGained: def.coinReward,
      leveledUp,
      newLevel,
      snapshot: this.getProgression(id, nowMs),
      account: this.account(id),
    };
  }
  claimAchievement(
    id: string,
    achId: AchievementId,
    nowMs = Date.now()
  ):
    | {
        ok: true;
        xpGained: number;
        coinGained: number;
        leveledUp: boolean;
        newLevel: number;
        snapshot: ProgressionSnapshot;
        account: Account;
      }
    | { ok: false } {
    const def = ACHIEVEMENT_MAP.get(achId);
    if (!def) return { ok: false };
    this.ensureProgressionRow(id);

    let leveledUp = false;
    let newLevel = 1;
    const ok = this.atomic(() => {
      const row = this.db
        .prepare('SELECT claimed FROM achievements WHERE player=? AND ach_id=?')
        .get(id, achId);
      if (!row || Number(row.claimed) > 0) return false;
      const ref = `ach:${achId}`;
      const leg = this.db
        .prepare('INSERT OR IGNORE INTO ledger(player, ref, delta) VALUES(?,?,?)')
        .run(id, ref, def.coinReward);
      if (!leg.changes) return false;
      this.db.prepare('UPDATE achievements SET claimed=1 WHERE player=? AND ach_id=?').run(id, achId);
      this.db.prepare('UPDATE players SET coins = coins + ? WHERE id=?').run(def.coinReward, id);
      const xpRes = this.addXp(id, def.xpReward);
      leveledUp = xpRes.leveledUp;
      newLevel = xpRes.newLevel;
      return true;
    });
    if (!ok) return { ok: false };
    return {
      ok: true,
      xpGained: def.xpReward,
      coinGained: def.coinReward,
      leveledUp,
      newLevel,
      snapshot: this.getProgression(id, nowMs),
      account: this.account(id),
    };
  }
  setTitle(id: string, titleId: TitleId): { ok: true; snapshot: ProgressionSnapshot } | { ok: false } {
    const def = TITLE_MAP.get(titleId);
    if (!def) return { ok: false };
    const snap = this.getProgression(id);
    if (!snap.unlockedTitles.includes(titleId)) return { ok: false };
    this.db.prepare('UPDATE progression SET active_title=?, updated=unixepoch() WHERE player=?').run(titleId, id);
    return { ok: true, snapshot: this.getProgression(id) };
  }
  identify(token?:string){
    if(token){
      const row=this.db.prepare('SELECT id FROM players WHERE identity=?').get(hash(token));
      return row ? {id:String(row.id),token} : null;
    }
    const id=randomUUID(), key=randomBytes(32).toString('hex');
    this.db.prepare('INSERT INTO players(id,identity) VALUES(?,?)').run(id,hash(key));
    return {id,token:key};
  }
  private generateUniquePlayerName(activeNames?: Set<string>): string {
    for (let attempt = 0; attempt < 64; attempt++) {
      const candidate = `Player${Math.floor(10000 + Math.random() * 90000)}`;
      const lower = candidate.toLowerCase();
      if (activeNames?.has(lower)) continue;
      const existing = this.db.prepare('SELECT 1 FROM players WHERE LOWER(name)=LOWER(?)').get(candidate);
      if (!existing) return candidate;
    }
    return `Player${Math.floor(100000 + Math.random() * 899999)}`;
  }
  ensureName(id: string, preferred?: string, activeNames?: Set<string>): string {
    const row = this.db.prepare('SELECT name FROM players WHERE id=?').get(id);
    const saved = typeof row?.name === 'string' ? row.name.trim() : '';
    if (saved && isValidEnglishName(saved) && !activeNames?.has(saved.toLowerCase())) {
      return saved;
    }
    const cleanPref = typeof preferred === 'string' ? preferred.trim() : '';
    if (cleanPref && isValidEnglishName(cleanPref) && !activeNames?.has(cleanPref.toLowerCase())) {
      const taken = this.db
        .prepare('SELECT id FROM players WHERE LOWER(name)=LOWER(?) AND id!=?')
        .get(cleanPref, id);
      if (!taken) {
        try {
          this.db.prepare('UPDATE players SET name=? WHERE id=?').run(cleanPref, id);
          return cleanPref;
        } catch {
          // Race fallback to unique random PlayerXXXXX
        }
      }
    }
    const generated = this.generateUniquePlayerName(activeNames);
    this.db.prepare('UPDATE players SET name=? WHERE id=?').run(generated, id);
    return generated;
  }
  rename(
    id: string,
    raw: string,
    activeNames?: Set<string>
  ): { ok: true; name: string } | { ok: false; reason: 'invalid' | 'taken' } {
    const clean = raw.trim();
    if (!isValidEnglishName(clean)) {
      return { ok: false, reason: 'invalid' };
    }
    if (activeNames?.has(clean.toLowerCase())) {
      return { ok: false, reason: 'taken' };
    }
    const taken = this.db
      .prepare('SELECT id FROM players WHERE LOWER(name)=LOWER(?) AND id!=?')
      .get(clean, id);
    if (taken) {
      return { ok: false, reason: 'taken' };
    }
    try {
      this.db.prepare('UPDATE players SET name=? WHERE id=?').run(clean, id);
      return { ok: true, name: clean };
    } catch {
      return { ok: false, reason: 'taken' };
    }
  }
  account(id:string):Account{
    const row=this.db.prepare('SELECT coins,lap,name,username,outfit_json FROM players WHERE id=?').get(id)!;
    const prefix=`lap:${row.lap}:`;
    let outfit: CharacterOutfit | undefined;
    if (typeof row.outfit_json === 'string' && row.outfit_json) {
      try {
        outfit = sanitizeOutfit(JSON.parse(row.outfit_json));
      } catch {
        // Ignore malformed JSON
      }
    }
    return {
      coins:Number(row.coins),
      owned:this.db.prepare('SELECT item FROM inventory WHERE player=?').all(id).map(r=>r.item as Item),
      picked:this.db.prepare('SELECT ref FROM ledger WHERE player=? AND ref LIKE ?').all(id,prefix+'%').map(r=>String(r.ref).slice(prefix.length)),
      name:typeof row.name==='string'?row.name:undefined,
      username:typeof row.username==='string'?row.username:undefined,
      outfit,
    };
  }
  saveOutfit(id: string, raw: unknown): CharacterOutfit {
    const clean = sanitizeOutfit(raw);
    this.db.prepare('UPDATE players SET outfit_json=? WHERE id=?').run(JSON.stringify(clean), id);
    return clean;
  }
  getOutfit(id: string): CharacterOutfit | null {
    const row = this.db.prepare('SELECT outfit_json FROM players WHERE id=?').get(id);
    if (!row || typeof row.outfit_json !== 'string' || !row.outfit_json) return null;
    try {
      return sanitizeOutfit(JSON.parse(row.outfit_json));
    } catch {
      return null;
    }
  }
  registerAccount(
    rawUsername: string,
    password: string,
    guestToken?: string,
    outfit?: unknown
  ):
    | { ok: true; token: string; id: string; username: string; name: string; outfit: CharacterOutfit | null; account: Account; progression: ProgressionSnapshot }
    | { ok: false; error: 'invalid_username' | 'weak_password' | 'username_taken' } {
    const username = rawUsername.trim();
    if (!isValidEnglishName(username)) return { ok: false, error: 'invalid_username' };
    if (typeof password !== 'string' || password.length < 6 || password.length > 72) {
      return { ok: false, error: 'weak_password' };
    }
    const taken = this.db.prepare('SELECT id FROM players WHERE LOWER(username)=LOWER(?)').get(username);
    if (taken) return { ok: false, error: 'username_taken' };

    const pwHash = hashPassword(password);
    const cleanOutfit = outfit ? sanitizeOutfit(outfit) : null;
    const outfitJson = cleanOutfit ? JSON.stringify(cleanOutfit) : null;

    // Upgrade existing guest row if valid token belongs to an unregistered guest (preserves coins, XP, inventory!)
    let id: string | null = null;
    let token: string | null = null;
    if (guestToken) {
      const existing = this.db
        .prepare('SELECT id, username FROM players WHERE identity=?')
        .get(hash(guestToken));
      if (existing && !existing.username) {
        id = String(existing.id);
        token = guestToken;
      }
    }

    if (!id || !token) {
      id = randomUUID();
      token = randomBytes(32).toString('hex');
      this.db
        .prepare('INSERT INTO players(id, identity, username, password_hash, outfit_json) VALUES(?,?,?,?,?)')
        .run(id, hash(token), username, pwHash, outfitJson);
    } else {
      this.db
        .prepare('UPDATE players SET username=?, password_hash=?, outfit_json=COALESCE(?, outfit_json) WHERE id=?')
        .run(username, pwHash, outfitJson, id);
    }
    const name = this.ensureName(id, username);
    return {
      ok: true,
      token,
      id,
      username,
      name,
      outfit: this.getOutfit(id),
      account: this.account(id),
      progression: this.getProgression(id),
    };
  }
  loginAccount(
    rawUsername: string,
    password: string
  ):
    | { ok: true; token: string; id: string; username: string; name: string; outfit: CharacterOutfit | null; account: Account; progression: ProgressionSnapshot }
    | { ok: false; error: 'invalid_credentials' } {
    const username = rawUsername.trim();
    if (!username || typeof password !== 'string') return { ok: false, error: 'invalid_credentials' };
    const row = this.db
      .prepare('SELECT id, username, name, password_hash FROM players WHERE LOWER(username)=LOWER(?)')
      .get(username);
    if (!row || typeof row.password_hash !== 'string' || !verifyPassword(password, row.password_hash)) {
      return { ok: false, error: 'invalid_credentials' };
    }
    const id = String(row.id);
    // Rotate session token cleanly on login so the recovered browser connects as this exact player!
    const token = randomBytes(32).toString('hex');
    this.db.prepare('UPDATE players SET identity=? WHERE id=?').run(hash(token), id);
    const name = this.ensureName(id, String(row.username));
    return {
      ok: true,
      token,
      id,
      username: String(row.username),
      name,
      outfit: this.getOutfit(id),
      account: this.account(id),
      progression: this.getProgression(id),
    };
  }
  getAuthProfile(token: string) {
    if (!token) return null;
    const row = this.db
      .prepare('SELECT id, username, name FROM players WHERE identity=?')
      .get(hash(token));
    if (!row) return null;
    const id = String(row.id);
    return {
      id,
      username: typeof row.username === 'string' ? row.username : null,
      name: typeof row.name === 'string' ? row.name : null,
      outfit: this.getOutfit(id),
      account: this.account(id),
      progression: this.getProgression(id),
    };
  }
  grantPlaytest(id:string){
    return this.atomic(()=>{
      if(!this.db.prepare("INSERT OR IGNORE INTO ledger(player,ref,delta) VALUES(?,'playtest:v1',500)").run(id).changes)return false;
      return !!this.db.prepare('UPDATE players SET coins=coins+500 WHERE id=?').run(id).changes;
    });
  }
  grantDevCoins(id:string,amount=500){
    const safe=Math.max(1,Math.min(2000,Math.floor(amount)));
    return this.atomic(()=>{
      const ref='dev:bonus:'+randomUUID();
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,ref,safe);
      return !!this.db.prepare('UPDATE players SET coins=coins+? WHERE id=?').run(safe,id).changes;
    });
  }
  grantAdReward(id:string,amount=50){
    const safe=Math.max(10,Math.min(100,Math.floor(amount)));
    return this.atomic(()=>{
      const ref='ad:reward:'+randomUUID();
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,ref,safe);
      return !!this.db.prepare('UPDATE players SET coins=coins+? WHERE id=?').run(safe,id).changes;
    });
  }
  finish(id:string){this.db.prepare('UPDATE players SET lap=lap+1 WHERE id=?').run(id);}
  private atomic(op:()=>boolean){
    this.db.exec('BEGIN IMMEDIATE');
    try{const ok=op();this.db.exec(ok?'COMMIT':'ROLLBACK');return ok;}
    catch(e){this.db.exec('ROLLBACK');throw e;}
  }
  collect(id:string,coin:string){
    return this.atomic(()=>{
      const log=this.db.prepare(`INSERT OR IGNORE INTO ledger(player,ref,delta) SELECT id,'lap:'||lap||':'||?,1 FROM players WHERE id=?`).run(coin,id);
      if(!log.changes)return false;
      return !!this.db.prepare('UPDATE players SET coins=coins+1 WHERE id=?').run(id).changes;
    });
  }
  buy(id:string,item:BuyableItem){
    if(!buyableItems.includes(item))return false;
    const cost=prices[item];
    return this.atomic(()=>{
      if(!this.db.prepare('INSERT OR IGNORE INTO inventory VALUES(?,?)').run(id,item).changes)return false;
      if(!this.db.prepare('UPDATE players SET coins=coins-? WHERE id=? AND coins>=?').run(cost,id,cost).changes)return false;
      this.db.prepare('INSERT INTO ledger(player,ref,delta) VALUES(?,?,?)').run(id,'buy:'+item,-cost);
      return true;
    });
  }
  unlockFree(id:string,item:Item){
    return this.atomic(()=>{
      if(!this.db.prepare('INSERT OR IGNORE INTO inventory VALUES(?,?)').run(id,item).changes)return false;
      this.db.prepare('INSERT OR IGNORE INTO ledger(player,ref,delta) VALUES(?,?,0)').run(id,'free:'+item);
      return true;
    });
  }
}
