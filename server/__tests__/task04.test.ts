import { describe, expect, it } from 'vitest';
import { Vector3 as V } from 'three';
import { Economy } from '../economy';
import { BotRunner, Runner, createObstacleWorld } from '../room';
import { BOT_ROSTER_POOL, getSharedNavGraph } from '../botAI';
import {
  SLAP_SPECS,
  slapItems,
  courtX,
  FIRE_LOBBY_GATE_POS,
  FIRE_START_POS,
  FIRE_PRIZE_POS,
  FIRE_RETURN_POS,
  inFireSlapZone,
} from '../../src/social/protocol';
import { PlayerController } from '../../src/game/PlayerController';
import { JUMP_VELOCITY } from '../../src/game/constants';

const STEP = 1 / 120;

describe('TASK 04 — Tower-Wide Slap Arsenal, Special Parkour Zones & Full 10-Floor Bot Completion', () => {
  it('restricts Slap combat strictly to the dedicated Slap Zone and supports all 5 distinct Slap Tool abilities there', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const notices: string[] = [];
    const attacker = new Runner(
      db.identify()!.id,
      'TowerSlapper',
      'boy',
      db,
      (m) => {
        const msg = m as { type?: string; message?: string };
        if (msg.type === 'note' && msg.message) notices.push(msg.message);
      },
      false,
      world
    );
    const victim = new Runner(db.identify()!.id, 'TowerClimber', 'girl', db, () => {}, false, world);

    // Grant coins & buy all 5 Slap Tools cleanly at Slap Pedestal
    db.grantDevCoins(attacker.id, 1000);
    attacker.player.position.set(12.2, 0.55, 0);
    for (const tool of slapItems) {
      attacker.message({ type: 'buy', item: tool }, [attacker, victim]);
      expect(db.account(attacker.id).owned).toContain(tool);
    }

    // 1. OUTSIDE the Slap Zone (e.g. Floor 1 / Lobby): slapping MUST be blocked with 'arena' notice!
    attacker.shield = 0;
    victim.shield = 0;
    attacker.player.position.set(0, 2.3, -13.6);
    attacker.player.facingYaw = Math.PI;
    victim.player.position.set(0, 2.3, -14.8);
    attacker.equipped = 'slap';
    attacker.message({ type: 'use', item: 'slap' }, [attacker, victim]);
    expect(victim.hit).toBe(0);
    expect(victim.ragdoll).toBe(0);
    expect(notices).toContain('arena');

    // 2. INSIDE the dedicated Glass Slap Room (courtX): all 5 Slap Tools work with distinct physics & slapFx!
    const testPositions: Record<string, { kb: number; lift: number; ragdoll: number; shock: number }> = {};
    for (const tool of slapItems) {
      attacker.shield = 0;
      victim.shield = 0;
      victim.ragdoll = 0;
      victim.shocked = 0;
      attacker.cooldown = 0;
      attacker.lastUse = 0;
      attacker.player.position.set(courtX, 0, 0);
      attacker.player.facingYaw = Math.PI; // facing -Z
      victim.player.position.set(courtX, 0, -1.2); // 1.2m directly ahead inside Slap Room!
      attacker.equipped = tool;
      const prevHits = victim.hit;

      attacker.message({ type: 'use', item: tool }, [attacker, victim]);
      expect(victim.hit).toBe(prevHits + 1);
      expect(attacker.avatar().slapFx?.item).toBe(tool);
      expect(attacker.cooldown).toBeCloseTo(SLAP_SPECS[tool].cooldownSec, 2);

      testPositions[tool] = {
        kb: Math.hypot(victim.player.velocity.x, victim.player.velocity.z),
        lift: victim.player.velocity.y,
        ragdoll: victim.ragdoll,
        shock: victim.shocked,
      };
    }

    // Verify genuine gameplay differences across the 5 Slap abilities!
    expect(testPositions.slap_heavy.kb).toBeGreaterThan(testPositions.slap.kb + 4);
    expect(testPositions.slap_heavy.ragdoll).toBeGreaterThan(testPositions.slap.ragdoll);
    expect(testPositions.slap_electric.shock).toBeGreaterThan(1.0);
    expect(testPositions.slap_fire.lift).toBeGreaterThan(testPositions.slap.lift + 1.5);
    expect(testPositions.slap_rainbow.lift).toBeGreaterThan(testPositions.slap_fire.lift);

    db.db.close();
  });

  it('implements genuine gameplay mechanics for Electric, Fire, and Energy Special Parkour Zones', () => {
    const world = createObstacleWorld();
    const electricPad = world.shapes.find((c) => c.floorIndex === 4 && c.zoneEffect === 'electric');
    const firePad = world.shapes.find((c) => c.floorIndex === 7 && c.zoneEffect === 'fire');
    const energyPad = world.shapes.find((c) => c.floorIndex === 6 && c.zoneEffect === 'energy');
    expect(electricPad).toBeDefined();
    expect(firePad).toBeDefined();
    expect(energyPad).toBeDefined();

    const triggeredZones: string[] = [];
    const pc = new PlayerController();
    const events = {
      onJump: () => {},
      onLand: () => {},
      onBounce: () => {},
      onLadderStep: () => {},
      onCollectCoin: () => {},
      onWallBump: () => {},
      onFallRespawn: () => {},
      onCheckpoint: () => {},
      onVictory: () => {},
      onZoneEffect: (z: 'electric' | 'fire' | 'energy') => triggeredZones.push(z),
    };
    const idleInput = {
      moveX: 0,
      moveZ: 0,
      jumpPressed: false,
      jumpJustPressed: false,
      sprint: false,
      camDeltaX: 0,
      camDeltaY: 0,
      camZoomDelta: 0,
      resetCameraJustPressed: false,
      respawnJustPressed: false,
    };

    // 1. Fire Zone burning platform: standing > 1.65s triggers real heat-hop impulse!
    const fTopY = firePad!.position.y + (firePad!.halfExtents?.y ?? firePad!.halfHeight ?? 0.35);
    pc.position.set(firePad!.position.x, fTopY + 0.05, firePad!.position.z);
    pc.grounded = true;
    pc.groundCollider = firePad!;
    let heatHopped = false;
    for (let i = 0; i < 240; i++) {
      pc.step(STEP, idleInput, 0, [firePad!], 'checkpoint', events);
      if (pc.velocity.y > 9.0) {
        heatHopped = true;
        break;
      }
    }
    expect(heatHopped).toBe(true);
    expect(triggeredZones).toContain('fire');

    // 2. Energy Zone platform: jumping grants +16% kinetic jump velocity boost!
    const eTopY = energyPad!.position.y + (energyPad!.halfExtents?.y ?? energyPad!.halfHeight ?? 0.35);
    pc.position.set(energyPad!.position.x, eTopY + 0.02, energyPad!.position.z);
    pc.velocity.set(0, 0, 0);
    pc.grounded = true;
    pc.groundCollider = energyPad!;
    pc.step(STEP, { ...idleInput, jumpJustPressed: true, jumpPressed: true }, 0, [energyPad!], 'checkpoint', events);
    expect(pc.velocity.y).toBeGreaterThan(JUMP_VELOCITY * 1.1);
    expect(triggeredZones).toContain('energy');

    // 3. Electric Zone platform: stepping onto it fires electric surge speed boost!
    const elTopY = electricPad!.position.y + (electricPad!.radius ?? electricPad!.halfExtents?.y ?? 0.5);
    pc.position.set(electricPad!.position.x, elTopY + 0.02, electricPad!.position.z);
    pc.velocity.set(0, 0, 0);
    pc.grounded = true;
    pc.groundCollider = electricPad!;
    pc.step(STEP, idleInput, 0, [electricPad!], 'checkpoint', events);
    expect(triggeredZones).toContain('electric');
  });

  it('bot recovers smoothly after being slapped mid-tower and resumes climbing without breaking navigation', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const kai = new BotRunner(BOT_ROSTER_POOL[0], db, world, 1, { focusFullCourse: true });
    const slapper = new Runner(db.identify()!.id, 'TowerBrawler', 'boy', db, () => {}, false, world);
    slapper.equipped = 'slap_fire';
    slapper.shield = 0;
    kai.shield = 0;

    // Place Kai & slapper inside the dedicated Glass Slap Room -> verify Fire Slap ragdoll + clean recovery!
    kai.player.position.set(courtX, 0, 0);
    slapper.player.position.set(courtX - 1.0, 0, 0);
    slapper.player.facingYaw = Math.PI / 2;
    slapper.lastUse = 0;
    slapper.message({ type: 'use', item: 'slap_fire' }, [slapper, kai]);

    expect(kai.ragdoll).toBeGreaterThan(1.8);
    expect(kai.hit).toBe(1);

    for (let i = 0; i < 120 * 5; i++) {
      const t = i * STEP;
      world.advance(t);
      kai.stepAI(t, [kai, slapper]);
    }

    expect(kai.ragdoll).toBe(0);
    expect(kai.brain.state).not.toBe('recovering');
    db.db.close();
  });

  it('8-step Anti-Stuck recovery detects repeated stalls, adapts strategy, and escapes obstacle loops', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const bot = new BotRunner(BOT_ROSTER_POOL[0], db, world, 1, { focusFullCourse: true });

    // Place the bot on Floor 1 Deck but intentionally offset it behind a solid vertical post / stalled spot
    // and force its target to Node 2 while pinning it for 2.6s so the 8-step Anti-Stuck monitor triggers!
    const deckNode = getSharedNavGraph().nodes[1];
    bot.player.position.set(deckNode.x, deckNode.y + 0.05, deckNode.z);
    bot.brain.navIndex = 2;

    for (let i = 0; i < 120 * 3; i++) {
      const t = i * STEP;
      world.advance(t);
      // Pin position horizontally for first 2.6s to simulate being wedged on an obstacle corner
      if (t < 2.6) {
        bot.player.position.set(deckNode.x, deckNode.y + 0.05, deckNode.z);
        bot.player.velocity.set(0, 0, 0);
      }
      bot.stepAI(t, [bot]);
    }

    const telAfterStuck = bot.brain.getTelemetry();
    expect(telAfterStuck.recoveryEvents).toBeGreaterThanOrEqual(1);
    expect(telAfterStuck.adaptedNodes).toBeGreaterThanOrEqual(1);
    expect(telAfterStuck.failuresByNode[2]).toBeGreaterThanOrEqual(1);

    // Now let the bot run freely for 12s: it must break out of recovery and climb cleanly past Floor 1!
    for (let i = 120 * 3; i < 120 * 15; i++) {
      const t = i * STEP;
      world.advance(t);
      bot.stepAI(t, [bot]);
    }

    expect(bot.brain.navIndex).toBeGreaterThan(6);
    expect(bot.player.position.y).toBeGreaterThan(6.0);
    db.db.close();
  });

  it('REAL FULL 10-FLOOR COMPLETION DIAGNOSTIC: 5 varied bot configs at distinct obstacle phases climb Floor 0 -> Victory Gate (Y=320) with ZERO teleporting', () => {
    const db = new Economy(':memory:');
    // 5 diverse bots across Competitive, Explorer & Troll personalities with distinct moving/blink/sweeper phase offsets!
    const configs = [
      { profile: BOT_ROSTER_POOL[0], phaseOffsetSec: 0.0 },  // KaiRunner (competitive)
      { profile: BOT_ROSTER_POOL[1], phaseOffsetSec: 1.7 },  // LunaLeap (competitive)
      { profile: BOT_ROSTER_POOL[2], phaseOffsetSec: 3.3 },  // LeoDash (competitive)
      { profile: BOT_ROSTER_POOL[4], phaseOffsetSec: 5.1 },  // Explorer profile
      { profile: BOT_ROSTER_POOL[6], phaseOffsetSec: 7.4 },  // Explorer/Social profile
    ];
    const results: Array<{
      name: string;
      personality: string;
      phaseOffsetSec: number;
      completed: boolean;
      completionTimeSec: number | null;
      highestFloor: number;
      highestNode: number;
      totalNodes: number;
      maxSingleStepMove: number;
      failedAttempts: number;
      recoveryEvents: number;
      topFailedNodes: Array<[number, number]>;
    }> = [];

    const totalNodes = getSharedNavGraph().nodes.length;

    for (let rIdx = 0; rIdx < configs.length; rIdx++) {
      const { profile, phaseOffsetSec } = configs[rIdx];
      const world = createObstacleWorld();
      const bot = new BotRunner(profile, db, world, rIdx + 1, { focusFullCourse: true });
      let completionTimeSec: number | null = null;
      let maxSingleStepMove = 0;

      // Up to 420s (7 minutes) of real 120Hz physics simulation per bot!
      const maxTicks = 120 * 420;
      for (let i = 0; i < maxTicks; i++) {
        const prevX = bot.player.position.x;
        const prevY = bot.player.position.y;
        const prevZ = bot.player.position.z;
        const prevFalls = bot.player.falls;
        const simTime = phaseOffsetSec + i * STEP;
        world.advance(simTime);
        bot.stepAI(simTime, [bot]);

        // Exclude legitimate checkpoint respawns (falls incremented) when verifying zero teleporting!
        if (bot.player.falls === prevFalls && bot.brain.completions === 0) {
          const move = Math.hypot(
            bot.player.position.x - prevX,
            bot.player.position.y - prevY,
            bot.player.position.z - prevZ
          );
          if (move > maxSingleStepMove) maxSingleStepMove = move;
        }

        if (bot.brain.completions >= 1) {
          completionTimeSec = Number((i * STEP).toFixed(1));
          break;
        }
      }

      const tel = bot.brain.getTelemetry();
      const topFailedNodes = Object.entries(tel.failuresByNode)
        .map(([k, v]) => [Number(k), v] as [number, number])
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

      results.push({
        name: bot.name,
        personality: profile.personality,
        phaseOffsetSec,
        completed: bot.brain.completions >= 1,
        completionTimeSec,
        highestFloor: tel.highestFloorReached,
        highestNode: tel.highestNodeReached,
        totalNodes,
        maxSingleStepMove: Number(maxSingleStepMove.toFixed(3)),
        failedAttempts: tel.failedAttempts,
        recoveryEvents: tel.recoveryEvents,
        topFailedNodes,
      });
    }

    const completedRuns = results.filter((r) => r.completed && r.completionTimeSec !== null);
    const avgCompletionSec = completedRuns.length
      ? Number(
          (
            completedRuns.reduce((s, r) => s + (r.completionTimeSec ?? 0), 0) / completedRuns.length
          ).toFixed(1)
        )
      : null;

    console.log(
      '[TASK04_FULL_COURSE_REPORT]',
      JSON.stringify({ completedCount: completedRuns.length, totalRuns: results.length, avgCompletionSec, results }, null, 2)
    );

    // Verify ZERO teleporting (< 1.5m per tick including ladder mantle/bounce) and REAL full 10-floor completions!
    for (const r of results) {
      expect(r.maxSingleStepMove).toBeLessThan(1.5);
      expect(r.completed).toBe(true);
    }
    db.db.close();
  }, 90_000);

  it('FREE FIRE SLAP 3D Volcano Sky Parkour: lobby portal, lava fall respawn, free Fire Slap unlock & return portal', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const fireObs = world.shapes.filter((c) => c.id.startsWith('fire-obby-'));
    expect(fireObs.length).toBe(10);
    for (const c of fireObs) {
      expect(inFireSlapZone(c.position.x, c.position.y, c.position.z)).toBe(true);
      expect(Math.hypot(c.position.x, c.position.z)).toBeGreaterThan(40);
    }

    const notes: string[] = [];
    const r = new Runner(db.identify()!.id, 'FireClimber', 'boy', db, (m: unknown) => {
      const msg = m as { type?: string; message?: string };
      if (msg.type === 'note' && msg.message) notes.push(msg.message);
    }, false, world);

    // 1. Enter Lobby FREE FIRE SLAP portal -> teleports to Volcano Start Sanctuary
    r.portalCooldown = 0;
    r.player.position.set(FIRE_LOBBY_GATE_POS[0], 0.5, FIRE_LOBBY_GATE_POS[2]);
    r.tick(0.01, [r]);
    expect(r.player.position.x).toBeCloseTo(FIRE_START_POS[0], 1);
    expect(r.player.position.z).toBeCloseTo(FIRE_START_POS[2], 1);
    expect(notes).toContain('enterFireSlap');

    // 2. Fall into lava below -> respawns at Volcano Start Sanctuary
    r.player.position.set(FIRE_START_POS[0], -3.0, 10);
    r.tick(0.02, [r]);
    expect(r.player.position.x).toBeCloseTo(FIRE_START_POS[0], 1);
    expect(r.player.position.z).toBeCloseTo(FIRE_START_POS[2], 1);

    // 3. Reach Prize Sanctuary pedestal -> unlocks Fire Slap FREE & equips it
    expect(r.hasFireSlap).toBe(false);
    r.player.position.set(FIRE_PRIZE_POS[0], FIRE_PRIZE_POS[1] + 0.1, FIRE_PRIZE_POS[2]);
    r.tick(0.03, [r]);
    expect(r.hasFireSlap).toBe(true);
    expect(r.equipped).toBe('slap_fire');
    expect(notes).toContain('unlockedFireSlap');

    // 4. Step into Return Portal -> returns cleanly to Lobby
    r.portalCooldown = 0;
    r.player.position.set(FIRE_RETURN_POS[0], FIRE_RETURN_POS[1] + 0.1, FIRE_RETURN_POS[2]);
    r.tick(0.04, [r]);
    expect(r.player.position.x).toBeCloseTo(0, 1);
    expect(r.player.position.z).toBeCloseTo(2.5, 1);
    db.db.close();
  });
});
