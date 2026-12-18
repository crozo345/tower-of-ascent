import { describe, it, expect, beforeEach } from 'vitest';
import { Economy } from '../economy';
import { LeaderboardEngine, WEEKLY_WINDOW_MS } from '../verifier';
import {
  JACKET_STYLES,
  OUTFIT_COLORS,
  PANTS_STYLES,
  SHOE_STYLES,
  SHORTS_STYLES,
  TSHIRT_STYLES,
  getDefaultOutfit,
  outfitSignature,
  sanitizeOutfit,
  type CharacterOutfit,
} from '../../src/game/outfit';

describe('Character Customization Catalog & Sanitization', () => {
  it('provides multiple FREE styles and colors across all 5 categories', () => {
    expect(TSHIRT_STYLES.length).toBeGreaterThanOrEqual(4);
    expect(JACKET_STYLES.length).toBeGreaterThanOrEqual(4);
    expect(SHORTS_STYLES.length).toBeGreaterThanOrEqual(3);
    expect(PANTS_STYLES.length).toBeGreaterThanOrEqual(4);
    expect(SHOE_STYLES.length).toBeGreaterThanOrEqual(4);
    expect(OUTFIT_COLORS.length).toBeGreaterThanOrEqual(10);
  });

  it('sanitizes valid outfits across all 5 categories and rejects invalid values', () => {
    const valid: CharacterOutfit = {
      tshirtStyle: 'graphic',
      tshirtColor: '#dc2626',
      jacketStyle: 'hoodie',
      jacketColor: '#0f172a',
      bottomType: 'shorts',
      shortsStyle: 'cargo',
      shortsColor: '#334155',
      pantsStyle: 'joggers',
      pantsColor: '#1e3a8a',
      shoeStyle: 'boots',
      shoeColor: '#d97706',
    };
    const cleaned = sanitizeOutfit(valid, 'boy');
    expect(cleaned).toEqual(valid);
    expect(outfitSignature(cleaned)).not.toEqual(outfitSignature(getDefaultOutfit('boy')));

    const dirty = sanitizeOutfit(
      {
        tshirtStyle: 'nonexistent',
        tshirtColor: 'javascript:alert(1)',
        jacketStyle: 'varsity',
        jacketColor: '#16a34a',
        bottomType: 'pants',
        pantsStyle: 'jeans',
        pantsColor: '#2563eb',
        shoeStyle: 'runners',
        shoeColor: '#ef4444',
      },
      'girl'
    );
    const fallback = getDefaultOutfit('girl');
    expect(dirty.tshirtStyle).toBe(fallback.tshirtStyle);
    expect(dirty.tshirtColor).toBe(fallback.tshirtColor);
    expect(dirty.jacketStyle).toBe('varsity');
    expect(dirty.jacketColor).toBe('#16a34a');
    expect(dirty.bottomType).toBe('pants');
    expect(dirty.pantsStyle).toBe('jeans');
    expect(dirty.shoeStyle).toBe('runners');
  });
});

describe('Optional Account Registration, Login & Outfit Persistence', () => {
  let eco: Economy;

  beforeEach(() => {
    eco = new Economy(':memory:');
  });

  it('upgrades a guest account on registration while preserving coins, inventory, XP & outfit', () => {
    const guest = eco.identify()!;
    eco.ensureName(guest.id, 'GuestRunner');
    eco.grantDevCoins(guest.id, 240);
    eco.unlockFree(guest.id, 'slap_fire');
    eco.recordProgress(guest.id, { type: 'victory', timeSec: 95, falls: 0 });

    const customOutfit: CharacterOutfit = {
      ...getDefaultOutfit('boy'),
      tshirtStyle: 'stripe',
      tshirtColor: '#ef4444',
      jacketStyle: 'bomber',
      jacketColor: '#111827',
      bottomType: 'shorts',
      shortsStyle: 'sport',
      shortsColor: '#2563eb',
      shoeStyle: 'hightops',
      shoeColor: '#f8fafc',
    };

    const reg = eco.registerAccount('SkyHero99', 'StrongPass123', guest.token, customOutfit);
    expect(reg.ok).toBe(true);
    if (!reg.ok) return;

    expect(reg.username).toBe('SkyHero99');
    expect(reg.account.coins).toBe(240);
    expect(reg.account.owned).toContain('slap_fire');
    expect(reg.progression.totalWins).toBe(1);
    expect(reg.account.outfit).toEqual(customOutfit);

    // Duplicate username (case-insensitive) must be rejected
    const dup = eco.registerAccount('skyhero99', 'AnotherPass123');
    expect(dup.ok).toBe(false);
    if (!dup.ok) expect(dup.error).toBe('username_taken');

    // Wrong password must fail login
    const badLogin = eco.loginAccount('SkyHero99', 'WrongPass');
    expect(badLogin.ok).toBe(false);
    if (!badLogin.ok) expect(badLogin.error).toBe('invalid_credentials');

    // Correct login recovers exact progress and outfit with a fresh token
    const login = eco.loginAccount('SkyHero99', 'StrongPass123');
    expect(login.ok).toBe(true);
    if (!login.ok) return;
    expect(login.account.coins).toBe(240);
    expect(login.account.owned).toContain('slap_fire');
    expect(login.progression.totalWins).toBe(1);
    expect(login.account.outfit).toEqual(customOutfit);

    // Updating outfit via authenticated session persists on subsequent reads
    const updatedOutfit: CharacterOutfit = {
      ...customOutfit,
      jacketStyle: 'varsity',
      jacketColor: '#7c3aed',
      bottomType: 'pants',
      pantsStyle: 'cargo',
      pantsColor: '#1e293b',
    };
    const saved = eco.saveOutfit(login.id, updatedOutfit);
    expect(saved).toEqual(updatedOutfit);

    const profile = eco.getAuthProfile(login.token);
    expect(profile?.username).toBe('SkyHero99');
    expect(profile?.outfit).toEqual(updatedOutfit);
  });

  it('validates username format and password strength', () => {
    const shortUser = eco.registerAccount('ab', 'password123');
    expect(shortUser.ok).toBe(false);
    if (!shortUser.ok) expect(shortUser.error).toBe('invalid_username');

    const weakPass = eco.registerAccount('ValidUser', '123');
    expect(weakPass.ok).toBe(false);
    if (!weakPass.ok) expect(weakPass.error).toBe('weak_password');
  });
});

