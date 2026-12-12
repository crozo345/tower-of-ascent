export type PlatformTarget = 'standalone' | 'crazygames' | 'poki';

export interface PlatformUserProfile {
  nickname: string | null;
}

export interface PlatformAudioHooks {
  onMuteRequested?: (muted: boolean) => void;
  onJoinRoomRequested?: (roomCode: string) => void;
  onUserChanged?: (nickname: string) => void;
}

/**
 * Unified Platform Adapter contract.
 * Keeps game logic 100% decoupled from portal-specific SDKs while ensuring
 * CrazyGames and Poki integrations stay strictly separated and fail-safe.
 */
export interface PlatformAdapter {
  readonly target: PlatformTarget;
  readonly sdkReady: boolean;

  init(hooks?: PlatformAudioHooks): Promise<void>;
  loadingStart(): void;
  loadingFinished(): void;
  gameplayStart(): void;
  gameplayStop(): void;
  happyTime(): void;
  reportGameCompletion?(percentage: number): void;
  getUserProfile(): Promise<PlatformUserProfile>;
  allowsExternalBackend(): boolean;
  requestCommercialBreak(): Promise<void>;
  supportsRewardedAds?(): boolean;
  requestRewardedAd?(): Promise<boolean>;

  // Multiplayer & Invite Link helpers (CrazyGames SDK v3 Online-with-Friends + Web URL fallback)
  isInstantMultiplayer?(): boolean;
  getInviteRoomId?(): string | null;
  createInviteLink?(roomId: string, roomName?: string): string;
  updateMultiplayerRoom?(room: { roomId: string; roomName?: string; isJoinable: boolean } | null): void;
  showInviteButton?(roomId: string): void;
  hideInviteButton?(): void;
}
