import type { ObstacleSpec } from '../../types/game';
import { FLOOR_METAS } from '../constants';

export interface FloorBuildData {
  floorIndex: number; // 0 = lobby, 1..10 = floors, 11 = victory
  obstacles: ObstacleSpec[];
  /** Ordered sequence of walkable standing centers used for reachability & headroom verification */
  criticalPath: [number, number, number][];
}

export function polar(r: number, deg: number, y: number): [number, number, number] {
  const rad = (deg * Math.PI) / 180;
  return [
    Number((Math.sin(rad) * r).toFixed(3)),
    Number(y.toFixed(3)),
    Number((Math.cos(rad) * r).toFixed(3)),
  ];
}

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

/**
 * Helper to create a clean Floor Entry or Mid-Floor Checkpoint Deck + 3D Checkpoint Pad trigger.
 */
function addCheckpointDeck(
  obs: ObstacleSpec[],
  path: [number, number, number][],
  idPrefix: string,
  checkpointId: number,
  deg: number,
  r: number,
  topY: number,
  deckColor: string,
  spawnYaw: number
): void {
  const pos = polar(r, deg, topY - 0.35);
  obs.push({
    id: `${idPrefix}-deck`,
    shape: 'box',
    kind: 'solid',
    position: pos,
    rotation: [0, degToRad(deg), 0],
    size: [5.0, 0.7, 4.4],
    color: deckColor,
    inlay: false,
  });
  obs.push({
    id: `${idPrefix}-cp`,
    shape: 'box',
    kind: 'checkpoint',
    checkpointId,
    position: [pos[0], topY + 0.9, pos[2]],
    rotation: [0, degToRad(deg), 0],
    size: [2.8, 1.8, 2.8],
    spawnPoint: [pos[0], topY + 0.65, pos[2]],
    spawnYaw,
  });
  path.push([pos[0], topY, pos[2]]);
}

function addCoin(
  obs: ObstacleSpec[],
  id: string,
  x: number,
  y: number,
  z: number
): void {
  obs.push({
    id,
    shape: 'sphere',
    kind: 'collectible',
    position: [Number(x.toFixed(3)), Number(y.toFixed(3)), Number(z.toFixed(3))],
    radius: 0.52,
  });
}

/**
 * Adds a completely unobstructed radial wall-mounted Climbable Ladder between
 * a lower staging deck and an upper balcony deck (+rise units higher).
 */
function addCleanLadderStage(
  obs: ObstacleSpec[],
  path: [number, number, number][],
  idPrefix: string,
  deg: number,
  rInner: number,
  baseTopY: number,
  rise: number,
  ladderColor: string,
  pillarColor: string
): void {
  const rad = degToRad(deg);
  const sinD = Math.sin(rad);
  const cosD = Math.cos(rad);

  // Lower standing platform at rInner
  const lowerPos = polar(rInner, deg, baseTopY - 0.35);
  obs.push({
    id: `${idPrefix}-base`,
    shape: 'box',
    kind: 'solid',
    position: lowerPos,
    rotation: [0, rad, 0],
    size: [3.2, 0.7, 2.8],
    color: ladderColor,
    inlay: true,
  });
  path.push([lowerPos[0], baseTopY, lowerPos[2]]);

  // Upper pillar behind lower platform (strictly radially outward with clean AABB margin!)
  const rPillar = rInner + 3.25;
  const pillarCenterY = baseTopY + rise / 2;
  const pillarPos = polar(rPillar, deg, pillarCenterY);
  obs.push({
    id: `${idPrefix}-pillar`,
    shape: 'box',
    kind: 'solid',
    position: pillarPos,
    rotation: [0, rad, 0],
    size: [2.6, rise, 2.0],
    color: pillarColor,
    inlay: true,
  });

  // Flush ladder mounted cleanly on inward face of pillar (zero gap, zero obstruction!)
  const rLadder = rPillar - 1.23;
  const ladderPos = polar(rLadder, deg, pillarCenterY);
  obs.push({
    id: `${idPrefix}-ladder`,
    shape: 'box',
    kind: 'ladder',
    position: ladderPos,
    rotation: [0, rad, 0],
    size: [1.5, Math.max(2.4, rise - 0.1), 0.42],
    color: ladderColor,
    emissive: ladderColor,
    emissiveIntensity: 0.85,
    // Facing radially outward into the pillar rungs
    climbFacingYaw: Math.atan2(sinD, cosD),
  });
  path.push([pillarPos[0], baseTopY + rise, pillarPos[2]]);
}

/**
 * Builds all 10 expanded, distinct, progressively harder floors (H = 32u each, total 320u)
 * targeting 9-10 minutes of engaging continuous parkour without artificial waiting.
 */
