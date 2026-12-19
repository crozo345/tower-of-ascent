import { Vector3 as V } from 'three';
import { buildAllFloorDefinitions } from '../src/game/floors/floorDefinitions';
import { VICTORY_Y } from '../src/game/constants';
import type { CharacterOutfit } from '../src/game/outfit';
import {
  arena,
  atGate,
  courtHalf,
  courtX,
  isSlapItem,
  slapItems,
  type SlapItem,
} from '../src/social/protocol';
import type {
  BlinkMotion,
  Collider,
  ColliderShape,
  InputState,
  ObstacleMotion,
  ZoneEffect,
} from '../types/game';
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
  outfit: CharacterOutfit;
  personality: BotPersonality;
  startArea: 'lobby' | 'arena';
  startPos: [number, number, number];
  skill: number; // 0.65..1.0 jump accuracy & pace variance
  aggressiveness: number; // 0..1 willingness to chase/slap (0 = pure non-troll!)
  climbDesire: number; // 0..1 base likelihood to climb the tower vs hang out in lobby
  preferredSlap?: SlapItem;
}

/**
 * Rich 14-character natural NPC pool (zero "BOT" branding anywhere, zero head halos).
 * Every persona wears a unique sculpted 3D custom outfit so the Lobby & Tower feel
 * like a bustling, stylish live multiplayer server!
 */
export const BOT_ROSTER_POOL: readonly BotRosterProfile[] = [
  // Pure Competitive Parkour Racers (NEVER troll or slap players!)
  {
    id: 'npc_kai_runner',
    name: 'KaiRunner',
    skin: 'boy',
    skinId: 'cyber',
    showHalo: false,
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'varsity',
      jacketColor: '#0ea5e9',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'joggers',
      pantsColor: '#1e293b',
      shoeStyle: 'runners',
      shoeColor: '#facc15',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-2.2, 0.55, -3.5],
    skill: 0.96,
    aggressiveness: 0,
    climbDesire: 0.96,
  },
  {
    id: 'npc_luna_leap',
    name: 'LunaLeap',
    skin: 'girl',
    skinId: 'gold',
    showHalo: false,
    outfit: {
      tshirtStyle: 'stripe',
      tshirtColor: '#f8fafc',
      jacketStyle: 'bomber',
      jacketColor: '#f43f5e',
      bottomType: 'shorts',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'joggers',
      pantsColor: '#1e293b',
      shoeStyle: 'hightops',
      shoeColor: '#f8fafc',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [2.8, 0.55, -2.8],
    skill: 0.93,
    aggressiveness: 0,
    climbDesire: 0.95,
  },
  {
    id: 'npc_leo_dash',
    name: 'LeoDash',
    skin: 'boy',
    skinId: 'emerald',
    showHalo: false,
    outfit: {
      tshirtStyle: 'vneck',
      tshirtColor: '#14b8a6',
      jacketStyle: 'none',
      jacketColor: '#059669',
      bottomType: 'shorts',
      shortsStyle: 'athletic',
      shortsColor: '#111827',
      pantsStyle: 'track',
      pantsColor: '#111827',
      shoeStyle: 'runners',
      shoeColor: '#14b8a6',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-1.1, 0.55, 1.8],
    skill: 0.92,
    aggressiveness: 0,
    climbDesire: 0.94,
  },
  {
    id: 'npc_chloe_swift',
    name: 'ChloeSwift',
    skin: 'girl',
    skinId: 'violet',
    showHalo: false,
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'vest',
      jacketColor: '#7c3aed',
      bottomType: 'pants',
      shortsStyle: 'athletic',
      shortsColor: '#1e293b',
      pantsStyle: 'track',
      pantsColor: '#111827',
      shoeStyle: 'sneakers',
      shoeColor: '#7c3aed',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [1.9, 0.55, 2.2],
    skill: 0.89,
    aggressiveness: 0,
    climbDesire: 0.92,
  },
  {
    id: 'npc_toby_climb',
    name: 'TobyClimb',
    skin: 'boy',
    skinId: 'classic',
    showHalo: false,
    outfit: {
      tshirtStyle: 'classic',
      tshirtColor: '#facc15',
      jacketStyle: 'hoodie',
      jacketColor: '#2563eb',
      bottomType: 'pants',
      shortsStyle: 'cargo',
      shortsColor: '#475569',
      pantsStyle: 'jeans',
      pantsColor: '#1e293b',
      shoeStyle: 'sneakers',
      shoeColor: '#f8fafc',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [-3.1, 0.55, 0.6],
    skill: 0.85,
    aggressiveness: 0,
    climbDesire: 0.9,
  },
  {
    id: 'npc_alex_bolt',
    name: 'AlexBolt',
    skin: 'boy',
    skinId: 'gold',
    showHalo: false,
    outfit: {
      tshirtStyle: 'vneck',
      tshirtColor: '#2563eb',
      jacketStyle: 'vest',
      jacketColor: '#facc15',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'joggers',
      pantsColor: '#111827',
      shoeStyle: 'runners',
      shoeColor: '#0ea5e9',
    },
    personality: 'competitive',
    startArea: 'lobby',
    startPos: [0.6, 0.55, -1.2],
    skill: 0.94,
    aggressiveness: 0,
    climbDesire: 0.95,
  },

  // Explorers (randomly decide to climb optional routes OR inspect Lobby / Wall TV / Hall of Fame / Shop)
  {
    id: 'npc_owen_drift',
    name: 'OwenDrift',
    skin: 'boy',
    skinId: 'emerald',
    showHalo: false,
    outfit: {
      tshirtStyle: 'classic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'bomber',
      jacketColor: '#059669',
      bottomType: 'pants',
      shortsStyle: 'cargo',
      shortsColor: '#475569',
      pantsStyle: 'cargo',
      pantsColor: '#475569',
      shoeStyle: 'boots',
      shoeColor: '#ea580c',
    },
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [5.4, 0.55, 2.6],
    skill: 0.82,
    aggressiveness: 0,
    climbDesire: 0.55,
  },
  {
    id: 'npc_maya_sky',
    name: 'MayaSky',
    skin: 'girl',
    skinId: 'cyber',
    showHalo: false,
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#0ea5e9',
      jacketStyle: 'none',
      jacketColor: '#0ea5e9',
      bottomType: 'shorts',
      shortsStyle: 'cargo',
      shortsColor: '#1e293b',
      pantsStyle: 'jeans',
      pantsColor: '#2563eb',
      shoeStyle: 'sneakers',
      shoeColor: '#0ea5e9',
    },
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [-4.6, 0.55, 3.2],
    skill: 0.84,
    aggressiveness: 0,
    climbDesire: 0.52,
  },
  {
    id: 'npc_rami_pulse',
    name: 'RamiPulse',
    skin: 'boy',
    skinId: 'crimson',
    showHalo: false,
    outfit: {
      tshirtStyle: 'stripe',
      tshirtColor: '#ea580c',
      jacketStyle: 'hoodie',
      jacketColor: '#111827',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'track',
      pantsColor: '#1e293b',
      shoeStyle: 'hightops',
      shoeColor: '#ea580c',
    },
    personality: 'explorer',
    startArea: 'lobby',
    startPos: [3.8, 0.55, -4.4],
    skill: 0.8,
    aggressiveness: 0,
    climbDesire: 0.48,
  },

  // Social Lobby Regulars (chill, approach politely, double-hop greet, occasionally climb!)
  {
    id: 'npc_nora_vibe',
    name: 'NoraVibe',
    skin: 'girl',
    skinId: 'classic',
    showHalo: false,
    outfit: {
      tshirtStyle: 'stripe',
      tshirtColor: '#f43f5e',
      jacketStyle: 'none',
      jacketColor: '#be185d',
      bottomType: 'shorts',
      shortsStyle: 'athletic',
      shortsColor: '#f8fafc',
      pantsStyle: 'joggers',
      pantsColor: '#be185d',
      shoeStyle: 'sneakers',
      shoeColor: '#f43f5e',
    },
    personality: 'social',
    startArea: 'lobby',
    startPos: [-1.4, 0.55, 5.2],
    skill: 0.76,
    aggressiveness: 0,
    climbDesire: 0.28,
  },
  {
    id: 'npc_hana_jump',
    name: 'HanaJump',
    skin: 'girl',
    skinId: 'emerald',
    showHalo: false,
    outfit: {
      tshirtStyle: 'classic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'varsity',
      jacketColor: '#14b8a6',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#1e293b',
      pantsStyle: 'jeans',
      pantsColor: '#2563eb',
      shoeStyle: 'hightops',
      shoeColor: '#facc15',
    },
    personality: 'social',
    startArea: 'lobby',
    startPos: [2.6, 0.55, 4.8],
    skill: 0.78,
    aggressiveness: 0,
    climbDesire: 0.34,
  },
  {
    id: 'npc_sami_pace',
    name: 'SamiPace',
    skin: 'boy',
    skinId: 'violet',
    showHalo: false,
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#facc15',
      jacketStyle: 'none',
      jacketColor: '#1e293b',
      bottomType: 'shorts',
      shortsStyle: 'cargo',
      shortsColor: '#1e293b',
      pantsStyle: 'cargo',
      pantsColor: '#1e293b',
      shoeStyle: 'runners',
      shoeColor: '#111827',
    },
    personality: 'social',
    startArea: 'lobby',
    startPos: [-3.4, 0.55, 4.4],
    skill: 0.74,
    aggressiveness: 0,
    climbDesire: 0.25,
  },

  // Playful Slap-Combat Trolls (distinct Slap Tool abilities, capped <= 2 active!)
  {
    id: 'npc_zack_spark',
    name: 'ZackSpark',
    skin: 'boy',
    skinId: 'crimson',
    showHalo: false,
    outfit: {
      tshirtStyle: 'stripe',
      tshirtColor: '#0ea5e9',
      jacketStyle: 'hoodie',
      jacketColor: '#dc2626',
      bottomType: 'pants',
      shortsStyle: 'sport',
      shortsColor: '#111827',
      pantsStyle: 'track',
      pantsColor: '#111827',
      shoeStyle: 'hightops',
      shoeColor: '#dc2626',
    },
    personality: 'troll',
    startArea: 'lobby',
    startPos: [-7.4, 0.55, 1.4],
    skill: 0.84,
    aggressiveness: 0.88,
    climbDesire: 0.24,
    preferredSlap: 'slap_electric',
  },
  {
    id: 'npc_mina_chaos',
    name: 'MinaChaos',
    skin: 'girl',
    skinId: 'violet',
    showHalo: false,
    outfit: {
      tshirtStyle: 'graphic',
      tshirtColor: '#f8fafc',
      jacketStyle: 'bomber',
      jacketColor: '#7c3aed',
      bottomType: 'shorts',
      shortsStyle: 'sport',
      shortsColor: '#111827',
      pantsStyle: 'joggers',
      pantsColor: '#111827',
      shoeStyle: 'boots',
      shoeColor: '#be185d',
    },
    personality: 'troll',
    startArea: 'arena',
    startPos: [courtX + 3.5, 0, -2.5],
    skill: 0.86,
    aggressiveness: 0.92,
    climbDesire: 0.2,
    preferredSlap: 'slap_fire',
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
  shape: ColliderShape;
  motion?: ObstacleMotion;
  isMoving: boolean;
  isBlink: boolean;
  isBounce: boolean;
  isCheckpoint: boolean;
  hasHazard: boolean;
  hazardColliderId?: string;
  hazardRotateSpeed?: number;
  zoneEffect?: ZoneEffect;
  ladderFromPrev?: LadderLink;
}

