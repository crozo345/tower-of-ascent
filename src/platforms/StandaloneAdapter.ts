import type {
  PlatformAdapter,
  PlatformAudioHooks,
  PlatformUserProfile,
} from './PlatformAdapter';

/**
 * Default Standalone / Development Mode Adapter.
 * Requires zero external platform accounts or SDK scripts.
 */
export class StandaloneAdapter implements PlatformAdapter {
  public readonly target = 'standalone' as const;
  public sdkReady = true;

  public async init(_hooks?: PlatformAudioHooks): Promise<void> {
    this.sdkReady = true;
  }

  public loadingStart(): void {}
  public loadingFinished(): void {}
  public gameplayStart(): void {}
  public gameplayStop(): void {}
  public happyTime(): void {}

  public async getUserProfile(): Promise<PlatformUserProfile> {
    return { nickname: null };
  }

  public allowsExternalBackend(): boolean {
    return true;
  }

  public async requestCommercialBreak(): Promise<void> {}
}
