import type { CharacterOutfit } from '../game/outfit';

export const slapItems = [
  'slap',
  'slap_electric',
  'slap_fire',
  'slap_heavy',
  'slap_rainbow',
] as const;
export type SlapItem = typeof slapItems[number];
export const carpetItems = ['carpet', 'carpet_rainbow'] as const;
export type CarpetItem = typeof carpetItems[number];
export const shopItems = ['hook', 'slap', 'carpet'] as const;
export const buyableItems = [
  'hook',
  'slap',
  'slap_electric',
  'slap_fire',
  'slap_heavy',
  'slap_rainbow',
  'carpet_rainbow',
] as const;
export const items = [
  'hook',
  'slap',
  'slap_electric',
  'slap_fire',
  'slap_heavy',
  'slap_rainbow',
  'carpet',
  'carpet_rainbow',
  'taser',
] as const;
export type ShopItem = typeof shopItems[number];
export type BuyableItem = typeof buyableItems[number];
export type Item = typeof items[number];

export function isSlapItem(item: Item | null | undefined): item is SlapItem {
  return Boolean(item && (slapItems as readonly string[]).includes(item));
}

export function isCarpetItem(item: Item | null | undefined): item is CarpetItem {
  return Boolean(item && (carpetItems as readonly string[]).includes(item));
}

export interface CarpetSpec {
  id: CarpetItem;
  speedMultiplier: number;
  verticalSpeed: number;
  hasRainbowTrail: boolean;
  unlockMethod: 'tower_completion' | 'shop';
  price?: number;
  accentHex: string;
}

export const CARPET_SPECS: Record<CarpetItem, CarpetSpec> = {
  carpet: {
    id: 'carpet',
    speedMultiplier: 1.0,
    verticalSpeed: 9.0,
    hasRainbowTrail: false,
    unlockMethod: 'tower_completion',
    accentHex: '#facc15',
  },
  carpet_rainbow: {
    id: 'carpet_rainbow',
    speedMultiplier: 1.24,
    verticalSpeed: 11.2,
    hasRainbowTrail: true,
    unlockMethod: 'shop',
    price: 250,
    accentHex: '#c084fc',
  },
};

export interface SlapToolSpec {
  id: SlapItem;
  style: 'classic' | 'thunder' | 'fire' | 'ice' | 'rainbow';
  price: number;
  knockback: number;
  upwardLift: number;
  ragdollSec: number;
  shockSec: number;
  cooldownSec: number;
  reach: number;
  colorHex: string;
  secondaryHex: string;
}

export const SLAP_SPECS: Record<SlapItem, SlapToolSpec> = {
  slap: {
    id: 'slap',
    style: 'classic',
    price: 75,
    knockback: 13.5,
    upwardLift: 7.6,
    ragdollSec: 2.0,
    shockSec: 0,
    cooldownSec: 4.0,
    reach: 1.38,
    colorHex: '#ff6e4a',
    secondaryHex: '#ffbd3a',
  },
  slap_electric: {
    id: 'slap_electric',
    style: 'thunder',
    price: 110,
    knockback: 11.2,
    upwardLift: 6.4,
    ragdollSec: 1.4,
    shockSec: 1.5,
    cooldownSec: 5.0,
    reach: 1.48,
    colorHex: '#38bdf8',
    secondaryHex: '#fef08a',
  },
  slap_fire: {
    id: 'slap_fire',
    style: 'fire',
    price: 125,
    knockback: 14.8,
    upwardLift: 9.6,
    ragdollSec: 2.2,
    shockSec: 0,
    cooldownSec: 4.6,
    reach: 1.42,
    colorHex: '#fb923c',
    secondaryHex: '#ef4444',
  },
  slap_heavy: {
    id: 'slap_heavy',
    style: 'classic',
    price: 140,
    knockback: 19.2,
    upwardLift: 8.2,
    ragdollSec: 2.6,
    shockSec: 0,
    cooldownSec: 5.8,
    reach: 1.52,
    colorHex: '#f59e0b',
    secondaryHex: '#475569',
  },
  slap_rainbow: {
    id: 'slap_rainbow',
    style: 'rainbow',
    price: 160,
    knockback: 15.0,
    upwardLift: 10.6,
    ragdollSec: 2.2,
    shockSec: 0,
    cooldownSec: 4.5,
    reach: 1.46,
    colorHex: '#e879f9',
    secondaryHex: '#34d399',
  },
};

export const prices: Record<BuyableItem, number> = {
  hook: 50,
  slap: 75,
  slap_electric: 110,
  slap_fire: 125,
  slap_heavy: 140,
  slap_rainbow: 160,
  carpet_rainbow: 250,
};
export const stallZ: Record<ShopItem, number> = { hook: -3, slap: 0, carpet: 3 };
export type XYZ = [number, number, number];

