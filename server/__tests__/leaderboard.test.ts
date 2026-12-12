import { describe, expect, it } from 'vitest';
import { LeaderboardEngine } from '../verifier';

describe('Anti-Cheat Global Leaderboard Engine', () => {
  const testConfig = {
    secret: 'unit-test-secret-key',
    minFloorDeltaMs: 1000,
    minTotalRunMs: 12000,
    maxClientDriftMs: 3000,
  };

  function runValidClimb(
    engine: LeaderboardEngine,
    nickname: string,
    perFloorMs: number,
    startTime = 1_000_000,
    mode: 'checkpoint' | 'classic' = 'checkpoint',
    characterId: 'boy' | 'girl' = 'boy'
  ) {
    const started = engine.startRun({ nickname, mode, characterId }, startTime);
    let now = startTime;
    for (let f = 1; f <= 10; f++) {
      now += perFloorMs;
      const cp = engine.recordFloorProgress(
        { runId: started.runId, runToken: started.runToken, floor: f },
        now
      );
      expect(cp.ok).toBe(true);
    }
    now += perFloorMs;
    const totalMs = now - startTime;
    return engine.completeRun(
      {
        runId: started.runId,
        runToken: started.runToken,
        clientElapsedMs: totalMs,
        falls: 2,
        coins: 35,
      },
      now
    );
  }

  it('verifies valid 10-floor runs, ranks Top 3 ascending, and updates personal best', () => {
    const engine = new LeaderboardEngine([], testConfig);

    const r1 = runValidClimb(engine, 'SkyRunner', 3000, 1_000_000, 'checkpoint', 'girl');
    const r2 = runValidClimb(engine, 'ApexPro', 2200, 2_000_000, 'checkpoint', 'boy');
    const r3 = runValidClimb(engine, 'ZenClimber', 2600, 3_000_000, 'checkpoint', 'girl');
    const r4 = runValidClimb(engine, 'SlowStarter', 4500, 4_000_000, 'checkpoint', 'boy');

    expect(r1.ok && r2.ok && r3.ok && r4.ok).toBe(true);

    const top3 = engine.getLeaderboard('checkpoint', 3);
    expect(top3.map((e) => e.nickname)).toEqual([
      'ApexPro',
      'ZenClimber',
      'SkyRunner',
    ]);
    expect(top3[0].timeMs).toBeLessThan(top3[1].timeMs);
    expect(top3[1].timeMs).toBeLessThan(top3[2].timeMs);

    // Personal best improvement replaces old slower time without duplicating player
    const improved = runValidClimb(engine, 'SkyRunner', 1800, 5_000_000, 'checkpoint', 'girl');
    expect(improved.ok).toBe(true);
    expect(improved.rank).toBe(1);
    const updatedBoard = engine.getLeaderboard('checkpoint', 10);
    expect(updatedBoard.filter((e) => e.nickname === 'SkyRunner').length).toBe(1);
    expect(updatedBoard[0].nickname).toBe('SkyRunner');
  });

  it('rejects forged tokens, skipped floors, impossible speeds, and duplicate run replays', () => {
    const engine = new LeaderboardEngine([], testConfig);
    const t0 = 1_000_000;
    const started = engine.startRun({ nickname: 'Hacker', mode: 'checkpoint' }, t0);

    // 1. Forged HMAC token
    const forged = engine.recordFloorProgress(
      { runId: started.runId, runToken: 'deadbeef', floor: 1 },
      t0 + 2000
    );
    expect(forged.ok).toBe(false);
    expect(forged.error).toBe('INVALID_RUN_TOKEN');

    // 2. Skipped floor (jumping straight from 0 to 5)
    const skipped = engine.recordFloorProgress(
      { runId: started.runId, runToken: started.runToken, floor: 5 },
      t0 + 2000
    );
    expect(skipped.ok).toBe(false);
    expect(skipped.error).toBe('SKIPPED_FLOOR_DETECTED');

    // 3. Impossible floor traversal speed (< minFloorDeltaMs)
    const tooFast = engine.recordFloorProgress(
      { runId: started.runId, runToken: started.runToken, floor: 1 },
      t0 + 150
    );
    expect(tooFast.ok).toBe(false);
    expect(tooFast.error).toBe('IMPOSSIBLE_FLOOR_SPEED');

    // 4. Incomplete sequence completion attempt
    const premature = engine.completeRun(
      {
        runId: started.runId,
        runToken: started.runToken,
        clientElapsedMs: 20000,
        falls: 0,
      },
      t0 + 20000
    );
    expect(premature.ok).toBe(false);
    expect(premature.error).toBe('INCOMPLETE_FLOOR_SEQUENCE');

    // 5. Duplicate submission replay for same runId
    const valid = engine.startRun({ nickname: 'FairPlayer', mode: 'classic' }, t0);
    let now = t0;
    for (let f = 1; f <= 10; f++) {
      now += 2000;
      engine.recordFloorProgress({ runId: valid.runId, runToken: valid.runToken, floor: f }, now);
    }
    now += 2000;
    const first = engine.completeRun(
      { runId: valid.runId, runToken: valid.runToken, clientElapsedMs: now - t0, falls: 1 },
      now
    );
    expect(first.ok).toBe(true);

    const replay = engine.completeRun(
      { runId: valid.runId, runToken: valid.runToken, clientElapsedMs: now - t0, falls: 1 },
      now + 500
    );
    expect(replay.ok).toBe(false);
    expect(replay.error).toBe('DUPLICATE_SUBMISSION');
  });
});
