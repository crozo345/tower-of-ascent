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

  public isInstantMultiplayer(): boolean {
    return false;
  }

  public getInviteRoomId(): string | null {
    if (typeof window === 'undefined') return null;
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room') ?? params.get('roomId');
    return code && code.trim() ? code.trim().toUpperCase() : null;
  }

  public createInviteLink(roomId: string): string {
    const clean = roomId.trim().toUpperCase();
    if (typeof window === 'undefined') return clean;
    const url = new URL(window.location.href);
    url.searchParams.set('room', clean);
    return url.toString();
  }

  public showInviteButton(_roomId: string): void {}
  public hideInviteButton(): void {}

  public async requestCommercialBreak(): Promise<void> {}
  public supportsRewardedAds(): boolean {
    return false;
  }
  public async requestRewardedAd(): Promise<boolean> {
    return false;
  }
}
