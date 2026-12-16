import type {
  CharacterId,
  CharacterSkinId,
  GameMode,
  LeaderboardEntry,
  LeaderboardSourceStatus,
} from '../types/game';
import {
  getBestEntriesForMode,
  loadLeaderboard,
  loadPlayerId,
  recordLeaderboardRun,
  syncLocalLeaderboardProfile,
} from '../storage/persistence';

export interface ActiveServerRun {
  runId: string;
  runToken: string;
}

export interface LeaderboardFetchResult {
  entries: LeaderboardEntry[];
  top3: LeaderboardEntry[];
  status: LeaderboardSourceStatus;
}

/**
 * Global Leaderboard Client Service.
 * - Connects to the verified anti-cheat backend when permitted by the active PlatformAdapter.
 * - Tracks server-signed runId sessions, reports sequential floor progress, and submits completions.
 * - Degrades gracefully to local storage when offline or restricted (never blocks gameplay).
 */
export class LeaderboardService {
  private activeRun: ActiveServerRun | null = null;
  private lastReportedFloor = 0;
  private completedCurrentRun = false;
  private lastSubmittedEntries: LeaderboardEntry[] = [];

  constructor(
    private readonly apiBaseUrl: string | null,
    private readonly externalAllowed: boolean
  ) {}

  public isOnlineConfigured(): boolean {
    return this.externalAllowed && Boolean(this.apiBaseUrl);
  }

  public async fetchLeaderboard(
    mode: GameMode,
    limit = 20
  ): Promise<LeaderboardFetchResult> {
    if (!this.isOnlineConfigured() || !this.apiBaseUrl) {
      const local = getBestEntriesForMode(loadLeaderboard(), mode, limit);
      return {
        entries: local,
        top3: local.slice(0, 3),
        status: 'offline',
      };
    }

    try {
      const controller = new AbortController();
      const timeout = window.setTimeout(() => controller.abort(), 3500);
      const res = await fetch(
        `${this.apiBaseUrl}/api/leaderboard?mode=${encodeURIComponent(mode)}&limit=${limit}`,
        { signal: controller.signal }
      );
      window.clearTimeout(timeout);
      if (!res.ok) throw new Error(`HTTP_${res.status}`);
      const json = (await res.json()) as {
        ok: boolean;
        entries?: LeaderboardEntry[];
      };
      const entries = Array.isArray(json.entries) ? json.entries : [];
      return {
        entries,
        top3: entries.slice(0, 3),
        status: 'online',
      };
    } catch {
      const local = getBestEntriesForMode(loadLeaderboard(), mode, limit);
      return {
        entries: local,
        top3: local.slice(0, 3),
        status: 'offline',
      };
    }
  }

