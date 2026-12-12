import crypto from 'node:crypto';

export interface ActiveRunSession {
  runId: string;
  token: string;
  nickname: string;
  mode: 'checkpoint' | 'classic';
  characterId: 'boy' | 'girl';
  skinId: string;
  serverStartMs: number;
  lastCheckpointFloor: number;
  lastCheckpointMs: number;
  floorsCleared: number[];
  completed: boolean;
}

export interface StoredLeaderboardRecord {
  id: string;
  runId: string;
  nickname: string;
  timeMs: number;
  falls: number;
  coins: number;
  mode: 'checkpoint' | 'classic';
  characterId: 'boy' | 'girl';
  skinId: string;
  dateIso: string;
}

export interface VerifierConfig {
  secret: string;
  minFloorDeltaMs: number;
  minTotalRunMs: number;
  maxClientDriftMs: number;
}

export const DEFAULT_VERIFIER_CONFIG: VerifierConfig = {
  secret:
    process.env.LEADERBOARD_SECRET ||
    'dev-only-tower-of-ascent-hmac-key-replace-in-prod',
  // Minimum physically plausible time per 32u floor (in production ~14s; overridable in unit tests)
  minFloorDeltaMs: Number(process.env.MIN_FLOOR_DELTA_MS ?? 4000),
  // Minimum physically plausible full 320u 10-floor clear (in production ~120s; overridable in unit tests)
  minTotalRunMs: Number(process.env.MIN_TOTAL_RUN_MS ?? 60000),
  // Max tolerated client vs server wall-clock drift (e.g. pause exclusions or latency)
  maxClientDriftMs: Number(process.env.MAX_CLIENT_DRIFT_MS ?? 15000),
};

export function sanitizeAlias(raw: unknown): string {
  if (typeof raw !== 'string') return 'Climber';
  const clean = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 16);
  return clean.length >= 2 ? clean : 'Climber';
}

export function signRunId(runId: string, secret: string): string {
  return crypto.createHmac('sha256', secret).update(runId).digest('hex');
}

