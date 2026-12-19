import React, { useCallback, useEffect, useRef, useState } from 'react';
import { GameEngine } from './game/GameEngine';
import type {
  GameMode,
  GamePhase,
  GameSettings,
  HudSnapshot,
  LeaderboardEntry,
  LeaderboardSourceStatus,
  LifetimeStats,
  RunStats,
  ToastNotice,
} from './types/game';
import {
  loadAuthSession,
  loadLeaderboard,
  loadLifetimeStats,
  loadOnboardingState,
  loadPlayerId,
  loadPlayerNickname,
  loadSettings,
  loadWallet,
  markGoldenCarpetUnlockedLocally,
  saveOnboardingState,
  saveOutfit,
  savePlayerNickname,
  saveSettings,
  updateLifetimeStats,
  type AuthSession,
  type OnboardingState,
  type OnboardingTipId,
} from './storage/persistence';
import { getDefaultOutfit, type CharacterOutfit } from './game/outfit';
import './styles/customize.css';
import { t } from './i18n/translations';
import { createPlatformAdapter, type PlatformAdapter } from './platforms';
import { LeaderboardService } from './services/LeaderboardService';
import { LoadingScreen } from './components/LoadingScreen';
import { StartScreen } from './components/StartScreen';
import { HUD } from './components/HUD';
import { TouchControls } from './components/TouchControls';
import { PauseModal } from './components/PauseModal';
import { SettingsModal } from './components/SettingsModal';
import { StatsModal } from './components/StatsModal';
import { LeaderboardModal } from './components/LeaderboardModal';
import { VictoryModal } from './components/VictoryModal';
import { CarpetUnlockModal } from './components/CarpetUnlockModal';
import { MobileLandscapeOverlay } from './components/MobileLandscapeOverlay';
import { CharacterCustomizeModal } from './components/CharacterCustomizeModal';
import { AccountModal } from './components/AccountModal';
import { OnboardingGuide } from './components/OnboardingGuide';
import { SocialPanel } from './social/SocialPanel';
import { RoomBrowserModal } from './social/RoomBrowserModal';
import type { View } from './social/World';
import type { JoinRequest } from './social/protocol';

const INITIAL_HUD: HudSnapshot = {
  phase: 'menu',
  elapsedMs: 0,
  falls: 0,
  coinsCollected: 0,
  totalCoinsInTower: 60,
  walletCoins: 0,
  currentFloor: 0,
  highestFloor: 0,
  checkpointFloor: 0,
  altitudeProgress: 0,
  fps: 60,
  isSprinting: false,
  isGrounded: true,
  isClimbing: false,
  isFirstPerson: false,
  pointerLocked: false,
  webglLost: false,
};

function detectTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    'ontouchstart' in window ||
    navigator.maxTouchPoints > 0 ||
    window.matchMedia('(pointer: coarse)').matches
  );
}

function resolveLeaderboardApiUrl(adapter: PlatformAdapter): string | null {
  if (!adapter.allowsExternalBackend()) return null;
  if (typeof window !== 'undefined') {
    const param = new URLSearchParams(window.location.search).get('server')?.trim();
    if (param && /^https?:\/\/[a-zA-Z0-9._:-]+$/.test(param)) {
      return param.replace(/\/$/, '');
    }
  }
  const envUrl = (
    import.meta.env.VITE_LEADERBOARD_API_URL ||
    import.meta.env.VITE_API_URL ||
    import.meta.env.VITE_POKI_APPROVED_API_URL ||
    ''
  )
    .toString()
    .trim();
  if (envUrl) return envUrl.replace(/\/$/, '');
  // In local development, connect automatically to local leaderboard server if running
  if (import.meta.env.DEV) {
    return `${location.protocol}//${location.hostname}:8787`;
  }
  // When hosted on CrazyGames CDN, route API & Multiplayer WebSockets to our production server!
  if (typeof window !== 'undefined' && /crazygames\.com$/i.test(window.location.hostname)) {
    return 'https://towerofascent.site';
  }
  // When hosted directly on our own domain (e.g. https://towerofascent.site), use same-origin API & WebSocket!
  if (typeof window !== 'undefined' && /^https?:$/i.test(window.location.protocol)) {
    return window.location.origin;
  }
  return null;
}

