import { Vector3 as V } from 'three';
import { buildAllFloorDefinitions } from '../src/game/floors/floorDefinitions';
import {
  arena,
  atGate,
  courtHalf,
  courtX,
  type Item,
} from '../src/social/protocol';
import type { Collider, InputState } from '../src/types/game';
import type { Runner } from './room';

export type BotPersonality = 'competitive' | 'troll' | 'social' | 'explorer';

export type BotState =
  | 'idle'
  | 'exploring'
  | 'walking'
  | 'jumping'
  | 'climbing'
  | 'competing'
  | 'following_route'
  | 'interacting'
  | 'greeting'
  | 'slapping'
  | 'recovering'
  | 'returning';

export interface BotRosterProfile {
  id: string;
  name: string;
  skin: 'boy' | 'girl';
  skinId: string;
  showHalo: boolean;
  personality: BotPersonality;
  startArea: 'lobby' | 'arena';
  startPos: [number, number, number];
  skill: number; // 0.65..1.0 jump accuracy & pace variance
  aggressiveness: number; // 0..1 willingness to chase/slap in Slap Zone (0 = pure non-troll!)
  climbDesire: number; // 0..1 base likelihood to climb the tower vs hang out in lobby
}

/**
 * Rich 14-character natural NPC pool (zero "BOT" branding anywhere).
 * - Competitive bots have aggressiveness = 0 and high climbDesire (pure parkour racers, NEVER troll!).
 * - Explorer & Social bots dynamically and randomly choose whether to climb or hang out in Lobby.
 * - Troll bots (max 2 active at a time) handle playful Slap Zone duels without harassing tower climbers.
 * Internal IDs are strictly prefixed with `npc_` so bots never mix with persistent player data.
 */
export const BOT_ROSTER_POOL: readonly BotRosterProfile[] = [
  // Pure Competitive Parkour Racers (NEVER troll or slap players!)
  {
    id: 'npc_kai_runner',
    name: 'KaiRunner',
    skin: 'boy',
    skinId: 'cyber',
    showHalo: true,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-2.2, 0.55, -3.5],
    skill: 0.94,
    aggressiveness: 0,
    climbDesire: 0.96,
  },
  {
    id: 'npc_luna_leap',
    name: 'LunaLeap',
    skin: 'girl',
    skinId: 'gold',
    showHalo: true,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [2.8, 0.55, -2.8],
    skill: 0.89,
    aggressiveness: 0,
    climbDesire: 0.95,
  },
  {
    id: 'npc_leo_dash',
    name: 'LeoDash',
    skin: 'boy',
    skinId: 'emerald',
    showHalo: true,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-1.1, 0.55, 1.8],
    skill: 0.91,
    aggressiveness: 0,
    climbDesire: 0.94,
  },
  {
    id: 'npc_chloe_swift',
    name: 'ChloeSwift',
    skin: 'girl',
    skinId: 'violet',
    showHalo: true,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [1.9, 0.55, 2.2],
    skill: 0.86,
    aggressiveness: 0,
    climbDesire: 0.92,
  },
  {
    id: 'npc_toby_climb',
    name: 'TobyClimb',
    skin: 'boy',
    skinId: 'classic',
    showHalo: false,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-3.1, 0.55, 0.6],
    skill: 0.83,
    aggressiveness: 0,
    climbDesire: 0.9,
  },
  {
    id: 'npc_alex_bolt',
    name: 'AlexBolt',
    skin: 'boy',
    skinId: 'gold',
    showHalo: true,
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [0.6, 0.55, -1.2],
    skill: 0.92,
    aggressiveness: 0,
    climbDesire: 0.95,
  },

  // Explorers (randomly decide to climb optional routes OR inspect Lobby / Hall of Fame / Shop)
  {
    id: 'npc_owen_drift',
    name: 'OwenDrift',
    skin: 'boy',
    skinId: 'emerald',
    showHalo: false,
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [5.4, 0.55, 2.6],
    skill: 0.78,
    aggressiveness: 0,
    climbDesire: 0.55,
  },
  {
    id: 'npc_maya_sky',
    name: 'MayaSky',
    skin: 'girl',
    skinId: 'cyber',
    showHalo: true,
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [-4.6, 0.55, 3.2],
    skill: 0.8,
    aggressiveness: 0,
    climbDesire: 0.52,
  },
  {
    id: 'npc_rami_pulse',
    name: 'RamiPulse',
    skin: 'boy',
    skinId: 'crimson',
    showHalo: false,
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [3.8, 0.55, -4.4],
    skill: 0.75,
    aggressiveness: 0,
    climbDesire: 0.48,
  },

  // Social Lobby Regulars (chill, approach politely, occasionally feel like climbing Floor 1-2)
  {
    id: 'npc_nora_vibe',
    name: 'NoraVibe',
    skin: 'girl',
    skinId: 'classic',
    showHalo: true,
    personality: 'social',
    startArea: 'lobby',
    startPos: [-1.4, 0.55, 5.2],
    skill: 0.72,
    aggressiveness: 0,
    climbDesire: 0.28,
  },
  {
    id: 'npc_hana_jump',
    name: 'HanaJump',
    skin: 'girl',
    skinId: 'emerald',
    showHalo: true,
    personality: 'social',
    startArea: 'lobby',
    startPos: [2.6, 0.55, 4.8],
    skill: 0.74,
    aggressiveness: 0,
    climbDesire: 0.34,
  },
  {
    id: 'npc_sami_pace',
    name: 'SamiPace',
    skin: 'boy',
    skinId: 'violet',
    showHalo: false,
    personality: 'social',
    startArea: 'lobby',
    startPos: [-3.4, 0.55, 4.4],
    skill: 0.7,
    aggressiveness: 0,
    climbDesire: 0.25,
  },

  // Playful Slap-Zone Trolls (ONLY ones who initiate slap duels inside Slap Zone!)
  {
    id: 'npc_zack_spark',
    name: 'ZackSpark',
    skin: 'boy',
    skinId: 'crimson',
    showHalo: true,
    personality: 'troll',
    startArea: 'lobby',
    startPos: [-7.4, 0.55, 1.4],
    skill: 0.82,
    aggressiveness: 0.88,
    climbDesire: 0.22,
  },
  {
    id: 'npc_mina_chaos',
    name: 'MinaChaos',
    skin: 'girl',
    skinId: 'violet',
    showHalo: true,
    personality: 'troll',
    startArea: 'arena',
    startPos: [courtX + 3.5, 0, -2.5],
    skill: 0.84,
    aggressiveness: 0.92,
    climbDesire: 0.18,
  },
];

/** Default 6-bot core roster (includes all 4 personalities with zero "BOT" labels). */
export const BOT_ROSTER: readonly BotRosterProfile[] = [
  BOT_ROSTER_POOL[0], // KaiRunner (competitive)
  BOT_ROSTER_POOL[1], // LunaLeap (competitive)
  BOT_ROSTER_POOL[12], // ZackSpark (troll)
  BOT_ROSTER_POOL[13], // MinaChaos (troll)
  BOT_ROSTER_POOL[6], // OwenDrift (explorer)
  BOT_ROSTER_POOL[9], // NoraVibe (social)
];

export interface LadderLink {
  ladderId: string;
  x: number;
  y: number;
  z: number;
  topY: number;
  climbYaw: number;
}

