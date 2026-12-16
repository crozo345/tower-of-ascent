export const shopItems = ['hook', 'slap', 'carpet'] as const;
export const items = ['hook', 'slap', 'carpet', 'taser'] as const;
export type ShopItem = typeof shopItems[number];
export type Item = typeof items[number];
export const prices: Record<ShopItem, number> = { hook: 50, slap: 75, carpet: 200 };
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

export interface Avatar {
  id: string;
  name: string;
  skin: 'boy' | 'girl';
  skinId?: string;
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
  shocked?: number; // Remaining seconds frozen by Electric Taser (0..2.5)
  ragdoll?: number; // Remaining seconds ragdolled by Slap Tool contact (0..2.0)
  zapTarget?: XYZ | null; // Live crackling taser lightning bolt endpoint
}

export interface Account {
  coins: number;
  owned: Item[];
  picked: string[];
  name?: string;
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
