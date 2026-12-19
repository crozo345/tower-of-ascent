import type {
  GameMode,
  GameSettings,
  LeaderboardEntry,
  LifetimeStats,
  WalletState,
} from '../types/game';
import { DEFAULT_SETTINGS } from '../game/constants';
import { classifyDeviceProfile } from '../game/PerformanceGovernor';
import { getDefaultOutfit, sanitizeOutfit, type CharacterOutfit } from '../game/outfit';

const SETTINGS_KEY = 'tower_of_ascent_settings_v3';
const LEADERBOARD_KEY = 'tower_of_ascent_leaderboard_v2';
const STATS_KEY = 'tower_of_ascent_stats_v1';
const WALLET_KEY = 'tower_of_ascent_wallet_v1';
const NICKNAME_KEY = 'tower_of_ascent_nickname_v1';
const PLAYER_ID_KEY = 'tower_of_ascent_player_id_v1';
const OUTFIT_KEY = 'tower_of_ascent_outfit_v1';
const ONBOARDING_KEY = 'tower_of_ascent_onboarding_v1';
const AUTH_USER_KEY = 'tower_of_ascent_auth_user_v1';
const GOLDEN_CARPET_KEY = 'tower_of_ascent_golden_carpet_v1';
export const ONLINE_TOKEN_KEY = 'tower-of-ascent:token';

export type OnboardingTipId = 'customize' | 'language' | 'account';

export interface OnboardingState {
  completed: Record<OnboardingTipId, boolean>;
  dismissed: boolean;
}

export interface AuthSession {
  username: string;
  token: string;
}

export function loadOutfit(characterId: 'boy' | 'girl' = 'boy'): CharacterOutfit {
  try {
    const raw = localStorage.getItem(OUTFIT_KEY);
    if (!raw) return getDefaultOutfit(characterId);
    return sanitizeOutfit(JSON.parse(raw), characterId);
  } catch {
    return getDefaultOutfit(characterId);
  }
}

export function saveOutfit(outfit: CharacterOutfit): void {
  try {
    localStorage.setItem(OUTFIT_KEY, JSON.stringify(outfit));
  } catch {
    // Ignore storage quota errors
  }
}

export function isGoldenCarpetUnlockedLocally(): boolean {
  try {
    return localStorage.getItem(GOLDEN_CARPET_KEY) === '1';
  } catch {
    return false;
  }
}

/**
 * Marks Golden Carpet unlocked locally and returns `true` ONLY on the very first unlock
 * so the reward modal never repeats on subsequent tower completions.
 */
export function markGoldenCarpetUnlockedLocally(): boolean {
  try {
    if (localStorage.getItem(GOLDEN_CARPET_KEY) === '1') return false;
    localStorage.setItem(GOLDEN_CARPET_KEY, '1');
    return true;
  } catch {
    return false;
  }
}