export interface NavNode {
  index: number;
  floorIndex: number;
  x: number;
  y: number;
  z: number;
  colliderId?: string;
  isMoving: boolean;
  isBlink: boolean;
  isBounce: boolean;
  isCheckpoint: boolean;
  ladderFromPrev?: LadderLink;
}

export interface PointOfInterest {
  label: string;
  x: number;
  y: number;
  z: number;
  lookX?: number;
  lookZ?: number;
}

export const LOBBY_POIS: readonly PointOfInterest[] = [
  { label: 'hall-of-fame', x: 0, y: 0.55, z: 7.4, lookX: 0, lookZ: 12.0 },
  { label: 'shop-hook', x: 9.8, y: 0.55, z: -3.0, lookX: 13.0, lookZ: -3.0 },
  { label: 'shop-carpet', x: 9.8, y: 0.55, z: 3.0, lookX: 13.0, lookZ: 3.0 },
  { label: 'slap-gate-front', x: -9.6, y: 0.55, z: 0.4, lookX: -12.0, lookZ: 0 },
  { label: 'center-north', x: 0.8, y: 0.55, z: -4.2, lookX: 0, lookZ: -12.0 },
  { label: 'side-step-view', x: -5.4, y: 0.55, z: -8.6, lookX: -4.0, lookZ: -12.4 },
  { label: 'west-pillar', x: -6.8, y: 0.55, z: 6.2, lookX: 0, lookZ: 0 },
  { label: 'east-pillar', x: 7.2, y: 0.55, z: -6.8, lookX: 0, lookZ: 0 },
];

export const SLAP_GATE_PORTAL = { x: -12.0, y: 0.55, z: 0.0 };
export const ARENA_EXIT_PORTAL = { x: courtX + courtHalf - 1.35, y: 0.0, z: 0.0 };
export const LOBBY_SIDE_STEP = { x: -4.0, y: 1.1, z: -12.4 };

export const ARENA_POIS: readonly PointOfInterest[] = [
  { label: 'arena-center', x: courtX, y: 0, z: 0 },
  { label: 'arena-nw', x: courtX - 8.5, y: 0, z: -8.0 },
  { label: 'arena-ne', x: courtX + 7.5, y: 0, z: -8.5 },
  { label: 'arena-sw', x: courtX - 8.5, y: 0, z: 8.5 },
  { label: 'arena-se', x: courtX + 7.5, y: 0, z: 8.0 },
];

/**
 * Shared read-only navigation graph compiled once from the real 10-floor Tower definitions.
 * Every waypoint corresponds to an actual walkable platform, ladder, or checkpoint deck.
 */
export class TowerNavGraph {
  public readonly nodes: NavNode[] = [];
  public readonly floorStartIndex = new Map<number, number>();
  public readonly floorEndIndex = new Map<number, number>();

  constructor() {
    const floors = buildAllFloorDefinitions();
    const allSpecs = floors.flatMap((f) =>
      f.obstacles.map((o) => ({ ...o, floorIndex: f.floorIndex }))
    );
    const ladders = allSpecs.filter((o) => o.kind === 'ladder');
    const checkpoints = allSpecs.filter((o) => o.kind === 'checkpoint');

    let idx = 0;
    for (const floor of floors) {
      const startIdx = idx;
      for (const pt of floor.criticalPath) {
        const [x, y, z] = pt;
        // Match the underlying solid or bounce obstacle for live moving/blink tracking
        let matched = undefined as (typeof allSpecs)[number] | undefined;
        let bestScore = Infinity;
        for (const o of floor.obstacles) {
          if (o.kind && o.kind !== 'solid' && o.kind !== 'bounce') continue;
          const halfY = o.size ? o.size[1] * 0.5 : (o.height ?? 1) * 0.5;
          const topY = o.position[1] + halfY;
          const dy = Math.abs(topY - y);
          if (dy > 1.3) continue;
          const dHoriz = Math.hypot(o.position[0] - x, o.position[2] - z);
          if (dHoriz > 3.6) continue;
          const score = dHoriz + dy * 2;
          if (score < bestScore) {
            bestScore = score;
            matched = { ...o, floorIndex: floor.floorIndex };
          }
        }

        const isCheckpoint = checkpoints.some(
          (cp) =>
            Math.abs(cp.position[1] - (y + 0.9)) < 2.0 &&
            Math.hypot(cp.position[0] - x, cp.position[2] - z) < 3.2
        );

        let ladderFromPrev: LadderLink | undefined;
        const prev = this.nodes[idx - 1];
        if (prev && y - prev.y > 2.05) {
          // Find climbable ladder linking prev -> current node
          let bestLadder = undefined as (typeof ladders)[number] | undefined;
          let bestLDist = Infinity;
          for (const lad of ladders) {
            const halfH = (lad.size?.[1] ?? 2.4) * 0.5;
            const ladTop = lad.position[1] + halfH;
            const ladBot = lad.position[1] - halfH;
            if (ladBot > prev.y + 1.8 || ladTop < y - 1.5) continue;
            const midDist =
              Math.hypot(lad.position[0] - x, lad.position[2] - z) +
              Math.hypot(lad.position[0] - prev.x, lad.position[2] - prev.z) * 0.4;
            if (midDist < bestLDist && midDist < 12) {
              bestLDist = midDist;
              bestLadder = lad;
            }
          }
          if (bestLadder) {
            const halfH = (bestLadder.size?.[1] ?? 2.4) * 0.5;
            const climbYaw =
              typeof bestLadder.climbFacingYaw === 'number'
                ? bestLadder.climbFacingYaw
                : Math.atan2(x - prev.x, z - prev.z);
            ladderFromPrev = {
              ladderId: bestLadder.id,
              x: bestLadder.position[0],
              y: bestLadder.position[1] - halfH,
              z: bestLadder.position[2],
              topY: bestLadder.position[1] + halfH,
              climbYaw,
            };
          }
        }

        this.nodes.push({
          index: idx,
          floorIndex: floor.floorIndex,
          x,
          y,
          z,
          colliderId: matched?.id,
          isMoving: Boolean(matched?.motion && matched.motion.type !== 'blink'),
          isBlink: matched?.motion?.type === 'blink',
          isBounce: matched?.kind === 'bounce',
          isCheckpoint,
          ladderFromPrev,
        });
        idx++;
      }
      if (idx > startIdx) {
        this.floorStartIndex.set(floor.floorIndex, startIdx);
        this.floorEndIndex.set(floor.floorIndex, idx - 1);
      }
    }
  }

  public findClosestNodeIndex(pos: V, minIndex = 0, maxIndex?: number): number {
    const hi = Math.min(this.nodes.length - 1, maxIndex ?? this.nodes.length - 1);
    const lo = Math.max(0, minIndex);
    let bestIdx = lo;
    let bestScore = Infinity;
    for (let i = lo; i <= hi; i++) {
      const n = this.nodes[i];
      const dy = n.y - pos.y;
      // Prefer nodes near current altitude (strongly penalize unreachable nodes far above)
      if (dy > 3.2) continue;
      const horiz = Math.hypot(n.x - pos.x, n.z - pos.z);
      const vertPenalty = dy < -1.5 ? Math.abs(dy) * 3.0 : Math.abs(dy) * 1.8;
      const score = horiz + vertPenalty;
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
      }
    }
    return bestIdx;
  }
}

let sharedNavGraph: TowerNavGraph | null = null;
export function getSharedNavGraph(): TowerNavGraph {
  if (!sharedNavGraph) {
    sharedNavGraph = new TowerNavGraph();
  }
  return sharedNavGraph;
}

