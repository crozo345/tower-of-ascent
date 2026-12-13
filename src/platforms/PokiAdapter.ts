import type {
  PlatformAdapter,
  PlatformAudioHooks,
  PlatformUserProfile,
} from './PlatformAdapter';

interface PokiSDKGlobal {
  init?: () => Promise<void>;
  gameLoadingFinished?: () => void;
  gameplayStart?: () => void;
  gameplayStop?: () => void;
  commercialBreak?: (onStart?: () => void) => Promise<void>;
  rewardedBreak?: (onStart?: () => void) => Promise<boolean>;
  shareableURL?: (params: Record<string, string>) => Promise<string>;
  getURLParam?: (key: string) => string | null;
}

declare global {
  interface Window {
    PokiSDK?: PokiSDKGlobal;
  }
}

/**
 * Dedicated Poki HTML5 SDK v2 Adapter.
 * - Strictly isolated from CrazyGames SDK.
 * - Sends Loading Finished, Gameplay Start, and Gameplay Stop events cleanly for Poki Inspector.
 * - Respects Poki's strict external-network restriction (blocks external API calls unless explicitly whitelisted).
 */
export class PokiAdapter implements PlatformAdapter {
  public readonly target = 'poki' as const;
  public sdkReady = false;
  private hooks: PlatformAudioHooks = {};
  private gameplayActive = false;
  private readonly allowApprovedBackend: boolean;

  constructor(allowApprovedBackend = false) {
    this.allowApprovedBackend = allowApprovedBackend;
  }

  private get sdk(): PokiSDKGlobal | undefined {
    return typeof window !== 'undefined' ? window.PokiSDK : undefined;
  }

  public async init(hooks?: PlatformAudioHooks): Promise<void> {
    this.hooks = hooks ?? {};
    const sdk = this.sdk;
    if (!sdk || typeof sdk.init !== 'function') {
      this.sdkReady = false;
      return;
    }

    try {
      await Promise.race([
        sdk.init(),
        new Promise<void>((resolve) => setTimeout(resolve, 1400)),
      ]);
      this.sdkReady = true;
    } catch {
      this.sdkReady = false;
    }
  }

  public loadingStart(): void {
    // Poki SDK v2 tracks loading automatically from init() until gameLoadingFinished()
  }

  public loadingFinished(): void {
    try {
      this.sdk?.gameLoadingFinished?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStart(): void {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try {
      this.sdk?.gameplayStart?.();
    } catch {
      // Non-fatal
    }
  }

  public gameplayStop(): void {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try {
      this.sdk?.gameplayStop?.();
    } catch {
      // Non-fatal
    }
  }

  public happyTime(): void {
    // Poki has no separate happytime event
  }

  public async getUserProfile(): Promise<PlatformUserProfile> {
    return { nickname: null };
  }

  public allowsExternalBackend(): boolean {
    return this.allowApprovedBackend;
  }

  public supportsRewardedAds(): boolean {
    return typeof this.sdk?.rewardedBreak === 'function';
  }

  public async requestRewardedAd(): Promise<boolean> {
    const sdk = this.sdk;
    if (!sdk || typeof sdk.rewardedBreak !== 'function') return false;

    this.gameplayStop();
    this.hooks.onMuteRequested?.(true);
    try {
      const granted = await sdk.rewardedBreak(() => {
        this.hooks.onMuteRequested?.(true);
      });
      return Boolean(granted);
    } catch {
      return false;
    } finally {
      this.hooks.onMuteRequested?.(false);
    }
  }

  public getInviteRoomId(): string | null {
    try {
      const fromSdk = this.sdk?.getURLParam?.('room')?.trim();
      if (fromSdk) return fromSdk.toUpperCase();
    } catch {
      // Ignore
    }
    if (typeof window === 'undefined') return null;
    try {
      const q = new URLSearchParams(window.location.search).get('room')?.trim();
      return q ? q.toUpperCase() : null;
    } catch {
      return null;
    }
  }

  public createInviteLink(roomCode: string): string {
    const clean = roomCode.trim().toUpperCase();
    if (typeof window !== 'undefined') {
      try {
        const u = new URL(window.location.href);
        u.searchParams.set('room', clean);
        return u.toString();
      } catch {
        // Fallback
      }
    }
    return `https://towerofascent.site/?room=${encodeURIComponent(clean)}`;
  }

  public async requestCommercialBreak(): Promise<void> {
    const sdk = this.sdk;
    if (!sdk || typeof sdk.commercialBreak !== 'function') return;

    this.gameplayStop();
    this.hooks.onMuteRequested?.(true);
    try {
      await sdk.commercialBreak();
    } catch {
      // Non-fatal (e.g., adblock)
    } finally {
      this.hooks.onMuteRequested?.(false);
    }
  }
}
