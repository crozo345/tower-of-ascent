import type * as THREE from 'three';
import type { CharacterOutfit } from '../game/outfit';

export type GamePhase = 'menu' | 'transitioning' | 'playing' | 'paused' | 'victory';

export type GameMode = 'checkpoint' | 'classic';

export type GraphicsQuality = 'ultra-low' | 'low' | 'medium' | 'high';

export type TouchMode = 'auto' | 'on' | 'off';

export type Language = 'ar' | 'en';

export type CharacterId = 'boy' | 'girl';

export type CharacterSkinId = 'cyan' | 'crimson' | 'gold' | 'violet' | 'emerald';

export interface CharacterProfile {
  id: CharacterId;
  nameAr: string;
  nameEn: string;
  roleAr: string;
  roleEn: string;
  accentColor: string;
}

export interface CharacterSkin {
  id: CharacterSkinId;
  nameAr: string;
  nameEn: string;
  primary: string;
  secondary: string;
  accent: string;
  visor: string;
  halo: boolean;
}

export type AudioQuality = 'low' | 'medium' | 'high';

export type MusicState =
  | 'menu'
  | 'lobby'
  | 'gameplay'
  | 'finalFloor'
  | 'victory'
  | 'slapZone'
  | 'shop';

export type SlapStyle = 'classic' | 'thunder' | 'ice' | 'toxic' | 'fire' | 'rainbow';

export interface GameSettings {
  quality: GraphicsQuality;
  autoOptimize: boolean;
  masterVolume: number;
  muteAll: boolean;
  sfxEnabled: boolean;
  sfxVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  ambientVolume: number;
  audioQuality: AudioQuality;
  cameraSensitivity: number;
  invertY: boolean;
  gameMode: GameMode;
  characterId: CharacterId;
  skinId: CharacterSkinId;
  outfit?: CharacterOutfit;
  showHalo: boolean;
  touchMode: TouchMode;
  language: Language;
}

export interface FloorMeta {
  index: number; // 1..10
  nameAr: string;
  nameEn: string;
  subtitleAr: string;
  subtitleEn: string;
  wallColor: string;
  accentColor: string;
  platformColor: string;
  difficulty: number; // 1..10
  baseY: number;
}

export interface RunStats {
  elapsedMs: number;
  falls: number;
  coinsCollected: number;
  totalCoinsInTower: number;
  walletCoins: number;
  currentFloor: number;
  highestFloor: number;
  checkpointFloor: number;
  altitudeProgress: number; // 0..1
  mode: GameMode;
  isNewBest: boolean;
  globalRank?: number | null;
  usedDevFly?: boolean;
}

export interface WalletState {
  totalCoins: number;
  updatedAtIso: string;
}

export interface LifetimeStats {
  runsStarted: number;
  runsCompleted: number;
  totalFalls: number;
  highestFloorReached: number;
  bestTimeMs: number | null;
}

export type LeaderboardPeriod = 'weekly' | 'alltime';

export interface LeaderboardEntry {
  id: string;
  playerId?: string;
  nickname: string;
  timeMs: number;
  falls: number;
  coins?: number;
  mode: GameMode;
  dateIso: string;
  skinId: CharacterSkinId;
  characterId?: CharacterId;
  showHalo?: boolean;
  outfit?: CharacterOutfit;
}

export type LeaderboardSourceStatus = 'online' | 'offline' | 'loading';

export interface ToastNotice {
  id: number;
  text: string;
  tone: 'info' | 'warning' | 'success' | 'danger';
}

export type ColliderShape = 'box' | 'sphere' | 'cylinder';
export type ColliderKind =
  | 'solid'
  | 'hazard'
  | 'checkpoint'
  | 'victory'
  | 'ladder'
  | 'bounce'
  | 'collectible';

export type ZoneEffect = 'electric' | 'fire' | 'energy';

export interface Collider {
  id: string;
  floorIndex: number; // 0 = lobby, 1..10 = floors, 11 = victory
  shape: ColliderShape;
  kind: ColliderKind;
  zoneEffect?: ZoneEffect;
  position: THREE.Vector3;
  prevPosition: THREE.Vector3;
  quaternion: THREE.Quaternion;
  prevQuaternion: THREE.Quaternion;
  halfExtents?: THREE.Vector3;
  radius?: number;
  halfHeight?: number;
  active: boolean;
  isMoving: boolean;
  checkpointId?: number;
  spawnPoint?: THREE.Vector3;
  spawnYaw?: number;
  climbFacingYaw?: number;
  ladderTopY?: number;
  bounceVelocity?: number;
  collected?: boolean;
  mesh?: THREE.Object3D;
}

export interface MoveMotion {
  type: 'linear';
  axis: [number, number, number];
  amplitude: number;
  speed: number;
  phase?: number;
}

export interface RotateMotion {
  type: 'rotate';
  pivot: [number, number, number];
  axis: 'y' | 'x' | 'z';
  speed: number;
  initialAngle?: number;
}

export interface BlinkMotion {
  type: 'blink';
  onDuration: number;
  offDuration: number;
  warnDuration: number;
  phase?: number;
}

export type ObstacleMotion = MoveMotion | RotateMotion | BlinkMotion;

export interface ObstacleSpec {
  id: string;
  shape: ColliderShape;
  kind?: ColliderKind;
  position: [number, number, number];
  rotation?: [number, number, number];
  size?: [number, number, number];
  radius?: number;
  height?: number;
  color?: string;
  emissive?: string;
  emissiveIntensity?: number;
  inlay?: boolean;
  motion?: ObstacleMotion;
  checkpointId?: number;
  spawnPoint?: [number, number, number];
  spawnYaw?: number;
  climbFacingYaw?: number;
  bounceVelocity?: number;
  zoneEffect?: ZoneEffect;
}

export interface InputState {
  moveX: number;
  moveZ: number;
  jumpPressed: boolean;
  jumpJustPressed: boolean;
  sprint: boolean;
  camDeltaX: number;
  camDeltaY: number;
  camZoomDelta: number;
  resetCameraJustPressed: boolean;
  respawnJustPressed: boolean;
  flyDownPressed?: boolean;
}

export interface HudSnapshot {
  phase: GamePhase;
  elapsedMs: number;
  falls: number;
  coinsCollected: number;
  totalCoinsInTower: number;
  walletCoins: number;
  currentFloor: number;
  highestFloor: number;
  checkpointFloor: number;
  altitudeProgress: number;
  fps: number;
  isSprinting: boolean;
  isGrounded: boolean;
  isClimbing: boolean;
  isFirstPerson: boolean;
  shiftLock?: boolean;
  pointerLocked: boolean;
  webglLost: boolean;
  devFlyActive?: boolean;
}