export const App: React.FC = () => {
  const [social,setSocial]=useState<View|null>(null);
  const [showRoomBrowser, setShowRoomBrowser] = useState(false);
  const [pendingRoomCode, setPendingRoomCode] = useState<string | null>(null);
  const [roomBrowserError, setRoomBrowserError] = useState<string | null>(null);
  const lastJoinReqRef = useRef<JoinRequest | null>(null);
  const lastMidgameAdRef = useRef<number>(0);
  const sessionStartRef = useRef<number>(0);
  const [apiUrlState] = useState(() => {
    const adapter = createPlatformAdapter();
    return resolveLeaderboardApiUrl(adapter) ?? '';
  });
  const [worldUrl]=useState(()=>{
    const adapter=createPlatformAdapter();
    if(!adapter.allowsExternalBackend())return '';
    const api=resolveLeaderboardApiUrl(adapter);
    return import.meta.env.VITE_WORLD_URL || (api ? api.replace(/^http/,'ws')+'/world' : '');
  });
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);
  const adapterRef = useRef<PlatformAdapter | null>(null);
  const lbServiceRef = useRef<LeaderboardService | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const toastCounterRef = useRef(0);

  const [settings, setSettings] = useState<GameSettings>(() => loadSettings());
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  const [playerId] = useState<string>(() => loadPlayerId());
  const [nickname, setNickname] = useState<string>(() => loadPlayerNickname());
  const nicknameRef = useRef(nickname);
  nicknameRef.current = nickname;

  const [walletCoins, setWalletCoins] = useState<number>(() => loadWallet().totalCoins);
  const [phase, setPhase] = useState<GamePhase>('menu');
  const [hud, setHud] = useState<HudSnapshot>(() => ({
    ...INITIAL_HUD,
    walletCoins: loadWallet().totalCoins,
  }));

  // Staged Pre-Launch Loading Screen state
  const [loadingVisible, setLoadingVisible] = useState(true);
  const [loadingFading, setLoadingFading] = useState(false);
  const [loadingProgress, setLoadingProgress] = useState(14);
  const [loadingStage, setLoadingStage] = useState('Initializing WebGL Renderer...');

  const [showSettings, setShowSettings] = useState(false);
  const [showStats, setShowStats] = useState(false);
  const [showLeaderboard, setShowLeaderboard] = useState(false);
  const [showCustomize, setShowCustomize] = useState(false);
  const [showAccount, setShowAccount] = useState(false);
  const [authSession, setAuthSession] = useState<AuthSession | null>(() => loadAuthSession());
  const [onboarding, setOnboarding] = useState<OnboardingState>(() => loadOnboardingState());
  const [victoryStats, setVictoryStats] = useState<RunStats | null>(null);
  const [showSoloCarpetUnlock, setShowSoloCarpetUnlock] = useState(false);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard()
  );
  const [weeklyLeaderboard, setWeeklyLeaderboard] = useState<LeaderboardEntry[]>(() =>
    loadLeaderboard()
  );
  const [leaderboardStatus, setLeaderboardStatus] =
    useState<LeaderboardSourceStatus>('loading');
  const [lifetimeStats, setLifetimeStats] = useState<LifetimeStats>(() =>
    loadLifetimeStats()
  );
  const [toast, setToast] = useState<ToastNotice | null>(null);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    detectTouchDevice()
  );

  useEffect(() => {
    document.documentElement.lang = settings.language;
    document.documentElement.dir = settings.language === 'ar' ? 'rtl' : 'ltr';
  }, [settings.language]);

  useEffect(() => {
    const updateTouch = () => setIsTouchDevice(detectTouchDevice());
    window.addEventListener('resize', updateTouch);
    return () => window.removeEventListener('resize', updateTouch);
  }, []);

  useEffect(() => {
    const anyModal =
      showSettings ||
      showStats ||
      showLeaderboard ||
      showRoomBrowser ||
      showCustomize ||
      showAccount;
    engineRef.current?.setMenuOverlayOpen(anyModal);
    if (engineRef.current?.world) {
      engineRef.current.world.blocked = showRoomBrowser || showCustomize || showAccount;
    }
  }, [showSettings, showStats, showLeaderboard, showRoomBrowser, showCustomize, showAccount]);

  // Keep CrazyGames modern Multiplayer Room state (updateRoom / leftRoom) synced ONLY when room/joinability actually changes!
  const activeRoom = social?.frame?.room ?? social?.room;
  const activeRoomCode = activeRoom?.code ?? null;
  const activeRoomName = activeRoom?.name ?? '';
  const activeRoomJoinable = activeRoom ? activeRoom.players < activeRoom.maxPlayers : false;
  const hasSocialError = Boolean(social?.error);

  useEffect(() => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    if (phase === 'playing' && activeRoomCode && !hasSocialError) {
      if (adapter.updateMultiplayerRoom) {
        adapter.updateMultiplayerRoom({
          roomId: activeRoomCode,
          roomName: activeRoomName,
          isJoinable: activeRoomJoinable,
        });
      } else if (activeRoomJoinable) {
        adapter.showInviteButton?.(activeRoomCode);
      } else {
        adapter.hideInviteButton?.();
      }
    } else if (adapter.updateMultiplayerRoom) {
      adapter.updateMultiplayerRoom(null);
    } else {
      adapter.hideInviteButton?.();
    }
  }, [phase, activeRoomCode, activeRoomName, activeRoomJoinable, hasSocialError]);

  // Celebrate Online Summit completions with platform HappyTime!
  useEffect(() => {
    if (social?.notice === 'summit') {
      adapterRef.current?.happyTime();
      adapterRef.current?.reportGameCompletion?.(100);
    }
  }, [social?.notice, social?.stamp]);

  // If an invited or code-joined room rejects for wrong password, open RoomBrowserModal prefilled cleanly
  useEffect(() => {
    if (social?.error === 'wrong_password' && lastJoinReqRef.current?.roomCode) {
      const code = lastJoinReqRef.current.roomCode;
      setPendingRoomCode(code);
      setRoomBrowserError(
        settingsRef.current.language === 'ar'
          ? `الغرفة ${code} مغلقة بكلمة سر — أدخل كلمة السر للانضمام`
          : `Room ${code} is password-locked — enter the password to join`
      );
      setShowRoomBrowser(true);
    }
  }, [social?.error]);

  const showToastNotice = useCallback(
    (text: string, tone: ToastNotice['tone']) => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
      const id = ++toastCounterRef.current;
      setToast({ id, text, tone });
      toastTimerRef.current = window.setTimeout(() => {
        setToast(null);
      }, 2400);
    },
    []
  );

  const refreshLeaderboard = useCallback(async (mode: GameMode) => {
    const service = lbServiceRef.current;
    if (!service) return;
    const res = await service.fetchLeaderboard(mode, 25);
    setLeaderboard(res.allTimeEntries);
    setWeeklyLeaderboard(res.weeklyEntries);
    setLeaderboardStatus(res.status);
    engineRef.current?.updateHallOfFame(res.weeklyTop3, res.status, res.allTimeTop10);
  }, []);

  // Boot Three.js Engine, Platform SDK Adapter & Global Leaderboard Sync
  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;

    let cancelled = false;
    const adapter = createPlatformAdapter();
    adapterRef.current = adapter;

    const apiUrl = resolveLeaderboardApiUrl(adapter);
    const lbService = new LeaderboardService(apiUrl, adapter.allowsExternalBackend());
    lbServiceRef.current = lbService;

    setLoadingProgress(38);
    setLoadingStage('Constructing 10-Floor 3D Tower & PBR Materials...');

    const engine = new GameEngine(el, settingsRef.current, {
      onHudUpdate: (snapshot) => setHud(snapshot),
      onPhaseChange: (nextPhase) => {
        setPhase(nextPhase);
        if (nextPhase === 'playing') {
          if (sessionStartRef.current === 0) sessionStartRef.current = Date.now();
          adapter.gameplayStart();
        } else if (nextPhase === 'paused' || nextPhase === 'menu') {
          adapter.gameplayStop();
        } else if (nextPhase === 'victory') {
          adapter.gameplayStop();
          adapter.happyTime();
          adapter.reportGameCompletion?.(100);
        }
      },
      onRunStarted: () => {
        setLifetimeStats(
          updateLifetimeStats((prev) => ({
            ...prev,
            runsStarted: prev.runsStarted + 1,
          }))
        );
        void lbService.startRunSession({
          playerId,
          nickname: nicknameRef.current,
          mode: settingsRef.current.gameMode,
          characterId: settingsRef.current.characterId,
          skinId: settingsRef.current.skinId,
          showHalo: settingsRef.current.showHalo,
          outfit: settingsRef.current.outfit,
        });
      },
      onFallRecorded: () => {
        setLifetimeStats(
          updateLifetimeStats((prev) => ({
            ...prev,
            totalFalls: prev.totalFalls + 1,
          }))
        );
      },
      onFloorReached: (floor) => {
        engineRef.current?.audio.playCue('floor');
        adapter.reportGameCompletion?.(Math.min(95, floor * 10));
        setLifetimeStats(
          updateLifetimeStats((prev) => ({
            ...prev,
            highestFloorReached: Math.max(prev.highestFloorReached, floor),
          }))
        );
        void lbService.reportFloorReached(floor);
      },
      onCoinCollected: (_runCoins, totalWallet) => {
        setWalletCoins(totalWallet);
      },
      onAutoQualityChange: (nextQuality) => {
        // Adapt silently in the background without disturbing the player with a "lowered graphics" notice
        setSettings((prev) => {
          if (prev.quality === nextQuality) return prev;
          const updated = { ...prev, quality: nextQuality };
          saveSettings(updated);
          return updated;
        });
      },
      onToast: (type, floorIndex) => {
        const lang = settingsRef.current.language;
        if (type === 'fall') {
          showToastNotice(t(lang, 'toastFell'), 'warning');
        } else if (type === 'hazard') {
          showToastNotice(t(lang, 'toastHazard'), 'danger');
        } else if (type === 'checkpoint') {
          showToastNotice(
            `${t(lang, 'toastCheckpoint')} ${floorIndex ?? ''}`,
            'success'
          );
        } else if (type === 'respawn') {
          showToastNotice(t(lang, 'toastRespawned'), 'info');
        }
      },
      onVictory: (stats) => {
        adapter.happyTime();
        const victoryTriggeredAt = performance.now();

        // If Temporary Developer Fly Mode was used in DEV, skip Global Leaderboard submission!
        if (import.meta.env.DEV && stats.usedDevFly) {
          const remainingDelay = Math.max(0, 900 - (performance.now() - victoryTriggeredAt));
          window.setTimeout(() => {
            if (cancelled) return;
            setVictoryStats({
              ...stats,
              isNewBest: false,
              globalRank: null,
            });
          }, remainingDelay);
          return;
        }

        void lbService
          .submitCompletion({
            playerId,
            nickname: nicknameRef.current,
            elapsedMs: stats.elapsedMs,
            falls: stats.falls,
            coins: stats.coinsCollected,
            mode: stats.mode,
            characterId: settingsRef.current.characterId,
            skinId: settingsRef.current.skinId,
            showHalo: settingsRef.current.showHalo,
            outfit: settingsRef.current.outfit,
          })
          .then((res) => {
            if (cancelled) return;
            setLeaderboard(res.entries);
            setWeeklyLeaderboard(res.weeklyTop3);
            setLeaderboardStatus(res.status);
            engine.updateHallOfFame(res.weeklyTop3, res.status, res.allTimeTop10);
            setLifetimeStats(
              updateLifetimeStats((prev) => ({
                ...prev,
                runsCompleted: prev.runsCompleted + 1,
                highestFloorReached: 10,
                bestTimeMs:
                  prev.bestTimeMs === null
                    ? stats.elapsedMs
                    : Math.min(prev.bestTimeMs, stats.elapsedMs),
              }))
            );
            // Allow ~900ms to enjoy the 3D Victory Celebration & Finish Gate before revealing modal
            const remainingDelay = Math.max(0, 900 - (performance.now() - victoryTriggeredAt));
            window.setTimeout(() => {
              if (cancelled) return;
              if (!stats.usedDevFly && markGoldenCarpetUnlockedLocally()) {
                setShowSoloCarpetUnlock(true);
              }
              setVictoryStats({
                ...stats,
                isNewBest: res.isNewBest,
                globalRank: res.globalRank,
              });
            }, remainingDelay);
          });
      },
    });

    engineRef.current = engine;

    // Complete async SDK init + Leaderboard fetch cleanly with bounded loading screen
    void (async () => {
      setLoadingProgress(74);
      setLoadingStage('Connecting Platform SDK & Hall of Fame...');

      const bootWorldUrl =
        import.meta.env.VITE_WORLD_URL ||
        (apiUrl ? apiUrl.replace(/^http/, 'ws') + '/world' : '');

      await adapter.init({
        onMuteRequested: (muted) => {
          const cur = settingsRef.current;
          engine.audio.configure(
            !muted && cur.sfxEnabled,
            cur.sfxVolume,
            !muted && cur.musicEnabled,
            cur.musicVolume
          );
        },
        onJoinRoomRequested: (roomCode) => {
          if (!bootWorldUrl || cancelled) return;
          const req: JoinRequest = { mode: 'join', roomCode };
          lastJoinReqRef.current = req;
          setShowRoomBrowser(false);
          setSocial({});
          engine.join(bootWorldUrl, nicknameRef.current, setSocial, req);
        },
        onUserChanged: (newUsername) => {
          if (cancelled || !newUsername) return;
          const clean = savePlayerNickname(newUsername);
          setNickname(clean);
        },
      });

      // Fire Loading Start cleanly AFTER SDK.init() completes, before async leaderboard fetch!
      adapter.loadingStart();

      const profile = await adapter.getUserProfile();
      if (!cancelled && profile.nickname) {
        const clean = savePlayerNickname(profile.nickname);
        setNickname(clean);
      }

      if (!cancelled) {
        await refreshLeaderboard(settingsRef.current.gameMode);
      }

      if (cancelled) return;
      setLoadingProgress(100);
      setLoadingStage('Ready to Ascend!');
      // Brief 120ms settle frame so CrazyGames QA cleanly records both loadingStart & loadingStop!
      await new Promise<void>((r) => setTimeout(r, 120));
      if (cancelled) return;
      adapter.loadingFinished();

      // CrazyGames Multiplayer Compliance:
      // 1) Auto-join room from Invite Link (?room=CODE or CrazyGames.SDK.game.inviteParams / getInviteParam)
      // 2) Auto-create Private Lobby when CrazyGames launches in Instant Multiplayer mode!
      const inviteCode = adapter.getInviteRoomId?.() ?? null;
      const instantMp = adapter.isInstantMultiplayer?.() ?? false;
      if (bootWorldUrl && (inviteCode || instantMp)) {
        const req: JoinRequest = inviteCode
          ? { mode: 'join', roomCode: inviteCode }
          : {
              mode: 'create',
              visibility: 'private',
              maxPlayers: 12,
              roomName: `${nicknameRef.current || 'Party'}'s Lobby`,
            };
        lastJoinReqRef.current = req;
        setSocial({});
        engine.join(bootWorldUrl, nicknameRef.current, setSocial, req);
      }

      window.setTimeout(() => {
        if (!cancelled) setLoadingFading(true);
      }, 180);
      window.setTimeout(() => {
        if (!cancelled) setLoadingVisible(false);
      }, 560);
    })();

    return () => {
      cancelled = true;
      adapter.gameplayStop();
      engine.dispose();
      engineRef.current = null;
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, [showToastNotice, refreshLeaderboard]);

  const handleUpdateSettings = useCallback(
    (patch: Partial<GameSettings>) => {
      setSettings((prev) => {
        const next = { ...prev, ...patch };
        saveSettings(next);
        engineRef.current?.applySettings(next);
        if (patch.gameMode && patch.gameMode !== prev.gameMode) {
          void refreshLeaderboard(patch.gameMode);
        }
        // Live-sync player character/skin/halo/outfit changes onto existing Weekly Podium & All-Time Wall TV!
        if (
          (patch.characterId && patch.characterId !== prev.characterId) ||
          (patch.skinId && patch.skinId !== prev.skinId) ||
          (typeof patch.showHalo === 'boolean' && patch.showHalo !== prev.showHalo) ||
          patch.outfit
        ) {
          void lbServiceRef.current
            ?.syncProfile({
              playerId,
              nickname: nicknameRef.current,
              characterId: next.characterId,
              skinId: next.skinId,
              showHalo: next.showHalo,
              outfit: next.outfit,
            })
            .then(() => refreshLeaderboard(next.gameMode));
        }
        return next;
      });
    },
    [refreshLeaderboard, playerId]
  );

  const handleChangeNickname = useCallback(
    (raw: string) => {
      setNickname(raw);
      if (raw.trim().length >= 3) {
        const saved = savePlayerNickname(raw);
        nicknameRef.current = saved;
        const cur = settingsRef.current;
        void lbServiceRef.current
          ?.syncProfile({
            playerId,
            nickname: saved,
            characterId: cur.characterId,
            skinId: cur.skinId,
            showHalo: cur.showHalo,
            outfit: cur.outfit,
          })
          .then(() => refreshLeaderboard(cur.gameMode));
      }
    },
    [playerId, refreshLeaderboard]
  );

  const requestMobileFullscreenLandscape = useCallback(() => {
    try {
      const el = document.documentElement as HTMLElement & {
        webkitRequestFullscreen?: () => Promise<void>;
      };
      const req = el.requestFullscreen?.() ?? el.webkitRequestFullscreen?.();
      if (req && typeof req.then === 'function') {
        void req
          .then(() => {
            const orient = screen.orientation as ScreenOrientation & {
              lock?: (o: string) => Promise<void>;
            };
            void orient?.lock?.('landscape').catch(() => {});
          })
          .catch(() => {});
      } else {
        const orient = screen.orientation as ScreenOrientation & {
          lock?: (o: string) => Promise<void>;
        };
        void orient?.lock?.('landscape').catch(() => {});
      }
    } catch {
      // Gracefully ignore browsers (such as iOS Safari) that disallow programmatic lock
    }
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    try {
      if (!document.fullscreenElement) {
        requestMobileFullscreenLandscape();
      } else {
        void document.exitFullscreen?.();
      }
    } catch {
      // Ignore unsupported iOS Safari fullscreen restrictions gracefully
    }
  }, [requestMobileFullscreenLandscape]);

  const handlePlay = useCallback(() => {
    if (isTouchDevice) requestMobileFullscreenLandscape();
    setVictoryStats(null);
    setShowSettings(false);
    setShowStats(false);
    setShowLeaderboard(false);
    engineRef.current?.startRun();
  }, [isTouchDevice, requestMobileFullscreenLandscape]);

  const handleResume = useCallback(() => {
    setShowSettings(false);
    engineRef.current?.resume();
  }, []);

  const maybeShowCommercialBreak = useCallback(async () => {
    const adapter = adapterRef.current;
    if (!adapter) return;
    const now = Date.now();
    const playedMs = sessionStartRef.current > 0 ? now - sessionStartRef.current : 0;
    // Polite ad pacing: only trigger midgame ad after >= 75s played and >= 90s since last ad
    if (playedMs < 75_000 || now - lastMidgameAdRef.current < 90_000) return;
    lastMidgameAdRef.current = now;
    await adapter.requestCommercialBreak();
  }, []);

  const handleWatchRewardedAd = useCallback(async (): Promise<boolean> => {
    const adapter = adapterRef.current;
    if (!adapter?.requestRewardedAd) return false;
    const ok = await adapter.requestRewardedAd();
    if (ok && engineRef.current?.world) {
      engineRef.current.world.send({ type: 'adReward' });
      engineRef.current.audio.playCoin();
    }
    return ok;
  }, []);

  const handleRestart = useCallback(() => {
    setVictoryStats(null);
    setShowSettings(false);
    void maybeShowCommercialBreak().finally(() => {
      sessionStartRef.current = Date.now();
      engineRef.current?.restartRun();
    });
  }, [maybeShowCommercialBreak]);

  const handleJoinRoom = useCallback(
    (req: JoinRequest) => {
      if (!worldUrl) return;
      if (isTouchDevice) requestMobileFullscreenLandscape();
      lastJoinReqRef.current = req;
      setShowRoomBrowser(false);
      setRoomBrowserError(null);
      setPendingRoomCode(null);
      setSocial({});
      engineRef.current?.join(worldUrl, nicknameRef.current, setSocial, req);
    },
    [worldUrl, isTouchDevice, requestMobileFullscreenLandscape]
  );

  const handleCopyInviteLink = useCallback(
    (roomCode: string) => {
      const adapter = adapterRef.current;
      const roomName = (social?.frame?.room ?? social?.room)?.name;
      const link = adapter?.createInviteLink?.(roomCode, roomName) ?? roomCode;
      try {
        void navigator.clipboard?.writeText(link);
      } catch {
        // Fallback silently if clipboard permission denied
      }
      const isAr = settingsRef.current.language === 'ar';
      showToastNotice(
        isAr
          ? `تم نسخ رابط الدعوة للغرفة ${roomCode}!`
          : `Invite link copied for room ${roomCode}!`,
        'success'
      );
    },
    [showToastNotice]
  );

  const handleMainMenu = useCallback(() => {
    adapterRef.current?.hideInviteButton?.();
    setSocial(null);
    setShowRoomBrowser(false);
    setVictoryStats(null);
    setShowSettings(false);
    setShowStats(false);
    setShowLeaderboard(false);
    void maybeShowCommercialBreak().finally(() => {
      sessionStartRef.current = 0;
      engineRef.current?.returnToMenu();
      void refreshLeaderboard(settingsRef.current.gameMode);
    });
  }, [refreshLeaderboard, maybeShowCommercialBreak]);

  const handleShopAudioState = useCallback((open: boolean) => {
    engineRef.current?.setShopOpenForAudio(open);
  }, []);

  const handleEquipCue = useCallback(() => {
    engineRef.current?.audio.playCue('equip');
  }, []);

  const handlePause = useCallback(() => {
    engineRef.current?.pause();
  }, []);

  const handleRespawn = useCallback(() => {
    engineRef.current?.triggerRespawn();
  }, []);

  const handleResetCamera = useCallback(() => {
    engineRef.current?.triggerResetCamera();
  }, []);

  const handleTogglePov = useCallback(() => {
    engineRef.current?.toggleFirstPerson();
  }, []);

  const handleToggleShiftLock = useCallback(() => {
    engineRef.current?.toggleShiftLock();
  }, []);

  const handleToggleMusic = useCallback(() => {
    handleUpdateSettings({ musicEnabled: !settingsRef.current.musicEnabled });
  }, [handleUpdateSettings]);

  const handleOpenRooms = useCallback(() => {
    setRoomBrowserError(null);
    setPendingRoomCode(null);
    setShowRoomBrowser(true);
  }, []);

  const completeOnboardingTip = useCallback((tip: OnboardingTipId) => {
    setOnboarding((prev) => {
      if (prev.completed[tip]) return prev;
      const next: OnboardingState = {
        ...prev,
        completed: { ...prev.completed, [tip]: true },
      };
      saveOnboardingState(next);
      return next;
    });
  }, []);

  const dismissOnboarding = useCallback(() => {
    setOnboarding((prev) => {
      const next: OnboardingState = { ...prev, dismissed: true };
      saveOnboardingState(next);
      return next;
    });
  }, []);

  const handleOpenCustomize = useCallback(() => {
    completeOnboardingTip('customize');
    setShowCustomize(true);
  }, [completeOnboardingTip]);

  const handleOpenSettings = useCallback(() => {
    completeOnboardingTip('language');
    setShowSettings(true);
  }, [completeOnboardingTip]);

  const handleOpenAccount = useCallback(() => {
    completeOnboardingTip('account');
    setShowAccount(true);
  }, [completeOnboardingTip]);

  const handleSaveOutfit = useCallback(
    (nextChar: 'boy' | 'girl', nextOutfit: CharacterOutfit) => {
      saveOutfit(nextOutfit);
      handleUpdateSettings({ characterId: nextChar, outfit: nextOutfit });
      completeOnboardingTip('customize');
      setShowCustomize(false);
      showToastNotice(
        settingsRef.current.language === 'ar' ? 'تم حفظ المظهر!' : 'Outfit saved!',
        'success'
      );
      if (authSession && apiUrlState) {
        void fetch(`${apiUrlState.replace(/\/$/, '')}/api/account/outfit`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: authSession.token, outfit: nextOutfit }),
        }).catch(() => {});
      }
    },
    [authSession, apiUrlState, handleUpdateSettings, completeOnboardingTip, showToastNotice]
  );

  // Silently hydrate saved account outfit & display name on load if signed in
  useEffect(() => {
    if (!authSession || !apiUrlState) return;
    let alive = true;
    void fetch(
      `${apiUrlState.replace(/\/$/, '')}/api/auth/me?token=${encodeURIComponent(authSession.token)}`
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { ok?: boolean; name?: string; outfit?: CharacterOutfit | null } | null) => {
        if (!alive || !data?.ok) return;
        if (data.name) {
          const clean = savePlayerNickname(data.name);
          setNickname(clean);
        }
        if (data.outfit) {
          saveOutfit(data.outfit);
          handleUpdateSettings({ outfit: data.outfit });
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const ONBOARDING_ORDER: OnboardingTipId[] = ['customize', 'language', 'account'];
  const activeOnboardingIndex =
    !loadingVisible &&
    phase === 'menu' &&
    !onboarding.dismissed &&
    !showSettings &&
    !showStats &&
    !showLeaderboard &&
    !showRoomBrowser &&
    !showCustomize &&
    !showAccount
      ? ONBOARDING_ORDER.findIndex((tip) => !onboarding.completed[tip])
      : -1;
  const activeOnboardingTip: OnboardingTipId | null =
    activeOnboardingIndex >= 0 ? ONBOARDING_ORDER[activeOnboardingIndex] : null;

  const showTouchControls =
    settings.touchMode === 'on' ||
    (settings.touchMode === 'auto' && isTouchDevice);

  return (
    <div className="game-viewport"
      onClickCapture={e => {
        const item = (e.target as Element).closest('button:not(:disabled),input[type=checkbox]');
        const audio = engineRef.current?.audio;
        if (!item || !audio || item.closest('.touch-layer')) return;
        audio.unlock();
        audio.playCue(item.matches('.crozo-start-btn,.victory-card .btn-primary') ? 'start' :
          item.matches('.icon-close-btn,.btn-ghost') ? 'close' :
          item.matches('.char-select-card,.mini-mode-pill,.segmented-control button,input') ? 'pick' : 'tap');
      }}>
      {/* Real-Time Three.js WebGL Game World */}
      <div ref={mountRef} className="webgl-host" />

      {/* Commercial Pre-Launch Loading Screen */}
      {loadingVisible && (
        <LoadingScreen
          progress={loadingProgress}
          stageLabel={loadingStage}
          fadingOut={loadingFading}
        />
      )}

      {/* Independent Floating CROZO STUDIOS Start Menu UI Layer */}
      {(phase === 'menu' || phase === 'transitioning') && (
        <StartScreen
          settings={settings}
          walletCoins={walletCoins}
          isTransitioning={phase === 'transitioning'}
          authSession={authSession}
          highlightTarget={activeOnboardingTip}
          onStart={handlePlay}
          onOnline={
            worldUrl
              ? () => {
                  setRoomBrowserError(null);
                  setPendingRoomCode(null);
                  setShowRoomBrowser(true);
                }
              : undefined
          }
          onOpenCustomize={handleOpenCustomize}
          onOpenAccount={apiUrlState ? handleOpenAccount : undefined}
          onOpenSettings={handleOpenSettings}
          onOpenStats={() => setShowStats(true)}
          onOpenLeaderboard={() => {
            setShowLeaderboard(true);
            void refreshLeaderboard(settings.gameMode);
          }}
          onToggleFullscreen={handleToggleFullscreen}
          onUpdateSettings={(patch) => {
            if (patch.language) completeOnboardingTip('language');
            handleUpdateSettings(patch);
          }}
        />
      )}

      {/* First-Time Player Non-Intrusive Onboarding Guide */}
      {activeOnboardingTip && (
        <OnboardingGuide
          tip={activeOnboardingTip}
          stepIndex={activeOnboardingIndex}
          totalSteps={ONBOARDING_ORDER.length}
          lang={settings.language}
          onTryNow={(tip) => {
            completeOnboardingTip(tip);
            if (tip === 'customize') setShowCustomize(true);
            else if (tip === 'language') setShowSettings(true);
            else if (tip === 'account') setShowAccount(true);
          }}
          onNext={() => completeOnboardingTip(activeOnboardingTip)}
          onDismiss={dismissOnboarding}
        />
      )}

      {/* Active Gameplay HUD & Mobile Multi-Touch Controls */}
      {(phase === 'playing' || phase === 'paused') && (
        <>
          <HUD
            hud={hud}
            mode={social?'checkpoint':settings.gameMode}
            online={!!social}
            language={settings.language}
            toast={toast}
            showTouchControls={showTouchControls}
            musicEnabled={settings.musicEnabled}
            avatars={social?.frame?.players}
            localPlayerId={social?.frame?.id}
            localCharacterId={settings.characterId}
            localAccentColor={
              settings.outfit?.jacketStyle && settings.outfit.jacketStyle !== 'none'
                ? settings.outfit.jacketColor
                : settings.outfit?.tshirtColor ?? '#facc15'
            }
            onPause={handlePause}
            onRespawn={handleRespawn}
            onResetCamera={handleResetCamera}
            onTogglePov={handleTogglePov}
            onToggleShiftLock={handleToggleShiftLock}
            onToggleMusic={handleToggleMusic}
            onToggleFullscreen={handleToggleFullscreen}
          />

          {social && phase==='playing' && engineRef.current?.world && (
            <SocialPanel
              world={engineRef.current.world}
              state={social}
              leave={handleMainMenu}
              ar={settings.language==='ar'}
              onShopState={handleShopAudioState}
              onEquipCue={handleEquipCue}
              onNameChange={handleChangeNickname}
              onCopyInvite={handleCopyInviteLink}
              canWatchAd={Boolean(adapterRef.current?.supportsRewardedAds?.())}
              onWatchRewardedAd={handleWatchRewardedAd}
              onOpenRooms={handleOpenRooms}
              onOpenCustomize={handleOpenCustomize}
            />
          )}
          {phase === 'playing' && showTouchControls && (
            <TouchControls
              inputManager={engineRef.current?.input ?? null}
              language={settings.language}
              shiftLock={Boolean(hud.shiftLock)}
              onToggleShiftLock={handleToggleShiftLock}
            />
          )}
        </>
      )}

      {/* Pause Modal */}
      {phase === 'paused' && !showSettings && (
        <PauseModal
          language={settings.language}
          onResume={handleResume}
          onRestart={handleRestart}
          onSettings={() => setShowSettings(true)}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* Victory Modal */}
      {phase === 'victory' && victoryStats && (
        <VictoryModal
          stats={victoryStats}
          leaderboard={leaderboard}
          language={settings.language}
          onPlayAgain={handleRestart}
          onMainMenu={handleMainMenu}
        />
      )}

      {/* First-Time Golden Carpet Unlock Celebration (Solo Mode) */}
      {showSoloCarpetUnlock && (
        <CarpetUnlockModal
          ar={settings.language === 'ar'}
          onContinue={() => setShowSoloCarpetUnlock(false)}
        />
      )}

      {/* Secondary Modals */}
      {showStats && (
        <StatsModal
          stats={lifetimeStats}
          language={settings.language}
          onClose={() => setShowStats(false)}
        />
      )}

      {showLeaderboard && (
        <LeaderboardModal
          entries={leaderboard}
          weeklyEntries={weeklyLeaderboard}
          status={leaderboardStatus}
          initialMode={settings.gameMode}
          language={settings.language}
          currentPlayerId={playerId}
          nickname={nickname}
          onChangeNickname={handleChangeNickname}
          onModeChange={(mode) => void refreshLeaderboard(mode)}
          onClose={() => setShowLeaderboard(false)}
        />
      )}

      {showSettings && (
        <SettingsModal
          settings={settings}
          nickname={nickname}
          onChangeNickname={handleChangeNickname}
          onUpdate={handleUpdateSettings}
          onClose={() => setShowSettings(false)}
        />
      )}

      {showRoomBrowser && worldUrl && (
        <RoomBrowserModal
          apiUrl={apiUrlState || worldUrl.replace(/^ws/, 'http').replace(/\/world$/, '')}
          ar={settings.language === 'ar'}
          initialError={roomBrowserError}
          initialJoinCode={pendingRoomCode}
          onClose={() => setShowRoomBrowser(false)}
          onJoin={handleJoinRoom}
          onOpenCustomize={handleOpenCustomize}
        />
      )}

      {/* Free 3D Character Customization Modal */}
      {showCustomize && (
        <CharacterCustomizeModal
          characterId={settings.characterId}
          outfit={settings.outfit ?? getDefaultOutfit(settings.characterId)}
          skinId={settings.skinId}
          lang={settings.language}
          onClose={() => setShowCustomize(false)}
          onSave={handleSaveOutfit}
        />
      )}

      {/* Optional Account Sign-In / Registration Modal (Guest play always supported) */}
      {showAccount && apiUrlState && (
        <AccountModal
          apiUrl={apiUrlState}
          lang={settings.language}
          session={authSession}
          currentOutfit={settings.outfit ?? getDefaultOutfit(settings.characterId)}
          onClose={() => setShowAccount(false)}
          onAuthenticated={({ session, name, outfit }) => {
            setAuthSession(session);
            if (name) {
              const clean = savePlayerNickname(name);
              setNickname(clean);
            }
            if (outfit) {
              saveOutfit(outfit);
              handleUpdateSettings({ outfit });
            }
            completeOnboardingTip('account');
            showToastNotice(
              settingsRef.current.language === 'ar'
                ? `مرحبًا ${session.username}! تم حفظ تقدّمك.`
                : `Signed in as ${session.username}! Progress synced.`,
              'success'
            );
          }}
          onLoggedOut={() => {
            setAuthSession(null);
            showToastNotice(
              settingsRef.current.language === 'ar'
                ? 'تم تسجيل الخروج — أنت تلعب الآن كضيف.'
                : 'Signed out — playing as guest.',
              'info'
            );
          }}
        />
      )}
      {/* Mobile Landscape & Fullscreen Guidance Overlay */}
      <MobileLandscapeOverlay
        isTouchDevice={isTouchDevice}
        language={settings.language}
        phase={phase}
        onEnterFullscreenLandscape={requestMobileFullscreenLandscape}
      />
    </div>
  );
};
