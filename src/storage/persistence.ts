import type {
  GameMode,
  GameSettings,
  LeaderboardEntry,
  LifetimeStats,
  WalletState,
} from '../types/game';
import { DEFAULT_SETTINGS } from '../game/constants';
import { classifyDeviceProfile } from '../game/PerformanceGovernor';

const SETTINGS_KEY = 'tower_of_ascent_settings_v3';
const LEADERBOARD_KEY = 'tower_of_ascent_leaderboard_v2';
const STATS_KEY = 'tower_of_ascent_stats_v1';
const WALLET_KEY = 'tower_of_ascent_wallet_v1';
const NICKNAME_KEY = 'tower_of_ascent_nickname_v1';

const DEFAULT_LIFETIME_STATS: LifetimeStats = {
  runsStarted: 0,
  runsCompleted: 0,
  totalFalls: 0,
  highestFloorReached: 0,
  bestTimeMs: null,
};

export function loadWallet(): WalletState {
  try {
    const raw = localStorage.getItem(WALLET_KEY);
    if (!raw) return { totalCoins: 0, updatedAtIso: new Date().toISOString() };
    const parsed = JSON.parse(raw) as Partial<WalletState>;
    return {
      totalCoins: Math.max(0, Math.floor(Number(parsed.totalCoins) || 0)),
      updatedAtIso: parsed.updatedAtIso ?? new Date().toISOString(),
    };
  } catch {
    return { totalCoins: 0, updatedAtIso: new Date().toISOString() };
  }
}

export function addCoinsToWallet(delta: number): WalletState {
  const current = loadWallet();
  const next: WalletState = {
    totalCoins: Math.max(0, current.totalCoins + Math.max(0, Math.floor(delta))),
    updatedAtIso: new Date().toISOString(),
  };
  try {
    localStorage.setItem(WALLET_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage quota errors
  }
  return next;
}

export function sanitizeNickname(raw: string): string {
  const cleaned = raw.replace(/[^A-Za-z0-9_-]/g, '').trim().slice(0, 16);
  if (/^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(cleaned)) return cleaned;
  return `Player${Math.floor(10000 + Math.random() * 90000)}`;
}

export function loadPlayerNickname(): string {
  try {
    const saved = localStorage.getItem(NICKNAME_KEY);
    if (
      saved &&
      /^[A-Za-z][A-Za-z0-9_-]{2,15}$/.test(saved.trim()) &&
      !/^Climber_\d{4}$/.test(saved.trim())
    ) {
      return saved.trim();
    }
  } catch {
    // Ignore
  }
  const suffix = Math.floor(10000 + Math.random() * 90000);
  const generated = `Player${suffix}`;
  savePlayerNickname(generated);
  return generated;
}

export function savePlayerNickname(name: string): string {
  const safe = sanitizeNickname(name);
  try {
    localStorage.setItem(NICKNAME_KEY, safe);
  } catch {
    // Ignore
  }
  return safe;
}

export function loadLifetimeStats(): LifetimeStats {
  try {
    const raw = localStorage.getItem(STATS_KEY);
    if (!raw) return { ...DEFAULT_LIFETIME_STATS };
    return {
      ...DEFAULT_LIFETIME_STATS,
      ...(JSON.parse(raw) as Partial<LifetimeStats>),
    };
  } catch {
    return { ...DEFAULT_LIFETIME_STATS };
  }
}

export function updateLifetimeStats(
  updater: (prev: LifetimeStats) => LifetimeStats
): LifetimeStats {
  const next = updater(loadLifetimeStats());
  try {
    localStorage.setItem(STATS_KEY, JSON.stringify(next));
  } catch {
    // Ignore
  }
  return next;
}

export function detectDefaultSettings(): GameSettings {
  const profile = classifyDeviceProfile();
  return {
    ...DEFAULT_SETTINGS,
    quality: profile.recommendedQuality,
    autoOptimize: true,
  };
}

export function loadSettings(): GameSettings {
  const defaults = detectDefaultSettings();
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    return { ...defaults, ...parsed };
  } catch {
    return defaults;
  }
}

export function saveSettings(settings: GameSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LEADERBOARD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as LeaderboardEntry[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((e) => ({ ...e, nickname: e.nickname || 'Climber' }))
      .sort((a, b) => a.timeMs - b.timeMs);
  } catch {
    return [];
  }
}

export function recordLeaderboardRun(
  entry: Omit<LeaderboardEntry, 'id' | 'dateIso'>
): { entries: LeaderboardEntry[]; isNewBest: boolean } {
  const current = loadLeaderboard();
  const modeEntries = current.filter((e) => e.mode === entry.mode);
  const prevBest = modeEntries.length > 0 ? modeEntries[0].timeMs : Infinity;
  const isNewBest = entry.timeMs < prevBest;

  const newEntry: LeaderboardEntry = {
    ...entry,
    nickname: sanitizeNickname(entry.nickname),
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateIso: new Date().toISOString(),
  };

  const otherMode = current.filter((e) => e.mode !== entry.mode);
  const updatedMode = [...modeEntries, newEntry]
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, 15);

  const combined = [...otherMode, ...updatedMode].sort(
    (a, b) => a.timeMs - b.timeMs
  );

  try {
    localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(combined));
  } catch {
    // Ignore
  }

  return { entries: combined, isNewBest };
}

export function getBestEntriesForMode(
  entries: LeaderboardEntry[],
  mode: GameMode,
  limit = 10
): LeaderboardEntry[] {
  return entries
    .filter((e) => e.mode === mode)
    .sort((a, b) => a.timeMs - b.timeMs)
    .slice(0, limit);
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
