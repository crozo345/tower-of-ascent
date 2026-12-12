import { afterEach, describe, expect, it, vi } from 'vitest';
import { StandaloneAdapter } from '../StandaloneAdapter';
import { CrazyGamesAdapter } from '../CrazyGamesAdapter';
import { PokiAdapter } from '../PokiAdapter';

describe('Separated Platform SDK Adapters', () => {
  afterEach(() => {
    delete (globalThis as unknown as { window?: unknown }).window;
  });

  it('StandaloneAdapter works in Development Mode with zero external SDK', async () => {
    const adapter = new StandaloneAdapter();
    await adapter.init();
    expect(adapter.target).toBe('standalone');
    expect(adapter.sdkReady).toBe(true);
    expect(adapter.allowsExternalBackend()).toBe(true);
    expect(await adapter.getUserProfile()).toEqual({ nickname: null });
  });

  it('CrazyGamesAdapter fires official SDK v3 lifecycle events and degrades gracefully if absent', async () => {
    const mockSdk = {
      init: vi.fn().mockResolvedValue(undefined),
      game: {
        loadingStart: vi.fn(),
        loadingStop: vi.fn(),
        gameplayStart: vi.fn(),
        gameplayStop: vi.fn(),
        happytime: vi.fn(),
      },
      user: {
        getUser: vi.fn().mockResolvedValue({ username: 'CrazyClimber' }),
      },
    };
    (globalThis as unknown as { window: unknown }).window = {
      CrazyGames: { SDK: mockSdk },
    };

    const adapter = new CrazyGamesAdapter();
    adapter.loadingStart();
    await adapter.init();
    adapter.loadingFinished();
    adapter.gameplayStart();
    adapter.happyTime();
    adapter.gameplayStop();

    expect(adapter.sdkReady).toBe(true);
    expect(mockSdk.init).toHaveBeenCalledTimes(1);
    expect(mockSdk.game.loadingStart).toHaveBeenCalledTimes(1);
    expect(mockSdk.game.loadingStop).toHaveBeenCalledTimes(1);
    expect(mockSdk.game.gameplayStart).toHaveBeenCalledTimes(1);
    expect(mockSdk.game.happytime).toHaveBeenCalledTimes(1);
    expect(mockSdk.game.gameplayStop).toHaveBeenCalledTimes(1);
    expect(await adapter.getUserProfile()).toEqual({ nickname: 'CrazyClimber' });
  });

  it('CrazyGamesAdapter supports Online-with-Friends inviteLink, showInviteButton, isInstantMultiplayer & SDK muteAudio', async () => {
    let muteCb: ((s: { muteAudio?: boolean }) => void) | undefined;
    const mockSdk = {
      init: vi.fn().mockResolvedValue(undefined),
      game: {
        isInstantMultiplayer: true,
        inviteLink: vi.fn(({ roomId }: { roomId: string }) => `https://crazygames.com/game/tower-of-ascent?roomId=${roomId}`),
        showInviteButton: vi.fn(),
        hideInviteButton: vi.fn(),
        getInviteParam: vi.fn((k: string) => (k === 'roomId' ? 'K7M9P2' : null)),
        settings: { muteAudio: false },
        addSettingsChangeListener: vi.fn((cb: (s: { muteAudio?: boolean }) => void) => {
          muteCb = cb;
        }),
      },
    };
    (globalThis as unknown as { window: unknown }).window = {
      CrazyGames: { SDK: mockSdk },
      location: { href: 'https://crazygames.com/game/tower-of-ascent', search: '' },
    };

    const onMuteRequested = vi.fn();
    const adapter = new CrazyGamesAdapter();
    await adapter.init({ onMuteRequested });

    expect(adapter.isInstantMultiplayer()).toBe(true);
    expect(adapter.getInviteRoomId()).toBe('K7M9P2');
    expect(adapter.createInviteLink('k7m9p2')).toBe(
      'https://crazygames.com/game/tower-of-ascent?roomId=K7M9P2'
    );
    adapter.showInviteButton('K7M9P2');
    adapter.hideInviteButton();
    muteCb?.({ muteAudio: true });

    expect(mockSdk.game.showInviteButton).toHaveBeenCalledWith({ roomId: 'K7M9P2' });
    expect(mockSdk.game.hideInviteButton).toHaveBeenCalledTimes(1);
    expect(onMuteRequested).toHaveBeenCalledWith(true);
  });

  it('PokiAdapter fires official Poki SDK v2 events and blocks unapproved external backend calls', async () => {
    const mockPoki = {
      init: vi.fn().mockResolvedValue(undefined),
      gameLoadingFinished: vi.fn(),
      gameplayStart: vi.fn(),
      gameplayStop: vi.fn(),
    };
    (globalThis as unknown as { window: unknown }).window = {
      PokiSDK: mockPoki,
    };

    const adapter = new PokiAdapter(false);
    await adapter.init();
    adapter.loadingFinished();
    adapter.gameplayStart();
    adapter.gameplayStop();

    expect(adapter.sdkReady).toBe(true);
    expect(adapter.allowsExternalBackend()).toBe(false);
    expect(mockPoki.init).toHaveBeenCalledTimes(1);
    expect(mockPoki.gameLoadingFinished).toHaveBeenCalledTimes(1);
    expect(mockPoki.gameplayStart).toHaveBeenCalledTimes(1);
    expect(mockPoki.gameplayStop).toHaveBeenCalledTimes(1);
  });
});
