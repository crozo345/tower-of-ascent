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
  commercialBreak?: () => Promise<void>;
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
    return false;
  }

  public async requestRewardedAd(): Promise<boolean> {
    return false;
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