const emptyInput = (): InputState => ({
  moveX: 0,
  moveZ: 0,
  jumpPressed: false,
  jumpJustPressed: false,
  sprint: false,
  camDeltaX: 0,
  camDeltaY: 0,
  camZoomDelta: 0,
  resetCameraJustPressed: false,
  respawnJustPressed: false,
  flyDownPressed: false,
});

function normalizeAngle(a: number): number {
  let r = a;
  while (r > Math.PI) r -= Math.PI * 2;
  while (r < -Math.PI) r += Math.PI * 2;
  return r;
}

/**
 * Lightweight, scalable AI Brain attached to a BotRunner.
 * - Uses throttled decision cycles (8-10Hz active, 3Hz distant) + fast 120Hz steering.
 * - Drives the exact same `InputState` + `PlayerController` physics as human players.
 * - Zero fake teleportation: climbs ladders, jumps gaps, uses real portals & real slap tools!
 */
export class BotBrain {
  public readonly profile: BotRosterProfile;
  public state: BotState = 'idle';
  public navIndex = 0;

  private readonly nav = getSharedNavGraph();
  private readonly colliderById = new Map<string, Collider>();
  private readonly hazardsByFloor = new Map<number, Collider[]>();
  private readonly scratchTarget = new V();
  private readonly lastProgressPos = new V();

  private decisionTimer = 0;
  private stateTimer = 0;
  private stateDuration = 2.0;
  private stuckTime = 0;
  private unstuckTimer = 0;
  private unstuckStrafe = 1;
  private jumpCooldown = 0;
  private playHopTimer = 0;
  private lastKnownHit = 0;
  private lastKnownShock = 0;
  private retaliateTargetId: string | null = null;
  private retaliateUntil = 0;
  private slapRestUntil = 0;
  private lastSocialTargetId: string | null = null;
  private socialCooldownUntil = 0;
  private zoneSwitchTimer = 0;
  private moodRerollTimer = 0;
  private wantsToClimb = false;
  private useSideStepRoute = false;
  private targetPoi: PointOfInterest | null = null;
  private maxClimbFloor = 10;
  private clumsiness = 0.08;
  private hesitationTimer = 0;
  private mistakeDriftYaw = 0;
  private mistakeDriftUntil = 0;
  private oopsPauseUntil = 0;
  private greetingTargetId: string | null = null;
  private greetingHopsRemaining = 0;
  private greetingCooldownUntil = 0;
  private greetingStageTimer = 0;
  private wasGroundedPrev = true;
  private peakAltitudeY = 0.55;
  private rngState: number;

  // Steering outputs applied smoothly every physics substep
  private desiredYaw = Math.PI;
  private desiredMoveZ = 0;
  private desiredMoveX = 0;
  private desiredSprint = false;
  private pendingJump = false;
  private holdJump = false;

  constructor(
    profile: BotRosterProfile,
    shapes: Collider[],
    seedOffset = 0
  ) {
    this.profile = profile;
    this.rngState = (1337 + seedOffset * 7919 + profile.name.charCodeAt(0) * 97) >>> 0;

    for (const c of shapes) {
      if (c.id) this.colliderById.set(c.id, c);
      if (c.kind === 'hazard') {
        const list = this.hazardsByFloor.get(c.floorIndex) ?? [];
        list.push(c);
        this.hazardsByFloor.set(c.floorIndex, list);
      }
    }

    this.lastProgressPos.set(...profile.startPos);
    this.decisionTimer = (seedOffset % 6) * 0.025; // Stagger AI decisions across frames!
    this.zoneSwitchTimer = 24 + this.rand() * 24;
    this.moodRerollTimer = 14 + this.rand() * 22;
    this.playHopTimer = 2.0 + this.rand() * 3.5;

    // Randomized organic human session traits:
    // - Clumsiness (0.04..0.28): even good climbers occasionally slip/hesitate; casual players miss jumps naturally!
    // - Session climb ceiling: NOT every bot tries to finish Floor 10 — some stop at Floor 1, 2, 4, or 7!
    this.clumsiness = Math.max(
      0.04,
      Math.min(0.30, (1 - profile.skill) * 0.72 + this.rand() * 0.12)
    );
    this.wantsToClimb =
      profile.personality === 'competitive'
        ? this.rand() < 0.92
        : this.rand() < profile.climbDesire;

    const pickRandomClimbGoal = (minF: number, maxF: number): number =>
      minF + Math.floor(this.rand() * (maxF - minF + 1));

    // Initial personality mission (organic, varied — zero robotic cloning!)
    if (profile.personality === 'competitive') {
      this.state = this.wantsToClimb ? 'competing' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.useSideStepRoute = profile.name === 'LunaLeap' || this.rand() < 0.28;
      // Some competitive bots aim for the full Summit (11), others stop around Floor 3..8!
      this.maxClimbFloor = this.rand() < 0.45 ? 11 : pickRandomClimbGoal(2, 7);
      this.stateDuration = 2.5 + this.rand() * 3.0;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
    } else if (profile.personality === 'troll') {
      this.state = profile.startArea === 'arena' ? 'slapping' : this.wantsToClimb ? 'following_route' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.stateDuration = 4 + this.rand() * 4;
      this.targetPoi = this.pickRandom(
        profile.startArea === 'arena' ? ARENA_POIS : LOBBY_POIS
      );
      this.maxClimbFloor = pickRandomClimbGoal(1, 3);
    } else if (profile.personality === 'explorer') {
      this.state = this.wantsToClimb ? 'following_route' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.stateDuration = 4.5 + this.rand() * 5.0;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
      this.useSideStepRoute = this.rand() < 0.5;
      this.maxClimbFloor = pickRandomClimbGoal(1, 5);
    } else {
      this.state = this.wantsToClimb ? 'following_route' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.stateDuration = 4 + this.rand() * 4;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
      this.maxClimbFloor = pickRandomClimbGoal(1, 3);
    }
  }

  private rand(): number {
    // Fast deterministic-friendly Xorshift32 PRNG (zero allocation, smooth variety)
    let x = this.rngState;
    x ^= x << 13;
    x ^= x >>> 17;
    x ^= x << 5;
    this.rngState = x >>> 0;
    return this.rngState / 0xffffffff;
  }

  private pickRandom<T>(arr: readonly T[]): T {
    return arr[Math.floor(this.rand() * arr.length)] ?? arr[0];
  }

  /**
   * Called once per physics substep from BotRunner.stepAI(t, others).
   * Runs full tactical decisions at ~8-10Hz (3Hz when distant from all humans)
   * and applies ultra-cheap continuous steering on intermediate substeps.
   */
  public update(
    runner: Runner,
    dt: number,
    simTime: number,
    others: Runner[],
    useSlap: (others: Runner[]) => void,
    enterPortal: () => void,
    exitPortal: () => void
  ): void {
    const p = runner.player;
    this.stateTimer += dt;
    this.jumpCooldown = Math.max(0, this.jumpCooldown - dt);
    this.zoneSwitchTimer = Math.max(0, this.zoneSwitchTimer - dt);

    // 1. Immediate physical reaction to being slapped / ragdolled / shocked!
    if (runner.hit > this.lastKnownHit) {
      this.lastKnownHit = runner.hit;
      this.onSlapped(runner, simTime, others);
    }
    if (runner.shocked > 0 && this.lastKnownShock <= 0) {
      this.state = 'recovering';
      this.stateTimer = 0;
      this.stateDuration = 2.6;
    }
    this.lastKnownShock = runner.shocked;

    if (runner.shocked > 0 || runner.ragdoll > 0) {
      this.state = 'recovering';
      runner.input = emptyInput();
      return;
    }

    // 2. Distance-based AI throttling: slow down decisions when >75m vertically away from all humans
    let minHumanDistSq = Infinity;
    for (const o of others) {
      if (o.isBot || o.paused) continue;
      const d = o.player.position.distanceToSquared(p.position);
      if (d < minHumanDistSq) minHumanDistSq = d;
    }
    const decisionInterval = minHumanDistSq > 75 * 75 ? 0.32 : 0.11;

    this.decisionTimer -= dt;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = decisionInterval;
      this.makeDecision(
        runner,
        decisionInterval,
        simTime,
        others,
        useSlap,
        enterPortal,
        exitPortal
      );
    }

