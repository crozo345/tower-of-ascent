import { describe, expect, it } from 'vitest';
import { Economy } from '../economy';
import { BotRunner, Runner, createObstacleWorld } from '../room';
import { BOT_ROSTER, BOT_ROSTER_POOL, getSharedNavGraph } from '../botAI';
import { GameRoom } from '../roomManager';
import { arena, courtX, isSlapItem } from '../../src/social/protocol';

const STEP = 1 / 120;

describe('Intelligent Multi-Personality AI Bots (Task 03)', () => {
  it('compiles a valid navigation graph across all 10 floors with ladder links and natural bot roster', () => {
    const graph = getSharedNavGraph();
    expect(graph.nodes.length).toBeGreaterThan(80);
    expect(graph.floorStartIndex.get(0)).toBe(0);
    expect(graph.floorStartIndex.has(10)).toBe(true);
    expect(graph.nodes.some((n) => Boolean(n.ladderFromPrev))).toBe(true);

    // Natural roster: zero "bot" strings, unique names, distinct personalities & skins, npc_ internal IDs
    const names = new Set<string>();
    const personalities = new Set<string>();
    const skins = new Set<string>();
    for (const p of BOT_ROSTER) {
      expect(p.id.startsWith('npc_')).toBe(true);
      expect(p.name.toLowerCase()).not.toContain('bot');
      names.add(p.name);
      personalities.add(p.personality);
      skins.add(p.skinId);
    }
    expect(names.size).toBe(BOT_ROSTER.length);
    expect(personalities.size).toBe(4);
    expect(skins.size).toBeGreaterThanOrEqual(5);
  });

  it('competitive bots genuinely climb the Starter Ladder and jump across real Floor 1 parkour platforms without teleporting', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const kaiProfile = BOT_ROSTER.find((p) => p.name === 'KaiRunner')!;
    const bot = new BotRunner(kaiProfile, db, world, 1);

    let maxY = bot.player.position.y;
    let sawJump = false;
    let sawClimb = false;
    let maxSingleStepMove = 0;

    // Simulate 28 seconds of real 120Hz physics
    for (let i = 0; i < 120 * 28; i++) {
      const prevX = bot.player.position.x;
      const prevY = bot.player.position.y;
      const prevZ = bot.player.position.z;
      const t = i * STEP;
      world.advance(t);
      bot.stepAI(t, [bot]);
      const d = Math.hypot(
        bot.player.position.x - prevX,
        bot.player.position.y - prevY,
        bot.player.position.z - prevZ
      );
      if (d > maxSingleStepMove) maxSingleStepMove = d;
      if (bot.player.position.y > maxY) maxY = bot.player.position.y;
      if (!bot.player.grounded && bot.player.velocity.y > 4) sawJump = true;
      if (bot.player.isClimbing) sawClimb = true;
    }

    // Must physically climb ladder, jump across pads, reach high Floor 1+, and NEVER teleport!
    expect(sawClimb).toBe(true);
    expect(sawJump).toBe(true);
    expect(maxY).toBeGreaterThan(10.0);
    expect(maxSingleStepMove).toBeLessThan(0.6); // 100% real physics movement per 1/120s step!
    // Must NEVER write fake economy/players rows for bots in SQLite
    const botRow = db.db.prepare('SELECT id FROM players WHERE id = ?').get(bot.id);
    expect(botRow).toBeUndefined();
    db.db.close();
  });

  it('troll bot approaches targets in Slap Room, lands real glove-contact slap with 2s ragdoll, and bots react when slapped', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const minaProfile = BOT_ROSTER.find((p) => p.name === 'MinaChaos')!;
    const troll = new BotRunner(minaProfile, db, world, 4);

    // Place a human target inside the Glass Slap Room (past spawn shield)
    const human = new Runner(db.identify()!.id, 'Challenger', 'boy', db, () => {}, false, world);
    human.player.position.set(courtX - 2.5, 0, 1.5);
    human.shield = 0;
    troll.shield = 0;

    let slappedHuman = false;
    for (let i = 0; i < 120 * 8; i++) {
      const t = i * STEP;
      world.advance(t);
      human.last = performance.now();
      human.paused = false;
      troll.stepAI(t, [troll, human]);
      human.tick(t, [troll, human]);
      if (human.hit >= 1 && human.ragdoll > 0) {
        slappedHuman = true;
        break;
      }
    }

    expect(arena(troll.pos)).toBe(true);
    expect(isSlapItem(troll.equipped)).toBe(true);
    expect(slappedHuman).toBe(true);
    expect(human.ragdoll).toBeGreaterThan(1.5);
    expect(troll.cooldown).toBeGreaterThan(3.0); // Respects exact real slap cooldown!

    // Now human slaps the bot back -> bot enters recovering state, tumbles 2s ragdoll, and recovers cleanly!
    human.ragdoll = 0;
    human.shield = 0;
    troll.shield = 0;
    for (let k = 0; k < 75; k++) db.collect(human.id, 'c:' + k);
    db.buy(human.id, 'slap');
    human.message({ type: 'equip', item: 'slap' }, [troll, human]);
    human.player.position.set(troll.player.position.x - 1.2, 0, troll.player.position.z);
    human.player.facingYaw = Math.PI / 2;
    human.lastUse = 0;
    human.cooldown = 0;
    human.message({ type: 'use', item: 'slap' }, [troll, human]);
    expect(troll.hit).toBeGreaterThanOrEqual(1);
    expect(troll.ragdoll).toBeGreaterThan(1.5);

    // Run 2.5s -> bot transitions through recovering and resumes active movement!
    for (let i = 0; i < 120 * 2.5; i++) {
      const t = 10 + i * STEP;
      world.advance(t);
      troll.stepAI(t, [troll, human]);
    }
    expect(troll.ragdoll).toBe(0);
    expect(troll.brain.state).not.toBe('recovering');
    db.db.close();
  });

  it('recovers smoothly after falling from a high platform without getting stuck', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const lunaProfile = BOT_ROSTER.find((p) => p.name === 'LunaLeap')!;
    const bot = new BotRunner(lunaProfile, db, world, 2);

    // Simulate bot advancing partway up Floor 1 then falling back down to Lobby floor!
    bot.brain.navIndex = 8;
    bot.player.position.set(3.0, 0.55, -4.0);
    bot.player.grounded = true;

    for (let i = 0; i < 120 * 12; i++) {
      const t = i * STEP;
      world.advance(t);
      bot.stepAI(t, [bot]);
    }

    // Bot automatically re-acquired lower nav node and climbed back up above the Lobby!
    expect(bot.brain.navIndex).toBeGreaterThanOrEqual(2);
    expect(bot.player.position.y).toBeGreaterThan(2.0);
    db.db.close();
  });

  it('runs 6 simultaneous AI bots efficiently with low server CPU overhead', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const bots = BOT_ROSTER.map((p, idx) => new BotRunner(p, db, world, idx + 1));
    const human = new Runner(db.identify()!.id, 'HostPlayer', 'boy', db, () => {}, false, world);
    const all: Runner[] = [human, ...bots];

    const startMs = performance.now();
    // 10 full seconds of 120Hz simulation (1,200 ticks x 6 bots = 7,200 bot physics ticks!)
    for (let i = 0; i < 1200; i++) {
      const t = i * STEP;
      world.advance(t);
      for (const b of bots) {
        b.stepAI(t, all);
      }
    }
    const elapsedMs = performance.now() - startMs;

    // All 6 bots must actively move from their starting positions (zero frozen bots!)
    let movedBots = 0;
    for (const b of bots) {
      const dist = Math.hypot(
        b.player.position.x - b.profile.startPos[0],
        b.player.position.y - b.profile.startPos[1],
        b.player.position.z - b.profile.startPos[2]
      );
      if (dist > 1.5) movedBots++;
    }
    expect(movedBots).toBe(BOT_ROSTER.length);
    // 10s of 6-bot simulation must run far faster than real time (< 1500ms total = < 15% of 1 CPU core!)
    expect(elapsedMs).toBeLessThan(1500);
    db.db.close();
  });

  it('pure competitive parkour bots NEVER troll or equip slap tools even right next to other players', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const racers = BOT_ROSTER_POOL.filter((p) => p.personality === 'competitive');
    expect(racers.length).toBeGreaterThanOrEqual(4);
    for (const r of racers) {
      expect(r.aggressiveness).toBe(0);
      expect(r.climbDesire).toBeGreaterThanOrEqual(0.9);
    }

    const racer = new BotRunner(racers[0], db, world, 7);
    const human = new Runner(db.identify()!.id, 'FriendlyHuman', 'girl', db, () => {}, false, world);
    human.player.position.copy(racer.player.position);
    human.player.position.x += 1.0;

    for (let i = 0; i < 120 * 6; i++) {
      const t = i * STEP;
      world.advance(t);
      racer.stepAI(t, [racer, human]);
      expect(racer.equipped).not.toBe('slap');
    }
    expect(human.hit).toBe(0);
    expect(human.ragdoll).toBe(0);
    db.db.close();
  });

  it('staggers bots joining ONE BY ONE after player enters, equips custom 3D outfits with no halo, and cycles organically', () => {
    const db = new Economy(':memory:');
    const room = new GameRoom('PUB1', 'Public Server #1', 'public', 12, db, { enablePublicBots: true });
    const fakeWs = {} as any;
    const human = new Runner(db.identify()!.id, 'LivePlayer', 'boy', db, () => {}, false, room.world);

    room.addClient(fakeWs, human);
    // Frame 0 starts clean with 0 bots (zero spawn hitch!) and queues staggered one-by-one arrivals
    expect(room.bots.length).toBe(0);

    let totalJoined = 0;
    let totalLeft = 0;
    let maxJoinedSingleStep = 0;
    let clockMs = Date.now();

    // Advance virtual clock in 5s steps during staggered entry wave (first 30s)
    for (let s = 0; s < 6; s++) {
      clockMs += 5_000;
      const ev = room.processBotLifecycle(clockMs);
      totalJoined += ev.joined.length;
      maxJoinedSingleStep = Math.max(maxJoinedSingleStep, ev.joined.length);
    }
    expect(maxJoinedSingleStep).toBe(1); // Strictly ONE BY ONE!
    expect(room.bots.length).toBeGreaterThanOrEqual(4);
    expect(room.bots.length).toBeLessThanOrEqual(6);

    // Every bot carries a real custom 3D outfit and NEVER shows a head halo
    for (const b of room.bots) {
      expect(b.showHalo).toBe(false);
      expect(b.outfit).toBeDefined();
      expect(b.outfit?.tshirtColor).toMatch(/^#[0-9a-f]{6}$/);
    }

    // Advance across 6 minutes in 15s steps to verify organic churn
    for (let stepIdx = 0; stepIdx < 24; stepIdx++) {
      clockMs += 15_000;
      const ev = room.processBotLifecycle(clockMs);
      totalJoined += ev.joined.length;
      totalLeft += ev.left.length;
      expect(room.bots.length).toBeLessThanOrEqual(6);
      const trolls = room.bots.filter((b) => b.profile.personality === 'troll').length;
      expect(trolls).toBeLessThanOrEqual(2);
    }

    expect(totalJoined).toBeGreaterThanOrEqual(5);
    expect(totalLeft).toBeGreaterThanOrEqual(1);

    // When all humans leave, bots clear cleanly for 0% idle CPU
    room.removeClient(fakeWs);
    expect(room.bots.length).toBe(0);
    db.db.close();
  });

  it('performs spontaneous double-hop welcome greeting facing a nearby human player', () => {
    const db = new Economy(':memory:');
    const world = createObstacleWorld();
    const socialProfile = BOT_ROSTER_POOL.find((p) => p.name === 'NoraVibe')!;
    const bot = new BotRunner(socialProfile, db, world, 3);
    bot.brain.state = 'idle';
    bot.player.position.set(0, 0.55, 4.0);
    bot.player.grounded = true;

    const human = new Runner(db.identify()!.id, 'WelcomedHuman', 'boy', db, () => {}, false, world);
    human.player.position.set(0, 0.55, 0.0); // 4m in front of NoraVibe
    human.player.grounded = false;
    human.player.velocity.y = 6.0; // Human jumps to wave!

    let sawGreetingState = false;
    let greetingJumpCount = 0;
    let prevGrounded = true;

    for (let i = 0; i < 120 * 6; i++) {
      const t = i * STEP;
      world.advance(t);
      bot.stepAI(t, [bot, human]);
      if (bot.brain.state === 'greeting') {
        sawGreetingState = true;
        if (prevGrounded && !bot.player.grounded && bot.player.velocity.y > 4) {
          greetingJumpCount++;
        }
      }
      prevGrounded = bot.player.grounded;
    }

    expect(sawGreetingState).toBe(true);
    expect(greetingJumpCount).toBe(2); // Signature double-hop welcome greeting!
    db.db.close();
  });
});