export interface NodeAttemptMemory {
  failures: number;
  lastFailReason: 'fall' | 'hazard' | 'stuck' | 'short_jump' | 'none';
  strategyIndex: number; // Rotates through alternative approaches so bot NEVER loops identically!
  forceSprint: boolean;
  approachOffsetRad: number;
  hazardMarginBonus: number;
}

export interface BotRunTelemetry {
  completions: number;
  failedAttempts: number;
  recoveryEvents: number;
  highestFloorReached: number;
  highestNodeReached: number;
  failuresByNode: Record<number, number>;
  adaptedNodes: number;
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
  { label: 'alltime-wall-tv', x: 6.4, y: 0.55, z: -11.4, lookX: 8.62, lookZ: -14.94 },
  { label: 'weekly-podium', x: 0, y: 0.55, z: 7.4, lookX: 0, lookZ: 12.0 },
  { label: 'fire-volcano-gate', x: -6.2, y: 0.55, z: -10.8, lookX: -9.8, lookZ: -14.2 },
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
 * Captures every platform's shape, moving/blinking motion, ladder link, bounce pad,
 * special parkour zone (electric/fire/energy), and nearby hazards all the way to Victory Gate (Y=320).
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
    const hazards = allSpecs.filter((o) => o.kind === 'hazard');

