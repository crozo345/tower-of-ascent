import type {
  PlatformAdapter,
  PlatformAudioHooks,
  PlatformUserProfile,
} from './PlatformAdapter';

interface CrazyGamesSDKv3 {
  init?: () => Promise<void>;
  game?: {
    loadingStart?: () => void;
    loadingStop?: () => void;
    gameplayStart?: () => void;
    gameplayStop?: () => void;
    happytime?: () => void;
    reportGameCompletedPercentage?: (percentage: number) => void;
    isInstantMultiplayer?: boolean;
    inviteParams?: Record<string, string> | null;
    inviteLink?: (params: Record<string, string>) => string;
    updateRoom?: (room: {
      roomId?: string;
      isJoinable: boolean;
      inviteParams?: Record<string, string>;
    }) => void;
    leftRoom?: () => void;
    addJoinRoomListener?: (listener: (params: Record<string, string>) => void) => void;
    removeJoinRoomListener?: (listener: (params: Record<string, string>) => void) => void;
    showInviteButton?: (params: Record<string, string>) => string | void;
    hideInviteButton?: () => void;
    getInviteParam?: (key: string) => string | null;
    settings?: {
      muteAudio?: boolean;
    };
    addSettingsChangeListener?: (
      listener: (settings: { muteAudio?: boolean }) => void
    ) => void;
  };
  user?: {
    getUser?: () => Promise<{ username?: string } | null>;
    addAuthListener?: (listener: (user: { username?: string } | null) => void) => void;
  };
  ad?: {
    requestAd?: (
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (err: unknown) => void;
      }
    ) => void;
  };
}

declare global {
  interface Window {
    CrazyGames?: {
      SDK?: CrazyGamesSDKv3;
    };
  }
}

/**
 * Dedicated CrazyGames HTML5 SDK v3 Adapter.
 * - Strictly isolated from Poki SDK.
 * - Never blocks game launch if SDK script is unavailable (e.g., localhost / dev mode).
 * - Respects CrazyGames gameplay lifecycle & audio mute callbacks during commercial breaks.
 */
export class CrazyGamesAdapter implements PlatformAdapter {
  public readonly target = 'crazygames' as const;
  public sdkReady = false;
  private hooks: PlatformAudioHooks = {};
  private gameplayActive = false;
  private pendingLoadingStart = false;
  private pendingLoadingStop = false;
  private pendingGameplayStart = false;
  private pendingInviteRoomId: string | null = null;

  private get sdk(): CrazyGamesSDKv3 | undefined {
    return typeof window !== 'undefined' ? window.CrazyGames?.SDK : undefined;
  }

  public async init(hooks?: PlatformAudioHooks): Promise<void> {
    this.hooks = hooks ?? {};
    const sdk = this.sdk;
    if (!sdk) {
      this.sdkReady = false;
      return;
    }

    try {
      if (typeof sdk.init === 'function') {
        await Promise.race([
          sdk.init(),
          new Promise<void>((resolve) => setTimeout(resolve, 12000)),
        ]);
      }
      this.sdkReady = true;

      // Flush any lifecycle events that were queued while SDK.init() was completing
      if (this.pendingLoadingStart) {
        this.pendingLoadingStart = false;
        try { sdk.game?.loadingStart?.(); } catch {}
      }
      if (this.pendingLoadingStop) {
        this.pendingLoadingStop = false;
        try { sdk.game?.loadingStop?.(); } catch {}
      }
      if (this.pendingGameplayStart && !this.gameplayActive) {
        this.pendingGameplayStart = false;
        this.gameplayActive = true;
        try { sdk.game?.gameplayStart?.(); } catch {}
      }
      if (this.pendingInviteRoomId) {
        const rid = this.pendingInviteRoomId;
        this.pendingInviteRoomId = null;
        try { sdk.game?.showInviteButton?.({ roomId: rid }); } catch {}
      }

      // Sync initial CrazyGames mute setting and subscribe to live mute toggles from CrazyGames toolbar!
      if (typeof sdk.game?.settings?.muteAudio === 'boolean') {
        this.hooks.onMuteRequested?.(sdk.game.settings.muteAudio);
      }
      if (typeof sdk.game?.addSettingsChangeListener === 'function') {
        sdk.game.addSettingsChangeListener((nextSettings) => {
          if (typeof nextSettings?.muteAudio === 'boolean') {
            this.hooks.onMuteRequested?.(nextSettings.muteAudio);
          }
        });
      }

      // Register modern CrazyGames SDK v3 Room Join Listener (friend list joins & invite notifications)
      if (typeof sdk.game?.addJoinRoomListener === 'function') {
        sdk.game.addJoinRoomListener((params) => {
          const code = (params?.roomId || params?.roomName || '').trim().toUpperCase();
          if (code) this.hooks.onJoinRoomRequested?.(code);
        });
      }

      // Register CrazyGames Auth Listener so username refreshes if user logs in mid-session
      if (typeof sdk.user?.addAuthListener === 'function') {
        sdk.user.addAuthListener((user) => {
          if (user?.username) this.hooks.onUserChanged?.(user.username);
        });
      }
    } catch {
      this.sdkReady = false;
    }
  }