export function buildTenExpandedFloors(): FloorBuildData[] {
  const results: FloorBuildData[] = [];
  let cpCounter = 1;

  // =========================================================================
  // FLOOR 1 (Y = 0 -> 32): CYAN AWAKENING — Wide Onboarding Pads & Starter Climb
  // Entry from Lobby launch deck (180 deg) -> spirals clockwise to 160 deg (before F2 deck at 180 deg!)
  // =========================================================================
  {
    const meta = FLOOR_METAS[0];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    // 18 spacious stepping pads + 1 clean mid-floor checkpoint + 1 wall ladder
    const lowerSteps = 9;
    for (let i = 0; i < lowerSteps; i++) {
      const deg = 198 + i * 16.5;
      const y = baseY + 3.6 + i * 1.42;
      const size = Math.max(3.1, 3.6 - i * 0.05);
      const pos = polar(14.6, deg, y - 0.35);
      obs.push({
        id: `f1-pad-lo-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, degToRad(deg), 0],
        size: [size, 0.7, size],
        color: i % 2 === 0 ? meta.platformColor : meta.accentColor,
        inlay: true,
      });
      path.push([pos[0], y, pos[2]]);
      if (i % 2 === 1) addCoin(obs, `coin-f1-lo-${i}`, pos[0], y + 1.1, pos[2]);
    }

    // Mid-Floor Checkpoint Pad at 0 deg (Y = 16.6)
    addCheckpointDeck(obs, path, 'f1-mid', cpCounter++, 354, 14.6, baseY + 16.6, '#ecfeff', degToRad(84));

    // Clean Cyan Wall Ladder (Y = 17.8 -> 21.4) at 16 deg!
    addCleanLadderStage(obs, path, 'f1-lad', 16, 13.0, baseY + 17.8, 3.6, '#22d3ee', '#0e7490');
    addCoin(obs, 'coin-f1-lad', ...polar(15.85, 16, baseY + 22.5));

    // Upper 7 stepping pads spiraling cleanly from 38 deg -> 154 deg (beside F2 Deck at 180 deg!)
    for (let i = 0; i < 7; i++) {
      const deg = 38 + i * 19.3;
      const y = baseY + 22.4 + i * 1.38;
      const pos = polar(14.6, deg, y - 0.35);
      obs.push({
        id: `f1-pad-hi-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, degToRad(deg), 0],
        size: [3.1, 0.7, 3.1],
        color: i % 2 === 0 ? meta.platformColor : meta.accentColor,
        inlay: true,
      });
      path.push([pos[0], y, pos[2]]);
      if (i % 2 === 0) addCoin(obs, `coin-f1-hi-${i}`, pos[0], y + 1.1, pos[2]);
    }

    // =========================================================================
    // EXTERIOR 3D VOLCANO SKY PARKOUR ("FREE FIRE SLAP" — Lobby NW Portal -> X=+62)
    // Deliberately excluded from main tower criticalPath so Floors 1-10 audit stays pure.
    // =========================================================================
    const fx = 62;
    obs.push(
      {
        id: 'fire-obby-start',
        shape: 'box',
        kind: 'solid',
        position: [fx, -0.45, 24.0],
        size: [6.4, 0.9, 6.4],
        color: '#2b1917',
        inlay: true,
      },
      {
        id: 'fire-obby-pad-1',
        shape: 'box',
        kind: 'solid',
        position: [fx, 0.15, 16.4],
        size: [3.4, 0.7, 3.4],
        color: '#451a03',
        emissive: '#ea580c',
        emissiveIntensity: 0.25,
        inlay: true,
        zoneEffect: 'fire',
      },
      {
        id: 'fire-obby-beam-2',
        shape: 'box',
        kind: 'solid',
        position: [fx, 0.75, 9.6],
        size: [1.6, 0.65, 5.2],
        color: '#7c2d12',
        emissive: '#f97316',
        emissiveIntensity: 0.35,
      },
      {
        id: 'fire-obby-pad-3',
        shape: 'box',
        kind: 'solid',
        position: [fx - 2.8, 1.35, 3.4],
        size: [2.8, 0.7, 2.8],
        color: '#451a03',
        emissive: '#dc2626',
        emissiveIntensity: 0.28,
        inlay: true,
        zoneEffect: 'fire',
      },
      {
        id: 'fire-obby-pad-4',
        shape: 'box',
        kind: 'solid',
        position: [fx + 2.8, 1.85, -1.2],
        size: [2.8, 0.7, 2.8],
        color: '#451a03',
        emissive: '#ea580c',
        emissiveIntensity: 0.28,
        inlay: true,
        zoneEffect: 'fire',
      },
      {
        id: 'fire-obby-shuttle-5',
        shape: 'box',
        kind: 'solid',
        position: [fx, 2.35, -6.8],
        size: [3.0, 0.65, 3.0],
        color: '#b91c1c',
        emissive: '#f97316',
        emissiveIntensity: 0.38,
        motion: {
          type: 'linear',
          axis: [1, 0, 0],
          amplitude: 2.6,
          speed: 1.4,
          phase: 0,
        },
      },
      {
        id: 'fire-obby-blink-6',
        shape: 'box',
        kind: 'solid',
        position: [fx - 2.2, 2.9, -12.2],
        size: [2.6, 0.6, 2.6],
        color: '#f97316',
        emissive: '#ea580c',
        emissiveIntensity: 0.45,
        motion: {
          type: 'blink',
          onDuration: 2.4,
          warnDuration: 0.75,
          offDuration: 1.15,
          phase: 0,
        },
      },
      {
        id: 'fire-obby-blink-7',
        shape: 'box',
        kind: 'solid',
        position: [fx + 2.2, 3.35, -16.8],
        size: [2.6, 0.6, 2.6],
        color: '#ef4444',
        emissive: '#dc2626',
        emissiveIntensity: 0.45,
        motion: {
          type: 'blink',
          onDuration: 2.4,
          warnDuration: 0.75,
          offDuration: 1.15,
          phase: 1.6,
        },
      },
      {
        id: 'fire-obby-beam-8',
        shape: 'box',
        kind: 'solid',
        position: [fx, 3.75, -22.2],
        size: [1.55, 0.6, 4.8],
        color: '#9a3412',
        emissive: '#fb923c',
        emissiveIntensity: 0.42,
      },
      {
        id: 'fire-obby-prize-island',
        shape: 'box',
        kind: 'solid',
        position: [fx, 3.85, -30.2],
        size: [9.4, 1.1, 8.8],
        color: '#2b1917',
        emissive: '#7c2d12',
        emissiveIntensity: 0.2,
        inlay: true,
      }
    );
    addCoin(obs, 'coin-fire-obby-1', fx, 1.65, 16.4);
    addCoin(obs, 'coin-fire-obby-2', fx - 2.8, 2.85, 3.4);
    addCoin(obs, 'coin-fire-obby-3', fx + 2.8, 3.35, -1.2);
    addCoin(obs, 'coin-fire-obby-4', fx, 5.2, -22.2);

    results.push({ floorIndex: 1, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 2 (Y = 32 -> 64): EMERALD BEAMS — Balance Beams, Pipes, Bounce & Ladder
  // =========================================================================
  {
    const meta = FLOOR_METAS[1];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f2-entry', cpCounter++, 180, 14.6, baseY, '#ecfdf5', degToRad(270));

    // Lower circuit: alternating wide catwalk beams and metallic balance pipes (198..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 199 + i * 17.0;
      const y = baseY + 1.6 + i * 1.55;
      const r = 14.2 + (i % 2 === 0 ? 0.4 : -0.4);
      const pos = polar(r, deg, y - 0.35);
      if (i % 2 === 1) {
        obs.push({
          id: `f2-pipe-lo-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: [pos[0], y - 0.65, pos[2]],
          rotation: [0, degToRad(deg), Math.PI / 2],
          radius: 0.65,
          height: 3.6,
          color: '#94a3b8',
        });
        path.push([pos[0], y, pos[2]]);
      } else {
        obs.push({
          id: `f2-beam-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, degToRad(deg), 0],
          size: [3.6, 0.65, 1.8],
          color: meta.platformColor,
          inlay: true,
        });
        path.push([pos[0], y, pos[2]]);
      }
      if (i % 2 === 0) addCoin(obs, `coin-f2-lo-${i}`, pos[0], y + 1.1, pos[2]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 48.0)
    addCheckpointDeck(obs, path, 'f2-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#ecfdf5', degToRad(86));

    // Emerald Wall Climb Ladder (+4.0u rise) at 18 deg!
    addCleanLadderStage(obs, path, 'f2-lad', 18, 13.0, baseY + 17.2, 4.0, '#34d399', '#065f46');
    addCoin(obs, 'coin-f2-lad', ...polar(15.85, 18, baseY + 22.3));

    // Upper Emerald beams & pipes (40..154 deg) + fun bounce pad on pad 3
    for (let i = 0; i < 7; i++) {
      const deg = 40 + i * 19.0;
      const y = baseY + 22.2 + i * 1.42;
      const pos = polar(14.5, deg, y - 0.35);
      if (i % 2 === 0) {
        obs.push({
          id: `f2-beam-hi-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, degToRad(deg), 0],
          size: [3.4, 0.65, 1.75],
          color: i === 6 ? meta.accentColor : meta.platformColor,
          inlay: true,
        });
      } else {
        obs.push({
          id: `f2-pipe-hi-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: [pos[0], y - 0.65, pos[2]],
          rotation: [0, degToRad(deg), Math.PI / 2],
          radius: 0.64,
          height: 3.5,
          color: '#cbd5e1',
        });
      }
      path.push([pos[0], y, pos[2]]);
      if (i === 2) {
        obs.push({
          id: 'f2-bounce-1',
          shape: 'cylinder',
          kind: 'bounce',
          position: [pos[0], y + 0.12, pos[2]],
          radius: 0.85,
          height: 0.2,
          color: '#34d399',
          emissive: '#10b981',
          emissiveIntensity: 1.2,
          bounceVelocity: 17.0,
        });
      }
      if (i % 2 === 1) addCoin(obs, `coin-f2-hi-${i}`, pos[0], y + 1.1, pos[2]);
    }

    results.push({ floorIndex: 2, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 3 (Y = 64 -> 96): AMBER SHUTTLES — Horizontally Oscillating Platforms
  // =========================================================================
  {
    const meta = FLOOR_METAS[2];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f3-entry', cpCounter++, 180, 14.6, baseY, '#fffbeb', degToRad(270));

    // Lower circuit: alternating solid rest pads & smoothly oscillating shuttles (9 steps)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const y = baseY + 1.5 + i * 1.5;
      const isShuttle = i % 2 === 1;
      const rad = degToRad(deg);
      const pos = polar(isShuttle ? 13.4 : 14.6, deg, y - 0.35);
      obs.push({
        id: `f3-lo-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, rad, 0],
        size: isShuttle ? [3.0, 0.65, 2.9] : [3.2, 0.7, 3.1],
        color: isShuttle ? meta.accentColor : meta.platformColor,
        inlay: true,
        motion: isShuttle
          ? {
              type: 'linear',
              axis: [Math.sin(rad), 0, Math.cos(rad)],
              amplitude: 1.9,
              speed: 1.15 + i * 0.05,
              phase: i * 1.1,
            }
          : undefined,
      });
      path.push([pos[0], y, pos[2]]);
      if (isShuttle) addCoin(obs, `coin-f3-lo-${i}`, pos[0], y + 1.15, pos[2]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 80.0)
    addCheckpointDeck(obs, path, 'f3-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#fffbeb', degToRad(86));

    // Upper circuit: 9 steps with tangential & radial shuttles + bounce pad (18..154 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 18 + i * 17.0;
      const y = baseY + 17.5 + i * 1.55;
      const isShuttle = i % 2 === 0 && i < 8;
      const rad = degToRad(deg);
      const pos = polar(isShuttle ? 13.2 : 14.6, deg, y - 0.35);
      obs.push({
        id: `f3-hi-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, rad, 0],
        size: isShuttle ? [2.9, 0.65, 2.8] : [3.1, 0.7, 3.0],
        color: isShuttle ? meta.accentColor : meta.platformColor,
        inlay: true,
        motion: isShuttle
          ? {
              type: 'linear',
              axis: [Math.sin(rad), 0, Math.cos(rad)],
              amplitude: 2.1,
              speed: 1.25 + i * 0.04,
              phase: i * 0.9,
            }
          : undefined,
      });
      path.push([pos[0], y, pos[2]]);
      if (i % 2 === 0) addCoin(obs, `coin-f3-hi-${i}`, pos[0], y + 1.15, pos[2]);
    }

    // =========================================================================
    // SECRET EXTERIOR SKY PARKOUR ("FREE ELECTRIC" — Opens North -Z behind f3-entry!)
    // Deliberately excluded from main tower criticalPath so main Floors 1-10 audit stays pure.
    // =========================================================================
    obs.push(
      {
        id: 'elec-bridge',
        shape: 'box',
        kind: 'solid',
        position: [0, baseY - 0.35, -19.5],
        size: [4.4, 0.7, 5.2],
        color: '#0e7490',
        inlay: true,
      },
      {
        id: 'elec-beam-1',
        shape: 'box',
        kind: 'solid',
        position: [0, baseY - 0.05, -26.8],
        size: [1.35, 0.6, 4.6],
        color: '#06b6d4',
        emissive: '#0284c7',
        emissiveIntensity: 0.25,
      },
      {
        id: 'elec-pad-2',
        shape: 'box',
        kind: 'solid',
        position: [-2.1, baseY + 0.45, -32.6],
        size: [2.2, 0.65, 2.2],
        color: '#0284c7',
        inlay: true,
      },
      {
        id: 'elec-pad-3',
        shape: 'box',
        kind: 'solid',
        position: [2.1, baseY + 0.95, -36.9],
        size: [2.1, 0.65, 2.1],
        color: '#2563eb',
        inlay: true,
      },
      {
        id: 'elec-shuttle-4',
        shape: 'box',
        kind: 'solid',
        position: [0, baseY + 1.45, -41.5],
        size: [2.3, 0.6, 2.3],
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.3,
        motion: {
          type: 'linear',
          axis: [1, 0, 0],
          amplitude: 2.5,
          speed: 1.55,
          phase: 0,
        },
      },
      {
        id: 'elec-blink-5',
        shape: 'box',
        kind: 'solid',
        position: [-1.45, baseY + 1.95, -46.1],
        size: [2.1, 0.55, 2.1],
        color: '#22d3ee',
        emissive: '#06b6d4',
        emissiveIntensity: 0.4,
        motion: {
          type: 'blink',
          onDuration: 2.0,
          warnDuration: 0.75,
          offDuration: 1.35,
          phase: 0,
        },
      },
      {
        id: 'elec-blink-6',
        shape: 'box',
        kind: 'solid',
        position: [1.45, baseY + 2.35, -50.2],
        size: [2.0, 0.55, 2.0],
        color: '#38bdf8',
        emissive: '#0284c7',
        emissiveIntensity: 0.4,
        motion: {
          type: 'blink',
          onDuration: 2.0,
          warnDuration: 0.75,
          offDuration: 1.35,
          phase: 1.8,
        },
      },
      {
        id: 'elec-beam-7',
        shape: 'box',
        kind: 'solid',
        position: [0, baseY + 2.65, -53.8],
        size: [1.25, 0.55, 2.6],
        color: '#facc15',
        emissive: '#ca8a04',
        emissiveIntensity: 0.35,
      },
      {
        id: 'elec-prize-island',
        shape: 'box',
        kind: 'solid',
        position: [0, baseY + 2.7, -59.5],
        size: [7.4, 0.9, 6.8],
        color: '#1e3a8a',
        inlay: true,
      }
    );

    results.push({ floorIndex: 3, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 4 (Y = 96 -> 128): COBALT SPHERES — Floating Glossy Sphere Spiral + Ladder
  // =========================================================================
  {
    const meta = FLOOR_METAS[3];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f4-entry', cpCounter++, 180, 14.6, baseY, '#eff6ff', degToRad(270));

    // Lower 9 spheres spiraling 200..336 deg
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const topY = baseY + 1.5 + i * 1.5;
      const sr = Math.max(1.24, 1.46 - i * 0.02);
      const r = 14.2 + Math.sin(i * 1.15) * 1.1;
      const pos = polar(r, deg, topY - sr);
      obs.push({
        id: `f4-sph-lo-${i}`,
        shape: 'sphere',
        kind: 'solid',
        position: pos,
        radius: sr,
        color: i % 2 === 0 ? meta.platformColor : meta.accentColor,
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 1) addCoin(obs, `coin-f4-lo-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 112.0)
    addCheckpointDeck(obs, path, 'f4-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#eff6ff', degToRad(86));

    // Cobalt Wall Ladder (+4.0u rise) at 18 deg!
    addCleanLadderStage(obs, path, 'f4-lad', 18, 13.0, baseY + 17.2, 4.0, '#60a5fa', '#1e3a8a');
    addCoin(obs, 'coin-f4-lad', ...polar(15.85, 18, baseY + 22.3));

    // Upper 7 spheres spiraling 40..154 deg
    for (let i = 0; i < 7; i++) {
      const deg = 40 + i * 19.0;
      const topY = baseY + 22.2 + i * 1.42;
      const sr = Math.max(1.20, 1.38 - i * 0.025);
      const r = 14.2 + Math.cos(i * 1.2) * 1.0;
      const pos = polar(r, deg, topY - sr);
      obs.push({
        id: `f4-sph-hi-${i}`,
        shape: 'sphere',
        kind: 'solid',
        position: pos,
        radius: sr,
        color: i % 2 === 0 ? meta.accentColor : meta.platformColor,
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 0) addCoin(obs, `coin-f4-hi-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    results.push({ floorIndex: 4, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 5 (Y = 128 -> 160): ROSE LASER GRID — Neon Kill Laser Hurdles
  // =========================================================================
  {
    const meta = FLOOR_METAS[4];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f5-entry', cpCounter++, 180, 14.6, baseY, '#fff1f2', degToRad(270));

    // Lower 9 laser terraces (200..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const y = baseY + 1.5 + i * 1.5;
      const rad = degToRad(deg);
      const pos = polar(14.5, deg, y - 0.35);
      obs.push({
        id: `f5-lo-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, rad, 0],
        size: [3.6, 0.7, 3.0],
        color: i % 2 === 0 ? meta.platformColor : '#fda4af',
        inlay: true,
      });
      path.push([pos[0], y, pos[2]]);

      if (i % 2 === 1) {
        obs.push({
          id: `f5-laser-lo-${i}`,
          shape: 'cylinder',
          kind: 'hazard',
          position: [pos[0], y + 0.58, pos[2]],
          rotation: [Math.PI / 2, rad, 0],
          radius: 0.13,
          height: 3.4,
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.2,
        });
        addCoin(obs, `coin-f5-lo-${i}`, pos[0], y + 1.85, pos[2]);
      }
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 144.0)
    addCheckpointDeck(obs, path, 'f5-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#fff1f2', degToRad(86));

    // Upper 9 laser terraces with moving lasers (18..154 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 18 + i * 17.0;
      const y = baseY + 17.5 + i * 1.55;
      const rad = degToRad(deg);
      const pos = polar(14.5, deg, y - 0.35);
      obs.push({
        id: `f5-hi-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, rad, 0],
        size: [3.6, 0.7, 3.0],
        color: i % 2 === 0 ? '#fda4af' : meta.platformColor,
        inlay: true,
      });
      path.push([pos[0], y, pos[2]]);

      if (i % 2 === 0 && i < 8) {
        const move = i % 4 === 2;
        obs.push({
          id: `f5-laser-hi-${i}`,
          shape: 'cylinder',
          kind: 'hazard',
          position: [pos[0], y + 0.6, pos[2]],
          rotation: [Math.PI / 2, rad, 0],
          radius: 0.13,
          height: 3.4,
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.3,
          motion: move
            ? {
                type: 'linear',
                axis: [Math.cos(rad), 0, -Math.sin(rad)],
                amplitude: 1.1,
                speed: 1.5,
                phase: i,
              }
            : undefined,
        });
        addCoin(obs, `coin-f5-hi-${i}`, pos[0], y + 1.9, pos[2]);
      }
    }

    results.push({ floorIndex: 5, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 6 (Y = 160 -> 192): VIOLET TURNTABLES — Spinning Discs, Crosses & Ladder
  // =========================================================================
  {
    const meta = FLOOR_METAS[5];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f6-entry', cpCounter++, 180, 14.6, baseY, '#f5f3ff', degToRad(270));

    // Lower 9 spinning turntables & anchor pads (200..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const y = baseY + 1.5 + i * 1.5;
      const isDisc = i % 2 === 1;
      const pos = polar(14.3, deg, y - 0.35);
      if (isDisc) {
        obs.push({
          id: `f6-disc-lo-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: pos,
          radius: 2.15,
          height: 0.65,
          color: meta.accentColor,
          motion: {
            type: 'rotate',
            pivot: pos,
            axis: 'y',
            speed: (i % 4 === 1 ? 1 : -1) * 0.95,
            initialAngle: i * 0.5,
          },
        });
        addCoin(obs, `coin-f6-lo-${i}`, pos[0], y + 1.1, pos[2]);
      } else {
        obs.push({
          id: `f6-pad-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, degToRad(deg), 0],
          size: [3.0, 0.7, 2.9],
          color: meta.platformColor,
          inlay: true,
        });
      }
      path.push([pos[0], y, pos[2]]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 176.0)
    addCheckpointDeck(obs, path, 'f6-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#f5f3ff', degToRad(86));

    // Violet Wall Climb Ladder (+4.0u rise) at 18 deg!
    addCleanLadderStage(obs, path, 'f6-lad', 18, 13.0, baseY + 17.2, 4.0, '#c084fc', '#5b21b6');
    addCoin(obs, 'coin-f6-lad', ...polar(15.85, 18, baseY + 22.3));

    // Upper 7 rotating discs & spinning beam bars (40..154 deg)
    for (let i = 0; i < 7; i++) {
      const deg = 40 + i * 19.0;
      const y = baseY + 22.2 + i * 1.42;
      const pos = polar(14.3, deg, y - 0.35);
      if (i % 2 === 0 && i < 6) {
        obs.push({
          id: `f6-bar-hi-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          size: [4.2, 0.65, 1.85],
          color: meta.accentColor,
          motion: {
            type: 'rotate',
            pivot: pos,
            axis: 'y',
            speed: (i % 4 === 0 ? 1 : -1) * 0.85,
            initialAngle: i * 0.6,
          },
        });
        addCoin(obs, `coin-f6-hi-${i}`, pos[0], y + 1.15, pos[2]);
      } else {
        obs.push({
          id: `f6-disc-hi-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: pos,
          radius: 1.95,
          height: 0.65,
          color: meta.platformColor,
          motion: {
            type: 'rotate',
            pivot: pos,
            axis: 'y',
            speed: -1.1,
            initialAngle: i,
          },
        });
      }
      path.push([pos[0], y, pos[2]]);
    }

    results.push({ floorIndex: 6, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 7 (Y = 192 -> 224): CRIMSON PILLARS — Tall Precision Vertical Columns
  // =========================================================================
  {
    const meta = FLOOR_METAS[6];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f7-entry', cpCounter++, 180, 14.6, baseY, '#fef2f2', degToRad(270));

    // Lower 9 precision crimson pillars (200..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const topY = baseY + 1.5 + i * 1.5;
      const cylR = Math.max(1.06, 1.32 - i * 0.025);
      const h = 3.2 + (i % 3) * 0.6;
      const r = 14.0 + (i % 2 === 0 ? 0.9 : -0.9);
      const pos = polar(r, deg, topY - h / 2);
      obs.push({
        id: `f7-pil-lo-${i}`,
        shape: 'cylinder',
        kind: 'solid',
        position: pos,
        radius: cylR,
        height: h,
        color: i % 2 === 0 ? meta.platformColor : meta.accentColor,
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 1) addCoin(obs, `coin-f7-lo-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 208.0)
    addCheckpointDeck(obs, path, 'f7-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#fef2f2', degToRad(86));

    // Upper 9 narrower crimson pillars weaving in radius (18..154 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 18 + i * 17.0;
      const topY = baseY + 17.5 + i * 1.55;
      const cylR = Math.max(1.0, 1.2 - i * 0.02);
      const h = 3.4 + (i % 3) * 0.6;
      const r = 14.0 + Math.sin(i * 1.3) * 1.25;
      const pos = polar(r, deg, topY - h / 2);
      obs.push({
        id: `f7-pil-hi-${i}`,
        shape: 'cylinder',
        kind: 'solid',
        position: pos,
        radius: cylR,
        height: h,
        color: i % 2 === 0 ? meta.accentColor : meta.platformColor,
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 0) addCoin(obs, `coin-f7-hi-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    results.push({ floorIndex: 7, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 8 (Y = 224 -> 256): MINT MIRAGE — Synchronized Blinking Phase Platforms
  // =========================================================================
  {
    const meta = FLOOR_METAS[7];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f8-entry', cpCounter++, 180, 14.6, baseY, '#f0fdfa', degToRad(270));

    // Lower 9 tiles: staggered blinking waves with safe teal anchors every 3rd step
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const topY = baseY + 1.5 + i * 1.5;
      const isSafe = i % 3 === 2;
      const pos = polar(14.5, deg, topY - 0.3);
      obs.push({
        id: `f8-lo-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, degToRad(deg), 0],
        size: isSafe ? [3.2, 0.7, 3.0] : [2.75, 0.55, 2.75],
        color: isSafe ? '#0f766e' : meta.accentColor,
        emissive: isSafe ? undefined : '#2dd4bf',
        emissiveIntensity: isSafe ? 0 : 0.36,
        inlay: isSafe,
        motion: isSafe
          ? undefined
          : {
              type: 'blink',
              onDuration: 2.8,
              warnDuration: 0.9,
              offDuration: 1.4,
              phase: i * 0.75,
            },
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 1) addCoin(obs, `coin-f8-lo-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 240.0)
    addCheckpointDeck(obs, path, 'f8-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#f0fdfa', degToRad(86));

    // Mint Safe Wall Ladder (+4.0u rise) at 18 deg!
    addCleanLadderStage(obs, path, 'f8-lad', 18, 13.0, baseY + 17.2, 4.0, '#2dd4bf', '#115e59');
    addCoin(obs, 'coin-f8-lad', ...polar(15.85, 18, baseY + 22.3));

    // Upper 7 rhythmic blinking tiles (40..154 deg)
    for (let i = 0; i < 7; i++) {
      const deg = 40 + i * 19.0;
      const topY = baseY + 22.2 + i * 1.42;
      const isSafe = i === 3 || i === 6;
      const pos = polar(14.5, deg, topY - 0.3);
      obs.push({
        id: `f8-hi-${i}`,
        shape: 'box',
        kind: 'solid',
        position: pos,
        rotation: [0, degToRad(deg), 0],
        size: isSafe ? [3.1, 0.7, 2.9] : [2.65, 0.55, 2.65],
        color: isSafe ? '#0f766e' : meta.accentColor,
        emissive: isSafe ? undefined : '#2dd4bf',
        emissiveIntensity: isSafe ? 0 : 0.4,
        inlay: isSafe,
        motion: isSafe
          ? undefined
          : {
              type: 'blink',
              onDuration: 2.6,
              warnDuration: 0.85,
              offDuration: 1.45,
              phase: i * 0.85,
            },
      });
      path.push([pos[0], topY, pos[2]]);
      if (i % 2 === 0) addCoin(obs, `coin-f8-hi-${i}`, pos[0], topY + 1.1, pos[2]);
    }

    results.push({ floorIndex: 8, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 9 (Y = 256 -> 288): SUNSET SWEEPERS — Advanced Hybrid Zigzags & Sweepers
  // =========================================================================
  {
    const meta = FLOOR_METAS[8];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f9-entry', cpCounter++, 180, 14.6, baseY, '#fff7ed', degToRad(270));

    // Lower 9 steps: zigzagging radii + 2 circular rotating sweeper arenas (200..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const topY = baseY + 1.5 + i * 1.5;
      const isArena = i === 3 || i === 7;
      const r = isArena ? 13.8 : 14.4 + (i % 2 === 0 ? 1.0 : -1.0);
      const pos = polar(r, deg, topY - 0.35);

      if (isArena) {
        obs.push({
          id: `f9-arena-lo-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: pos,
          radius: 2.3,
          height: 0.7,
          color: meta.accentColor,
        });
        obs.push({
          id: `f9-sweep-lo-${i}`,
          shape: 'box',
          kind: 'hazard',
          position: [pos[0], topY + 0.62, pos[2]],
          size: [4.6, 0.28, 0.28],
          color: '#ffffff',
          emissive: '#ef4444',
          emissiveIntensity: 2.3,
          motion: {
            type: 'rotate',
            pivot: [pos[0], topY + 0.62, pos[2]],
            axis: 'y',
            speed: i === 3 ? 1.3 : -1.45,
            initialAngle: i,
          },
        });
        addCoin(obs, `coin-f9-lo-${i}`, pos[0], topY + 1.9, pos[2]);
      } else {
        obs.push({
          id: `f9-zig-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, degToRad(deg), 0],
          size: [2.6, 0.7, 2.6],
          color: meta.platformColor,
          inlay: true,
        });
        if (i % 2 === 1) addCoin(obs, `coin-f9-lo-${i}`, pos[0], topY + 1.1, pos[2]);
      }
      path.push([pos[0], topY, pos[2]]);
    }

    // Mid-Floor Checkpoint Deck at 356 deg (Y = 272.0)
    addCheckpointDeck(obs, path, 'f9-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#fff7ed', degToRad(86));

    // Upper 9 steps: moving shuttles + sweeper arenas + tight corners (18..154 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 18 + i * 17.0;
      const topY = baseY + 17.5 + i * 1.55;
      const rad = degToRad(deg);
      const isArena = i === 2 || i === 6;
      const isShuttle = i === 4;
      const r = isArena ? 13.8 : 14.3 + (i % 2 === 0 ? 0.8 : -0.8);
      const pos = polar(r, deg, topY - 0.35);

      if (isArena) {
        obs.push({
          id: `f9-arena-hi-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: pos,
          radius: 2.25,
          height: 0.7,
          color: meta.accentColor,
        });
        obs.push({
          id: `f9-sweep-hi-${i}`,
          shape: 'box',
          kind: 'hazard',
          position: [pos[0], topY + 0.62, pos[2]],
          size: [4.5, 0.28, 0.28],
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.4,
          motion: {
            type: 'rotate',
            pivot: [pos[0], topY + 0.62, pos[2]],
            axis: 'y',
            speed: i === 2 ? -1.4 : 1.55,
            initialAngle: 0.5,
          },
        });
        addCoin(obs, `coin-f9-hi-${i}`, pos[0], topY + 1.9, pos[2]);
      } else {
        obs.push({
          id: `f9-zig-hi-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [2.6, 0.65, 2.6],
          color: isShuttle ? meta.accentColor : meta.platformColor,
          inlay: true,
          motion: isShuttle
            ? {
                type: 'linear',
                axis: [Math.sin(rad), 0, Math.cos(rad)],
                amplitude: 1.8,
                speed: 1.4,
                phase: 0.4,
              }
            : undefined,
        });
        if (i % 2 === 0) addCoin(obs, `coin-f9-hi-${i}`, pos[0], topY + 1.1, pos[2]);
      }
      path.push([pos[0], topY, pos[2]]);
    }

    results.push({ floorIndex: 9, obstacles: obs, criticalPath: path });
  }

  // =========================================================================
  // FLOOR 10 (Y = 288 -> 320): OBSIDIAN GAUNTLET — Grand Finale Challenge!
  // Combines shuttles, lasers, rotating turntables, blinking tiles, spheres,
  // sweepers, and the final Golden Summit Ladder into Victory Hall (Y = 320)!
  // =========================================================================
  {
    const meta = FLOOR_METAS[9];
    const baseY = meta.baseY;
    const obs: ObstacleSpec[] = [];
    const path: [number, number, number][] = [];

    addCheckpointDeck(obs, path, 'f10-entry', cpCounter++, 180, 14.6, baseY, '#fdf4ff', degToRad(270));

    // Lower 9 grand-finale hybrid challenges (200..336 deg)
    for (let i = 0; i < 9; i++) {
      const deg = 200 + i * 17.0;
      const topY = baseY + 1.5 + i * 1.5;
      const rad = degToRad(deg);
      const pos = polar(14.2, deg, topY - 0.35);

      if (i === 0 || i === 4) {
        // Moving obsidian shuttle
        obs.push({
          id: `f10-shuttle-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [2.7, 0.65, 2.7],
          color: meta.accentColor,
          inlay: true,
          motion: {
            type: 'linear',
            axis: [Math.sin(rad), 0, Math.cos(rad)],
            amplitude: 1.8,
            speed: 1.45,
            phase: i,
          },
        });
      } else if (i === 1 || i === 5) {
        // Laser hurdle pad
        obs.push({
          id: `f10-laserpad-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [3.4, 0.7, 2.8],
          color: meta.platformColor,
          inlay: true,
        });
        obs.push({
          id: `f10-laser-lo-${i}`,
          shape: 'cylinder',
          kind: 'hazard',
          position: [pos[0], topY + 0.6, pos[2]],
          rotation: [Math.PI / 2, rad, 0],
          radius: 0.13,
          height: 3.2,
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.4,
        });
        addCoin(obs, `coin-f10-lo-${i}`, pos[0], topY + 1.9, pos[2]);
      } else if (i === 2 || i === 6) {
        // Blinking neon phase tile
        obs.push({
          id: `f10-blink-lo-${i}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [2.6, 0.55, 2.6],
          color: '#f0abfc',
          emissive: '#e879f9',
          emissiveIntensity: 0.42,
          motion: {
            type: 'blink',
            onDuration: 2.5,
            warnDuration: 0.85,
            offDuration: 1.4,
            phase: i * 0.6,
          },
        });
      } else if (i === 3 || i === 7) {
        // Rotating turntable with sweeper hazard
        obs.push({
          id: `f10-disc-lo-${i}`,
          shape: 'cylinder',
          kind: 'solid',
          position: pos,
          radius: 2.2,
          height: 0.65,
          color: meta.platformColor,
          motion: { type: 'rotate', pivot: pos, axis: 'y', speed: 0.9, initialAngle: i },
        });
        obs.push({
          id: `f10-sweep-lo-${i}`,
          shape: 'box',
          kind: 'hazard',
          position: [pos[0], topY + 0.62, pos[2]],
          size: [4.2, 0.26, 0.26],
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.4,
          motion: {
            type: 'rotate',
            pivot: [pos[0], topY + 0.62, pos[2]],
            axis: 'y',
            speed: -1.35,
            initialAngle: 0.4,
          },
        });
        addCoin(obs, `coin-f10-lo-${i}`, pos[0], topY + 1.95, pos[2]);
      } else {
        // Floating sphere bridge into mid checkpoint
        const sr = 1.24;
        obs.push({
          id: `f10-sph-lo-${i}`,
          shape: 'sphere',
          kind: 'solid',
          position: polar(14.2, deg, topY - sr),
          radius: sr,
          color: meta.accentColor,
        });
      }
      path.push([pos[0], topY, pos[2]]);
    }

    // Final Mid-Floor Checkpoint Deck at 356 deg (Y = 304.0)
    addCheckpointDeck(obs, path, 'f10-mid', cpCounter++, 356, 14.6, baseY + 16.0, '#fdf4ff', degToRad(86));

    // Upper 8 grand-finale steps curving into the Open Victory Stairwell (18..146 deg -> (0, 318.2, 6.2))
    const upperFinale: { deg: number; r: number; yOff: number; type: 'blink' | 'sphere' | 'shuttle' | 'laser' | 'gold' }[] = [
      { deg: 18, r: 14.2, yOff: 17.5, type: 'blink' },
      { deg: 36, r: 14.2, yOff: 19.0, type: 'laser' },
      { deg: 54, r: 14.0, yOff: 20.5, type: 'sphere' },
      { deg: 74, r: 13.8, yOff: 22.0, type: 'shuttle' },
      { deg: 94, r: 13.8, yOff: 23.6, type: 'blink' },
      { deg: 114, r: 13.2, yOff: 25.2, type: 'sphere' },
      { deg: 134, r: 11.4, yOff: 26.8, type: 'gold' },
      { deg: 158, r: 9.2, yOff: 28.4, type: 'gold' },
    ];

    upperFinale.forEach((step, idx) => {
      const topY = baseY + step.yOff;
      const rad = degToRad(step.deg);
      const pos = polar(step.r, step.deg, topY - 0.35);

      if (step.type === 'sphere') {
        const sr = 1.24;
        const sPos = polar(step.r, step.deg, topY - sr);
        obs.push({
          id: `f10-hi-sph-${idx}`,
          shape: 'sphere',
          kind: 'solid',
          position: sPos,
          radius: sr,
          color: meta.accentColor,
        });
      } else if (step.type === 'blink') {
        obs.push({
          id: `f10-hi-blink-${idx}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [2.6, 0.55, 2.6],
          color: '#f0abfc',
          emissive: '#e879f9',
          emissiveIntensity: 0.42,
          motion: {
            type: 'blink',
            onDuration: 2.5,
            warnDuration: 0.85,
            offDuration: 1.35,
            phase: idx * 0.7,
          },
        });
      } else if (step.type === 'shuttle') {
        obs.push({
          id: `f10-hi-shuttle-${idx}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [2.8, 0.65, 2.6],
          color: meta.accentColor,
          inlay: true,
          motion: {
            type: 'linear',
            axis: [Math.sin(rad), 0, Math.cos(rad)],
            amplitude: 1.7,
            speed: 1.45,
            phase: 0.5,
          },
        });
      } else if (step.type === 'laser') {
        obs.push({
          id: `f10-hi-lpad-${idx}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [3.4, 0.7, 2.8],
          color: meta.platformColor,
          inlay: true,
        });
        obs.push({
          id: `f10-hi-laser-${idx}`,
          shape: 'cylinder',
          kind: 'hazard',
          position: [pos[0], topY + 0.6, pos[2]],
          rotation: [Math.PI / 2, rad, 0],
          radius: 0.13,
          height: 3.2,
          color: '#ffffff',
          emissive: '#ff1e56',
          emissiveIntensity: 2.4,
        });
      } else {
        obs.push({
          id: `f10-hi-gold-${idx}`,
          shape: 'box',
          kind: 'solid',
          position: pos,
          rotation: [0, rad, 0],
          size: [3.2, 0.7, 3.0],
          color: '#facc15',
          emissive: '#b45309',
          emissiveIntensity: 0.25,
          inlay: true,
        });
      }
      path.push([pos[0], topY, pos[2]]);
      if (idx % 2 === 0) addCoin(obs, `coin-f10-hi-${idx}`, pos[0], topY + 1.2, pos[2]);
    });

    // Final Golden Launch Deck at (0, 317.6, -7.2) + Golden Summit Ladder into Victory Hall (Y = 320.0)!
    obs.push({
      id: 'f10-gold-launch',
      shape: 'box',
      kind: 'solid',
      position: [0, baseY + 29.3, -7.2],
      size: [3.6, 0.7, 3.0],
      color: '#fde047',
      emissive: '#d97706',
      emissiveIntensity: 0.28,
      inlay: true,
    });
    path.push([0, baseY + 29.65, -7.2]);
    addCoin(obs, 'coin-f10-summit', 0, baseY + 30.8, -7.2);

    // Flush Golden Summit Ladder climbing cleanly onto Victory Hall South Bridge (z = -4.2)
    obs.push({
      id: 'f10-summit-ladder',
      shape: 'box',
      kind: 'ladder',
      position: [0, baseY + 30.7, -4.46],
      size: [1.6, 2.5, 0.42],
      color: '#fde047',
      emissive: '#f59e0b',
      emissiveIntensity: 1.0,
      climbFacingYaw: 0, // Facing +Z into Victory Bridge
    });

    results.push({ floorIndex: 10, obstacles: obs, criticalPath: path });
  }

  return results;
}