    let idx = 0;
    for (const floor of floors) {
      const startIdx = idx;
      for (const pt of floor.criticalPath) {
        let [x, y, z] = pt;
        // Aim final Victory Sanctuary waypoint cleanly through the Victory Portal trigger (z=10.2)!
        if (floor.floorIndex === 11 && z > 8.0) {
          z = 10.2;
          y = VICTORY_Y + 0.3;
        }

        // Match the underlying solid or bounce obstacle for live moving/blink/shape tracking
        let matched = undefined as (typeof allSpecs)[number] | undefined;
        let bestScore = Infinity;
        for (const o of floor.obstacles) {
          if (o.kind && o.kind !== 'solid' && o.kind !== 'bounce') continue;
          const halfY =
            o.shape === 'sphere'
              ? (o.radius ?? 1.2)
              : o.size
                ? o.size[1] * 0.5
                : (o.height ?? 1) * 0.5;
          const topY = o.position[1] + halfY;
          const dy = Math.abs(topY - y);
          if (dy > 1.35) continue;
          const dHoriz = Math.hypot(o.position[0] - x, o.position[2] - z);
          if (dHoriz > 3.8) continue;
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

        // Match any laser hurdle or rotating sweeper sitting atop this platform!
        let nearHazard: (typeof hazards)[number] | undefined;
        let bestHDist = 2.6;
        for (const hz of hazards) {
          if (hz.floorIndex !== floor.floorIndex) continue;
          if (Math.abs(hz.position[1] - (y + 0.6)) > 1.4) continue;
          const hd = Math.hypot(hz.position[0] - x, hz.position[2] - z);
          if (hd < bestHDist) {
            bestHDist = hd;
            nearHazard = hz;
          }
        }

        let ladderFromPrev: LadderLink | undefined;
        const prev = this.nodes[idx - 1];
        if (prev && y - prev.y > 1.95) {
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

        const inferredZone: ZoneEffect | undefined =
          matched &&
          (matched.kind ?? 'solid') === 'solid' &&
          !matched.id.includes('deck') &&
          !matched.id.includes('base') &&
          !matched.id.includes('pillar')
            ? floor.floorIndex === 4 || floor.floorIndex === 5
              ? 'electric'
              : floor.floorIndex === 7 || floor.floorIndex === 9
                ? 'fire'
                : floor.floorIndex === 6 || floor.floorIndex === 8
                  ? 'energy'
                  : undefined
            : undefined;

        this.nodes.push({
          index: idx,
          floorIndex: floor.floorIndex,
          x,
          y,
          z,
          colliderId: matched?.id,
          shape: matched?.shape ?? 'box',
          motion: matched?.motion,
          isMoving: Boolean(matched?.motion && matched.motion.type !== 'blink'),
          isBlink: matched?.motion?.type === 'blink',
          isBounce: matched?.kind === 'bounce',
          isCheckpoint,
          hasHazard: Boolean(nearHazard),
          hazardColliderId: nearHazard?.id,
          hazardRotateSpeed:
            nearHazard?.motion?.type === 'rotate' ? nearHazard.motion.speed : undefined,
          zoneEffect: matched?.zoneEffect ?? inferredZone,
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
 * Computes exact blinking platform timing at `simTime`:
 * - `remOn`: seconds of solid ground remaining (0 if currently OFF)
 * - `untilOn`: seconds until next solid ON cycle begins (0 if currently ON)
 */
function blinkCycleTiming(motion: BlinkMotion, simTime: number): { remOn: number; untilOn: number } {
  const { onDuration, warnDuration, offDuration, phase = 0 } = motion;
  const cycle = onDuration + warnDuration + offDuration;
  const tCycle = (((simTime + phase) % cycle) + cycle) % cycle;
  const solidTotal = onDuration + warnDuration;
  if (tCycle < solidTotal) {
    return { remOn: solidTotal - tCycle, untilOn: 0 };
  }
  return { remOn: 0, untilOn: cycle - tCycle };
}

/**
 * Advanced Autonomous Bot Brain:
 * - Separates lightweight 60Hz parkour reflex steering (edge jumps, mid-air landing control,
 *   hazard vaulting, moving/blink platform timing) from 8-10Hz tactical & social decisions.
 * - Features an 8-step Anti-Stuck Recovery system + Run-Adaptive Failure Memory (`nodeMemory`)
 *   so bots learn from failed jumps during a run, adapt strategy, and genuinely complete
 *   ALL 10 floors (Y = 0 -> Y = 320 Victory Gate) with ZERO teleportation!
 * - Integrates seamlessly with Tower-wide Slap Combat (5 Slap Tool variants), Special Parkour
 *   Zones (Electric / Fire / Energy), organic human mistakes, and double-hop welcome greetings.
 */
export class BotBrain {
  public readonly profile: BotRosterProfile;
  public state: BotState = 'idle';
  public navIndex = 0;
  public focusFullCourse = false; // Set true for deterministic full-course completion benchmarks

  private readonly nav = getSharedNavGraph();
  private readonly colliderById = new Map<string, Collider>();
  private readonly hazardsByFloor = new Map<number, Collider[]>();
  private readonly nodeMemory = new Map<number, NodeAttemptMemory>();
  private readonly scratchTarget = new V();
  private readonly scratchNext = new V();
  private readonly scratchLocal = new V();
  private readonly lastProgressPos = new V();

  // Telemetry counters for honest run diagnostics
  public completions = 0;
  public failedAttempts = 0;
  public recoveryEvents = 0;
  public highestFloorReached = 0;
  public highestNodeReached = 0;

  private decisionTimer = 0;
  private reflexCounter = 0;
  private stateTimer = 0;
  private stateDuration = 2.0;
  private nodeAttemptTimer = 0;
  private stuckTime = 0;
  private nodeRetries = 0;
  private recoveryMode: 'none' | 'backup' | 'strafe' | 'realign' = 'none';
  private recoveryTimer = 0;
  private recoveryStrafeDir = 1;
  private jumpCooldown = 0;
  private playHopTimer = 0;
  private lastKnownHit = 0;
  private lastKnownShock = 0;
  private lastKnownFalls = 0;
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
  private maxClimbFloor = 11;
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
  private fireTimeOnPad = 0;
  private touchedLaserPadId: string | null = null;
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
    seedOffset = 0,
    opts?: { focusFullCourse?: boolean }
  ) {
    this.profile = profile;
    this.focusFullCourse = Boolean(opts?.focusFullCourse);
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
    this.decisionTimer = (seedOffset % 6) * 0.02;
    this.zoneSwitchTimer = 24 + this.rand() * 24;
    this.moodRerollTimer = 16 + this.rand() * 24;
    this.playHopTimer = 2.0 + this.rand() * 3.5;

    this.clumsiness = this.focusFullCourse
      ? 0
      : Math.max(0.03, Math.min(0.26, (1 - profile.skill) * 0.65 + this.rand() * 0.1));

    this.wantsToClimb =
      this.focusFullCourse ||
      (profile.personality === 'competitive'
        ? this.rand() < 0.92
        : this.rand() < profile.climbDesire);

    const pickRandomClimbGoal = (minF: number, maxF: number): number =>
      minF + Math.floor(this.rand() * (maxF - minF + 1));

    if (this.focusFullCourse) {
      this.state = 'competing';
      this.navIndex = 1;
      this.maxClimbFloor = 11;
      this.useSideStepRoute = false;
    } else if (profile.personality === 'competitive') {
      this.state = this.wantsToClimb ? 'competing' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.useSideStepRoute = profile.name === 'LunaLeap' || this.rand() < 0.25;
      this.maxClimbFloor = this.rand() < 0.55 ? 11 : pickRandomClimbGoal(3, 9);
      this.stateDuration = 2.5 + this.rand() * 3.0;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
    } else if (profile.personality === 'troll') {
      this.state =
        profile.startArea === 'arena'
          ? 'slapping'
          : this.wantsToClimb
            ? 'following_route'
            : 'exploring';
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
      this.useSideStepRoute = this.rand() < 0.45;
      this.maxClimbFloor = pickRandomClimbGoal(2, 6);
    } else {
      this.state = this.wantsToClimb ? 'following_route' : 'exploring';
      this.navIndex = this.wantsToClimb ? 1 : 0;
      this.stateDuration = 4 + this.rand() * 4;
      this.targetPoi = this.pickRandom(LOBBY_POIS);
      this.maxClimbFloor = pickRandomClimbGoal(1, 3);
    }
  }

  public getTelemetry(): BotRunTelemetry {
    const failuresByNode: Record<number, number> = {};
    let adaptedNodes = 0;
    for (const [nodeIdx, mem] of this.nodeMemory.entries()) {
      if (mem.failures > 0) {
        failuresByNode[nodeIdx] = mem.failures;
        adaptedNodes++;
      }
    }
    return {
      completions: this.completions,
      failedAttempts: this.failedAttempts,
      recoveryEvents: this.recoveryEvents,
      highestFloorReached: this.highestFloorReached,
      highestNodeReached: this.highestNodeReached,
      failuresByNode,
      adaptedNodes,
    };
  }

  public recordVictory(): void {
    this.completions++;
    this.highestFloorReached = 11;
    this.highestNodeReached = this.nav.nodes.length - 1;
    this.navIndex = 1;
    this.nodeRetries = 0;
    this.stuckTime = 0;
    this.touchedLaserPadId = null;
    this.peakAltitudeY = 0.55;
  }

  private rand(): number {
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

  private getMemory(nodeIdx: number): NodeAttemptMemory {
    let mem = this.nodeMemory.get(nodeIdx);
    if (!mem) {
      mem = {
        failures: 0,
        lastFailReason: 'none',
        strategyIndex: 0,
        forceSprint: false,
        approachOffsetRad: 0,
        hazardMarginBonus: 0,
      };
      this.nodeMemory.set(nodeIdx, mem);
    }
    return mem;
  }

  private recordNodeFailure(
    nodeIdx: number,
    reason: 'fall' | 'hazard' | 'stuck' | 'short_jump'
  ): void {
    const mem = this.getMemory(nodeIdx);
    mem.failures++;
    mem.lastFailReason = reason;
    mem.strategyIndex = (mem.strategyIndex + 1) % 5;
    this.failedAttempts++;

    // Adaptive Learning during the current run!
    if (reason === 'short_jump' || reason === 'fall') {
      mem.forceSprint = true;
    }
    if (reason === 'hazard') {
      mem.hazardMarginBonus = Math.min(0.95, mem.hazardMarginBonus + 0.32);
    }
    if (reason === 'stuck') {
      const sign = mem.strategyIndex % 2 === 0 ? 1 : -1;
      mem.approachOffsetRad = sign * (0.14 + Math.min(0.18, mem.failures * 0.05));
    }
  }

  private isClimbingState(): boolean {
    return (
      this.state === 'competing' ||
      this.state === 'following_route' ||
      this.state === 'walking' ||
      this.state === 'jumping' ||
      this.state === 'climbing'
    );
  }

  /**
   * Called once per physics substep from BotRunner.stepAI(t, others).
   * - Tactical & social decisions run at 8-10Hz (cheap!).
   * - Parkour reflex steering runs at 60Hz (every 2 substeps) so bots stick narrow beams,
   *   spheres, moving shuttles, blinking tiles, and rotating laser sweepers across all 10 floors!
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

    if (p.currentFloor > this.highestFloorReached) {
      this.highestFloorReached = p.currentFloor;
    }
    if (this.navIndex > this.highestNodeReached) {
      this.highestNodeReached = this.navIndex;
    }

    // Track real falls / hazard respawns recorded by PlayerController so run-memory learns immediately!
    if (p.falls > this.lastKnownFalls) {
      const reason = p.currentFloor === 5 || p.currentFloor === 9 || p.currentFloor === 10 ? 'hazard' : 'fall';
      this.recordNodeFailure(this.navIndex, reason);
      this.lastKnownFalls = p.falls;
      this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(p.position));
      this.nodeAttemptTimer = 0;
      this.stuckTime = 0;
      this.recoveryMode = 'none';
      this.touchedLaserPadId = null;
      this.peakAltitudeY = p.position.y;
    }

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

    // 2. Tactical Brain Decisions at 9Hz (3Hz when idling far from humans)
    const decisionInterval = this.isClimbingState() ? 0.11 : 0.12;
    this.decisionTimer -= dt;
    if (this.decisionTimer <= 0) {
      this.decisionTimer = decisionInterval;
      this.makeTacticalDecision(
        runner,
        decisionInterval,
        simTime,
        others,
        useSlap,
        enterPortal,
        exitPortal
      );
    }

    // 3. Fast 60Hz Parkour Reflex Steering while actively climbing the tower!
    this.reflexCounter = (this.reflexCounter + 1) % 2;
    if (
      this.reflexCounter === 0 &&
      !arena(runner.pos) &&
      this.isClimbingState() &&
      this.recoveryMode === 'none'
    ) {
      this.navigateTowerReflex(runner, dt * 2, simTime, others);
    }

    // 4. Apply smooth steering to real PlayerController InputState
    const turnGain = this.isClimbingState() ? 24 : 16;
    const yawDiff = normalizeAngle(this.desiredYaw - runner.yaw);
    runner.yaw = normalizeAngle(runner.yaw + yawDiff * Math.min(1, dt * turnGain));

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
    this.recoveryMode = 'none';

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
    if (
      closest &&
      this.profile.aggressiveness > 0 &&
      this.rand() < 0.35 + this.profile.aggressiveness * 0.55
    ) {
      this.retaliateTargetId = closest.id;
      this.retaliateUntil = simTime + 7.5 + this.rand() * 4.0;
    }
  }

  private getBotSlapTool(): SlapItem {
    if (this.profile.preferredSlap) return this.profile.preferredSlap;
    return slapItems[this.profile.name.charCodeAt(0) % slapItems.length];
  }

  private makeTacticalDecision(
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

    // Periodically re-roll dynamic climb mood (unless focused full-course racer)
    if (!this.focusFullCourse) {
      this.moodRerollTimer -= dt;
      if (this.moodRerollTimer <= 0) {
        this.moodRerollTimer = 16 + this.rand() * 24;
        this.wantsToClimb =
          this.profile.personality === 'competitive'
            ? true
            : this.rand() < this.profile.climbDesire;
      }
    }

    // Equip distinct Slap Tool ONLY for troll bots (inside Slap Room OR playfully in Lobby/Tower!)
    if (this.profile.personality === 'troll') {
      const slapItem = this.getBotSlapTool();
      if (inSlapRoom || this.state === 'slapping') {
        if (runner.equipped !== slapItem) runner.equipped = slapItem;
      } else if (isSlapItem(runner.equipped)) {
        runner.equipped = null;
      }
    } else if (isSlapItem(runner.equipped)) {
      runner.equipped = null;
    }

    // Recover cleanly after ragdoll / shock without losing tower navigation state!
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
        // Re-sync cleanly onto nearest tower platform & continue parkour route!
        this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(p.position));
        this.resumeDefaultActivity(runner, simTime);
      }
    }

    // =========================================================================
    // 8-STEP STRUCTURED ANTI-STUCK & ADAPTIVE RECOVERY ENGINE (ZERO INFINITE LOOPS!)
    // =========================================================================
    const activeRecoveryStates =
      this.isClimbingState() || this.state === 'exploring' || this.state === 'returning';

    if (this.recoveryMode !== 'none') {
      this.recoveryTimer -= dt;
      if (this.recoveryMode === 'backup') {
        // Step 4-5: Back up cleanly toward current platform center for a running start
        this.desiredMoveZ = -0.75;
        this.desiredMoveX = this.recoveryStrafeDir * 0.35;
        this.desiredSprint = false;
        this.holdJump = false;
      } else if (this.recoveryMode === 'strafe') {
        // Alternative lateral approach angle around blocking obstacle
        this.desiredMoveZ = 0.55;
        this.desiredMoveX = this.recoveryStrafeDir * 0.9;
        this.desiredSprint = false;
        this.holdJump = false;
        if (p.grounded && this.jumpCooldown <= 0) {
          this.pendingJump = true;
          this.jumpCooldown = 0.35;
        }
      } else {
        // Realign toward target cleanly
        this.desiredMoveZ = 0.35;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
        this.holdJump = false;
      }
      if (this.recoveryTimer <= 0) {
        this.recoveryMode = 'none';
        this.lastProgressPos.copy(p.position);
      }
      return;
    }

    if (activeRecoveryStates) {
      this.nodeAttemptTimer += dt;
      const moved = p.position.distanceTo(this.lastProgressPos);
      if (moved > 0.52) {
        this.lastProgressPos.copy(p.position);
        this.stuckTime = 0;
      } else {
        this.stuckTime += dt;
      }

      // Step 1: Detect lack of meaningful progress (stuck > 2.2s OR looping on same node > 7.5s)
      const isBlinkingWait =
        !inSlapRoom &&
        this.navIndex < this.nav.nodes.length &&
        (this.nav.nodes[this.navIndex].isBlink || this.nav.nodes[this.navIndex].isMoving) &&
        this.stuckTime < 3.6;

      if (!isBlinkingWait && (this.stuckTime > 2.2 || (this.isClimbingState() && this.nodeAttemptTimer > 8.5))) {
        this.stuckTime = 0;
        this.nodeAttemptTimer = 0;
        this.nodeRetries++;
        this.recoveryEvents++;

        if (!inSlapRoom && this.isClimbingState()) {
          // Step 2-3: Stop repeating failed action, record failure & reassess geometry
          this.recordNodeFailure(this.navIndex, 'stuck');
          const mem = this.getMemory(this.navIndex);

          // Step 7: Max retry threshold -> legitimate checkpoint respawn (same as human R key, NEVER forward teleport!)
          if (this.nodeRetries >= 5) {
            this.nodeRetries = 0;
            if (p.position.y > 2.5) {
              p.respawnAtCheckpoint('checkpoint', 'manual', runner.events);
            }
            this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(p.position));
            this.lastProgressPos.copy(p.position);
            return;
          }

          // Re-acquire nearest valid node if bot dropped below target
          const closest = this.nav.findClosestNodeIndex(p.position, 0, this.navIndex);
          if (closest < this.navIndex && p.position.y < this.nav.nodes[this.navIndex].y - 1.8) {
            this.navIndex = Math.max(1, closest);
          }

          // Step 4: Choose varied non-repeating recovery strategy based on adaptive strategyIndex!
          this.recoveryStrafeDir = mem.strategyIndex % 2 === 0 ? 1 : -1;
          if (mem.strategyIndex === 1 || mem.strategyIndex === 3) {
            this.recoveryMode = 'backup';
            this.recoveryTimer = 0.48;
          } else {
            this.recoveryMode = 'strafe';
            this.recoveryTimer = 0.52;
          }
          return;
        } else if (this.state === 'exploring') {
          this.targetPoi = this.pickRandom(inSlapRoom ? ARENA_POIS : LOBBY_POIS);
          this.recoveryMode = 'strafe';
          this.recoveryTimer = 0.45;
          return;
        }
      }
    }

    // =========================================================================
    // GLASS SLAP ROOM BEHAVIOR
    // =========================================================================
    if (inSlapRoom) {
      this.updateArenaBehavior(runner, dt, simTime, others, useSlap, exitPortal);
      return;
    }

    // =========================================================================
    // TOWER & LOBBY TACTICAL BEHAVIOR
    // =========================================================================
    this.updateTowerAndLobbyTactics(runner, dt, simTime, others, useSlap, enterPortal);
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

    let target: Runner | null = null;
    let bestScore = Infinity;
    for (const o of others) {
      if (o === runner || o.paused || o.safe || o.ragdoll > 0) continue;
      if (!arena(o.pos)) continue;
      const d = o.player.position.distanceTo(p.position);
      let score = d;
      if (o.id === this.retaliateTargetId && simTime < this.retaliateUntil) score -= 10;
      else if (!o.isBot) score -= 1.8;
      if (score < bestScore) {
        bestScore = score;
        target = o;
      }
    }

    if (
      this.profile.personality !== 'troll' &&
      (!this.retaliateTargetId || simTime >= this.retaliateUntil)
    ) {
      if (this.stateTimer > 8.5) {
        this.state = 'returning';
        return;
      }
      if (target && isSlapItem(target.equipped) && target.player.position.distanceTo(p.position) < 5.5) {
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

    if (target && simTime >= this.slapRestUntil) {
      this.state = 'slapping';
      runner.equipped = this.getBotSlapTool();
      const tp = target.player.position;
      const dist = Math.hypot(tp.x - p.position.x, tp.z - p.position.z);
      const leadX = tp.x + target.player.velocity.x * 0.14;
      const leadZ = tp.z + target.player.velocity.z * 0.14;

      if (runner.cooldown > 0.25) {
        const angleToTarget = Math.atan2(tp.x - p.position.x, tp.z - p.position.z);
        this.desiredYaw = angleToTarget;
        this.desiredMoveZ = dist > 5.0 ? 0.65 : dist < 2.8 ? -0.55 : 0.1;
        this.desiredMoveX = Math.sin(simTime * 1.9 + this.profile.skill * 5) > 0 ? 0.85 : -0.85;
        this.desiredSprint = false;
        this.holdJump = false;
        return;
      }

      this.steerToPoint(runner, leadX, leadZ, dist > 3.2, false);

      if (dist <= 1.55 && Math.abs(tp.y - p.position.y) < 1.6 && runner.cooldown <= 0) {
        this.desiredYaw = Math.atan2(tp.x - p.position.x, tp.z - p.position.z);
        runner.player.facingYaw = this.desiredYaw;
        runner.yaw = this.desiredYaw;
        useSlap(others);
        this.slapRestUntil = simTime + 3.2 + this.rand() * 3.0;
        this.retaliateTargetId = null;
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 2.6 + this.rand() * 2.4;
        this.targetPoi = this.pickRandom(ARENA_POIS);
      }
      return;
    }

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

  private updateTowerAndLobbyTactics(
    runner: Runner,
    dt: number,
    simTime: number,
    others: Runner[],
    useSlap: (others: Runner[]) => void,
    enterPortal: () => void
  ): void {
    const p = runner.player;
    const inLobby = p.position.y < 2.2;

    if (this.focusFullCourse) {
      if (!this.isClimbingState()) {
        this.state = 'competing';
      }
      return;
    }

    // 1. Tower-Wide Playful Troll Slap (ONLY troll bots, ONLY when grounded & safe — NEVER breaks parkour!)
    if (
      this.profile.personality === 'troll' &&
      p.grounded &&
      simTime >= this.slapRestUntil &&
      runner.cooldown <= 0 &&
      (inLobby || p.currentFloor <= 3)
    ) {
      let victim: Runner | null = null;
      let bestDist = 5.0;
      for (const o of others) {
        if (o === runner || o.paused || o.safe || o.ragdoll > 0) continue;
        if (Math.abs(o.player.position.y - p.position.y) > 1.5) continue;
        const d = o.player.position.distanceTo(p.position);
        if (d < bestDist) {
          bestDist = d;
          victim = o;
        }
      }
      if (victim && (bestDist < 1.55 || this.rand() < 0.25)) {
        this.state = 'slapping';
        runner.equipped = this.getBotSlapTool();
        const tp = victim.player.position;
        this.steerToPoint(runner, tp.x, tp.z, bestDist > 2.6, false);
        if (bestDist <= 1.5 && runner.cooldown <= 0) {
          this.desiredYaw = Math.atan2(tp.x - p.position.x, tp.z - p.position.z);
          runner.player.facingYaw = this.desiredYaw;
          runner.yaw = this.desiredYaw;
          useSlap(others);
          this.slapRestUntil = simTime + 8.0 + this.rand() * 6.0; // Balanced, never annoying!
          this.state = 'exploring';
          this.stateTimer = 0;
          this.stateDuration = 3.5 + this.rand() * 3.0;
          this.targetPoi = this.pickRandom(LOBBY_POIS);
        }
        return;
      }
    }

    // 2. Troll bot in Lobby occasionally enters Glass Slap Room Portal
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

    // 3. Spontaneous Friendly Double-Hop Welcome Greeting!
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
          this.greetingHopsRemaining = 2;
          this.greetingStageTimer = 0.22;
          this.greetingCooldownUntil = simTime + 16 + this.rand() * 20;
        }
      }
    }

    if (this.state === 'greeting') {
      const targetPlayer = others.find(
        (o) =>
          o.id === this.greetingTargetId &&
          !o.paused &&
          o.player.position.distanceTo(p.position) < 13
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
            this.greetingStageTimer = 0.24;
          }
        }
      } else if (p.grounded) {
        this.greetingStageTimer -= dt;
        if (this.greetingStageTimer <= -0.35) {
          this.greetingTargetId = null;
          if (this.rand() < this.profile.climbDesire * 0.75) {
            this.startTowerClimb(runner, 1 + Math.floor(this.rand() * 6));
          } else {
            this.chooseNextLobbyOrClimbAction(runner, simTime);
          }
        }
      }
      return;
    }

    // 4. Social / Explorer polite lobby interaction
    if (
      inLobby &&
      (this.state === 'exploring' || this.state === 'idle') &&
      simTime >= this.socialCooldownUntil &&
      (this.profile.personality === 'social' || this.profile.personality === 'explorer')
    ) {
      const buddy = this.findNearbyLobbyPlayer(runner, others, 9.5);
      if (
        buddy &&
        buddy.id !== this.lastSocialTargetId &&
        this.rand() < (this.profile.personality === 'social' ? 0.32 : 0.14)
      ) {
        this.state = 'interacting';
        this.stateTimer = 0;
        this.stateDuration = 2.6 + this.rand() * 2.6;
        this.lastSocialTargetId = buddy.id;
        this.socialCooldownUntil = simTime + 11.0 + this.rand() * 8.0;
      }
    }

    if (this.state === 'interacting') {
      const buddy = others.find(
        (o) => o.id === this.lastSocialTargetId && !o.paused && o.player.position.y < 2.8
      );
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
          this.pendingJump = true;
        }
      }
      this.holdJump = false;
      return;
    }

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
  }

  private chooseNextLobbyOrClimbAction(runner: Runner, simTime: number): void {
    const roll = this.rand();
    if (this.focusFullCourse || this.profile.personality === 'competitive') {
      this.startTowerClimb(runner, this.focusFullCourse ? 11 : this.rand() < 0.55 ? 11 : 3 + Math.floor(this.rand() * 6));
      return;
    }
    if (this.profile.personality === 'troll') {
      if (this.wantsToClimb && roll < 0.35) {
        this.startTowerClimb(runner, 1 + Math.floor(this.rand() * 2));
      } else if (roll < 0.72) {
        this.state = 'returning';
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
        this.startTowerClimb(runner, 2 + Math.floor(this.rand() * 5));
      } else {
        this.state = 'exploring';
        this.stateTimer = 0;
        this.stateDuration = 4.0 + this.rand() * 3.5;
        this.targetPoi = this.pickRandom(LOBBY_POIS);
      }
      return;
    }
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
    if (this.focusFullCourse || this.profile.personality === 'competitive') {
      this.startTowerClimb(runner, 11);
    } else {
      this.chooseNextLobbyOrClimbAction(runner, simTime);
    }
  }

  private startTowerClimb(runner: Runner, targetFloor: number): void {
    this.maxClimbFloor = Math.min(11, Math.max(1, targetFloor));
    this.useSideStepRoute = !this.focusFullCourse && this.rand() < 0.3;
    this.navIndex = Math.max(1, this.nav.findClosestNodeIndex(runner.player.position));
    this.state = this.profile.personality === 'competitive' ? 'competing' : 'following_route';
    this.stateTimer = 0;
    this.nodeAttemptTimer = 0;
    this.stuckTime = 0;
  }

  /**
   * 60Hz Precision Real-Physics 3D Tower Navigator (Floors 0 -> 10 -> Victory Gate Y = 320.0).
   * Handles:
   * - Ladders (Starter Ladder, Floor 1/2/4/6/8 wall ladders, Floor 10 Summit Ladder)
   * - Bounce Pads (Floor 2 super-launch air steering straight to next node)
   * - Moving Shuttles & Rotating Turntables (Floor 3, 6, 9, 10 predictive velocity targeting)
   * - Floating Spheres & Narrow Beams (Floor 2, 4, 7, 10 precision center braking)
   * - Laser Hurdles & Rotating Sweepers (Floor 5, 9, 10 exact beam clearance vaulting)
   * - Blinking Phase Platforms (Floor 8, 10 exact remaining ON-cycle verification)
   * - Special Parkour Zones (Electric speed surge, Fire burning anti-camp hop, Energy jump boost)
   */
  private navigateTowerReflex(
    runner: Runner,
    dt: number,
    simTime: number,
    others: Runner[]
  ): void {
    const p = runner.player;

    // Track Fire Zone pad dwell time so bots ALWAYS leap off burning platforms before overheating!
    if (p.grounded && p.groundCollider?.zoneEffect === 'fire') {
      this.fireTimeOnPad += dt;
    } else {
      this.fireTimeOnPad = 0;
    }

    // Detect authentic organic falls for non-focused multiplayer bots ("oops!" pause)
    if (!this.focusFullCourse) {
      if (p.position.y > this.peakAltitudeY) this.peakAltitudeY = p.position.y;
      if (p.grounded && !this.wasGroundedPrev && this.peakAltitudeY - p.position.y > 4.4) {
        this.peakAltitudeY = p.position.y;
        this.oopsPauseUntil = simTime + 0.45 + this.rand() * 0.65;
        if (p.position.y < 2.2 && this.profile.personality !== 'competitive' && this.rand() < 0.32) {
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
        return;
      }

      if (p.currentFloor >= this.maxClimbFloor && this.maxClimbFloor < 11) {
        if (this.stateTimer > 9 + this.rand() * 6) {
          if (this.rand() < 0.48) {
            this.maxClimbFloor = Math.min(11, this.maxClimbFloor + 2);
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
    }

    if (this.navIndex >= this.nav.nodes.length) {
      this.navIndex = this.nav.nodes.length - 1;
    }

    let node = this.nav.nodes[this.navIndex];

    // Fall recovery: if bot dropped well below expected approach elevation (accounting for 4m wall ladders!), re-acquire nearest reachable platform & learn!
    const expectedBaseY = node.ladderFromPrev ? node.ladderFromPrev.y : node.y;
    if (p.position.y < expectedBaseY - 2.65 && !p.isClimbing && p.grounded) {
      const recoveredIdx = this.nav.findClosestNodeIndex(p.position, 0, this.navIndex);
      if (recoveredIdx < this.navIndex) {
        this.recordNodeFailure(this.navIndex, 'short_jump');
        this.navIndex = Math.max(1, recoveredIdx);
        this.nodeAttemptTimer = 0;
        this.touchedLaserPadId = null;
        node = this.nav.nodes[this.navIndex];
      }
    }

    // Track whether the bot has landed on a static laser hurdle pad (Floor 5 & Floor 10)
    // so we cross in 2 clean stages: Front Half (-0.85m) -> vault center laser -> Far Half (+0.88m) -> advance!
    const hzCol = node.hasHazard && node.hazardColliderId ? this.colliderById.get(node.hazardColliderId) : undefined;
    const isStaticLaserPad = Boolean(hzCol && hzCol.shape === 'cylinder');
    if (isStaticLaserPad && p.grounded && node.colliderId && p.groundCollider?.id === node.colliderId) {
      this.touchedLaserPadId = node.colliderId;
    }

    // Check waypoint arrival (and advance cleanly to next node)
    const live = this.resolveLiveNode(node, this.scratchTarget, 0, simTime);
    const arrivalRadius = node.isCheckpoint
      ? 1.95
      : node.shape === 'sphere'
        ? 1.15
        : node.isMoving
          ? 1.55
          : isStaticLaserPad
            ? 0.92
            : node.hasHazard
              ? 1.65
              : 1.38;

    const dxNow = live.x - p.position.x;
    const dzNow = live.z - p.position.z;
    const horizNow = Math.hypot(dxNow, dzNow);
    const dyNow = live.y - p.position.y;

    // For static laser hurdle pads, ONLY advance to next node once safely PAST the center laser bar onto the FAR half!
    let pastLaserBar = true;
    if (isStaticLaserPad && node.colliderId) {
      const padCol = this.colliderById.get(node.colliderId);
      const nextNode = this.navIndex + 1 < this.nav.nodes.length ? this.nav.nodes[this.navIndex + 1] : undefined;
      if (padCol && nextNode) {
        const toNextX = nextNode.x - padCol.position.x;
        const toNextZ = nextNode.z - padCol.position.z;
        const len = Math.hypot(toNextX, toNextZ) || 1;
        const dotForward =
          ((p.position.x - padCol.position.x) * toNextX + (p.position.z - padCol.position.z) * toNextZ) / len;
        pastLaserBar = dotForward >= 0.48;
      }
    }

    // Bounce Pad super-launch (17.0..20.5 u/s — strictly above Energy Zone 15.78 u/s jumps!): immediately steer mid-air toward NEXT pad!
    if (
      !p.grounded &&
      p.velocity.y > 16.2 &&
      horizNow < 3.2 &&
      this.navIndex < this.nav.nodes.length - 1
    ) {
      this.navIndex++;
      this.nodeAttemptTimer = 0;
      this.nodeRetries = 0;
      this.touchedLaserPadId = null;
      node = this.nav.nodes[this.navIndex];
    } else if (
      this.navIndex < this.nav.nodes.length - 1 &&
      horizNow <= arrivalRadius &&
      Math.abs(dyNow) <= 1.35 &&
      (p.grounded || p.isClimbing) &&
      pastLaserBar
    ) {
      this.navIndex++;
      this.nodeAttemptTimer = 0;
      this.nodeRetries = 0;
      this.stuckTime = 0;
      this.touchedLaserPadId = null;
      node = this.nav.nodes[this.navIndex];
    }

    const mem = this.getMemory(this.navIndex);

    // =========================================================================
    // CASE A: ACTIVE LADDER CLIMBING (All 7 Tower Ladders including Floor 10 Summit!)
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

    // Optional Lobby Side Jump Step alternative route
    if (this.navIndex === 1 && this.useSideStepRoute) {
      if (this.stateTimer > 5.0) {
        this.useSideStepRoute = false;
      } else if (p.position.y < 0.95) {
        const dSide = this.steerToPoint(runner, LOBBY_SIDE_STEP.x, LOBBY_SIDE_STEP.z, true, false);
        if (dSide < 3.4 && p.grounded && this.jumpCooldown <= 0) {
          this.pendingJump = true;
          this.holdJump = true;
          this.jumpCooldown = 0.42;
        }
        return;
      } else if (p.position.y < 2.05) {
        const dDeck = this.steerToPoint(runner, node.x, node.z, true, false);
        if (dDeck < 5.6 && p.grounded && this.jumpCooldown <= 0) {
          this.pendingJump = true;
          this.holdJump = true;
          this.jumpCooldown = 0.42;
        }
        return;
      }
    }

    // Approach climbable ladder face cleanly (controlled walk-hop straight onto the ladder rungs — zero overshooting!)
    if (node.ladderFromPrev && p.position.y < node.ladderFromPrev.topY - 0.42) {
      const lad = node.ladderFromPrev;
      const dxLad = lad.x - p.position.x;
      const dzLad = lad.z - p.position.z;
      const distToLad = Math.hypot(dxLad, dzLad);
      const yawToLad = Math.atan2(dxLad, dzLad);
      this.state = distToLad < 2.2 ? 'climbing' : 'walking';

      // Always steer directly toward the ladder rung center (never blindly parallel into the solid pillar!)
      this.desiredYaw = distToLad < 0.75 ? lad.climbYaw : yawToLad;
      this.desiredMoveX = 0;
      this.desiredMoveZ = distToLad > 0.65 ? 0.92 : 1.0;
      // Only sprint for long gaps (> 2.4m, e.g. Floor 10 Summit stairwell); use controlled walk for close staging pads!
      const isLongLadderGap = distToLad > 2.35;
      this.desiredSprint = isLongLadderGap;

      const edgeBeforeLadder = p.grounded && this.isNearPlatformEdge(p.position, p.groundCollider, yawToLad);
      if (
        p.grounded &&
        this.jumpCooldown <= 0 &&
        distToLad > 0.68 &&
        (edgeBeforeLadder || (lad.y > p.position.y + 0.45 && distToLad < 2.6))
      ) {
        this.pendingJump = true;
        this.holdJump = isLongLadderGap;
        this.jumpCooldown = 0.35;
      } else {
        this.holdJump = false;
      }
      return;
    }

    // =========================================================================
    // CASE B: PREDICTIVE PARKOUR JUMPING, MOVING SHUTTLES, BLINK TILES & HAZARDS
    // =========================================================================
    // For moving platforms, predict 0.36s ahead; for rotating sweeper arenas, aim at the safe outer rim 90deg away from the beam!
    const leadSec = node.isMoving ? 0.36 : 0;
    const targetLive = this.resolveLiveNode(node, this.scratchTarget, leadSec, simTime);
    const tdx = targetLive.x - p.position.x;
    const tdz = targetLive.z - p.position.z;
    const tHoriz = Math.hypot(tdx, tdz);
    const tDy = targetLive.y - p.position.y;
    const baseYaw = Math.atan2(tdx, tdz);
    const targetYaw =
      mem.approachOffsetRad !== 0 && p.grounded
        ? normalizeAngle(baseYaw + mem.approachOffsetRad)
        : baseYaw;

    // 1. Blinking Phase Platform Timing (Floor 8 Energy Zone & Floor 10):
    // - From a SAFE anchor tile onto a blinking chain: wait until target has >= 2.1s solid time left
    //   so we sail smoothly across BOTH consecutive blinking tiles in one wave!
    // - From a blinking tile onto the next blinking tile: land safely if remOn >= 1.05s OR turning ON within 0.78s (mid-air arrival)!
    if (node.isBlink && node.motion?.type === 'blink' && p.grounded && tHoriz > 1.7) {
      const { remOn, untilOn } = blinkCycleTiming(node.motion, simTime);
      const prevNode = this.navIndex > 0 ? this.nav.nodes[this.navIndex - 1] : undefined;
      const onSafeAnchor = !prevNode?.isBlink;
      let blinkChainLen = 1;
      while (
        this.navIndex + blinkChainLen < this.nav.nodes.length &&
        this.nav.nodes[this.navIndex + blinkChainLen].isBlink &&
        blinkChainLen < 3
      ) {
        blinkChainLen++;
      }
      const requiredRemOn = onSafeAnchor
        ? blinkChainLen >= 3
          ? 3.1
          : blinkChainLen === 2
            ? 2.15
            : 1.15
        : 1.05;
      const safeToLand = remOn >= requiredRemOn || (remOn === 0 && untilOn <= 0.92);
      const standingOnUrgentBlink =
        !onSafeAnchor &&
        prevNode?.motion?.type === 'blink' &&
        blinkCycleTiming(prevNode.motion as BlinkMotion, simTime).remOn < 0.24;
      if (!standingOnUrgentBlink && !safeToLand) {
        this.desiredYaw = targetYaw;
        this.desiredMoveZ = 0;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
        this.holdJump = false;
        return;
      }
    }

    // 2. Moving Shuttle Timing (Floor 3, 9, 10):
    // Wait safely on current platform until the shuttle glides within clean jump reach!
    if (node.isMoving && p.grounded && tHoriz > 6.6 && this.fireTimeOnPad < 0.9) {
      this.desiredYaw = targetYaw;
      this.desiredMoveZ = 0;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      return;
    }

    // 3. Laser Hurdle & Rotating Sweeper Avoidance (Floor 5, 9, 10):
    const hazardDanger = this.checkHazardVault(runner, baseYaw, mem.hazardMarginBonus);

    // 4. Platform Edge Detection (jump crisp at the front edge using real Coyote Time — never 0.7m prematurely!)
    const nearEdge = p.grounded && this.isNearPlatformEdge(p.position, p.groundCollider, baseYaw);
    const velAlongTarget = p.velocity.x * Math.sin(baseYaw) + p.velocity.z * Math.cos(baseYaw);
    // On long gaps (>5.2m), if we just mantled off a ladder with low forward speed near the edge, take a brief run-up step back!
    if (
      p.grounded &&
      nearEdge &&
      tHoriz > 5.2 &&
      velAlongTarget < 5.5 &&
      this.recoveryMode === 'none' &&
      this.fireTimeOnPad < 0.6 &&
      !node.isMoving &&
      !node.isBlink
    ) {
      this.recoveryMode = 'backup';
      this.recoveryTimer = 0.16;
      this.recoveryStrafeDir = 0;
      this.desiredYaw = baseYaw;
      this.desiredMoveZ = -0.85;
      this.desiredMoveX = 0;
      this.desiredSprint = false;
      this.holdJump = false;
      return;
    }

    // 5. Occasional natural human hesitation/mistakes (ONLY for casual bots, NEVER when focused/retrying!)
    const suppressMistakes = this.focusFullCourse || mem.failures > 0 || this.fireTimeOnPad > 0.5;
    if (!suppressMistakes) {
      if (this.hesitationTimer > 0 && p.grounded) {
        this.hesitationTimer = Math.max(0, this.hesitationTimer - dt);
        this.desiredYaw = targetYaw;
        this.desiredMoveZ = 0;
        this.desiredMoveX = 0;
        this.desiredSprint = false;
        this.holdJump = false;
        return;
      }
      if (p.grounded && p.position.y > 4.0 && nearEdge && tHoriz > 2.2 && this.rand() < this.clumsiness * 0.05) {
        this.hesitationTimer = 0.22 + this.rand() * 0.35;
        return;
      }
      if (simTime > this.mistakeDriftUntil && p.position.y > 3.5 && !p.grounded && this.rand() < this.clumsiness * 0.025) {
        this.mistakeDriftYaw = (this.rand() > 0.5 ? 1 : -1) * (0.12 + this.rand() * 0.2);
        this.mistakeDriftUntil = simTime + 0.45;
      }
    }

    const effectiveYaw =
      !suppressMistakes && simTime < this.mistakeDriftUntil
        ? normalizeAngle(targetYaw + this.mistakeDriftYaw)
        : targetYaw;

    this.desiredYaw = effectiveYaw;
    this.desiredMoveX = 0;

    // 6. Ballistic Mid-Air Landing Control (exact physics trajectory: prevents BOTH short jumps AND Energy-Zone overshoots!)
    if (!p.grounded) {
      this.state = 'jumping';
      const heightAbove = p.position.y - targetLive.y;
      const disc = p.velocity.y * p.velocity.y + 2 * 32 * Math.max(0, heightAbove);
      const tFlight = Math.max(0.1, (p.velocity.y + Math.sqrt(Math.max(0, disc))) / 32);
      const reqSpeed = tHoriz / tFlight;
      const curSpeedAlong = p.velocity.x * Math.sin(baseYaw) + p.velocity.z * Math.cos(baseYaw);

      if (tHoriz < 0.25) {
        // Already directly over landing center: kill excess horizontal drift!
        this.desiredMoveZ = curSpeedAlong > 1.2 ? -0.75 : 0;
        this.desiredSprint = false;
      } else if (curSpeedAlong > reqSpeed + 1.1) {
        // Overshooting (e.g. Energy Zone +16% hang time or Bounce Pad): brake smoothly in mid-air!
        this.desiredMoveZ = -0.85;
        this.desiredSprint = false;
      } else if (curSpeedAlong > reqSpeed - 0.2) {
        // On exact landing trajectory: coast gently
        this.desiredMoveZ = 0.22;
        this.desiredSprint = false;
      } else {
        // Need more horizontal carry to reach target center
        this.desiredMoveZ = Math.min(1.0, Math.max(0.45, (reqSpeed - curSpeedAlong) / 3.5));
        this.desiredSprint = reqSpeed > 7.4 || tHoriz > 3.2;
      }
      this.holdJump = p.velocity.y > 0;
      return;
    }

    // 7. Grounded Run-Up & Trajectory Jump Commitment
    const isUrgentFire = this.fireTimeOnPad >= 0.85;
    const rivalNearby =
      this.profile.personality === 'competitive' &&
      others.some(
        (o) =>
          o !== runner &&
          !o.paused &&
          Math.abs(o.player.position.y - p.position.y) < 8 &&
          o.player.position.distanceToSquared(p.position) < 144
      );

    // Sprint whenever gap > 3.1m, climbing steeply, adaptive retry forced sprint, or racing rival
    const shouldSprint =
      mem.forceSprint ||
      tHoriz > 3.1 ||
      tDy > 1.1 ||
      isUrgentFire ||
      (this.profile.personality === 'competitive' && (rivalNearby || tHoriz > 2.2));

    this.desiredSprint = shouldSprint;
    this.desiredMoveZ = tHoriz > 0.9 ? 1.0 : Math.max(0.5, tHoriz / 0.9);
    this.holdJump = false;

    // On a laser hurdle or rotating sweeper arena: vault cleanly OVER the beam!
    if (hazardDanger && this.jumpCooldown <= 0) {
      const vaultingOnPad = isStaticLaserPad && this.touchedLaserPadId === node.colliderId;
      this.desiredSprint = !vaultingOnPad && (nearEdge || tHoriz > 3.2);
      this.desiredMoveZ = vaultingOnPad ? 0.72 : 1.0;
      this.pendingJump = true;
      this.holdJump = true;
      this.jumpCooldown = 0.24;
      this.state = 'jumping';
      return;
    }

    // Sprint to the FRONT EDGE of the current platform before jumping!
    // Never jump prematurely from the back of a platform on 5–6.7m gaps!
    const needsGapJump =
      (nearEdge && tHoriz > 1.15) ||
      (tDy > 0.45 && tHoriz < 2.35 && tHoriz > 0.65) ||
      (isUrgentFire && tHoriz > 1.2);

    if (needsGapJump && this.jumpCooldown <= 0) {
      const slightSlip = !suppressMistakes && p.position.y > 6.0 && this.rand() < this.clumsiness * 0.14;
      if (!slightSlip) {
        this.desiredSprint = true;
        this.pendingJump = true;
        this.holdJump = true;
        this.jumpCooldown = this.focusFullCourse ? 0.22 : 0.26 + (1 - this.profile.skill) * 0.14;
        this.state = 'jumping';
        return;
      }
    }

    this.state = this.profile.personality === 'competitive' ? 'competing' : 'walking';
  }

  private resolveLiveNode(
    node: NavNode,
    out: V,
    predictSec: number,
    simTime = 0
  ): { x: number; y: number; z: number; active: boolean } {
    let x = node.x;
    let y = node.y;
    let z = node.z;
    let active = true;

    if (node.colliderId) {
      const c = this.colliderById.get(node.colliderId);
      if (c) {
        const isHorizCyl =
          c.shape === 'cylinder' && (Math.abs(c.quaternion.x) > 0.35 || Math.abs(c.quaternion.z) > 0.35);
        const halfY =
          c.shape === 'sphere' || isHorizCyl
            ? (c.radius ?? 0.65)
            : c.halfExtents?.y ?? c.halfHeight ?? 0.35;
        x = c.position.x;
        y = c.position.y + halfY;
        z = c.position.z;
        active = c.active;
        if (predictSec > 0 && c.isMoving) {
          const vx = (c.position.x - c.prevPosition.x) * 120;
          const vz = (c.position.z - c.prevPosition.z) * 120;
          x += vx * predictSec;
          z += vz * predictSec;
        }
      }
    }

    // Smart Hazard Landing Offset: NEVER land on the dead center pivot of a rotating sweeper arena (Floor 9 & 10)
    // or directly atop a laser bar (Floor 5 & 10)! Aim cleanly for the safe outer quadrant!
    if (node.hasHazard && node.hazardColliderId) {
      const hz = this.colliderById.get(node.hazardColliderId);
      const nextNode = this.navIndex + 1 < this.nav.nodes.length ? this.nav.nodes[this.navIndex + 1] : undefined;
      if (hz && hz.isMoving && hz.shape === 'box') {
        // Rotating sweeper beam: extract live beam angle & predict EXACT rotation direction (CW or CCW!) 0.55s ahead!
        const q = hz.quaternion;
        const beamAngle = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
        const rotSpeed = node.hazardRotateSpeed ?? 1.3;
        const futureAngle = beamAngle + rotSpeed * 0.55;
        const perpX = Math.sin(futureAngle);
        const perpZ = Math.cos(futureAngle);
        let sign = 1;
        if (nextNode) {
          const toNextX = nextNode.x - x;
          const toNextZ = nextNode.z - z;
          sign = toNextX * perpX + toNextZ * perpZ >= 0 ? 1 : -1;
        }
        x += perpX * sign * 1.45;
        z += perpZ * sign * 1.45;
      } else if (hz && hz.shape === 'cylinder') {
        // Two-stage Laser Hurdle Pad (Floor 5 & Floor 10):
        // Stage 1 (approaching): land on SAFE FRONT HALF (-0.85m toward prevNode, never onto laser bar!).
        // Stage 2 (once grounded on pad): target SAFE FAR HALF (+0.88m toward nextNode, past the laser bar!),
        // so ballistic mid-air steering lands dead-center on the far half before tackling the next gap/blink tile!
        if (node.colliderId && this.touchedLaserPadId === node.colliderId && nextNode) {
          const dx = nextNode.x - x;
          const dz = nextNode.z - z;
          const len = Math.hypot(dx, dz) || 1;
          x += (dx / len) * 0.88;
          z += (dz / len) * 0.88;
        } else {
          const prevNode = node.index > 0 ? this.nav.nodes[node.index - 1] : undefined;
          if (prevNode) {
            const dx = prevNode.x - x;
            const dz = prevNode.z - z;
            const len = Math.hypot(dx, dz) || 1;
            x += (dx / len) * 0.85;
            z += (dz / len) * 0.85;
          }
        }
      }
    }

    out.set(x, y, z);
    return { x, y, z, active };
  }

  private isNearPlatformEdge(pos: V, ground: Collider | null, moveYaw: number): boolean {
    if (!ground) return true;
    // Jump crisp right at the front lip (PlayerController has 0.11s Coyote Time!) so we get maximum run-up & shortest air gap!
    const lookAhead = ground.shape === 'sphere' ? 0.34 : 0.24;
    const px = pos.x + Math.sin(moveYaw) * lookAhead - ground.position.x;
    const pz = pos.z + Math.cos(moveYaw) * lookAhead - ground.position.z;

    if (ground.shape === 'cylinder') {
      const isHorizCyl = Math.abs(ground.quaternion.x) > 0.35 || Math.abs(ground.quaternion.z) > 0.35;
      if (!isHorizCyl) {
        const r = (ground.radius ?? 2) - 0.10;
        return px * px + pz * pz > r * r;
      }
      // Horizontal pipe: its axis is rotated by Y-yaw so footprint is [halfHeight x radius]
      const q = ground.quaternion;
      const yaw = Math.atan2(2 * (q.w * q.y + q.x * q.z), 1 - 2 * (q.y * q.y + q.z * q.z));
      const cosA = Math.cos(yaw);
      const sinA = Math.sin(yaw);
      const lx = px * cosA - pz * sinA;
      const lz = px * sinA + pz * cosA;
      const hx = (ground.halfHeight ?? 1.6) - 0.12;
      const hz = (ground.radius ?? 0.64) + 0.18;
      return Math.abs(lx) > hx || Math.abs(lz) > hz;
    }
    if (ground.shape === 'sphere') {
      const r = (ground.radius ?? 1.25) * 0.68;
      return px * px + pz * pz > r * r;
    }
    const q = ground.quaternion;
    const qy = q.y;
    const qw = q.w;
    const cosA = qw * qw - qy * qy;
    const sinA = 2 * qw * qy;
    const lx = px * cosA - pz * sinA;
    const lz = px * sinA + pz * cosA;
    const hx = (ground.halfExtents?.x ?? 1.4) - 0.10;
    const hz = (ground.halfExtents?.z ?? 1.4) - 0.10;
    return Math.abs(lx) > hx || Math.abs(lz) > hz;
  }

  /**
   * 100% exact 3D-quaternion geometric hazard proximity check for BOTH stationary/sliding
   * horizontal laser cylinders (Floor 5, 10) AND spinning box sweeper beams (Floor 9, 10)!
   */
  private checkHazardVault(runner: Runner, moveYaw: number, marginBonus: number): boolean {
    const p = runner.player;
    const hazards = this.hazardsByFloor.get(p.currentFloor);
    if (!hazards || hazards.length === 0) return false;
    const fx = Math.sin(moveYaw);
    const fz = Math.cos(moveYaw);
    const pad = 0.62 + marginBonus * 0.25;

    for (const h of hazards) {
      if (!h.active) continue;
      if (Math.abs(h.position.y - (p.position.y + 0.62)) > 1.35) continue;
      const cdx = p.position.x - h.position.x;
      const cdz = p.position.z - h.position.z;
      if (cdx * cdx + cdz * cdz > 20) continue;

      // Check 2 probe points along bot's forward path (0.35m and 0.95m ahead) in hazard's exact local 3D frame!
      for (const distAhead of [0.35, 0.95]) {
        const wx = p.position.x + fx * distAhead;
        const wy = p.position.y + 0.62;
        const wz = p.position.z + fz * distAhead;
        this.scratchLocal.set(wx - h.position.x, wy - h.position.y, wz - h.position.z);
        // Apply exact conjugate of unit quaternion (zero allocation!)
        const q = h.quaternion;
        const ix = -q.x, iy = -q.y, iz = -q.z, iw = q.w;
        const vx = this.scratchLocal.x, vy = this.scratchLocal.y, vz = this.scratchLocal.z;
        const tx = 2 * (iy * vz - iz * vy);
        const ty = 2 * (iz * vx - ix * vz);
        const tz = 2 * (ix * vy - iy * vx);
        const lx = vx + iw * tx + (iy * tz - iz * ty);
        const ly = vy + iw * ty + (iz * tx - ix * tz);
        const lz = vz + iw * tz + (ix * ty - iy * tx);

        if (h.shape === 'cylinder') {
          const halfLen = (h.halfHeight ?? 1.7) + 0.35;
          const rHit = (h.radius ?? 0.14) + pad;
          if (Math.abs(ly) <= halfLen && lx * lx + lz * lz <= rHit * rHit) {
            return true;
          }
        } else {
          const hx = (h.halfExtents?.x ?? 2.2) + 0.35;
          const hy = (h.halfExtents?.y ?? 0.2) + 0.85;
          const hz = (h.halfExtents?.z ?? 0.2) + pad;
          if (Math.abs(lx) <= hx && Math.abs(ly) <= hy && Math.abs(lz) <= hz) {
            return true;
          }
        }
      }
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