  public loadingStart(): void {
    if (!this.sdkReady) {
      this.pendingLoadingStart = true;
      return;
    }
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // Non-fatal
    }
  }

  public loadingFinished(): void {
    if (!this.sdkReady) {
      this.pendingLoadingStop = true;
      return;
    }
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStart(): void {
    if (!this.sdkReady) {
      this.pendingGameplayStart = true;
      return;
    }
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStop(): void {
    this.pendingGameplayStart = false;
    if (!this.sdkReady || !this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // Non-fatal
    }
  }

  public happyTime(): void {
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // Non-fatal
    }
  }

  public reportGameCompletion(percentage: number): void {
    if (!this.sdkReady) return;
    const clamped = Math.max(0, Math.min(100, Math.round(percentage)));
    try {
      this.sdk?.game?.reportGameCompletedPercentage?.(clamped);
    } catch {
      // Non-fatal
    }
  }

  public async getUserProfile(): Promise<PlatformUserProfile> {
    if (!this.sdkReady) return { nickname: null };
    try {
      const user = await this.sdk?.user?.getUser?.();
      return { nickname: user?.username ?? null };
    } catch {
      return { nickname: null };
    }
  }

  public allowsExternalBackend(): boolean {
    return true;
  }

  public isInstantMultiplayer(): boolean {
    try {
      return this.sdk?.game?.isInstantMultiplayer === true;
    } catch {
      return false;
    }
  }

  public getInviteRoomId(): string | null {
    try {
      const params = this.sdk?.game?.inviteParams;
      const fromObj = params?.roomId || params?.roomName;
      if (fromObj && fromObj.trim()) return fromObj.trim().toUpperCase();
      const fromSdk =
        this.sdk?.game?.getInviteParam?.('roomId') ||
        this.sdk?.game?.getInviteParam?.('roomName');
      if (fromSdk && fromSdk.trim()) return fromSdk.trim().toUpperCase();
    } catch {
      // Fall back to standard URL query param
    }
    if (typeof window !== 'undefined') {
      const sp = new URLSearchParams(window.location.search);
      const fromUrl = sp.get('room') ?? sp.get('roomId') ?? sp.get('roomName');
      if (fromUrl && fromUrl.trim()) return fromUrl.trim().toUpperCase();
    }
    return null;
  }

  public createInviteLink(roomId: string, roomName?: string): string {
    const clean = roomId.trim().toUpperCase();
    try {
      const link = this.sdk?.game?.inviteLink?.({
        roomId: clean,
        ...(roomName ? { roomName } : {}),
      });
      if (typeof link === 'string' && link.length > 0) return link;
    } catch {
      // Fallback below
    }
    if (typeof window !== 'undefined') {
      const url = new URL(window.location.href);
      url.searchParams.set('room', clean);
      return url.toString();
    }
    return clean;
  }

  public updateMultiplayerRoom(
    room: { roomId: string; roomName?: string; isJoinable: boolean } | null
  ): void {
    if (!this.sdkReady) return;
    const game = this.sdk?.game;
    if (!game) return;
    try {
      if (!room) {
        if (typeof game.leftRoom === 'function') {
          game.leftRoom();
        } else if (typeof game.updateRoom === 'function') {
          game.updateRoom({ isJoinable: false });
        } else {
          this.hideInviteButton();
        }
        return;
      }
      const clean = room.roomId.trim().toUpperCase();
      if (typeof game.updateRoom === 'function') {
        game.updateRoom({
          roomId: clean,
          isJoinable: room.isJoinable,
          inviteParams: {
            roomId: clean,
            roomName: room.roomName || clean,
          },
        });
      } else if (room.isJoinable) {
        this.showInviteButton(clean);
      } else {
        this.hideInviteButton();
      }
    } catch {
      // Non-fatal
    }
  }

  public showInviteButton(roomId: string): void {
    const clean = roomId.trim().toUpperCase();
    if (!this.sdkReady) {
      this.pendingInviteRoomId = clean;
      return;
    }
    try {
      this.sdk?.game?.showInviteButton?.({ roomId: clean });
    } catch {
      // Non-fatal outside CrazyGames container
    }
  }

  public hideInviteButton(): void {
    this.pendingInviteRoomId = null;
    if (!this.sdkReady) return;
    try {
      this.sdk?.game?.hideInviteButton?.();
    } catch {
      // Non-fatal outside CrazyGames container
    }
  }

  public async requestCommercialBreak(): Promise<void> {
    const adApi = this.sdk?.ad;
    if (!this.sdkReady || !adApi || typeof adApi.requestAd !== 'function') return;

    return new Promise<void>((resolve) => {
      try {
        adApi.requestAd?.('midgame', {
          adStarted: () => {
            this.gameplayStop();
            this.hooks.onMuteRequested?.(true);
          },
          adFinished: () => {
            this.hooks.onMuteRequested?.(false);
            resolve();
          },
          adError: () => {
            this.hooks.onMuteRequested?.(false);
            resolve();
          },
        });
      } catch {
        this.hooks.onMuteRequested?.(false);
        resolve();
      }
    });
  }

  public supportsRewardedAds(): boolean {
    return this.sdkReady && typeof this.sdk?.ad?.requestAd === 'function';
  }

  public async requestRewardedAd(): Promise<boolean> {
    const adApi = this.sdk?.ad;
    if (!this.sdkReady || !adApi || typeof adApi.requestAd !== 'function') return false;

    return new Promise<boolean>((resolve) => {
      try {
        adApi.requestAd?.('rewarded', {
          adStarted: () => {
            this.gameplayStop();
            this.hooks.onMuteRequested?.(true);
          },
          adFinished: () => {
            this.hooks.onMuteRequested?.(false);
            resolve(true);
          },
          adError: () => {
            this.hooks.onMuteRequested?.(false);
            resolve(false);
          },
        });
      } catch {
        this.hooks.onMuteRequested?.(false);
        resolve(false);
      }
    });
  }
}