    // 3. Apply lightweight continuous steering to real PlayerController input
    const yawDiff = normalizeAngle(this.desiredYaw - runner.yaw);
    runner.yaw = normalizeAngle(runner.yaw + yawDiff * Math.min(1, dt * 16));

    const inp = emptyInput();
    inp.moveZ = this.desiredMoveZ;
    inp.moveX = this.desiredMoveX;
    inp.sprint = this.desiredSprint;
    inp.jumpPressed = this.holdJump || this.pendingJump;
    inp.jumpJustPressed = this.pendingJump;
    this.pendingJump = false;
    runner.input = inp;
  }

  private onSlapped(runner: Runner, simTime: number, others: Runner[]): void {
    this.state = 'recovering';
    this.stateTimer = 0;
    this.stateDuration = 2.2;

    // Identify nearest non-self player who likely slapped us
    let closest: Runner | null = null;
    let bestD = 9.0;
    for (const o of others) {
      if (o === runner || o.paused) continue;
      const d = o.player.position.distanceTo(runner.player.position);
      if (d < bestD) {
        bestD = d;
        closest = o;
      }
    }
    if (closest && this.profile.aggressiveness > 0 && this.rand() < 0.35 + this.profile.aggressiveness * 0.55) {
      this.retaliateTargetId = closest.id;
      this.retaliateUntil = simTime + 7.5 + this.rand() * 4.0;
    }
  }

  private makeDecision(
    runner: Runner,
    dt: number,
    simTime: number,
    others: Runner[],
    useSlap: (others: Runner[]) => void,
    enterPortal: () => void,
    exitPortal: () => void
  ): void {
    const p = runner.player;
    const inSlapRoom = arena(runner.pos);

    // Periodically re-roll dynamic climb mood so bots organically change their mind about climbing vs chilling!
    this.moodRerollTimer -= dt;
    if (this.moodRerollTimer <= 0) {
      this.moodRerollTimer = 16 + this.rand() * 24;
      this.wantsToClimb =
        this.profile.personality === 'competitive'
          ? true
          : this.rand() < this.profile.climbDesire;
    }

    // Strict non-troll fairness: ONLY troll personalities equip Slap Tool (and ONLY inside Slap Room!)
    if (inSlapRoom && this.profile.personality === 'troll') {
      if (runner.equipped !== 'slap') runner.equipped = 'slap';
    } else if (runner.equipped === 'slap') {
      runner.equipped = null;
    }

    // Handle post-ragdoll / post-shock recovery transition
    if (this.state === 'recovering') {
      if (inSlapRoom && this.retaliateTargetId && simTime < this.retaliateUntil) {
        this.state = 'slapping';
        this.stateTimer = 0;
      } else if (inSlapRoom) {
        this.state = this.profile.personality === 'troll' ? 'exploring' : 'returning';
        this.stateTimer = 0;
        this.stateDuration = 2.4 + this.rand() * 2.2;
        this.targetPoi = this.pickRandom(ARENA_POIS);
      } else {
        this.resumeDefaultActivity(runner, simTime);
      }
    }

    // Track progress & detect stuck condition while actively moving
    const isMovingState =
      this.state === 'competing' ||
      this.state === 'following_route' ||
      this.state === 'walking' ||
      this.state === 'climbing' ||
      this.state === 'exploring' ||
      this.state === 'returning';

    if (isMovingState && this.unstuckTimer <= 0) {
      const moved = p.position.distanceTo(this.lastProgressPos);
      if (moved > 0.55) {
        this.lastProgressPos.copy(p.position);
        this.stuckTime = 0;
      } else {
        this.stuckTime += dt;
      }
      if (this.stuckTime > 2.4) {
        this.stuckTime = 0;
        this.unstuckTimer = 0.65;
        this.unstuckStrafe = this.rand() > 0.5 ? 1 : -1;
        this.pendingJump = p.grounded;
        // Re-sync nav waypoint if stuck during climb
        if (!inSlapRoom && (this.state === 'competing' || this.state === 'following_route' || this.state === 'climbing')) {
          this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(p.position));
          if (p.position.y > 4.0 && this.rand() < 0.28) {
            // Legitimate player checkpoint respawn (R key equivalent) if genuinely wedged on a high beam
            p.respawnAtCheckpoint('checkpoint', 'manual', runner.events);
            this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(p.position));
          }
        } else if (this.state === 'exploring') {
          this.targetPoi = this.pickRandom(inSlapRoom ? ARENA_POIS : LOBBY_POIS);
        }
      }
    }

    if (this.unstuckTimer > 0) {
      this.unstuckTimer = Math.max(0, this.unstuckTimer - dt);
      this.desiredMoveZ = 0.45;
      this.desiredMoveX = this.unstuckStrafe * 0.85;
      this.desiredSprint = false;
      this.holdJump = false;
      return;
    }

    // =========================================================================
    // GLASS SLAP ROOM BEHAVIOR (Slap duels, playful trolling, dodging, portal exit)
    // =========================================================================
    if (inSlapRoom) {
      this.updateArenaBehavior(runner, dt, simTime, others, useSlap, exitPortal);
      return;
    }

    // =========================================================================
    // TOWER & LOBBY BEHAVIOR BY PERSONALITY
    // =========================================================================
    this.updateTowerAndLobbyBehavior(runner, dt, simTime, others, enterPortal);
  }

  private updateArenaBehavior(
    runner: Runner,
    _dt: number,
    simTime: number,
    others: Runner[],
    useSlap: (others: Runner[]) => void,
    exitPortal: () => void
  ): void {
    const p = runner.player;

    // Occasionally return to the Lobby via the real East Exit Portal!
    if (this.state === 'returning' || (this.zoneSwitchTimer <= 0 && this.profile.name !== 'MinaChaos')) {
      this.state = 'returning';
      runner.equipped = null;
      const dist = this.steerToPoint(runner, ARENA_EXIT_PORTAL.x, ARENA_EXIT_PORTAL.z, true, false);
      if (dist < 1.8 && runner.portalCooldown <= 0) {
        exitPortal();
        this.zoneSwitchTimer = 26 + this.rand() * 24;
        this.resumeDefaultActivity(runner, simTime);
      }
      return;
    }

    // Look for valid targets inside the Glass Slap Room
    let target: Runner | null = null;
    let bestScore = Infinity;
    for (const o of others) {
      if (o === runner || o.paused || o.safe || o.ragdoll > 0) continue;
      if (!arena(o.pos)) continue;
      const d = o.player.position.distanceTo(p.position);
      // Prefer retaliating against recent attacker, then real humans slightly, then nearby bots
      let score = d;
      if (o.id === this.retaliateTargetId && simTime < this.retaliateUntil) score -= 10;
      else if (!o.isBot) score -= 1.8;
      if (score < bestScore) {
        bestScore = score;
        target = o;
      }
    }

    // Non-troll personalities dodge or leave the Slap Room unless retaliating
    if (
      this.profile.personality !== 'troll' &&
      (!this.retaliateTargetId || simTime >= this.retaliateUntil)
    ) {
      if (this.stateTimer > 8.5) {
        this.state = 'returning';
        return;
      }
      // Explorer/Social playfully weaves away from slap-equipped players
      if (target && target.equipped === 'slap' && target.player.position.distanceTo(p.position) < 5.5) {
        const awayYaw = Math.atan2(
          p.position.x - target.player.position.x,
          p.position.z - target.player.position.z
        );
        this.desiredYaw = awayYaw;
        this.desiredMoveZ = 0.95;
        this.desiredMoveX = Math.sin(simTime * 3) * 0.4;
        this.desiredSprint = true;
        this.holdJump = false;
        return;
      }
    }

    // Troll or retaliating bot engages in fun, fair Slap combat!
    if (target && simTime >= this.slapRestUntil) {
      this.state = 'slapping';
      runner.equipped = 'slap';
      const tp = target.player.position;
      const dist = Math.hypot(tp.x - p.position.x, tp.z - p.position.z);

      // Lead slightly ahead of moving targets
      const leadX = tp.x + target.player.velocity.x * 0.14;
      const leadZ = tp.z + target.player.velocity.z * 0.14;

      if (runner.cooldown > 0.25) {
        // Circle playfully at 3.8m while Slap cooldown recharges (never mindlessly face-hugging!)
        const angleToTarget = Math.atan2(tp.x - p.position.x, tp.z - p.position.z);
        this.desiredYaw = angleToTarget;
        this.desiredMoveZ = dist > 5.0 ? 0.65 : dist < 2.8 ? -0.55 : 0.1;
        this.desiredMoveX = Math.sin(simTime * 1.9 + this.profile.skill * 5) > 0 ? 0.85 : -0.85;
        this.desiredSprint = false;
        this.holdJump = false;
        return;
      }

      this.steerToPoint(runner, leadX, leadZ, dist > 3.2, false);

      // Swing using the REAL server slap contact mechanic when within glove reach!
      if (dist <= 1.55 && Math.abs(tp.y - p.position.y) < 1.6 && runner.cooldown <= 0) {
        this.desiredYaw = Math.atan2(tp.x - p.position.x, tp.z - p.position.z);
        runner.player.facingYaw = this.desiredYaw;
        runner.yaw = this.desiredYaw;
        useSlap(others);
        // After swinging, take a short playful breather (never relentlessly camping one player!)
        this.slapRestUntil = simTime + 3.2 + this.rand() * 3.0;
        this.retaliateTargetId = null;
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 2.6 + this.rand() * 2.4;
        this.targetPoi = this.pickRandom(ARENA_POIS);
      }
      return;
    }

    // No active slap target or resting: roam Slap Room naturally, hop playfully, or head to Lobby
    if (this.state === 'idle') {
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      if (this.stateTimer >= this.stateDuration) {
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 3.5 + this.rand() * 3.5;
        this.targetPoi = this.pickRandom(ARENA_POIS);
      }
      return;
    }

    this.state = 'exploring';
    const poi = this.targetPoi ?? this.pickRandom(ARENA_POIS);
    this.targetPoi = poi;
    const d = this.steerToPoint(runner, poi.x, poi.z, false, false);
    if (d < 1.4 || this.stateTimer > this.stateDuration) {
      if (this.zoneSwitchTimer <= 0 && this.rand() < 0.45) {
        this.state = 'returning';
        this.stateTimer = 0;
      } else {
        this.state = 'idle';
        this.stateTimer = 0;
        this.stateDuration = 1.2 + this.rand() * 1.8;
      }
    }
  }

  private updateTowerAndLobbyBehavior(
    runner: Runner,
    dt: number,
    simTime: number,
    others: Runner[],
    enterPortal: () => void
  ): void {
    const p = runner.player;
    const inLobby = p.position.y < 2.2;

    // 1. Troll bot in Lobby decides to enter the real Slap Zone Portal!
    if (
      inLobby &&
      this.profile.personality === 'troll' &&
      (this.state === 'returning' || this.zoneSwitchTimer <= 0 || this.hasPlayersInArena(others))
    ) {
      this.state = 'returning';
      const dGate = this.steerToPoint(runner, SLAP_GATE_PORTAL.x, SLAP_GATE_PORTAL.z, true, false);
      if ((dGate < 1.55 || atGate(runner.pos)) && runner.portalCooldown <= 0) {
        enterPortal();
        this.zoneSwitchTimer = 28 + this.rand() * 25;
        this.state = 'slapping';
        this.stateTimer = 0;
      }
      return;
    }

    // 2. Spontaneous Friendly Double-Hop Greeting ("ينظر للاعب ويقفز مرتين للترحيب"!)
    // Triggers organically in Lobby or on shared platforms when noticing a nearby human player (or when a human jumps nearby!)
    if (
      this.state !== 'greeting' &&
      this.state !== 'climbing' &&
      p.grounded &&
      simTime >= this.greetingCooldownUntil &&
      (inLobby || this.state === 'idle' || this.state === 'exploring')
    ) {
      const nearbyHuman = this.findNearbyHuman(runner, others, 8.5);
      if (nearbyHuman) {
        const humanJustJumped = !nearbyHuman.player.grounded && nearbyHuman.player.velocity.y > 3.0;
        const greetChance = humanJustJumped
          ? 0.42
          : this.profile.personality === 'social'
            ? 0.16
            : this.profile.personality === 'explorer'
              ? 0.11
              : 0.07;
        if (this.rand() < greetChance) {
          this.state = 'greeting';
          this.stateTimer = 0;
          this.greetingTargetId = nearbyHuman.id;
          this.greetingHopsRemaining = 2; // Signature 2-hop welcome gesture!
          this.greetingStageTimer = 0.22; // Brief beat turning to look at player first
          this.greetingCooldownUntil = simTime + 16 + this.rand() * 20;
        }
      }
    }

    // Active Double-Hop Greeting execution: stop, face player directly, hop cleanly TWICE, pause, then move on!
    if (this.state === 'greeting') {
      const targetPlayer = others.find(
        (o) => o.id === this.greetingTargetId && !o.paused && o.player.position.distanceTo(p.position) < 13
      );
      if (!targetPlayer || this.stateTimer > 4.2) {
        this.greetingTargetId = null;
        this.chooseNextLobbyOrClimbAction(runner, simTime);
        return;
      }
      const dx = targetPlayer.player.position.x - p.position.x;
      const dz = targetPlayer.player.position.z - p.position.z;
      this.desiredYaw = Math.atan2(dx, dz);
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;

      if (this.greetingHopsRemaining > 0) {
        if (p.grounded) {
          this.greetingStageTimer -= dt;
          if (this.greetingStageTimer <= 0) {
            this.pendingJump = true;
            this.greetingHopsRemaining--;
            this.greetingStageTimer = 0.24; // Crisp pause between Hop #1 and Hop #2 after landing
          }
        }
      } else if (p.grounded) {
        this.greetingStageTimer -= dt;
        if (this.greetingStageTimer <= -0.35) {
          // After double-hop greeting: randomly race alongside the player OR continue exploring!
          this.greetingTargetId = null;
          if (this.rand() < this.profile.climbDesire * 0.75) {
            this.startTowerClimb(runner, 1 + Math.floor(this.rand() * 5));
          } else {
            this.chooseNextLobbyOrClimbAction(runner, simTime);
          }
        }
      }
      return;
    }

    // 3. Social / Explorer in Lobby: naturally notice & interact with nearby players (without stalking!)
    if (
      inLobby &&
      (this.state === 'exploring' || this.state === 'idle') &&
      simTime >= this.socialCooldownUntil &&
      (this.profile.personality === 'social' || this.profile.personality === 'explorer')
    ) {
      const buddy = this.findNearbyLobbyPlayer(runner, others, 9.5);
      if (buddy && buddy.id !== this.lastSocialTargetId && this.rand() < (this.profile.personality === 'social' ? 0.32 : 0.14)) {
        this.state = 'interacting';
        this.stateTimer = 0;
        this.stateDuration = 2.6 + this.rand() * 2.6;
        this.lastSocialTargetId = buddy.id;
        this.socialCooldownUntil = simTime + 11.0 + this.rand() * 8.0;
      }
    }

    // 3. Interacting state: walk to polite spacing (3.0–4.2m), face the player, do a playful hop!
    if (this.state === 'interacting') {
      const buddy = others.find((o) => o.id === this.lastSocialTargetId && !o.paused && o.player.position.y < 2.8);
      if (!buddy || this.stateTimer >= this.stateDuration) {
        this.chooseNextLobbyOrClimbAction(runner, simTime);
        return;
      }
      const dx = buddy.player.position.x - p.position.x;
      const dz = buddy.player.position.z - p.position.z;
      const dist = Math.hypot(dx, dz);
      this.desiredYaw = Math.atan2(dx, dz);
      if (dist > 4.1) {
        this.desiredMoveZ = 0.72;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
      } else if (dist < 2.2) {
        this.desiredMoveZ = -0.35;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
      } else {
        this.desiredMoveZ = 0;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
        this.playHopTimer -= dt;
        if (this.playHopTimer <= 0 && p.grounded) {
          this.playHopTimer = 2.0 + this.rand() * 2.0;
          this.pendingJump = true; // Friendly greeting hop!
        }
      }
      this.holdJump = false;
      return;
    }

    // 4. Idle state: brief natural pause looking around, then pick next activity
    if (this.state === 'idle') {
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      if (this.stateTimer >= this.stateDuration) {
        this.chooseNextLobbyOrClimbAction(runner, simTime);
      }
      return;
    }

    // 5. Exploring state in Lobby: visit Hall of Fame, Item Shop, Slap Gate, or decide to climb!
    if (this.state === 'exploring' && inLobby) {
      const poi = this.targetPoi ?? this.pickRandom(LOBBY_POIS);
      this.targetPoi = poi;
      const dist = this.steerToPoint(runner, poi.x, poi.z, false, false);
      if (dist < 1.25 || this.stateTimer >= this.stateDuration) {
        if (typeof poi.lookX === 'number' && typeof poi.lookZ === 'number') {
          this.desiredYaw = Math.atan2(poi.lookX - p.position.x, poi.lookZ - p.position.z);
        }
        this.state = 'idle';
        this.stateTimer = 0;
        this.stateDuration = 1.4 + this.rand() * 2.2;
      }
      return;
    }

    // 6. Active Tower Climbing (`competing`, `following_route`, `walking`, `jumping`, `climbing`)
    this.navigateTower(runner, dt, simTime, others);
  }

  private chooseNextLobbyOrClimbAction(runner: Runner, simTime: number): void {
    const roll = this.rand();
    if (this.profile.personality === 'competitive') {
      // Pure competitive parkour racers NEVER troll — they focus 100% on racing up the tower!
      this.startTowerClimb(runner, 11);
      return;
    }
    if (this.profile.personality === 'troll') {
      if (this.wantsToClimb && roll < 0.35) {
        this.startTowerClimb(runner, 1 + Math.floor(this.rand() * 2));
      } else if (roll < 0.72) {
        this.state = 'returning'; // Head to Slap Portal!
        this.stateTimer = 0;
      } else {
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 3.5 + this.rand() * 3.0;
        this.targetPoi = this.pickRandom(LOBBY_POIS);
      }
      return;
    }
    if (this.profile.personality === 'explorer') {
      if (this.wantsToClimb || roll < this.profile.climbDesire) {
        this.startTowerClimb(runner, 2 + Math.floor(this.rand() * 4));
      } else {
        // Explorer stays in Lobby admiring Hall of Fame, Shop & tower base (zero trolling!)
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 4.0 + this.rand() * 3.5;
        this.targetPoi = this.pickRandom(LOBBY_POIS);
      }
      return;
    }
    // Social personality: mostly chills/socializes in Lobby, occasionally gets a random urge to climb Floor 1-2
    if (this.wantsToClimb && roll < 0.65) {
      this.startTowerClimb(runner, 1 + Math.floor(this.rand() * 2));
    } else {
      this.state = 'exploring';
      this.stateTimer = 0;
      this.stateDuration = 4.0 + this.rand() * 4.0;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
    }
    void simTime;
  }

  private resumeDefaultActivity(runner: Runner, simTime: number): void {
    if (this.profile.personality === 'competitive') {
      this.startTowerClimb(runner, 11);
    } else {
      this.chooseNextLobbyOrClimbAction(runner, simTime);
    }
  }

  private startTowerClimb(runner: Runner, targetFloor: number): void {
    this.maxClimbFloor = Math.min(11, Math.max(1, targetFloor));
    this.useSideStepRoute = this.rand() < 0.35;
    this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(runner.player.position));
    this.state = this.profile.personality === 'competitive' ? 'competing' : 'following_route';
    this.stateTimer = 0;
    this.stuckTime = 0;
  }

  /**
   * Real-physics 3D Tower Parkour Navigator.
   * Walks platforms, grabs & climbs ladders, times moving/blinking platforms,
   * leaps across gaps using real gravity & jump velocity, and recovers from falls naturally!
   */
  private navigateTower(
    runner: Runner,
    _dt: number,
    simTime: number,
    others: Runner[]
  ): void {
    const p = runner.player;

    // Track peak altitude to detect authentic natural falls ("oops!" pause & spontaneous mood shift)
    if (p.position.y > this.peakAltitudeY) this.peakAltitudeY = p.position.y;
    if (p.grounded && !this.wasGroundedPrev && this.peakAltitudeY - p.position.y > 4.2) {
      // Bot genuinely fell a noticeable height -> brief human "oops!" pause, maybe even change mind about climbing!
      this.peakAltitudeY = p.position.y;
      this.oopsPauseUntil = simTime + 0.55 + this.rand() * 0.75;
      if (p.position.y < 2.2 && this.profile.personality !== 'competitive' && this.rand() < 0.35) {
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 3.5 + this.rand() * 3.5;
        this.targetPoi = this.pickRandom(LOBBY_POIS);
        this.wasGroundedPrev = p.grounded;
        return;
      }
    }
    this.wasGroundedPrev = p.grounded;

    if (simTime < this.oopsPauseUntil && p.grounded) {
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      this.state = 'idle';
      return;
    }

    // If bot reached its organic session climb floor goal (which varies randomly!), celebrate & either chill or restart!
    if (p.currentFloor >= this.maxClimbFloor && this.maxClimbFloor < 11) {
      if (this.stateTimer > 8 + this.rand() * 6) {
        // Occasionally decide to push higher anyway, or chill / hop back down naturally!
        if (this.rand() < 0.42) {
          this.maxClimbFloor = Math.min(11, this.maxClimbFloor + 1 + Math.floor(this.rand() * 3));
          this.stateTimer = 0;
        } else {
          p.resetRun();
          this.peakAltitudeY = 0.55;
          this.state = 'exploring';
          this.stateTimer = 0;
          this.stateDuration = 4.0 + this.rand() * 4.0;
          this.targetPoi = this.pickRandom(LOBBY_POIS);
          return;
        }
      }
    }

    if (this.navIndex >= this.nav.nodes.length) {
      // Celebratory hop at Summit before resetting for a fresh race!
      this.navIndex = 1;
      this.state = 'idle';
      this.stateTimer = 0;
      this.stateDuration = 2.0;
      return;
    }

    let node = this.nav.nodes[this.navIndex];

    // Fall recovery: if bot fell below current waypoint by > 2.6u, re-acquire nearest reachable node!
    if (p.position.y < node.y - 2.8 && !p.isClimbing) {
      const recoveredIdx = this.nav.findClosestNodeIndex(p.position, 0, this.navIndex);
      if (recoveredIdx < this.navIndex) {
        this.navIndex = Math.max(1, recoveredIdx);
        node = this.nav.nodes[this.navIndex];
      }
    }

    // Check if bot already reached or surpassed the current waypoint!
    const live = this.resolveLiveNode(node, this.scratchTarget);
    const dx = live.x - p.position.x;
    const dz = live.z - p.position.z;
    const horizDist = Math.hypot(dx, dz);
    const dy = live.y - p.position.y;

    const arrivalRadius = node.isCheckpoint ? 1.85 : node.isMoving ? 1.55 : 1.35;
    if (horizDist <= arrivalRadius && Math.abs(dy) <= 1.25 && (p.grounded || p.isClimbing)) {
      this.navIndex = Math.min(this.nav.nodes.length - 1, this.navIndex + 1);
      node = this.nav.nodes[this.navIndex];
      this.resolveLiveNode(node, this.scratchTarget);
    }

    // =========================================================================
    // CASE A: CLIMBING A REAL LADDER (Lobby Start Ladder or Floor Wall Ladders)
    // =========================================================================
    if (p.isClimbing && p.activeLadder) {
      this.state = 'climbing';
      const climbYaw =
        typeof p.activeLadder.climbFacingYaw === 'number'
          ? p.activeLadder.climbFacingYaw
          : Math.atan2(this.scratchTarget.x - p.position.x, this.scratchTarget.z - p.position.z);
      this.desiredYaw = climbYaw;
      this.desiredMoveZ = 1.0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      return;
    }

    // Optional alternative route from Lobby: hop onto the Side Jump Step, then leap straight onto Launch Deck!
    if (this.navIndex === 1 && this.useSideStepRoute) {
      if (this.stateTimer > 5.0) {
        // Fallback to Starter Ladder if side-step attempt took too long
        this.useSideStepRoute = false;
      } else if (p.position.y < 0.95) {
        const dSide = this.steerToPoint(runner, LOBBY_SIDE_STEP.x, LOBBY_SIDE_STEP.z, true, false);
        if (dSide < 3.4 && p.grounded && this.jumpCooldown <= 0) {
          this.pendingJump = true;
          this.holdJump = true;
          this.jumpCooldown = 0.45;
        }
        this.state = p.grounded ? 'walking' : 'jumping';
        return;
      } else if (p.position.y < 2.05) {
        // Already atop the Side Step -> leap directly onto Launch Deck [0, 2.3, -13.6]!
        const dDeck = this.steerToPoint(runner, node.x, node.z, true, false);
        if (dDeck < 5.6 && p.grounded && this.jumpCooldown <= 0) {
          this.pendingJump = true;
          this.holdJump = true;
          this.jumpCooldown = 0.45;
        }
        this.state = p.grounded ? 'walking' : 'jumping';
        return;
      }
    }

    // Approach a real ladder when the next waypoint requires vertical ladder climb!
    if (node.ladderFromPrev && p.position.y < node.ladderFromPrev.topY - 0.55) {
      const lad = node.ladderFromPrev;
      const distToLad = Math.hypot(lad.x - p.position.x, lad.z - p.position.z);
      this.state = distToLad < 2.2 ? 'climbing' : 'walking';
      if (distToLad > 1.35) {
        // Walk cleanly toward front of ladder rungs
        const approachX = lad.x - Math.sin(lad.climbYaw) * 0.42;
        const approachZ = lad.z - Math.cos(lad.climbYaw) * 0.42;
        this.steerToPoint(runner, approachX, approachZ, distToLad > 4.2, false);
      } else {
        // Press smoothly into ladder face so PlayerController grabs the ladder naturally!
        this.desiredYaw = lad.climbYaw;
        this.desiredMoveZ = 1.0;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
        this.holdJump = false;
      }
      return;
    }

    // =========================================================================
    // CASE B: PARKOUR PLATFORM WALKING, MOVING/BLINK TIMING & GAP JUMPING
    // =========================================================================
    const targetLive = this.resolveLiveNode(node, this.scratchTarget);
    const tdx = targetLive.x - p.position.x;
    const tdz = targetLive.z - p.position.z;
    const tHoriz = Math.hypot(tdx, tdz);
    const tDy = targetLive.y - p.position.y;
    const targetYaw = Math.atan2(tdx, tdz);

    // Wait safely on current platform if next blinking platform is currently OFF!
    if (node.isBlink && !targetLive.active && p.grounded && tHoriz > 1.8) {
      this.desiredYaw = targetYaw;
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      this.state = 'idle';
      return;
    }

    // Wait safely if next moving shuttle is temporarily beyond jump reach (> 6.4m)!
    if (node.isMoving && p.grounded && tHoriz > 6.4) {
      this.desiredYaw = targetYaw;
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      this.state = 'idle';
      return;
    }

    // Check if a rival player is close by (Competitive bots push sprint harder!)
    let rivalNearby = false;
    if (this.profile.personality === 'competitive') {
      for (const o of others) {
        if (o === runner || o.paused) continue;
        if (Math.abs(o.player.position.y - p.position.y) < 8 && o.player.position.distanceToSquared(p.position) < 144) {
          rivalNearby = true;
          break;
        }
      }
    }

    // Detect low nearby hazard directly in path to jump cleanly over it!
    const hazardAhead = this.hasHazardAhead(runner, targetYaw);

    // Check distance to edge of current platform so bot jumps RIGHT before stepping off into a gap!
    const nearEdge = p.grounded && this.isNearPlatformEdge(p.position, p.groundCollider, targetYaw);

    // Occasional natural human hesitation at tricky high gaps (pauses 0.25-0.65s lining up the jump!)
    if (this.hesitationTimer > 0 && p.grounded) {
      this.hesitationTimer = Math.max(0, this.hesitationTimer - 0.11);
      this.desiredYaw = targetYaw;
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      this.state = 'idle';
      return;
    }
    if (
      p.grounded &&
      p.position.y > 4.0 &&
      nearEdge &&
      tHoriz > 2.2 &&
      this.rand() < this.clumsiness * 0.28
    ) {
      this.hesitationTimer = 0.22 + this.rand() * 0.42;
      this.desiredYaw = targetYaw;
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      this.state = 'idle';
      return;
    }

    // Realistic human aim imperfection: clumsy or casual bots occasionally drift slightly off-center on parkour jumps -> genuine slips & falls!
    if (simTime > this.mistakeDriftUntil && p.position.y > 3.5 && !p.grounded && this.rand() < this.clumsiness * 0.14) {
      const sign = this.rand() > 0.5 ? 1 : -1;
      this.mistakeDriftYaw = sign * (0.14 + this.rand() * 0.24);
      this.mistakeDriftUntil = simTime + 0.55;
    }
    const effectiveYaw =
      simTime < this.mistakeDriftUntil ? normalizeAngle(targetYaw + this.mistakeDriftYaw) : targetYaw;

    this.desiredYaw = effectiveYaw;
    this.desiredMoveX = 0;

    if (!p.grounded) {
      // Mid-air precision steering: brake smoothly as we center over the landing pad!
      this.state = 'jumping';
      this.desiredMoveZ = tHoriz > 0.35 ? Math.min(1.0, tHoriz / 1.5) : 0;
      this.desiredSprint = tHoriz > 2.2;
      this.holdJump = p.velocity.y > 0;
      return;
    }

    // Grounded movement toward next platform
    const shouldSprint =
      tHoriz > 3.5 ||
      (this.profile.personality === 'competitive' && (rivalNearby || tHoriz > 2.4));
    this.desiredSprint = shouldSprint;
    this.desiredMoveZ = tHoriz > 1.2 ? 1.0 : Math.max(0.45, tHoriz / 1.2);
    this.holdJump = false;

    const needsGapJump =
      (nearEdge && tHoriz > 1.45) ||
      (tDy > 0.35 && tHoriz < 6.4 && tHoriz > 0.85) ||
      hazardAhead;

    if (needsGapJump && this.jumpCooldown <= 0) {
      // Natural human timing variance: slight chance a clumsy bot jumps a hair late/early on high floors!
      const slightSlip = p.position.y > 6.0 && this.rand() < this.clumsiness * 0.16;
      if (!slightSlip) {
        this.pendingJump = true;
        this.holdJump = true;
        this.jumpCooldown = 0.28 + (1 - this.profile.skill) * 0.18;
        this.state = 'jumping';
        return;
      }
    }

    this.state = this.profile.personality === 'competitive' ? 'competing' : 'walking';
    void simTime;
  }

  private resolveLiveNode(
    node: NavNode,
    out: V
  ): { x: number; y: number; z: number; active: boolean } {
    if (node.colliderId) {
      const c = this.colliderById.get(node.colliderId);
      if (c) {
        const halfY = c.halfExtents?.y ?? c.halfHeight ?? 0.35;
        out.set(c.position.x, c.position.y + halfY, c.position.z);
        return { x: out.x, y: out.y, z: out.z, active: c.active };
      }
    }
    out.set(node.x, node.y, node.z);
    return { x: out.x, y: out.y, z: out.z, active: true };
  }

  private isNearPlatformEdge(pos: V, ground: Collider | null, moveYaw: number): boolean {
    if (!ground) return true;
    // Probe 0.72m ahead in the platform's local space (handles rotated boxes & cylinders accurately!)
    const lookAhead = 0.72;
    const px = pos.x + Math.sin(moveYaw) * lookAhead - ground.position.x;
    const pz = pos.z + Math.cos(moveYaw) * lookAhead - ground.position.z;

    if (ground.shape === 'cylinder') {
      const r = (ground.radius ?? 2) - 0.18;
      return px * px + pz * pz > r * r;
    }
    if (ground.shape === 'sphere') {
      const r = (ground.radius ?? 1.5) * 0.82;
      return px * px + pz * pz > r * r;
    }
    // Rotated box collider check using inverse Y-quaternion (fast 2D dot!)
    const q = ground.quaternion;
    // Rotate (px, 0, pz) by conjugate of q (mostly pure Y rotation on tower platforms)
    const qy = q.y;
    const qw = q.w;
    const cosA = qw * qw - qy * qy;
    const sinA = 2 * qw * qy;
    const lx = px * cosA - pz * sinA;
    const lz = px * sinA + pz * cosA;
    const hx = (ground.halfExtents?.x ?? 1.4) - 0.18;
    const hz = (ground.halfExtents?.z ?? 1.4) - 0.18;
    return Math.abs(lx) > hx || Math.abs(lz) > hz;
  }

  private hasHazardAhead(runner: Runner, moveYaw: number): boolean {
    const p = runner.player;
    const hazards = this.hazardsByFloor.get(p.currentFloor);
    if (!hazards || hazards.length === 0) return false;
    const fx = Math.sin(moveYaw);
    const fz = Math.cos(moveYaw);
    for (const h of hazards) {
      if (!h.active) continue;
      if (Math.abs(h.position.y - p.position.y) > 1.7) continue;
      const dx = h.position.x - p.position.x;
      const dz = h.position.z - p.position.z;
      const dSq = dx * dx + dz * dz;
      if (dSq > 2.4 * 2.4) continue;
      const forwardDot = dx * fx + dz * fz;
      if (forwardDot > 0.25) return true;
    }
    return false;
  }

  private hasPlayersInArena(others: Runner[]): boolean {
    for (const o of others) {
      if (!o.paused && arena(o.pos)) return true;
    }
    return false;
  }

  private findNearbyHuman(runner: Runner, others: Runner[], maxDist: number): Runner | null {
    const p = runner.player.position;
    let best: Runner | null = null;
    let bestD = maxDist;
    for (const o of others) {
      if (o === runner || o.isBot || o.paused) continue;
      if (Math.abs(o.player.position.y - p.y) > 2.4) continue;
      const d = o.player.position.distanceTo(p);
      if (d > 1.5 && d < bestD) {
        bestD = d;
        best = o;
      }
    }
    return best;
  }

  private findNearbyLobbyPlayer(runner: Runner, others: Runner[], maxDist: number): Runner | null {
    const p = runner.player.position;
    let best: Runner | null = null;
    let bestD = maxDist;
    for (const o of others) {
      if (o === runner || o.paused || o.player.position.y > 2.4) continue;
      const d = o.player.position.distanceTo(p);
      // Slightly prefer greeting real players over other bots
      const score = o.isBot ? d + 1.5 : d;
      if (d < maxDist && score < bestD) {
        bestD = score;
        best = o;
      }
    }
    return best;
  }

  private steerToPoint(
    runner: Runner,
    tx: number,
    tz: number,
    sprint: boolean,
    hopOnApproach: boolean
  ): number {
    const p = runner.player.position;
    const dx = tx - p.x;
    const dz = tz - p.z;
    const dist = Math.hypot(dx, dz);
    if (dist > 0.05) {
      this.desiredYaw = Math.atan2(dx, dz);
    }
    this.desiredMoveZ = dist > 1.1 ? 1.0 : Math.min(1.0, dist / 1.1);
    this.desiredMoveX = 0;
    this.desiredSprint = sprint && dist > 2.2;
    this.holdJump = false;
    if (hopOnApproach && dist < 2.5 && runner.player.grounded && this.jumpCooldown <= 0) {
      this.pendingJump = true;
      this.jumpCooldown = 0.6;
    }
    return dist;
  }
}