  public async startRunSession(params: {
    playerId?: string;
    nickname: string;
    mode: GameMode;
    characterId: CharacterId;
    skinId: CharacterSkinId;
    showHalo?: boolean;
  }): Promise<void> {
    this.activeRun = null;
    this.lastReportedFloor = 0;
    this.completedCurrentRun = false;

    if (!this.isOnlineConfigured() || !this.apiBaseUrl) return;

    try {
      const res = await fetch(`${this.apiBaseUrl}/api/runs/start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...params,
          playerId: params.playerId ?? loadPlayerId(),
        }),
      });
      if (!res.ok) return;
      const json = (await res.json()) as {
        ok: boolean;
        runId?: string;
        runToken?: string;
      };
      if (json.ok && json.runId && json.runToken) {
        this.activeRun = { runId: json.runId, runToken: json.runToken };
      }
    } catch {
      // Offline — continue seamlessly with local fallback
    }
  }

  public async reportFloorReached(floor: number): Promise<void> {
    if (!this.activeRun || !this.isOnlineConfigured() || !this.apiBaseUrl) return;
    if (floor <= this.lastReportedFloor || floor < 1 || floor > 10) return;

    // Report sequentially in case player cleared a floor quickly
    for (let f = this.lastReportedFloor + 1; f <= floor; f++) {
      this.lastReportedFloor = f;
      try {
        await fetch(`${this.apiBaseUrl}/api/runs/checkpoint`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            runId: this.activeRun.runId,
            runToken: this.activeRun.runToken,
            floor: f,
          }),
        });
      } catch {
        break;
      }
    }
  }

  public async submitCompletion(params: {
    playerId?: string;
    nickname: string;
    elapsedMs: number;
    falls: number;
    coins: number;
    mode: GameMode;
    characterId: CharacterId;
    skinId: CharacterSkinId;
    showHalo?: boolean;
  }): Promise<{
    entries: LeaderboardEntry[];
    isNewBest: boolean;
    globalRank: number | null;
    status: LeaderboardSourceStatus;
  }> {
    // Strictly prevent duplicate submission for the same completed run
    if (this.completedCurrentRun) {
      const entries =
        this.lastSubmittedEntries.length > 0
          ? this.lastSubmittedEntries
          : getBestEntriesForMode(loadLeaderboard(), params.mode, 20);
      return {
        entries,
        isNewBest: false,
        globalRank: null,
        status: this.isOnlineConfigured() ? 'online' : 'offline',
      };
    }
    this.completedCurrentRun = true;

    const playerId = params.playerId ?? loadPlayerId();

    // Always record locally immediately for zero data loss
    const localRes = recordLeaderboardRun({
      playerId,
      nickname: params.nickname,
      timeMs: Math.round(params.elapsedMs),
      falls: params.falls,
      coins: params.coins,
      mode: params.mode,
      characterId: params.characterId,
      skinId: params.skinId,
      showHalo: params.showHalo ?? true,
    });
    const bestLocal = getBestEntriesForMode(localRes.entries, params.mode, 20);
    this.lastSubmittedEntries = bestLocal;

    if (!this.activeRun || !this.isOnlineConfigured() || !this.apiBaseUrl) {
      return {
        entries: bestLocal,
        isNewBest: localRes.isNewBest,
        globalRank: null,
        status: 'offline',
      };
    }

    const session = this.activeRun;
    this.activeRun = null;

    try {
      const res = await fetch(`${this.apiBaseUrl}/api/runs/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          runId: session.runId,
          runToken: session.runToken,
          clientElapsedMs: Math.round(params.elapsedMs),
          falls: params.falls,
          coins: params.coins,
          playerId,
          nickname: params.nickname,
          characterId: params.characterId,
          skinId: params.skinId,
          showHalo: params.showHalo ?? true,
        }),
      });
      const json = (await res.json()) as {
        ok: boolean;
        rank?: number;
      };

      const refreshed = await this.fetchLeaderboard(params.mode, 20);
      return {
        entries: refreshed.entries,
        isNewBest: localRes.isNewBest,
        globalRank: json.ok && typeof json.rank === 'number' ? json.rank : null,
        status: refreshed.status,
      };
    } catch {
      return {
        entries: getBestEntriesForMode(localRes.entries, params.mode, 20),
        isNewBest: localRes.isNewBest,
        globalRank: null,
        status: 'offline',
      };
    }
  }

  /**
   * Live-syncs a player's display name and character customization (characterId, skinId, showHalo)
   * across both local storage and the global leaderboard backend.
   */
  public async syncProfile(params: {
    playerId?: string;
    nickname: string;
    characterId: CharacterId;
    skinId: CharacterSkinId;
    showHalo: boolean;
  }): Promise<void> {
    const playerId = params.playerId ?? loadPlayerId();
    syncLocalLeaderboardProfile({
      playerId,
      nickname: params.nickname,
      characterId: params.characterId,
      skinId: params.skinId,
      showHalo: params.showHalo,
    });

    if (!this.isOnlineConfigured() || !this.apiBaseUrl) return;
    try {
      await fetch(`${this.apiBaseUrl}/api/leaderboard/profile`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerId,
          nickname: params.nickname,
          characterId: params.characterId,
          skinId: params.skinId,
          showHalo: params.showHalo,
        }),
      });
    } catch {
      // Offline — local sync already persisted cleanly
    }
  }
}
