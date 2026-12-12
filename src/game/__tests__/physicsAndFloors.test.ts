import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import type { Collider, InputState } from '../../types/game';
import {
  GRAVITY,
  JUMP_VELOCITY,
  PHYSICS_STEP,
  TOWER_RADIUS,
  VICTORY_Y,
} from '../constants';
import { PlayerController, type PlayerEvents } from '../PlayerController';
import { buildAllFloorDefinitions } from '../floors/floorDefinitions';
import { LeaderboardService } from '../../services/LeaderboardService';

function neutralInput(overrides: Partial<InputState> = {}): InputState {
  return {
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
    ...overrides,
  };
}

function makeBoxCollider(
  id: string,
  pos: [number, number, number],
  size: [number, number, number],
  kind: Collider['kind'] = 'solid',
  isMoving = false
): Collider {
  const p = new THREE.Vector3(...pos);
  return {
    id,
    floorIndex: 1,
    shape: 'box',
    kind,
    position: p.clone(),
    prevPosition: p.clone(),
    quaternion: new THREE.Quaternion(),
    prevQuaternion: new THREE.Quaternion(),
    halfExtents: new THREE.Vector3(size[0] / 2, size[1] / 2, size[2] / 2),
    active: true,
    isMoving,
  };
}

function createNoopEvents(): PlayerEvents & {
  jumps: number;
  lands: number;
  bounces: number;
  ladderSteps: number;
  coins: number;
  falls: number;
  checkpoints: number[];
  victories: number;
} {
  const log = {
    jumps: 0,
    lands: 0,
    bounces: 0,
    ladderSteps: 0,
    coins: 0,
    falls: 0,
    checkpoints: [] as number[],
    victories: 0,
    onJump: () => {
      log.jumps++;
    },
    onLand: () => {
      log.lands++;
    },
    onBounce: () => {
      log.bounces++;
    },
    onLadderStep: () => {
      log.ladderSteps++;
    },
    onCollectCoin: () => {
      log.coins++;
    },
    onWallBump: () => {},
    onFallRespawn: () => {
      log.falls++;
    },
    onCheckpoint: (_cpId: number, f: number) => {
      log.checkpoints.push(f);
    },
    onVictory: () => {
      log.victories++;
    },
  };
  return log;
}

