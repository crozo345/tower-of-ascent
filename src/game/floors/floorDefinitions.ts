import { FLOOR_HEIGHT, VICTORY_Y } from '../constants';
import {
  buildTenExpandedFloors,
  type FloorBuildData,
} from './floorTierBuilders';

export type { FloorBuildData };

/**
 * Generates the entire 320u 10-floor Tower specification:
 * - Floor 0: Spacious Commercial Lobby Courtyard (with Start Ladder + room for Global Top 3 Hall of Fame!)
 * - Floors 1..10: 10 distinct progressive parkour courses (~9-10 min target run duration)
 * - Floor 11: Radiant Victory Sanctuary Hall (Y = 320.0)
 */
export function buildAllFloorDefinitions(): FloorBuildData[] {
  const floors: FloorBuildData[] = [];

  // =========================================================================
  // FLOOR 0: LOBBY SANCTUARY COURTYARD (Y = 0, R = 19.6)
  // Player spawns at (0, 0.55, 2.5) facing -Z toward Starter Ladder!
  // Lobby 3D Global Top 3 Hall of Fame sits cleanly behind at (0, 0, +11.8)!
  // =========================================================================
  floors.push({
    floorIndex: 0,
    obstacles: [
      {
        id: 'lobby-floor',
        shape: 'cylinder',
        kind: 'solid',
        position: [0, -0.5, 0],
        radius: 19.6,
        height: 1.0,
        color: '#e2e8f0',
      },
      {
        id: 'lobby-center-pad',
        shape: 'cylinder',
        kind: 'solid',
        position: [0, 0.06, 0],
        radius: 5.8,
        height: 0.14,
        color: '#bae6fd',
        emissive: '#38bdf8',
        emissiveIntensity: 0.15,
      },
      // Elevated Start Launch Deck at -Z (180 deg, r = 13.8)
      {
        id: 'lobby-step-1',
        shape: 'box',
        kind: 'solid',
        position: [0, 1.15, -13.6],
        size: [5.2, 2.3, 3.2],
        color: '#0284c7',
        inlay: true,
      },
      // Starter Climbable Ladder flush on +Z front face of Start Launch Deck
      {
        id: 'lobby-ladder-start',
        shape: 'box',
        kind: 'ladder',
        position: [0, 1.2, -11.76],
        size: [1.6, 2.4, 0.42],
        color: '#22d3ee',
        emissive: '#38bdf8',
        emissiveIntensity: 0.9,
        climbFacingYaw: Math.PI,
      },
      // Side jump step for players who prefer hopping up
      {
        id: 'lobby-side-step',
        shape: 'box',
        kind: 'solid',
        position: [-4.0, 0.55, -12.4],
        size: [2.4, 1.1, 2.4],
        color: '#38bdf8',
        inlay: true,
      },
      // Welcome 3D Golden Coin right atop the starter launch deck!
      {
        id: 'coin-lobby-1',
        shape: 'sphere',
        kind: 'collectible',
        position: [0, 3.35, -13.6],
        radius: 0.52,
      },
    ],
    criticalPath: [
      [0, 0.0, 2.5],
      [0, 2.3, -13.6],
    ],
  });

  // =========================================================================
  // FLOORS 1..10: PROGRESSIVE 320u PARKOUR COURSES
  // =========================================================================
  floors.push(...buildTenExpandedFloors());

  // =========================================================================
  // FLOOR 11 (Y = 320): VICTORY SANCTUARY HALL (Wide Open North-South Entry!)
  // =========================================================================
  floors.push({
    floorIndex: 11,
    obstacles: [
      // Main South-Center Victory Hall Deck (z = 0.0 .. 16.0)
      {
        id: 'victory-hall-main',
        shape: 'box',
        kind: 'solid',
        position: [0, VICTORY_Y - 0.4, 8.0],
        size: [30.0, 0.8, 16.0],
        color: '#f8fafc',
      },
      // Left wing deck (x = -17..-6, z = -12..0, leaving huge open central stairwell x=-6..+6!)
      {
        id: 'victory-hall-left',
        shape: 'box',
        kind: 'solid',
        position: [-11.5, VICTORY_Y - 0.4, -6.0],
        size: [11.0, 0.8, 12.0],
        color: '#f8fafc',
      },
      // Right wing deck (x = +6..+17, z = -12..0)
      {
        id: 'victory-hall-right',
        shape: 'box',
        kind: 'solid',
        position: [11.5, VICTORY_Y - 0.4, -6.0],
        size: [11.0, 0.8, 12.0],
        color: '#f8fafc',
      },
      // Golden bridge landing right at top of Summit Ladder (z = -4.2 .. 0.0)
      {
        id: 'victory-hall-bridge',
        shape: 'box',
        kind: 'solid',
        position: [0, VICTORY_Y - 0.4, -2.1],
        size: [5.2, 0.8, 4.2],
        color: '#f5b818',
        inlay: false,
      },
      // Raised satin-gold finish threshold pedestal at +Z (0, 320, 9.5)
      {
        id: 'victory-pedestal',
        shape: 'box',
        kind: 'solid',
        position: [0, VICTORY_Y + 0.15, 9.5],
        size: [6.4, 0.3, 4.8],
        color: '#f5b818',
        emissive: '#92400e',
        emissiveIntensity: 0.14,
      },
      {
        id: 'victory-portal-trigger',
        shape: 'box',
        kind: 'victory',
        position: [0, VICTORY_Y + 2.2, 10.2],
        size: [4.8, 4.2, 3.0],
      },
      // Solid walkable bench seat colliders in the Victory Summit Lounge (Y = 320)
      {
        id: 'victory-bench-sw',
        shape: 'box',
        kind: 'solid',
        position: [-9.8, VICTORY_Y + 0.36, 5.4],
        size: [3.2, 0.72, 1.05],
        color: '#b45309',
        inlay: false,
      },
      {
        id: 'victory-bench-se',
        shape: 'box',
        kind: 'solid',
        position: [9.8, VICTORY_Y + 0.36, 5.4],
        size: [3.2, 0.72, 1.05],
        color: '#b45309',
        inlay: false,
      },
      // Open-Air Carpet Flyers Rooftop Sky Terrace (Y = 352.0 — atop the entire Tower!)
      {
        id: 'victory-rooftop-deck',
        shape: 'cylinder',
        kind: 'solid',
        position: [0, VICTORY_Y + 31.6, 0],
        radius: 18.8,
        height: 0.8,
        color: '#e2e8f0',
        inlay: false,
      },
      // Solid Rooftop Bench seat colliders for Carpet Flyers chilling above the clouds!
      {
        id: 'victory-rooftop-bench-w',
        shape: 'box',
        kind: 'solid',
        position: [-8.5, VICTORY_Y + 32.36, -2.0],
        size: [1.1, 0.72, 3.4],
        color: '#b45309',
        inlay: false,
      },
      {
        id: 'victory-rooftop-bench-e',
        shape: 'box',
        kind: 'solid',
        position: [8.5, VICTORY_Y + 32.36, -2.0],
        size: [1.1, 0.72, 3.4],
        color: '#b45309',
        inlay: false,
      },
    ],
    criticalPath: [
      [0, VICTORY_Y, -2.1],
      [0, VICTORY_Y + 0.3, 9.5],
    ],
  });

  void FLOOR_HEIGHT;
  return floors;
}