export function loadOnboardingState(): OnboardingState {
  const fallback: OnboardingState = {
    completed: { customize: false, language: false, account: false },
    dismissed: false,
  };
  try {
    const raw = localStorage.getItem(ONBOARDING_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<OnboardingState>;
    return {
      completed: {
        customize: Boolean(parsed.completed?.customize),
        language: Boolean(parsed.completed?.language),
        account: Boolean(parsed.completed?.account),
      },
      dismissed: Boolean(parsed.dismissed),
    };
  } catch {
    return fallback;
  }
}

export function saveOnboardingState(state: OnboardingState): void {
  try {
    localStorage.setItem(ONBOARDING_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadAuthSession(): AuthSession | null {
  try {
    const username = localStorage.getItem(AUTH_USER_KEY)?.trim();
    const token = localStorage.getItem(ONLINE_TOKEN_KEY)?.trim();
    if (username && token) return { username, token };
  } catch {
    // Ignore
  }
  return null;
}

export function saveAuthSession(session: AuthSession): void {
  try {
    localStorage.setItem(AUTH_USER_KEY, session.username);
    localStorage.setItem(ONLINE_TOKEN_KEY, session.token);
  } catch {
    // Ignore
  }
}

export function clearAuthSession(): void {
  try {
    localStorage.removeItem(AUTH_USER_KEY);
    localStorage.removeItem(ONLINE_TOKEN_KEY);
  } catch {
    // Ignore
  }
}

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
  return `Player${Math.floor(1000 + Math.random() * 9000)}`;
}

/**
 * Permanent unique player identity decoupled from editable display name.
 * Ensures changing display name or character skin updates the player's existing
 * leaderboard records without duplicating or losing their best time.
 */
export function loadPlayerId(): string {
  try {
    const saved = localStorage.getItem(PLAYER_ID_KEY)?.trim();
    if (saved && /^[a-zA-Z0-9_-]{8,64}$/.test(saved)) return saved;
  } catch {
    // Ignore storage errors
  }
  const generated =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? `p_${crypto.randomUUID().replace(/-/g, '').slice(0, 20)}`
      : `p_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  try {
    localStorage.setItem(PLAYER_ID_KEY, generated);
  } catch {
    // Ignore
  }
  return generated;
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
  const suffix = Math.floor(1000 + Math.random() * 9000);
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
    if (!raw) return { ...defaults, outfit: loadOutfit(defaults.characterId) };
    const parsed = JSON.parse(raw) as Partial<GameSettings>;
    const charId = parsed.characterId === 'girl' ? 'girl' : 'boy';
    const outfit = parsed.outfit ? sanitizeOutfit(parsed.outfit, charId) : loadOutfit(charId);
    return { ...defaults, ...parsed, outfit };
  } catch {
    return { ...defaults, outfit: loadOutfit(defaults.characterId) };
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

  const cleanNick = sanitizeNickname(entry.nickname);
  const pid = entry.playerId || loadPlayerId();
  const newEntry: LeaderboardEntry = {
    ...entry,
    playerId: pid,
    nickname: cleanNick,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    dateIso: new Date().toISOString(),
  };

  // Deduplicate per player identity (keep fastest time, always update latest character appearance & name)
  const existingIdx = modeEntries.findIndex(
    (e) =>
      (e.playerId && e.playerId === pid) ||
      (!e.playerId && e.nickname.toLowerCase() === cleanNick.toLowerCase())
  );
  const nextModeEntries = [...modeEntries];
  if (existingIdx >= 0) {
    const prev = nextModeEntries[existingIdx];
    if (newEntry.timeMs < prev.timeMs) {
      nextModeEntries[existingIdx] = newEntry;
    } else {
      nextModeEntries[existingIdx] = {
        ...prev,
        playerId: pid,
        nickname: cleanNick,
        characterId: newEntry.characterId ?? prev.characterId,
        skinId: newEntry.skinId ?? prev.skinId,
        showHalo: newEntry.showHalo ?? prev.showHalo,
        outfit: newEntry.outfit ?? prev.outfit,
      };
    }
  } else {
    nextModeEntries.push(newEntry);
  }

  const otherMode = current.filter((e) => e.mode !== entry.mode);
  const updatedMode = nextModeEntries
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

/**
 * Synchronizes display name & character appearance across all local leaderboard entries
 * owned by the player's persistent playerId without affecting their verified best times.
 */
export function syncLocalLeaderboardProfile(profile: {
  playerId: string;
  nickname: string;
  characterId: 'boy' | 'girl';
  skinId: LeaderboardEntry['skinId'];
  showHalo: boolean;
  outfit?: CharacterOutfit;
}): LeaderboardEntry[] {
  const current = loadLeaderboard();
  if (current.length === 0) return current;
  const cleanNick = sanitizeNickname(profile.nickname);
  let changed = false;
  const updated = current.map((e) => {
    if (e.playerId === profile.playerId) {
      changed = true;
      return {
        ...e,
        nickname: cleanNick,
        characterId: profile.characterId,
        skinId: profile.skinId,
        showHalo: profile.showHalo,
        outfit: profile.outfit ?? e.outfit,
      };
    }
    return e;
  });
  if (changed) {
    try {
      localStorage.setItem(LEADERBOARD_KEY, JSON.stringify(updated));
    } catch {
      // Ignore
    }
  }
  return updated;
}

const WEEKLY_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

export function getBestEntriesForMode(
  entries: LeaderboardEntry[],
  mode: GameMode,
  limit = 10,
  period: 'weekly' | 'alltime' = 'alltime',
  nowMs = Date.now()
): LeaderboardEntry[] {
  const cutoff = nowMs - WEEKLY_WINDOW_MS;
  const seen = new Set<string>();
  const filtered = entries
    .filter((e) => {
      if (e.mode !== mode) return false;
      if (period === 'weekly') {
        const ts = Date.parse(e.dateIso);
        if (!Number.isFinite(ts) || ts < cutoff) return false;
      }
      return true;
    })
    .sort((a, b) => a.timeMs - b.timeMs);

  const unique: LeaderboardEntry[] = [];
  for (const e of filtered) {
    const key = e.playerId || e.nickname.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(e);
    if (unique.length >= limit) break;
  }
  return unique;
}

export function formatTimeMs(ms: number): string {
  const totalSec = Math.max(0, ms) / 1000;
  const mins = Math.floor(totalSec / 60);
  const secs = Math.floor(totalSec % 60);
  const millis = Math.floor(ms % 1000);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(millis).padStart(3, '0')}`;
}