describe('Player Physics & Collision Engine', () => {
  it('stands stably on a platform with zero jitter and no penetration', () => {
    const floor = makeBoxCollider('floor', [0, -0.5, 0], [10, 1, 10]);
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.2, 0), 0);
    const events = createNoopEvents();

    // Let player settle and stand for 2 seconds (240 steps)
    const ys: number[] = [];
    for (let i = 0; i < 240; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [floor], 'checkpoint', events);
      if (i > 60) ys.push(player.position.y);
    }

    expect(player.grounded).toBe(true);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    // Top of floor is at Y = 0.0; check zero sinking & <0.002 jitter
    expect(minY).toBeGreaterThanOrEqual(-0.005);
    expect(maxY - minY).toBeLessThan(0.002);
  });

  it('reaches balanced jump height and prevents mid-air infinite jumping', () => {
    const floor = makeBoxCollider('floor', [0, -0.5, 0], [10, 1, 10]);
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.05, 0), 0);
    const events = createNoopEvents();

    // Settle on ground
    for (let i = 0; i < 30; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [floor], 'checkpoint', events);
    }
    expect(player.grounded).toBe(true);

    // Jump once
    player.step(
      PHYSICS_STEP,
      neutralInput({ jumpPressed: true, jumpJustPressed: true }),
      0,
      [floor],
      'checkpoint',
      events
    );
    expect(events.jumps).toBe(1);

    let peakY = 0;
    // Mash jump repeatedly while airborne for 0.6s
    for (let i = 0; i < 72; i++) {
      const mash = i % 10 === 0;
      player.step(
        PHYSICS_STEP,
        neutralInput({ jumpPressed: mash, jumpJustPressed: mash }),
        0,
        [floor],
        'checkpoint',
        events
      );
      if (player.position.y > peakY) peakY = player.position.y;
    }

    // Theoretical apex = v^2 / (2g) ~ 2.89
    const expectedApex = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY);
    expect(peakY).toBeGreaterThan(expectedApex - 0.15);
    expect(peakY).toBeLessThan(expectedApex + 0.15);
    // Must NEVER trigger a second jump in mid-air
    expect(events.jumps).toBe(1);
  });

  it('carries player smoothly on a horizontally moving platform', () => {
    const shuttle = makeBoxCollider('shuttle', [0, -0.5, 0], [4, 1, 4], 'solid', true);
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.05, 0), 0);
    const events = createNoopEvents();

    // Settle
    for (let i = 0; i < 20; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [shuttle], 'checkpoint', events);
    }

    // Translate shuttle +3.0 units along X over 1 second
    for (let i = 0; i < 120; i++) {
      shuttle.prevPosition.copy(shuttle.position);
      shuttle.position.x += 3.0 / 120;
      player.step(PHYSICS_STEP, neutralInput(), 0, [shuttle], 'checkpoint', events);
    }

    expect(player.grounded).toBe(true);
    expect(Math.abs(player.position.x - 3.0)).toBeLessThan(0.05);
  });

  it('triggers hazard respawn and increments falls counter', () => {
    const floor = makeBoxCollider('floor', [0, -0.5, 0], [10, 1, 10]);
    const laser = makeBoxCollider('laser', [0, 0.6, 0], [4, 0.3, 0.3], 'hazard');
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.05, 3), 0);
    const events = createNoopEvents();

    // Clear initial respawn invulnerability timer
    for (let i = 0; i < 40; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [floor, laser], 'checkpoint', events);
    }

    // Move directly into laser
    player.position.set(0, 0.05, 0);
    player.step(PHYSICS_STEP, neutralInput(), 0, [floor, laser], 'checkpoint', events);

    expect(events.falls).toBe(1);
    expect(player.falls).toBe(1);
    // Teleported back to spawn
    expect(Math.abs(player.position.z - 3)).toBeLessThan(0.1);
  });

  it('supports standing stably on spheres and vertical cylinders', () => {
    const sphere: Collider = {
      id: 'sphere-1',
      floorIndex: 4,
      shape: 'sphere',
      kind: 'solid',
      position: new THREE.Vector3(0, 0, 0),
      prevPosition: new THREE.Vector3(0, 0, 0),
      quaternion: new THREE.Quaternion(),
      prevQuaternion: new THREE.Quaternion(),
      radius: 1.4,
      active: true,
      isMoving: false,
    };
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 1.5, 0), 0);
    const events = createNoopEvents();

    for (let i = 0; i < 90; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [sphere], 'checkpoint', events);
    }
    expect(player.grounded).toBe(true);
    expect(player.position.y).toBeGreaterThan(1.35);
    expect(player.position.y).toBeLessThan(1.45);

    const cyl: Collider = {
      id: 'pillar-1',
      floorIndex: 7,
      shape: 'cylinder',
      kind: 'solid',
      position: new THREE.Vector3(5, 0, 0),
      prevPosition: new THREE.Vector3(5, 0, 0),
      quaternion: new THREE.Quaternion(),
      prevQuaternion: new THREE.Quaternion(),
      radius: 1.2,
      halfHeight: 2.5,
      active: true,
      isMoving: false,
    };
    player.setInitialSpawn(new THREE.Vector3(5, 2.6, 0), 0);
    for (let i = 0; i < 90; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [cyl], 'checkpoint', events);
    }
    expect(player.grounded).toBe(true);
    expect(Math.abs(player.position.y - 2.5)).toBeLessThan(0.03);
  });

  it('saves floor checkpoint and respawns player at checkpoint on fall', () => {
    const deck = makeBoxCollider('deck', [0, 13.65, 9], [5, 0.7, 5]);
    const cp = makeBoxCollider('cp', [0, 14.9, 9], [4, 1.8, 4], 'checkpoint');
    cp.floorIndex = 2;
    cp.spawnPoint = new THREE.Vector3(0, 14.5, 9);
    cp.spawnYaw = Math.PI;

    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 14.2, 9), 0);
    const events = createNoopEvents();

    for (let i = 0; i < 45; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [deck, cp], 'checkpoint', events);
    }
    expect(player.checkpointFloor).toBe(2);
    expect(events.checkpoints).toContain(2);

    // Simulate falling far below checkpoint
    player.position.set(0, -10, 0);
    player.grounded = false;
    player.step(PHYSICS_STEP, neutralInput(), 0, [deck, cp], 'checkpoint', events);

    expect(player.falls).toBe(1);
    expect(Math.abs(player.position.y - 14.5)).toBeLessThan(0.2);
    expect(Math.abs(player.position.z - 9)).toBeLessThan(0.2);
  });

  it('triggers victory when reaching the summit portal', () => {
    const hall = makeBoxCollider('hall', [0, 139.6, -6], [10, 0.8, 10]);
    const portal = makeBoxCollider('portal', [0, 142, -7], [4, 4, 2.8], 'victory');
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 140.2, -7), 0);
    const events = createNoopEvents();

    player.step(PHYSICS_STEP, neutralInput(), 0, [hall, portal], 'checkpoint', events);
    expect(events.victories).toBe(1);
  });

  it('climbs a vertical ladder smoothly and mantles cleanly onto the upper ledge', () => {
    const floor = makeBoxCollider('floor', [0, -0.5, 0], [10, 1, 10]);
    const upperDeck = makeBoxCollider('upper', [0, 1.5, -4.3], [4, 3.0, 6.0]);
    const ladder = makeBoxCollider('ladder', [0, 1.5, -1.1], [1.5, 3.0, 0.45], 'ladder');
    ladder.climbFacingYaw = Math.PI;
    ladder.ladderTopY = 3.0;

    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.05, -0.5), Math.PI);
    const events = createNoopEvents();

    let climbed = false;
    // Walk forward into ladder (camera yaw = Math.PI => forward is -Z) for 1.0s
    for (let i = 0; i < 120; i++) {
      player.step(
        PHYSICS_STEP,
        neutralInput({ moveZ: 1 }),
        Math.PI,
        [floor, upperDeck, ladder],
        'checkpoint',
        events
      );
      if (player.isClimbing) climbed = true;
    }

    expect(climbed).toBe(true);
    expect(events.ladderSteps).toBeGreaterThan(0);
    // Climbed and mantled cleanly onto the upper deck (Y = 3.0)!
    expect(player.position.y).toBeGreaterThanOrEqual(2.95);
  });

  it('launches player high on bounce pads and collects spinning golden stars', () => {
    const bounce: Collider = {
      id: 'bounce-1',
      floorIndex: 2,
      shape: 'cylinder',
      kind: 'bounce',
      position: new THREE.Vector3(0, 0, 0),
      prevPosition: new THREE.Vector3(0, 0, 0),
      quaternion: new THREE.Quaternion(),
      prevQuaternion: new THREE.Quaternion(),
      radius: 1.1,
      halfHeight: 0.15,
      bounceVelocity: 18.0,
      active: true,
      isMoving: false,
    };
    const star: Collider = {
      id: 'star-1',
      floorIndex: 2,
      shape: 'sphere',
      kind: 'collectible',
      position: new THREE.Vector3(0, 2.5, 0),
      prevPosition: new THREE.Vector3(0, 2.5, 0),
      quaternion: new THREE.Quaternion(),
      prevQuaternion: new THREE.Quaternion(),
      radius: 0.5,
      collected: false,
      active: true,
      isMoving: false,
    };

    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, 0.3, 0), 0);
    const events = createNoopEvents();

    let peakY = 0;
    for (let i = 0; i < 90; i++) {
      player.step(PHYSICS_STEP, neutralInput(), 0, [bounce, star], 'checkpoint', events);
      if (player.position.y > peakY) peakY = player.position.y;
    }

    expect(events.bounces).toBe(1);
    expect(peakY).toBeGreaterThan(4.2);
    expect(events.coins).toBe(1);
    expect(star.collected).toBe(true);
  });
});