// Multi-Room & Lobby System limits (protects server CPU/RAM & matches CrazyGames Online with Friends)
export const MIN_ROOM_PLAYERS = 2;
export const DEFAULT_ROOM_MAX_PLAYERS = 12;
export const MAX_ROOM_PLAYERS = 15;

export type RoomVisibility = 'public' | 'open' | 'locked' | 'private';

export interface RoomSummary {
  code: string;
  name: string;
  visibility: RoomVisibility;
  players: number;
  maxPlayers: number;
  hasPassword: boolean;
  hostName?: string;
}

export interface RoomState extends RoomSummary {
  isHost: boolean;
}

export interface JoinRequest {
  mode: 'public' | 'join' | 'create';
  roomCode?: string;
  password?: string;
  roomName?: string;
  visibility?: Exclude<RoomVisibility, 'public'>;
  maxPlayers?: number;
}

export type JoinErrorCode =
  | 'duplicate'
  | 'offline'
  | 'room_full'
  | 'room_not_found'
  | 'wrong_password'
  | 'server_full';

export const WS_CLOSE_CODES = {
  DUPLICATE: 4009,
  ROOM_FULL: 4010,
  ROOM_NOT_FOUND: 4011,
  WRONG_PASSWORD: 4012,
  SERVER_FULL: 4013,
} as const;

export function nearStall([x, y, z]: XYZ): ShopItem | undefined {
  return shopItems.find(
    (i) => y < 2 && Math.hypot(x - 13, z - stallZ[i]) < 2.45 && Math.abs(z - stallZ[i]) <= 1.5
  );
}

// Enlarged exterior Glass Slap Zone Room (36m x 36m x 11m outside tower on -X)
export const courtX = -62;
export const courtHalf = 18;
export function arena([x, y, z]: XYZ): boolean {
  return Math.abs(x - courtX) <= courtHalf && Math.abs(z) <= courtHalf && y < 12;
}
export function atGate([x, y, z]: XYZ): boolean {
  return y < 2 && Math.hypot(x + 12, z) < 2.55;
}

// Exterior "FREE ELECTRIC" Air Parkour Opening between Floor 2 & Floor 3 (Y = 64, North -Z wall!)
export const ELECTRIC_DOOR_Y = 64.0;
export const ELECTRIC_PRIZE_POS: XYZ = [0, 67.15, -58.8];
export const ELECTRIC_RETURN_POS: XYZ = [0, 67.15, -61.2];

/**
 * Returns true when the player is passing through the Floor 2-3 North Wall doorway
 * OR out on the exterior "FREE ELECTRIC" sky parkour course!
 */
export function inElectricSkyZone(x: number, y: number, z: number): boolean {
  // Doorway cutout through the -Z wall at Y = 64..72
  if (z <= -16.2 && Math.abs(x) <= 2.95 && y >= 62.5 && y <= 72.5) return true;
  // Anywhere outside the north side of the tower on the aerial sky parkour!
  if (z <= -19.8 && y >= 50 && y <= 84) return true;
  return false;
}

export function atElectricPrize([x, y, z]: XYZ): boolean {
  return (
    Math.hypot(x - ELECTRIC_PRIZE_POS[0], z - ELECTRIC_PRIZE_POS[2]) < 2.1 &&
    Math.abs(y - ELECTRIC_PRIZE_POS[1]) < 2.2
  );
}

export function atElectricReturn([x, y, z]: XYZ): boolean {
  return (
    Math.hypot(x - ELECTRIC_RETURN_POS[0], z - ELECTRIC_RETURN_POS[2]) < 1.65 &&
    Math.abs(y - ELECTRIC_RETURN_POS[1]) < 2.2
  );
}

// =========================================================================
// Exterior "FREE FIRE SLAP" Volcanic Sky Parkour (Lobby NW Gate -> +X Sky Arena)
// =========================================================================
export const FIRE_LOBBY_GATE_POS: XYZ = [-8.2, 0, -7.8];
export const FIRE_ARENA_X = 62;
export const FIRE_START_POS: XYZ = [FIRE_ARENA_X, 0.55, 24.0];
export const FIRE_PRIZE_POS: XYZ = [FIRE_ARENA_X, 4.4, -28.6];
export const FIRE_RETURN_POS: XYZ = [FIRE_ARENA_X, 4.4, -32.2];

export function inFireSlapZone(x: number, y: number, z: number): boolean {
  return x >= FIRE_ARENA_X - 24 && x <= FIRE_ARENA_X + 24 && z >= -42 && z <= 36 && y >= -12 && y <= 28;
}