export function verifyRunToken(
  runId: string,
  token: string,
  secret: string
): boolean {
  if (!runId || !token) return false;
  const expected = signRunId(runId, secret);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(token, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/**
 * Pure Anti-Cheat Run Session & Leaderboard Engine.
 * Independently unit-testable and portable across Node HTTP, Vercel Functions,
 * Cloudflare Workers, or Supabase Edge Functions.
 */
export class LeaderboardEngine {
  private readonly sessions = new Map<string, ActiveRunSession>();
  private records: StoredLeaderboardRecord[];
  private readonly config: VerifierConfig;

  constructor(
    initialRecords: StoredLeaderboardRecord[] = [],
    config: Partial<VerifierConfig> = {}
  ) {
    this.records = [...initialRecords];
    this.config = { ...DEFAULT_VERIFIER_CONFIG, ...config };
  }

  public getRecords(): StoredLeaderboardRecord[] {
    return this.records;
  }

  public startRun(
    params: {
      nickname?: string;
      mode?: string;
      characterId?: string;
      skinId?: string;
    },
    nowMs = Date.now()
  ): { runId: string; runToken: string; serverStartMs: number; nickname: string } {
    const runId = crypto.randomUUID();
    const runToken = signRunId(runId, this.config.secret);
    const mode = params.mode === 'classic' ? 'classic' : 'checkpoint';
    const characterId = params.characterId === 'girl' ? 'girl' : 'boy';
    const skinId = typeof params.skinId === 'string' ? params.skinId.slice(0, 16) : 'crimson';
    const nickname = sanitizeAlias(params.nickname);

    this.sessions.set(runId, {
      runId,
      token: runToken,
      nickname,
      mode,
      characterId,
      skinId,
      serverStartMs: nowMs,
      lastCheckpointFloor: 0,
      lastCheckpointMs: nowMs,
      floorsCleared: [],
      completed: false,
    });

    // Prune stale sessions older than 3 hours
    if (this.sessions.size > 5000) {
      const cutoff = nowMs - 3 * 60 * 60 * 1000;
      for (const [id, sess] of this.sessions.entries()) {
        if (sess.serverStartMs < cutoff) this.sessions.delete(id);
      }
    }

    return { runId, runToken, serverStartMs: nowMs, nickname };
  }

  public recordFloorProgress(
    params: {
      runId: string;
      runToken: string;
      floor: number;
    },
    nowMs = Date.now()
  ): { ok: boolean; error?: string; floorsCleared?: number[] } {
    if (!verifyRunToken(params.runId, params.runToken, this.config.secret)) {
      return { ok: false, error: 'INVALID_RUN_TOKEN' };
    }
    const session = this.sessions.get(params.runId);
    if (!session) return { ok: false, error: 'RUN_NOT_FOUND' };
    if (session.completed) return { ok: false, error: 'RUN_ALREADY_COMPLETED' };

    const floor = Math.floor(Number(params.floor));
    if (!Number.isFinite(floor) || floor < 1 || floor > 10) {
      return { ok: false, error: 'INVALID_FLOOR_NUMBER' };
    }

    // Enforce monotonic sequential progression (cannot skip floors!)
    if (floor > session.lastCheckpointFloor + 1) {
      return { ok: false, error: 'SKIPPED_FLOOR_DETECTED' };
    }
    if (floor <= session.lastCheckpointFloor) {
      // Idempotent re-report of same or earlier floor
      return { ok: true, floorsCleared: session.floorsCleared };
    }

    // Verify physically plausible traversal time since previous floor
    const deltaMs = nowMs - session.lastCheckpointMs;
    if (deltaMs < this.config.minFloorDeltaMs) {
      return { ok: false, error: 'IMPOSSIBLE_FLOOR_SPEED' };
    }

    session.lastCheckpointFloor = floor;
    session.lastCheckpointMs = nowMs;
    session.floorsCleared.push(floor);
    return { ok: true, floorsCleared: session.floorsCleared };
  }

  public completeRun(
    params: {
      runId: string;
      runToken: string;
      clientElapsedMs: number;
      falls: number;
      coins?: number;
      nickname?: string;
    },
    nowMs = Date.now()
  ): {
    ok: boolean;
    error?: string;
    record?: StoredLeaderboardRecord;
    rank?: number;
    top3?: StoredLeaderboardRecord[];
  } {
    if (!verifyRunToken(params.runId, params.runToken, this.config.secret)) {
      return { ok: false, error: 'INVALID_RUN_TOKEN' };
    }
    const session = this.sessions.get(params.runId);
    if (!session) return { ok: false, error: 'RUN_NOT_FOUND' };
    if (session.completed) return { ok: false, error: 'DUPLICATE_SUBMISSION' };

    // Verify all 10 floors were cleared sequentially!
    if (session.lastCheckpointFloor < 10 || session.floorsCleared.length < 10) {
      return { ok: false, error: 'INCOMPLETE_FLOOR_SEQUENCE' };
    }

    const serverElapsedMs = Math.max(0, nowMs - session.serverStartMs);
    if (serverElapsedMs < this.config.minTotalRunMs) {
      return { ok: false, error: 'IMPOSSIBLE_COMPLETION_TIME' };
    }

    const clientMs = Math.floor(Number(params.clientElapsedMs));
    if (!Number.isFinite(clientMs) || clientMs < this.config.minTotalRunMs) {
      return { ok: false, error: 'INVALID_CLIENT_TIME' };
    }

    // Never trust client time if faster than server elapsed time beyond drift margin
    // (Client time may be slightly less than wall-clock only if paused; clamp authoritatively!)
    if (clientMs > serverElapsedMs + this.config.maxClientDriftMs) {
      return { ok: false, error: 'TIME_DRIFT_REJECTED' };
    }
    // Authoritative recorded time: max of client time and minimum credible server bound
    const authoritativeMs = Math.max(
      this.config.minTotalRunMs,
      Math.min(serverElapsedMs, Math.max(clientMs, serverElapsedMs - this.config.maxClientDriftMs))
    );

    session.completed = true;
    const nickname = params.nickname
      ? sanitizeAlias(params.nickname)
      : session.nickname;
    const falls = Math.max(0, Math.min(9999, Math.floor(Number(params.falls) || 0)));
    const coins = Math.max(0, Math.min(500, Math.floor(Number(params.coins) || 0)));

    const newRecord: StoredLeaderboardRecord = {
      id: crypto.randomUUID(),
      runId: session.runId,
      nickname,
      timeMs: authoritativeMs,
      falls,
      coins,
      mode: session.mode,
      characterId: session.characterId,
      skinId: session.skinId,
      dateIso: new Date(nowMs).toISOString(),
    };

    // Update player's personal best for this mode if improved (prevents spam flooding)
    const existingIdx = this.records.findIndex(
      (r) =>
        r.mode === session.mode &&
        r.nickname.toLowerCase() === nickname.toLowerCase()
    );
    if (existingIdx >= 0) {
      if (newRecord.timeMs < this.records[existingIdx].timeMs) {
        this.records[existingIdx] = newRecord;
      }
    } else {
      this.records.push(newRecord);
    }

    const sortedMode = this.getLeaderboard(session.mode, 100);
    const rank =
      sortedMode.findIndex(
        (r) => r.nickname.toLowerCase() === nickname.toLowerCase()
      ) + 1;

    return {
      ok: true,
      record: newRecord,
      rank: rank > 0 ? rank : sortedMode.length,
      top3: sortedMode.slice(0, 3),
    };
  }

  public getLeaderboard(
    mode: 'checkpoint' | 'classic',
    limit = 20
  ): StoredLeaderboardRecord[] {
    const safeLimit = Math.max(1, Math.min(100, Math.floor(limit)));
    return this.records
      .filter((r) => r.mode === mode)
      .sort((a, b) => a.timeMs - b.timeMs)
      .slice(0, safeLimit);
  }
}