describe('10-Floor Tower Design & Reachability Audit', () => {
  const floors = buildAllFloorDefinitions();

  it('contains lobby, 10 distinct gameplay floors, and victory sanctuary', () => {
    expect(floors.length).toBe(12);
    expect(floors[0].floorIndex).toBe(0);
    expect(floors[10].floorIndex).toBe(10);
    expect(floors[11].floorIndex).toBe(11);

    const allObstacles = floors.flatMap((f) => f.obstacles);
    const hasLinear = allObstacles.some((o) => o.motion?.type === 'linear');
    const hasRotate = allObstacles.some((o) => o.motion?.type === 'rotate');
    const hasBlink = allObstacles.some((o) => o.motion?.type === 'blink');
    const hasHazard = allObstacles.some((o) => o.kind === 'hazard');
    const hasSphere = allObstacles.some((o) => o.shape === 'sphere');
    const hasCylinder = allObstacles.some((o) => o.shape === 'cylinder');
    const hasVictory = allObstacles.some((o) => o.kind === 'victory');

    expect(hasLinear).toBe(true);
    expect(hasRotate).toBe(true);
    expect(hasBlink).toBe(true);
    expect(hasHazard).toBe(true);
    expect(hasSphere).toBe(true);
    expect(hasCylinder).toBe(true);
    expect(hasVictory).toBe(true);
  });

  it('guarantees every critical-path step across all 10 floors is physically jumpable', () => {
    // Flatten ordered waypoints from Lobby -> Floor 1 -> ... -> Floor 10 -> Victory
    const fullPath: { floor: number; pt: [number, number, number] }[] = [];
    for (const f of floors) {
      for (const pt of f.criticalPath) {
        fullPath.push({ floor: f.floorIndex, pt });
      }
    }

    const maxJumpHeight = (JUMP_VELOCITY * JUMP_VELOCITY) / (2 * GRAVITY); // ~2.89u

    for (let i = 1; i < fullPath.length; i++) {
      const prev = fullPath[i - 1];
      const curr = fullPath[i];

      const dy = curr.pt[1] - prev.pt[1];
      const horizDist = Math.hypot(
        curr.pt[0] - prev.pt[0],
        curr.pt[2] - prev.pt[2]
      );

      // Vertical rise must NEVER exceed safe margin below jump apex UNLESS bridged by a climbable ladder!
      if (dy > maxJumpHeight - 0.35) {
        const floorObj = floors.find((f) => f.floorIndex === curr.floor);
        const hasBridgingLadder = floorObj?.obstacles.some((o) => {
          if (o.kind !== 'ladder') return false;
          const [lx, ly, lz] = o.position;
          const lh = (o.size?.[1] ?? 3) / 2;
          const distToPrev = Math.hypot(lx - prev.pt[0], lz - prev.pt[2]);
          const distToCurr = Math.hypot(lx - curr.pt[0], lz - curr.pt[2]);
          return (
            distToPrev <= 3.0 &&
            distToCurr <= 2.4 &&
            ly - lh <= prev.pt[1] + 0.5 &&
            ly + lh >= curr.pt[1] - 0.5
          );
        });
        expect(
          hasBridgingLadder,
          `Floor ${prev.floor}->${curr.floor} step ${i}: dy=${dy.toFixed(2)} exceeds jump height and has no bridging ladder`
        ).toBe(true);
      }

      // Horizontal center-to-center distance (keep jumps fair & smooth across expanded R=20 tower!)
      if (prev.floor >= 1 && prev.floor <= 10) {
        expect(
          horizDist,
          `Floor ${prev.floor}->${curr.floor} step ${i}: horizDist=${horizDist.toFixed(2)} too far`
        ).toBeLessThanOrEqual(7.4);
      }

      // Every waypoint stays strictly inside the tower interior
      const radial = Math.hypot(curr.pt[0], curr.pt[2]);
      expect(
        radial,
        `Floor ${curr.floor} waypoint outside tower shaft (r=${radial.toFixed(2)})`
      ).toBeLessThan(TOWER_RADIUS - 0.8);
    }
  });

  it('has zero unintended solid/ladder overlaps and full headroom clearance on all 10 floors', () => {
    const allSpecs = floors.flatMap((f) =>
      f.obstacles.map((o) => ({ floor: f.floorIndex, spec: o }))
    );

    const getAabb = (spec: (typeof allSpecs)[number]['spec']) => {
      const [x, y, z] = spec.position;
      let hx = 1;
      let hy = 1;
      let hz = 1;
      if (spec.shape === 'box') {
        const [sx, sy, sz] = spec.size ?? [2, 0.5, 2];
        const rotY = spec.rotation?.[1] ?? 0;
        const c = Math.abs(Math.cos(rotY));
        const s = Math.abs(Math.sin(rotY));
        hx = (sx * c + sz * s) / 2;
        hy = sy / 2;
        hz = (sx * s + sz * c) / 2;
      } else if (spec.shape === 'sphere') {
        const r = spec.radius ?? 1.2;
        hx = r;
        hy = r;
        hz = r;
      } else if (spec.shape === 'cylinder') {
        const r = spec.radius ?? 1.0;
        const hh = (spec.height ?? 2.0) / 2;
        const rx = Math.abs(spec.rotation?.[0] ?? 0);
        const rz = Math.abs(spec.rotation?.[2] ?? 0);
        if (rx > 0.7 || rz > 0.7) {
          // Horizontal pipe
          const rotY = spec.rotation?.[1] ?? 0;
          const c = Math.abs(Math.cos(rotY));
          const s = Math.abs(Math.sin(rotY));
          if (rx > 0.7) {
            hx = r * c + hh * s;
            hz = r * s + hh * c;
          } else {
            hx = hh * c + r * s;
            hz = hh * s + r * c;
          }
          hy = r;
        } else {
          hx = r;
          hy = hh;
          hz = r;
        }
      }
      return {
        minX: x - hx,
        maxX: x + hx,
        minY: y - hy,
        maxY: y + hy,
        minZ: z - hz,
        maxZ: z + hz,
      };
    };

    const issues: string[] = [];

    // 1. Check Ladder Clearance: NO solid platform may intersect a ladder's climbing shaft!
    const ladders = allSpecs.filter((o) => o.spec.kind === 'ladder');
    const solids = allSpecs.filter(
      (o) => (o.spec.kind ?? 'solid') === 'solid'
    );

    for (const lad of ladders) {
      const la = getAabb(lad.spec);
      const ladRotY = lad.spec.rotation?.[1] ?? 0;
      const ladHalfX = (lad.spec.size?.[0] ?? 1.5) / 2;
      const ladHalfZ = (lad.spec.size?.[2] ?? 0.42) / 2;

      for (const sol of solids) {
        const sa = getAabb(sol.spec);
        // Fast AABB broadphase
        const ox = Math.min(la.maxX - 0.08, sa.maxX) - Math.max(la.minX + 0.08, sa.minX);
        const oy = Math.min(la.maxY - 0.08, sa.maxY) - Math.max(la.minY + 0.08, sa.minY);
        const oz = Math.min(la.maxZ - 0.08, sa.maxZ) - Math.max(la.minZ + 0.08, sa.minZ);
        if (ox > 0.05 && oy > 0.05 && oz > 0.05) {
          // Exact rotated-frame check when solid shares the ladder's exact yaw (e.g. flush mounting pillar)
          if (
            sol.spec.shape === 'box' &&
            Math.abs((sol.spec.rotation?.[1] ?? 0) - ladRotY) < 0.01
          ) {
            const local = new THREE.Vector3(
              sol.spec.position[0] - lad.spec.position[0],
              0,
              sol.spec.position[2] - lad.spec.position[2]
            ).applyAxisAngle(new THREE.Vector3(0, 1, 0), -ladRotY);
            const solHalfX = (sol.spec.size?.[0] ?? 2) / 2;
            const solHalfZ = (sol.spec.size?.[2] ?? 2) / 2;
            const sepX = Math.abs(local.x) - (ladHalfX + solHalfX);
            const sepZ = Math.abs(local.z) - (ladHalfZ + solHalfZ);
            if (sepX >= -0.05 || sepZ >= -0.05) {
              continue; // Cleanly flush-mounted on back wall, zero overlap!
            }
          }
          issues.push(
            `LADDER_BLOCKED: ${lad.spec.id} (F${lad.floor}) intersects solid ${sol.spec.id} (F${sol.floor}) by (${ox.toFixed(2)}, ${oy.toFixed(2)}, ${oz.toFixed(2)})`
          );
        }
      }
    }

    // 2. Check Solid-vs-Solid unexpected collisions (ignore intentional intersecting cross-bridges & lobby/victory hall seams)
    for (let i = 0; i < solids.length; i++) {
      const a = solids[i];
      if (a.floor === 0 || a.floor === 11) continue;
      const aa = getAabb(a.spec);
      for (let j = i + 1; j < solids.length; j++) {
        const b = solids[j];
        if (b.floor === 0 || b.floor === 11) continue;
        // Skip intentional rotating cross-arm pairs (cross1-a/b, cross2-a/b, f10-cross-a/b)
        if (
          a.spec.id.includes('cross') &&
          b.spec.id.includes('cross') &&
          a.floor === b.floor
        ) {
          continue;
        }
        const ba = getAabb(b.spec);
        const ox = Math.min(aa.maxX, ba.maxX) - Math.max(aa.minX, ba.minX);
        const oy = Math.min(aa.maxY, ba.maxY) - Math.max(aa.minY, ba.minY);
        const oz = Math.min(aa.maxZ, ba.maxZ) - Math.max(aa.minZ, ba.minZ);
        if (ox > 0.15 && oy > 0.15 && oz > 0.15) {
          issues.push(
            `SOLID_OVERLAP: ${a.spec.id} (F${a.floor}) overlaps ${b.spec.id} (F${b.floor}) by (${ox.toFixed(2)}, ${oy.toFixed(2)}, ${oz.toFixed(2)})`
          );
        }
      }
    }

    // 3. Check Headroom Clearance above EVERY critical-path standing point!
    // No solid ceiling may sit directly overhead (within 0.65u horizontally and 0.25..2.5u above feet!)
    for (const f of floors) {
      if (f.floorIndex === 0 || f.floorIndex === 11) continue;
      for (let idx = 0; idx < f.criticalPath.length; idx++) {
        const [px, py, pz] = f.criticalPath[idx];
        for (const sol of solids) {
          const sa = getAabb(sol.spec);
          // Skip platforms below or at player's feet
          if (sa.minY <= py + 0.25) continue;
          // Check low ceiling directly above player head (0.25..2.45u above standing top)
          if (sa.minY < py + 2.45) {
            const insideX = px >= sa.minX - 0.35 && px <= sa.maxX + 0.35;
            const insideZ = pz >= sa.minZ - 0.35 && pz <= sa.maxZ + 0.35;
            if (insideX && insideZ) {
              issues.push(
                `LOW_HEADROOM: F${f.floorIndex} waypoint #${idx} (${px.toFixed(1)}, ${py.toFixed(1)}, ${pz.toFixed(1)}) blocked overhead by ${sol.spec.id} (F${sol.floor}, bottomY=${sa.minY.toFixed(2)}, clearance=${(sa.minY - py).toFixed(2)}u)`
              );
            }
          }
        }
      }
    }

    expect(issues, `Level geometry issues found:\n${issues.join('\n')}`).toEqual([]);
  });

  it('triggers victory cleanly upon crossing the Finish Gate and records completion strictly once', async () => {
    const victoryFloor = floors.find((f) => f.floorIndex === 11);
    expect(victoryFloor).toBeDefined();

    // Build exact colliders from the real Victory Sanctuary floor definition
    const victoryColliders: Collider[] = victoryFloor!.obstacles.map((spec) => ({
      id: spec.id,
      shape: spec.shape,
      kind: spec.kind ?? 'solid',
      floorIndex: 11,
      position: new THREE.Vector3(...spec.position),
      prevPosition: new THREE.Vector3(...spec.position),
      quaternion: new THREE.Quaternion(),
      prevQuaternion: new THREE.Quaternion(),
      halfExtents: spec.size
        ? new THREE.Vector3(spec.size[0] / 2, spec.size[1] / 2, spec.size[2] / 2)
        : undefined,
      active: true,
      isMoving: false,
    }));

    // Spawn on the Victory Sanctuary arrival deck (z = 4.0) facing +Z toward the Finish Gate (z = 10.2)
    const player = new PlayerController();
    player.setInitialSpawn(new THREE.Vector3(0, VICTORY_Y + 0.05, 4.0), 0);
    const events = createNoopEvents();

    // Walk straight forward (+Z, camYaw = 0 => forward = (sin 0, 0, cos 0) = (0, 0, +1))
    let victoryAtStep = -1;
    for (let i = 0; i < 240; i++) {
      player.step(
        PHYSICS_STEP,
        neutralInput({ moveZ: 1 }),
        0,
        victoryColliders,
        'checkpoint',
        events
      );
      if (events.victories > 0) {
        victoryAtStep = i;
        break;
      }
    }

    expect(victoryAtStep).toBeGreaterThan(0);
    expect(events.victories).toBe(1);

    // Verify LeaderboardService records a completed run strictly ONCE even if called twice!
    const lb = new LeaderboardService(null, false);
    const firstSubmit = await lb.submitCompletion({
      nickname: 'FinishTester',
      elapsedMs: 540125,
      falls: 2,
      coins: 28,
      mode: 'checkpoint',
      characterId: 'boy',
      skinId: 'gold',
    });
    const duplicateSubmit = await lb.submitCompletion({
      nickname: 'FinishTester',
      elapsedMs: 540125,
      falls: 2,
      coins: 28,
      mode: 'checkpoint',
      characterId: 'boy',
      skinId: 'gold',
    });

    expect(firstSubmit.isNewBest).toBe(true);
    expect(duplicateSubmit.isNewBest).toBe(false);
    expect(duplicateSubmit.entries.length).toBe(firstSubmit.entries.length);
  });
});
