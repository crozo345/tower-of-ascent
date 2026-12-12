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
  };
  user?: {
    getUser?: () => Promise<{ username?: string } | null>;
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
          new Promise<void>((resolve) => setTimeout(resolve, 1400)),
        ]);
      }
      this.sdkReady = true;
    } catch {
      this.sdkReady = false;
    }
  }

  public loadingStart(): void {
    try {
      this.sdk?.game?.loadingStart?.();
    } catch {
      // Non-fatal
    }
  }

  public loadingFinished(): void {
    try {
      this.sdk?.game?.loadingStop?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.game?.gameplayStart?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.game?.gameplayStop?.();
    } catch {
      // Non-fatal
    }
  }

  public happyTime(): void {
    try {
      this.sdk?.game?.happytime?.();
    } catch {
      // Non-fatal
    }
  }

  public async getUserProfile(): Promise<PlatformUserProfile> {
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

  public async requestCommercialBreak(): Promise<void> {
    const adApi = this.sdk?.ad;
    if (!adApi || typeof adApi.requestAd !== 'function') return;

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
}