export function atFireGate([x, y, z]: XYZ): boolean {
  return y < 2.2 && Math.hypot(x - FIRE_LOBBY_GATE_POS[0], z - FIRE_LOBBY_GATE_POS[2]) < 2.0;
}

export function atFirePrize([x, y, z]: XYZ): boolean {
  return (
    Math.hypot(x - FIRE_PRIZE_POS[0], z - FIRE_PRIZE_POS[2]) < 2.2 &&
    Math.abs(y - FIRE_PRIZE_POS[1]) < 2.3
  );
}

export function atFireReturn([x, y, z]: XYZ): boolean {
  return (
    Math.hypot(x - FIRE_RETURN_POS[0], z - FIRE_RETURN_POS[2]) < 1.75 &&
    Math.abs(y - FIRE_RETURN_POS[1]) < 2.3
  );
}

// =========================================================================
// Organized Scenic Sky Windows (for Flying Carpets to exit & soar outside!)
// panelIndex k in 0..11 corresponds to centerTheta = (k / 12) * 2*PI where (x,z) = (sin(theta), cos(theta)) * R
// =========================================================================
export interface TowerSkyWindow {
  floorIndex: number; // 1..10 (and 11 = Victory Hall)
  panelIndex: number; // 0..11
  baseY: number;
  sillY: number;
  topY: number;
}

export const TOWER_SKY_WINDOWS: readonly TowerSkyWindow[] = [
  { floorIndex: 1, panelIndex: 2, baseY: 0, sillY: 11.5, topY: 27.5 },
  { floorIndex: 2, panelIndex: 10, baseY: 32, sillY: 38.0, topY: 56.0 },
  { floorIndex: 4, panelIndex: 3, baseY: 96, sillY: 102.0, topY: 120.0 },
  { floorIndex: 6, panelIndex: 9, baseY: 160, sillY: 166.0, topY: 184.0 },
  { floorIndex: 8, panelIndex: 1, baseY: 224, sillY: 230.0, topY: 248.0 },
  { floorIndex: 10, panelIndex: 7, baseY: 288, sillY: 294.0, topY: 312.0 },
];

export const SUMMIT_ROOF_Y = 352.0;

/**
 * Returns true if (x, y, z) is passing through one of the organized Scenic Sky Windows
 * OR out in the open exterior sky around/above the tower!
 */
export function inTowerSkyWindow(x: number, y: number, z: number): boolean {
  const r = Math.hypot(x, z);
  if (r < 14.5) return false;
  if (r > 20.6) return true; // Already outside the tower shaft wall
  if (y >= 321.5 && y <= 346.0 && Math.abs(z) <= 5.2 && Math.abs(x) >= 15.0) {
    // Open panoramic East (+X) & West (-X) Sky Balconies in the Summit Lounge!
    return true;
  }
  const theta = Math.atan2(x, z);
  for (let i = 0; i < TOWER_SKY_WINDOWS.length; i++) {
    const w = TOWER_SKY_WINDOWS[i];
    if (y < w.sillY - 0.6 || y > w.topY + 0.6) continue;
    const center = (w.panelIndex / 12) * Math.PI * 2;
    let diff = theta - center;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) <= Math.PI / 12 + 0.04) return true;
  }
  return false;
}

export interface Avatar {
  id: string;
  name: string;
  skin: 'boy' | 'girl';
  skinId?: string;
  outfit?: CharacterOutfit;
  showHalo?: boolean;
  p: XYZ;
  v: XYZ;
  yaw: number;
  ground: boolean;
  climbing: boolean;
  equipped: Item | null;
  anchor: XYZ | null;
  flying: boolean;
  swing: number;
  hit: number;
  safe: boolean;
  shocked?: number; // Remaining seconds frozen by Electric Taser / Electric Slap (0..2.5)
  ragdoll?: number; // Remaining seconds ragdolled by Slap Tool contact (0..2.6)
  zapTarget?: XYZ | null; // Live crackling taser lightning bolt endpoint
  slapFx?: { item: SlapItem; pos: XYZ; seq: number } | null; // Live synced slap impact burst for all observers!
  title?: string; // Earned progression title displayed subtly in-game
}

export interface Account {
  coins: number;
  owned: Item[];
  picked: string[];
  name?: string;
  username?: string;
  outfit?: CharacterOutfit;
}

export interface Frame {
  type: 'frame';
  id: string;
  players: Avatar[];
  room?: RoomState;
  time: number;
  falls: number;
  floor: number;
  cp: number;
  cooldown: number;
  energy: number;
  near?: ShopItem;
  ready: boolean;
}