describe('Weekly vs All-Time Leaderboard & Custom Outfit Sync', () => {
  it('separates Weekly Top 3 (last 7 days) from All-Time Legends and syncs player outfits', () => {
    const now = Date.parse('2026-12-18T12:00:00Z');
    const oldMs = now - WEEKLY_WINDOW_MS - 48 * 3600 * 1000; // 9 days ago
    const recentMs = now - 12 * 3600 * 1000; // 12 hours ago

    const engine = new LeaderboardEngine([], {
      minFloorDeltaMs: 100,
      minTotalRunMs: 1000,
      maxClientDriftMs: 5000,
    });

    const oldOutfit: CharacterOutfit = {
      ...getDefaultOutfit('boy'),
      jacketStyle: 'varsity',
      jacketColor: '#0ea5e9',
      shoeStyle: 'runners',
      shoeColor: '#facc15',
    };

    // Old All-Time Record (9 days ago) — fastest overall (15s)
    const rOld = engine.startRun(
      { playerId: 'player-old-legend', nickname: 'OldLegend', mode: 'checkpoint', characterId: 'boy', outfit: oldOutfit },
      oldMs
    );
    for (let f = 1; f <= 10; f++) {
      engine.recordFloorProgress({ runId: rOld.runId, runToken: rOld.runToken, floor: f }, oldMs + f * 1500);
    }
    const cOld = engine.completeRun(
      { runId: rOld.runId, runToken: rOld.runToken, clientElapsedMs: 15000, falls: 0, outfit: oldOutfit },
      oldMs + 15000
    );
    expect(cOld.ok).toBe(true);

    // Recent Weekly Run (12 hours ago) — 22s
    const rWeek = engine.startRun(
      { playerId: 'player-week-champ', nickname: 'WeekChamp', mode: 'checkpoint', characterId: 'girl', outfit: getDefaultOutfit('girl') },
      recentMs
    );
    for (let f = 1; f <= 10; f++) {
      engine.recordFloorProgress({ runId: rWeek.runId, runToken: rWeek.runToken, floor: f }, recentMs + f * 2200);
    }
    const cWeek = engine.completeRun(
      { runId: rWeek.runId, runToken: rWeek.runToken, clientElapsedMs: 22000, falls: 1 },
      recentMs + 22000
    );
    expect(cWeek.ok).toBe(true);

    // Weekly Leaderboard ONLY contains WeekChamp (OldLegend is >7 days old)
    const weekly = engine.getLeaderboard('checkpoint', 10, 'weekly', now);
    expect(weekly.map((e) => e.nickname)).toEqual(['WeekChamp']);

    // All-Time Leaderboard contains BOTH, ranked fastest first!
    const allTime = engine.getLeaderboard('checkpoint', 10, 'alltime', now);
    expect(allTime.map((e) => e.nickname)).toEqual(['OldLegend', 'WeekChamp']);
    expect(allTime[0].outfit?.jacketStyle).toBe('varsity');

    // Syncing a new custom outfit updates the leaderboard record immediately!
    const nextOutfit: CharacterOutfit = {
      ...getDefaultOutfit('girl'),
      tshirtStyle: 'graphic',
      tshirtColor: '#14b8a6',
      jacketStyle: 'hoodie',
      jacketColor: '#7c3aed',
      bottomType: 'shorts',
      shortsStyle: 'cargo',
      shortsColor: '#1e293b',
      shoeStyle: 'hightops',
      shoeColor: '#facc15',
    };
    const sync = engine.syncPlayerProfile({
      playerId: 'player-week-champ',
      nickname: 'WeekChamp',
      characterId: 'girl',
      outfit: nextOutfit,
    });
    expect(sync.ok).toBe(true);
    expect(sync.updated).toBe(1);

    const refreshedWeekly = engine.getLeaderboard('checkpoint', 10, 'weekly', now);
    expect(refreshedWeekly[0].outfit).toEqual(nextOutfit);
  });
});
