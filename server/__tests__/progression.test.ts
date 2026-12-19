import { describe, expect, it } from 'vitest';
import { Economy } from '../economy';
import {
  computeLevelFromXp,
  getDailyMissionsForDay,
  xpRequiredForLevel,
} from '../../src/social/progression';
import { Runner, createObstacleWorld } from '../room';

describe('TASK 06 — Progression, XP, Daily Missions, Achievements & Titles', () => {
  it('computes a smooth, balanced XP curve with accurate level-up boundaries', () => {
    const req1 = xpRequiredForLevel(1);
    const req2 = xpRequiredForLevel(2);
    expect(req1).toBe(120);
    expect(req2).toBeGreaterThan(req1);

    expect(computeLevelFromXp(0)).toEqual({ level: 1, xpIntoLevel: 0, xpForNextLevel: req1 });
    expect(computeLevelFromXp(req1)).toEqual({ level: 2, xpIntoLevel: 0, xpForNextLevel: req2 });
    expect(computeLevelFromXp(req1 + 45)).toEqual({ level: 2, xpIntoLevel: 45, xpForNextLevel: req2 });
  });

  it('generates deterministic varied daily missions per UTC day', () => {
    const d1 = getDailyMissionsForDay('2026-12-18');
    const d2 = getDailyMissionsForDay('2026-12-18');
    expect(d1.length).toBe(5);
    expect(d1.map((m) => m.id)).toEqual(d2.map((m) => m.id));
    expect(d1.some((m) => m.id === 'daily_coins_10')).toBe(true);
    expect(d1.some((m) => m.id === 'daily_slap_3')).toBe(true);
    expect(d1.some((m) => m.id === 'daily_tower_win')).toBe(true);
  });

  it('initializes progression safely without disturbing existing player coins or inventory', () => {
    const db = new Economy(':memory:');
    const player = db.identify()!;
    for (let i = 0; i < 80; i++) db.collect(player.id, `c:${i}`);
    expect(db.buy(player.id, 'hook')).toBe(true);
    const before = db.account(player.id);

    const prog = db.getProgression(player.id);
    expect(prog.level).toBe(1);
    expect(prog.xp).toBe(0);
    expect(prog.activeTitle).toBe('rookie');
    expect(prog.unlockedTitles).toContain('rookie');
    expect(prog.missions.length).toBe(5);

    // Existing account data untouched!
    const after = db.account(player.id);
    expect(after.coins).toBe(before.coins);
    expect(after.owned).toEqual(before.owned);
    db.db.close();
  });

  it('tracks live XP, daily missions, prevents duplicate claims, unlocks achievements & validates titles', () => {
    const db = new Economy(':memory:');
    const player = db.identify()!;
    const dayMs = Date.parse('2026-12-18T12:00:00Z');

    // Collect 10 coins -> completes daily_coins_10 + unlocks ach_first_coin
    for (let i = 0; i < 10; i++) {
      db.collect(player.id, `c:${i}`);
      db.recordProgress(player.id, { type: 'coin' }, dayMs);
    }
    const snapCoins = db.getProgression(player.id, dayMs);
    expect(snapCoins.totalCoinsCollected).toBe(10);
    expect(snapCoins.xp).toBe(80);
    expect(snapCoins.missions.find((m) => m.id === 'daily_coins_10')?.completed).toBe(true);
    expect(snapCoins.achievements.find((a) => a.id === 'ach_first_coin')?.unlocked).toBe(true);

    // Cannot equip locked legendary title before earning it!
    expect(db.setTitle(player.id, 'legend').ok).toBe(false);

    // Claim daily_coins_10 ONCE -> credits XP + Coins atomically, 2nd claim MUST FAIL!
    const coinsBefore = db.account(player.id).coins;
    const claim1 = db.claimMission(player.id, 'daily_coins_10', dayMs);
    expect(claim1.ok).toBe(true);
    if (claim1.ok) {
      expect(claim1.coinGained).toBe(25);
      expect(claim1.xpGained).toBe(80);
      expect(claim1.leveledUp).toBe(true); // 80 + 80 = 160 >= 120 -> Level 2!
      expect(claim1.newLevel).toBe(2);
      expect(claim1.account.coins).toBe(coinsBefore + 25);
    }
    expect(db.claimMission(player.id, 'daily_coins_10', dayMs).ok).toBe(false);

    // Claim ach_first_coin ONCE -> 2nd claim MUST FAIL!
    expect(db.claimAchievement(player.id, 'ach_first_coin', dayMs).ok).toBe(true);
    expect(db.claimAchievement(player.id, 'ach_first_coin', dayMs).ok).toBe(false);

    // Visit Fire Volcano + reach Floor 5 -> unlocks ach_explorer + blaze_runner title!
    db.recordProgress(player.id, { type: 'fire_volcano' }, dayMs);
    db.recordProgress(player.id, { type: 'floor', floor: 5 }, dayMs);
    const snapExp = db.getProgression(player.id, dayMs);
    expect(snapExp.achievements.find((a) => a.id === 'ach_explorer')?.unlocked).toBe(true);
    expect(snapExp.unlockedTitles).toContain('blaze_runner');
    expect(db.setTitle(player.id, 'blaze_runner').ok).toBe(true);
    expect(db.getProgression(player.id, dayMs).activeTitle).toBe('blaze_runner');

    // Victory with 0 falls & 145s -> unlocks first_climb, speedrunner, no_falls!
    const vRes = db.recordProgress(player.id, { type: 'victory', timeSec: 145, falls: 0 }, dayMs);
    expect(vRes.unlockedAchievements).toContain('ach_first_climb');
    expect(vRes.unlockedAchievements).toContain('ach_speedrunner');
    expect(vRes.unlockedAchievements).toContain('ach_no_falls');
    expect(vRes.snapshot.bestTimeSec).toBe(145);
    expect(vRes.snapshot.totalWins).toBe(1);
    expect(vRes.snapshot.unlockedTitles).toContain('legend');
    db.db.close();
  });

  it('allows client-auth state packets inside Fire Slap Volcano (X=+62, Z=+24) without clamping back to X=22', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const r = new Runner(db.identify()!.id, 'VolcanoTester', 'boy', db, () => {}, false, world);
    r.message({ type: 'state', p: [62, 0.55, 24], v: [0, 0, 0], yaw: Math.PI, ground: true, paused: false }, [r]);
    expect(r.player.position.x).toBeCloseTo(62, 1);
    expect(r.player.position.z).toBeCloseTo(24, 1);
    db.db.close();
  });

  it('allows claiming completed missions, achievements & equipping titles while Progression modal pauses player movement', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const sent: Record<string, unknown>[] = [];
    const r = new Runner(db.identify()!.id, 'ClaimTester', 'boy', db, (m) => sent.push(m as Record<string, unknown>), false, world);

    // Complete Coin Rush (10 coins) -> also unlocks ach_first_coin
    for (let i = 0; i < 10; i++) {
      db.recordProgress(r.id, { type: 'coin' });
    }

    // Opening Progression modal sends state with paused: true!
    r.message({ type: 'state', p: [0, 0.55, 2.5], v: [0, 0, 0], yaw: 0, ground: true, paused: true }, [r]);
    expect(r.paused).toBe(true);

    // Claim daily_coins_10 while paused -> MUST succeed and credit coins + XP!
    const coinsBefore = db.account(r.id).coins;
    r.message({ type: 'claimMission', missionId: 'daily_coins_10' }, [r]);
    expect(db.account(r.id).coins).toBe(coinsBefore + 25);
    expect(db.getProgression(r.id).missions.find((m) => m.id === 'daily_coins_10')?.claimed).toBe(true);

    // Claim ach_first_coin while paused -> MUST succeed and credit coins (+15) + XP!
    const coinsAfterMission = db.account(r.id).coins;
    r.message({ type: 'claimAchievement', achId: 'ach_first_coin' }, [r]);
    expect(db.account(r.id).coins).toBe(coinsAfterMission + 15);
    expect(db.getProgression(r.id).achievements.find((a) => a.id === 'ach_first_coin')?.claimed).toBe(true);

    // Duplicate claim while paused -> MUST NOT credit again!
    r.message({ type: 'claimMission', missionId: 'daily_coins_10' }, [r]);
    expect(db.account(r.id).coins).toBe(coinsAfterMission + 15);
    db.db.close();
  });
});
