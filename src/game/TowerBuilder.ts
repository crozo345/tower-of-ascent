import * as THREE from 'three';
import type {
  Collider,
  LeaderboardEntry,
  LeaderboardSourceStatus,
  ObstacleMotion,
  ObstacleSpec,
} from '../types/game';
import {
  FLOOR_HEIGHT,
  FLOOR_METAS,
  TOTAL_FLOORS,
  TOWER_RADIUS,
  TOWER_SIDES,
  VICTORY_Y,
} from './constants';
import { buildAllFloorDefinitions } from './floors/floorDefinitions';
import { MaterialLibrary } from './assets/MaterialLibrary';
import { createGoldenCoinGeometry, createGoldenCoinMaterial } from './assets/CoinAsset';
import { summit, summitCoin, summitObstacle } from './assets/Summit';
import { skyRealm } from './assets/SkyRealm';
import { buildWindwardLobby } from './assets/WindwardLobby';
import { CheckpointAssetKit, type CheckpointPadHandle } from './assets/CheckpointAsset';
import { PlatformKit } from './assets/PlatformKit';
import { buildVictoryFinishArea } from './assets/VictoryFinishBuilder';
import { buildTowerLightFixtures } from './assets/LightFixtureKit';
import { buildHallOfFame, type HallOfFameHandle } from './HallOfFameBuilder';
import { buildAllTimeWallTv, type AllTimeWallTvHandle } from './AllTimeWallTvBuilder';
import { buildElectricObbyVisuals } from '../social/ElectricObbyBuilder';
import { TOWER_SKY_WINDOWS } from '../social/protocol';

export interface DynamicObstacle {
  collider: Collider;
  spec: ObstacleSpec;
  basePos: THREE.Vector3;
  baseQuat: THREE.Quaternion;
  mesh: THREE.Object3D;
  material?: THREE.MeshStandardMaterial;
  motion: ObstacleMotion;
}

export interface BuiltTower {
  group: THREE.Group;
  colliders: Collider[];
  dynamics: DynamicObstacle[];
  checkpoints: CheckpointPadHandle[];
  hallOfFame: HallOfFameHandle;
  allTimeWallTv: AllTimeWallTvHandle;
  totalCoins: number;
  updateDynamic: (dt: number, simTime: number) => void;
  stepObstacles: (simTime:number) => void;
  updateEffects: (dt:number,simTime:number) => void;
  setVisibleFloorRange: (centerFloor: number | null, showExterior?: boolean) => void;
  setPerformanceMode: (ultraLow: boolean) => void;
  setAdaptiveProfile: (opts: {
    floorLodRadius: 1 | 2 | 3;
    decorativeLevel: 'full' | 'reduced' | 'minimal';
    podiumAnimIntervalSec: number;
  }) => void;
  updateHallOfFame: (
    weeklyEntries: LeaderboardEntry[],
    status: LeaderboardSourceStatus,
    allTimeEntries?: LeaderboardEntry[]
  ) => void;
  resetDynamic: () => void;
  resetCollectibles: () => void;
  markCheckpointActivated: (checkpointId: number, floorIndex: number) => void;
  resetCheckpoints: () => void;
  dispose: () => void;
}

/**
 * Procedural vibrant twilight-indigo & cosmic-violet sky dome with soft glowing clouds & stars.
 */
function createVibrantSkyTexture(): THREE.CanvasTexture {
  const w = 1024;
  const h = 512;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, '#18276b');
  grad.addColorStop(.32, '#276cdb');
  grad.addColorStop(.46, '#46c8ff');
  grad.addColorStop(.54, '#b4efff');
  grad.addColorStop(.66, '#ffedc9');
  grad.addColorStop(1, '#73abff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  const drawCloud = (cx: number, cy: number, rx: number, ry: number, color: string) => {
    const g = ctx.createRadialGradient(cx, cy, rx * 0.12, cx, cy, rx);
    g.addColorStop(0, color);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.scale(1, ry / rx);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy * (rx / ry), rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < 28; i++) {
    const cx = (i * 157) % w;
    const cy = 217 + ((i * 53) % 130);
    const rx = 75 + ((i * 31) % 90);
    const ry = 28 + ((i * 19) % 34);
    const col = 'rgba(255,255,255,.24)';
    drawCloud(cx, cy, rx, ry, col);
  }

  ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
  for (let s = 0; s < 180; s++) {
    const sx = (s * 97.3) % w;
    const sy = (s * 37.7) % 210;
    const r = s % 4 === 0 ? 1.8 : 1.0;
    ctx.beginPath();
    ctx.arc(sx, sy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFloorSignTexture(floorNum: number, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = 'rgba(10, 14, 28, 0.82)';
  ctx.fillRect(0, 0, 256, 128);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 244, 116);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 54px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(`FLOOR ${floorNum}`, 128, 66);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildTower(scene: THREE.Scene, renderer?: THREE.WebGLRenderer): BuiltTower {
  const group = new THREE.Group();
  const colliders: Collider[] = [];
  const dynamics: DynamicObstacle[] = [];
  const checkpoints: CheckpointPadHandle[] = [];
  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Shared Commercial PBR Library + RoomEnvironment IBL reflections
  const mats = new MaterialLibrary(renderer);
  mats.applyEnvironment(scene);
  const platformKit = new PlatformKit(mats);
  const checkpointKit = new CheckpointAssetKit();

  // Shared Single Merged 3D Golden Coin Geometry & PBR Metallic Gold Material!
  const coinGeom = createGoldenCoinGeometry(0.48);
  const coinMat = createGoldenCoinMaterial();
  disposableGeoms.push(coinGeom);
  disposableMats.push(coinMat);

  // Per-floor visibility groups for Vertical Floor LOD culling (massive mobile FPS win!)
  const floorGroups: THREE.Group[] = [];
  for (let i = 0; i <= TOTAL_FLOORS + 1; i++) {
    const fg = new THREE.Group();
    fg.name = `floor-group-${i}`;
    group.add(fg);
    floorGroups.push(fg);
  }

  // =========================================================================
  // 0. VIBRANT TWILIGHT SKY DOME (Sized cleanly for 320u tall tower!)
  // =========================================================================
  const skyTex = createVibrantSkyTexture();
  disposableTextures.push(skyTex);
  const skyDomeGeom = new THREE.SphereGeometry(780, 32, 20);
  disposableGeoms.push(skyDomeGeom);
  const skyDomeMat = new THREE.MeshBasicMaterial({
    map: skyTex,
    toneMapped: false,
    side: THREE.BackSide,
    fog: false,
    depthWrite: false,
  });
  disposableMats.push(skyDomeMat);
  const skyDome = new THREE.Mesh(skyDomeGeom, skyDomeMat);
  skyDome.position.y = VICTORY_Y * 0.48;
  group.add(skyDome);
  const realm = skyRealm(group);

  // =========================================================================
  // 1. TOWER ARCHITECTURE — 12-SIDED SHAFT, TRANSLUCENT EXTERIOR & BASE PEDESTAL
  // =========================================================================
  const wallGeom = new THREE.CylinderGeometry(
    TOWER_RADIUS,
    TOWER_RADIUS,
    FLOOR_HEIGHT,
    TOWER_SIDES,
    1,
    true
  );
  wallGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(wallGeom);

  const extBandGeom = new THREE.CylinderGeometry(
    TOWER_RADIUS + 0.55,
    TOWER_RADIUS + 0.55,
    3.4,
    TOWER_SIDES,
    1,
    true
  );
  extBandGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(extBandGeom);

  const extGlassGeom = new THREE.CylinderGeometry(
    TOWER_RADIUS + 0.25,
    TOWER_RADIUS + 0.25,
    FLOOR_HEIGHT - 3.4,
    TOWER_SIDES,
    1,
    true
  );
  extGlassGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(extGlassGeom);

  const ringGeom = new THREE.TorusGeometry(TOWER_RADIUS + 0.45, 0.34, 10, TOWER_SIDES);
  ringGeom.rotateX(Math.PI / 2);
  ringGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(ringGeom);

  const innerRingGeom = new THREE.TorusGeometry(TOWER_RADIUS - 0.18, 0.24, 8, TOWER_SIDES);
  innerRingGeom.rotateX(Math.PI / 2);
  innerRingGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(innerRingGeom);

  // Instanced architectural vertical ribs spanning the full 320u height
  // Split rib i === 9 (-Z North face) around the Floor 2-3 "FREE ELECTRIC" doorway (Y = 64..71.4)!
  const ribGeom = new THREE.BoxGeometry(0.9, VICTORY_Y + 36, 0.9);
  disposableGeoms.push(ribGeom);
  const ribMat = mats.getMetalMaterial('#5682ab', 0.38, 0.42, '#233f70', 0.22);
  const ribInstances = new THREE.InstancedMesh(ribGeom, ribMat, TOWER_SIDES - 1);
  const ribDummy = new THREE.Object3D();
  let ribIdx = 0;
  for (let i = 0; i < TOWER_SIDES; i++) {
    if (i === 9) continue;
    const angle = (i / TOWER_SIDES) * Math.PI * 2;
    ribDummy.position.set(
      Math.cos(angle) * (TOWER_RADIUS + 0.24),
      (VICTORY_Y + 26) / 2 - 6,
      Math.sin(angle) * (TOWER_RADIUS + 0.24)
    );
    ribDummy.rotation.set(0, -angle, 0);
    ribDummy.updateMatrix();
    ribInstances.setMatrixAt(ribIdx++, ribDummy.matrix);
  }
  ribInstances.instanceMatrix.needsUpdate = true;
  group.add(ribInstances);

  const northRibLowerH = 70.0;
  const northRibLowerGeom = new THREE.BoxGeometry(0.9, northRibLowerH, 0.9);
  disposableGeoms.push(northRibLowerGeom);
  const northRibLower = new THREE.Mesh(northRibLowerGeom, ribMat);
  northRibLower.position.set(0, -6 + northRibLowerH / 2, -(TOWER_RADIUS + 0.24));
  group.add(northRibLower);

  const northRibUpperH = Math.max(10, VICTORY_Y + 26 - 71.4);
  const northRibUpperGeom = new THREE.BoxGeometry(0.9, northRibUpperH, 0.9);
  disposableGeoms.push(northRibUpperGeom);
  const northRibUpper = new THREE.Mesh(northRibUpperGeom, ribMat);
  northRibUpper.position.set(0, 71.4 + northRibUpperH / 2, -(TOWER_RADIUS + 0.24));
  group.add(northRibUpper);

  // Monumental Base Pedestal beneath Lobby
  const basePedestalGeom = new THREE.CylinderGeometry(
    TOWER_RADIUS + 4.5,
    TOWER_RADIUS + 11.0,
    24,
    TOWER_SIDES
  );
  basePedestalGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(basePedestalGeom);
  const basePedestalMat = mats.getMetalMaterial('#24588a', 0.46, 0.45, '#16386c', 0.2);
  const basePedestal = new THREE.Mesh(basePedestalGeom, basePedestalMat);
  basePedestal.position.y = -13.0;
  floorGroups[0].add(basePedestal);

  const baseNeonRingGeom = new THREE.TorusGeometry(TOWER_RADIUS + 5.0, 0.45, 10, 48);
  baseNeonRingGeom.rotateX(Math.PI / 2);
  disposableGeoms.push(baseNeonRingGeom);
  const baseNeonMat = new THREE.MeshBasicMaterial({ color: '#ffbc39' });
  disposableMats.push(baseNeonMat);
  const baseNeonRing = new THREE.Mesh(baseNeonRingGeom, baseNeonMat);
  baseNeonRing.position.y = -1.4;
  floorGroups[0].add(baseNeonRing);

  // Build each of the 10 color-themed architectural floor shaft sections
  for (let f = 0; f < TOTAL_FLOORS; f++) {
    const meta = FLOOR_METAS[f];
    const targetGroup = floorGroups[f + 1];

    const wallMat = new THREE.MeshStandardMaterial({
      color: meta.wallColor,
      map: mats.wallPanelTex,
      roughness: 0.65,
      metalness: 0.08,
      side: THREE.BackSide,
    });
    disposableMats.push(wallMat);

    const extBandMat = new THREE.MeshStandardMaterial({
      color: meta.wallColor,
      emissive: meta.platformColor,
      emissiveIntensity: 0.14,
      roughness: 0.38,
      metalness: 0.32,
      side: THREE.FrontSide,
    });
    disposableMats.push(extBandMat);

    const extGlassMat = new THREE.MeshStandardMaterial({
      color: meta.platformColor,
      emissive: meta.accentColor,
      emissiveIntensity: 0.14,
      roughness: 0.18,
      metalness: 0.15,
      transparent: true,
      opacity: 0.46,
      side: THREE.FrontSide,
      depthWrite: false,
    });
    disposableMats.push(extGlassMat);

    if (f === 2) {
      // Floor 3 (Y = 64): Open the flat North (-Z) panel for the "FREE ELECTRIC" exterior sky doorway!
      const openThetaStart = Math.PI + Math.PI / TOWER_SIDES;
      const openThetaLen = ((TOWER_SIDES - 1) / TOWER_SIDES) * Math.PI * 2;

      const f3WallGeom = new THREE.CylinderGeometry(
        TOWER_RADIUS,
        TOWER_RADIUS,
        FLOOR_HEIGHT,
        TOWER_SIDES - 1,
        1,
        true,
        openThetaStart,
        openThetaLen
      );
      disposableGeoms.push(f3WallGeom);
      const wallMesh = new THREE.Mesh(f3WallGeom, wallMat);
      wallMesh.position.y = meta.baseY + FLOOR_HEIGHT / 2;
      wallMesh.receiveShadow = true;
      targetGroup.add(wallMesh);

      const f3BandGeom = new THREE.CylinderGeometry(
        TOWER_RADIUS + 0.55,
        TOWER_RADIUS + 0.55,
        3.4,
        TOWER_SIDES - 1,
        1,
        true,
        openThetaStart,
        openThetaLen
      );
      disposableGeoms.push(f3BandGeom);
      const extBand = new THREE.Mesh(f3BandGeom, extBandMat);
      extBand.position.y = meta.baseY + 1.7;
      targetGroup.add(extBand);

      const f3GlassGeom = new THREE.CylinderGeometry(
        TOWER_RADIUS + 0.25,
        TOWER_RADIUS + 0.25,
        FLOOR_HEIGHT - 3.4,
        TOWER_SIDES - 1,
        1,
        true,
        openThetaStart,
        openThetaLen
      );
      disposableGeoms.push(f3GlassGeom);
      const extGlass = new THREE.Mesh(f3GlassGeom, extGlassMat);
      extGlass.position.y = meta.baseY + FLOOR_HEIGHT / 2 + 1.7;
      targetGroup.add(extGlass);

      // Architectural framing wall panels around the 5.4m x 7.2m FREE ELECTRIC doorway opening
      const apothem = TOWER_RADIUS * Math.cos(Math.PI / TOWER_SIDES);
      const bayWidth = 2 * TOWER_RADIUS * Math.sin(Math.PI / TOWER_SIDES);
      const doorW = 5.4;
      const doorH = 7.2;
      const jambW = (bayWidth - doorW) / 2;
      const wallFrontMat = wallMat.clone();
      wallFrontMat.side = THREE.DoubleSide;
      disposableMats.push(wallFrontMat);

      const upperH = FLOOR_HEIGHT - doorH;
      const upperGeom = new THREE.PlaneGeometry(bayWidth + 0.04, upperH);
      disposableGeoms.push(upperGeom);
      const upperInner = new THREE.Mesh(upperGeom, wallFrontMat);
      upperInner.position.set(0, meta.baseY + doorH + upperH / 2, -apothem);
      targetGroup.add(upperInner);

      const upperOuter = new THREE.Mesh(upperGeom, extGlassMat);
      upperOuter.position.set(0, meta.baseY + doorH + upperH / 2, -apothem - 0.26);
      upperOuter.rotation.y = Math.PI;
      targetGroup.add(upperOuter);

      const jambGeom = new THREE.PlaneGeometry(jambW + 0.04, doorH);
      disposableGeoms.push(jambGeom);
      for (const side of [-1, 1]) {
        const jx = side * (doorW / 2 + jambW / 2);
        const jamb = new THREE.Mesh(jambGeom, wallFrontMat);
        jamb.position.set(jx, meta.baseY + doorH / 2, -apothem);
        targetGroup.add(jamb);
      }
    } else {
      const skyWin = TOWER_SKY_WINDOWS.find((w) => w.floorIndex === meta.index);
      if (skyWin) {
        // Organized Scenic Sky Window for Flying Carpets to exit & soar around the exterior!
        const centerTheta = (skyWin.panelIndex / TOWER_SIDES) * Math.PI * 2;
        const openThetaStart = centerTheta + Math.PI / TOWER_SIDES;
        const openThetaLen = ((TOWER_SIDES - 1) / TOWER_SIDES) * Math.PI * 2;

        const wWallGeom = new THREE.CylinderGeometry(
          TOWER_RADIUS,
          TOWER_RADIUS,
          FLOOR_HEIGHT,
          TOWER_SIDES - 1,
          1,
          true,
          openThetaStart,
          openThetaLen
        );
        disposableGeoms.push(wWallGeom);
        const wallMesh = new THREE.Mesh(wWallGeom, wallMat);
        wallMesh.position.y = meta.baseY + FLOOR_HEIGHT / 2;
        wallMesh.receiveShadow = true;
        targetGroup.add(wallMesh);

        const wBandGeom = new THREE.CylinderGeometry(
          TOWER_RADIUS + 0.55,
          TOWER_RADIUS + 0.55,
          3.4,
          TOWER_SIDES - 1,
          1,
          true,
          openThetaStart,
          openThetaLen
        );
        disposableGeoms.push(wBandGeom);
        const extBand = new THREE.Mesh(wBandGeom, extBandMat);
        extBand.position.y = meta.baseY + 1.7;
        targetGroup.add(extBand);

        const wGlassGeom = new THREE.CylinderGeometry(
          TOWER_RADIUS + 0.25,
          TOWER_RADIUS + 0.25,
          FLOOR_HEIGHT - 3.4,
          TOWER_SIDES - 1,
          1,
          true,
          openThetaStart,
          openThetaLen
        );
        disposableGeoms.push(wGlassGeom);
        const extGlass = new THREE.Mesh(wGlassGeom, extGlassMat);
        extGlass.position.y = meta.baseY + FLOOR_HEIGHT / 2 + 1.7;
        targetGroup.add(extGlass);

        // Sculpted Royal-Gold & Sky-Cyan Framed Sky Window Portal + Exterior Launch Sill
        const apothem = TOWER_RADIUS * Math.cos(Math.PI / TOWER_SIDES);
        const bayWidth = 2 * TOWER_RADIUS * Math.sin(Math.PI / TOWER_SIDES);
        const localSill = skyWin.sillY - meta.baseY;
        const localTop = skyWin.topY - meta.baseY;
        const winH = localTop - localSill;
        const winW = bayWidth - 1.4;
        const frameGroup = new THREE.Group();
        frameGroup.position.set(
          Math.sin(centerTheta) * apothem,
          meta.baseY,
          Math.cos(centerTheta) * apothem
        );
        frameGroup.rotation.y = centerTheta;

        const panelFillMat = wallMat.clone();
        panelFillMat.side = THREE.DoubleSide;
        disposableMats.push(panelFillMat);
        const goldFrameMat = mats.getMetalMaterial('#fbbf24', 0.24, 0.72, '#b45309', 0.22);
        const cyanGlowMat = new THREE.MeshBasicMaterial({ color: '#38bdf8' });
        disposableMats.push(cyanGlowMat);

        // Solid wall apron below sill & header above window top (clean architectural framing!)
        if (localSill > 0.2) {
          const lowerGeo = new THREE.PlaneGeometry(bayWidth + 0.06, localSill);
          disposableGeoms.push(lowerGeo);
          const lowerWall = new THREE.Mesh(lowerGeo, panelFillMat);
          lowerWall.position.set(0, localSill / 2, 0);
          frameGroup.add(lowerWall);
        }
        const upperH = FLOOR_HEIGHT - localTop;
        if (upperH > 0.2) {
          const upperGeo = new THREE.PlaneGeometry(bayWidth + 0.06, upperH);
          disposableGeoms.push(upperGeo);
          const upperWall = new THREE.Mesh(upperGeo, panelFillMat);
          upperWall.position.set(0, localTop + upperH / 2, 0);
          frameGroup.add(upperWall);
        }

        // Golden window frame pillars, header beam, glowing cyan sill & exterior carpet launch balcony!
        const jambGeo = new THREE.BoxGeometry(0.42, winH + 0.6, 0.65);
        const headerGeo = new THREE.BoxGeometry(winW + 0.85, 0.55, 0.72);
        const sillGeo = new THREE.BoxGeometry(winW + 1.1, 0.42, 2.2);
        const glowStripGeo = new THREE.BoxGeometry(winW + 0.2, 0.14, 0.22);
        disposableGeoms.push(jambGeo, headerGeo, sillGeo, glowStripGeo);

        for (const sx of [-1, 1]) {
          const jamb = new THREE.Mesh(jambGeo, goldFrameMat);
          jamb.position.set(sx * (winW / 2 + 0.21), localSill + winH / 2, 0.08);
          frameGroup.add(jamb);
        }
        const header = new THREE.Mesh(headerGeo, goldFrameMat);
        header.position.set(0, localTop + 0.22, 0.08);
        frameGroup.add(header);

        const sill = new THREE.Mesh(sillGeo, goldFrameMat);
        sill.position.set(0, localSill - 0.18, 0.68);
        frameGroup.add(sill);

        const glowStrip = new THREE.Mesh(glowStripGeo, cyanGlowMat);
        glowStrip.position.set(0, localSill + 0.06, 1.65);
        frameGroup.add(glowStrip);

        targetGroup.add(frameGroup);
      } else {
        const wallMesh = new THREE.Mesh(wallGeom, wallMat);
        wallMesh.position.y = meta.baseY + FLOOR_HEIGHT / 2;
        wallMesh.receiveShadow = true;
        targetGroup.add(wallMesh);

        const extBand = new THREE.Mesh(extBandGeom, extBandMat);
        extBand.position.y = meta.baseY + 1.7;
        targetGroup.add(extBand);

        const extGlass = new THREE.Mesh(extGlassGeom, extGlassMat);
        extGlass.position.y = meta.baseY + FLOOR_HEIGHT / 2 + 1.7;
        targetGroup.add(extGlass);
      }
    }

    const dividerMat = new THREE.MeshStandardMaterial({
      color: meta.accentColor,
      emissive: meta.accentColor,
      emissiveIntensity: 0.68,
      roughness: 0.26,
    });
    disposableMats.push(dividerMat);
    const extDividerRing = new THREE.Mesh(ringGeom, dividerMat);
    extDividerRing.position.y = meta.baseY + 0.1;
    targetGroup.add(extDividerRing);

    const innerDividerRing = new THREE.Mesh(innerRingGeom, dividerMat);
    innerDividerRing.position.y = meta.baseY + 0.1;
    targetGroup.add(innerDividerRing);

    const spine = summit('Spine');
    if (spine) {
      const ribs = new THREE.InstancedMesh(spine.geometry, spine.material, 12);
      for (let i = 0; i < 12; i++) {
        const a = (i + .5) * Math.PI / 6;
        ribs.setMatrixAt(i, new THREE.Matrix4().makeRotationY(a + Math.PI)
          .setPosition(19.49 * Math.sin(a), meta.baseY + 16, 19.49 * Math.cos(a)));
      }
      targetGroup.add(ribs);
    }
    // Clean Floor Sign mounted on opposite inner walls
    const signTex = createFloorSignTexture(meta.index, meta.accentColor);
    disposableTextures.push(signTex);
    const signMat = new THREE.MeshBasicMaterial({ map: signTex });
    disposableMats.push(signMat);
    const signGeom = new THREE.PlaneGeometry(4.2, 2.1);
    disposableGeoms.push(signGeom);

    for (const sAngle of [0, Math.PI]) {
      // The rear lobby bay is reserved for the Hall of Fame header.
      if (f === 0 && sAngle === 0) continue;
      // Floor 3 North (-Z) doorway is reserved for the FREE ELECTRIC exterior portal!
      if (f === 2 && sAngle === Math.PI) continue;
      const sign = new THREE.Mesh(signGeom, signMat);
      const r = TOWER_RADIUS - 0.8;
      sign.position.set(
        Math.sin(sAngle) * r,
        meta.baseY + 6.5,
        Math.cos(sAngle) * r
      );
      sign.lookAt(0, meta.baseY + 6.5, 0);
      targetGroup.add(sign);
    }
  }

  // =========================================================================
  // 2. LOBBY 3D WEEKLY TOP 3 PODIUM + ANIMATED ALL-TIME LEGENDS WALL TV
  // =========================================================================
  const hallOfFame = buildHallOfFame(mats);
  floorGroups[0].add(hallOfFame.group);
  const allTimeWallTv = buildAllTimeWallTv(mats);
  floorGroups[0].add(allTimeWallTv.group);
  const lobby = buildWindwardLobby(floorGroups[0]);

  // =========================================================================
  // 3. COMMERCIAL 3D VICTORY FINISH AREA & 3D ARCHITECTURAL LIGHT FIXTURES
  // =========================================================================
  const victoryFinish = buildVictoryFinishArea(mats, wallGeom);
  floorGroups[11].add(victoryFinish.group);

  // Secret Exterior "FREE ELECTRIC" Portal Archway, Electrocuted Figurine & Sky Prize Pedestal (Floor 3)
  const electricObby = buildElectricObbyVisuals();
  floorGroups[3].add(electricObby.group);

  const lightFixtures = buildTowerLightFixtures(mats);
  floorGroups[0].add(lightFixtures.lobbyGroup);
  for (let f = 0; f < TOTAL_FLOORS; f++) {
    floorGroups[f + 1].add(lightFixtures.floorLampGroups[f]);
  }
  floorGroups[11].add(lightFixtures.victoryGroup);

  // =========================================================================
  // 4. EXTERIOR ATMOSPHERIC FLOATING BLOCKS, ORBIT RINGS & MOTES (Instanced)
  // =========================================================================
  const orbitRings: { mesh: THREE.Mesh; speed: number; baseY: number }[] = [];
  const orbitRingColors = ['#ff1e56', '#a855f7', '#38bdf8', '#fbbf24'];
  for (let i = 0; i < 4; i++) {
    const r = TOWER_RADIUS + 9.0 + i * 3.5;
    const g = new THREE.TorusGeometry(r, 0.36, 8, 64);
    g.rotateX(Math.PI / 2);
    disposableGeoms.push(g);
    const m = new THREE.MeshBasicMaterial({
      color: orbitRingColors[i],
      transparent: true,
      opacity: 0.44,
    });
    disposableMats.push(m);
    const ringMesh = new THREE.Mesh(g, m);
    const baseY = 55 + i * 76;
    ringMesh.position.y = baseY;
    ringMesh.rotation.z = (i % 2 === 0 ? 1 : -1) * (0.1 + i * 0.025);
    group.add(ringMesh);
    orbitRings.push({
      mesh: ringMesh,
      speed: (i % 2 === 0 ? 1 : -1) * (0.18 + i * 0.04),
      baseY,
    });
  }

  const floatBlockCount = 30;
  const satellite = summit('Satellite');
  const floatBlockGeom = satellite?.geometry ?? new THREE.BoxGeometry(1, 1, 1);
  if (!satellite) disposableGeoms.push(floatBlockGeom);
  const floatBlockMat = mats.getMetalMaterial('#ffffff', 0.28, 0.35, '#2e1065', 0.45);
  const floatBlocks = new THREE.InstancedMesh(floatBlockGeom, satellite?.material ?? floatBlockMat, floatBlockCount);
  const floatBlockMeta: {
    angle: number;
    radius: number;
    baseY: number;
    sx: number;
    sy: number;
    sz: number;
    bobSpeed: number;
    rotSpeed: number;
    phase: number;
  }[] = [];
  const floatPalette = ['#ff1e56', '#a855f7', '#38bdf8', '#f59e0b', '#ec4899', '#2dd4bf'];
  const fbDummy = new THREE.Object3D();
  const fbColor = new THREE.Color();

  for (let i = 0; i < floatBlockCount; i++) {
    const angle = (i / floatBlockCount) * Math.PI * 2 + (i % 3) * 0.2;
    const radius = TOWER_RADIUS + 14 + ((i * 9) % 26);
    const baseY = 18 + (i / floatBlockCount) * (VICTORY_Y + 12);
    const sx = 3.2 + (i % 4) * 1.4;
    const sy = 1.6 + (i % 3) * 1.1;
    const sz = 2.8 + ((i + 1) % 4) * 1.2;
    floatBlockMeta.push({
      angle,
      radius,
      baseY,
      sx,
      sy,
      sz,
      bobSpeed: 0.55 + (i % 5) * 0.14,
      rotSpeed: (i % 2 === 0 ? 1 : -1) * (0.14 + (i % 3) * 0.06),
      phase: i * 0.85,
    });
    fbColor.set(floatPalette[i % floatPalette.length]);
    floatBlocks.setColorAt(i, fbColor);
    fbDummy.position.set(Math.cos(angle) * radius, baseY, Math.sin(angle) * radius);
    fbDummy.scale.set(sx, sy, sz);
    fbDummy.updateMatrix();
    floatBlocks.setMatrixAt(i, fbDummy.matrix);
  }
  floatBlocks.instanceMatrix.needsUpdate = true;
  if (floatBlocks.instanceColor) floatBlocks.instanceColor.needsUpdate = true;
  // The original satellites remain available as a development comparison.
  if (import.meta.env.DEV && new URLSearchParams(location.search).has('satellites')) group.add(floatBlocks);
  else floatBlockMeta.length = 0;

  // Ambient energy motes
  const moteCount = 220;
  const motePositions = new Float32Array(moteCount * 3);
  const moteColors = new Float32Array(moteCount * 3);
  const mCol = new THREE.Color();
  for (let i = 0; i < moteCount; i++) {
    const a = (i * 2.39996) % (Math.PI * 2);
    const isOuter = i < 150;
    const rad = isOuter ? TOWER_RADIUS + 6 + (i % 34) : 3 + (i % 14);
    motePositions[i * 3] = Math.cos(a) * rad;
    motePositions[i * 3 + 1] = (i / moteCount) * (VICTORY_Y + 45);
    motePositions[i * 3 + 2] = Math.sin(a) * rad;
    mCol.set(floatPalette[i % floatPalette.length]);
    moteColors[i * 3] = mCol.r;
    moteColors[i * 3 + 1] = mCol.g;
    moteColors[i * 3 + 2] = mCol.b;
  }
  const moteGeom = new THREE.BufferGeometry();
  moteGeom.setAttribute('position', new THREE.BufferAttribute(motePositions, 3));
  moteGeom.setAttribute('color', new THREE.BufferAttribute(moteColors, 3));
  disposableGeoms.push(moteGeom);
  const moteMat = new THREE.PointsMaterial({
    size: 1.15,
    vertexColors: true,
    transparent: true,
    opacity: 0.8,
  });
  disposableMats.push(moteMat);
  const motePoints = new THREE.Points(moteGeom, moteMat);
  group.add(motePoints);

  // =========================================================================
  // 5. BUILD ALL OBSTACLES, 3D CHECKPOINT PADS & 3D GOLDEN COINS PER FLOOR
  // =========================================================================
  const coinVisuals: { collider: Collider; mesh: THREE.Object3D; baseY: number; phase: number }[] = [];
  const bounceRings: { ring: THREE.Mesh; baseY: number; phase: number }[] = [];
  const zoneRings: { ring: THREE.Mesh; zone: 'electric' | 'fire' | 'energy'; floorIndex: number; phase: number }[] = [];
  // Replace cluttered floating torus hoops with sleek flat soft-glow energy decals lying flush on pads!
  const zoneGlowCanvas = document.createElement('canvas');
  zoneGlowCanvas.width = 128;
  zoneGlowCanvas.height = 128;
  const zgCtx = zoneGlowCanvas.getContext('2d')!;
  const zg = zgCtx.createRadialGradient(64, 64, 6, 64, 64, 62);
  zg.addColorStop(0, 'rgba(255,255,255,0.68)');
  zg.addColorStop(0.55, 'rgba(255,255,255,0.22)');
  zg.addColorStop(1, 'rgba(255,255,255,0)');
  zgCtx.fillStyle = zg;
  zgCtx.fillRect(0, 0, 128, 128);
  const zoneGlowTex = new THREE.CanvasTexture(zoneGlowCanvas);
  const zoneRingGeom = new THREE.PlaneGeometry(1.9, 1.9);
  zoneRingGeom.rotateX(-Math.PI / 2);
  disposableGeoms.push(zoneRingGeom);
  const zoneMats = {
    electric: new THREE.MeshBasicMaterial({
      map: zoneGlowTex,
      color: '#38bdf8',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    fire: new THREE.MeshBasicMaterial({
      map: zoneGlowTex,
      color: '#f97316',
      transparent: true,
      opacity: 0.48,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
    energy: new THREE.MeshBasicMaterial({
      map: zoneGlowTex,
      color: '#c084fc',
      transparent: true,
      opacity: 0.42,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  };
  disposableMats.push(zoneMats.electric, zoneMats.fire, zoneMats.energy);
  const cpIdToHandle = new Map<number, CheckpointPadHandle>();

  const inferZoneEffect = (
    floorIndex: number,
    specId: string,
    kind: string
  ): 'electric' | 'fire' | 'energy' | undefined => {
    if (kind !== 'solid' || specId.includes('deck') || specId.includes('base') || specId.includes('pillar')) {
      return undefined;
    }
    if (floorIndex === 4 || floorIndex === 5) return 'electric';
    if (floorIndex === 7 || floorIndex === 9) return 'fire';
    if (floorIndex === 6 || floorIndex === 8) return 'energy';
    return undefined;
  };

  const floorDefs = buildAllFloorDefinitions();

  for (const floor of floorDefs) {
    const targetGroup = floorGroups[Math.min(floorGroups.length - 1, Math.max(0, floor.floorIndex))];

    for (const spec of floor.obstacles) {
      const kind = spec.kind ?? 'solid';
      const pos = new THREE.Vector3(...spec.position);
      const euler = spec.rotation
        ? new THREE.Euler(...spec.rotation, 'YXZ')
        : new THREE.Euler(0, 0, 0, 'YXZ');
      const quat = new THREE.Quaternion().setFromEuler(euler);

      const zoneEffect = spec.zoneEffect ?? inferZoneEffect(floor.floorIndex, spec.id, kind);
      const collider: Collider = {
        id: spec.id,
        floorIndex: floor.floorIndex,
        shape: spec.shape,
        kind,
        zoneEffect,
        position: pos.clone(),
        prevPosition: pos.clone(),
        quaternion: quat.clone(),
        prevQuaternion: quat.clone(),
        active: true,
        isMoving: Boolean(
          spec.motion && (spec.motion.type === 'linear' || spec.motion.type === 'rotate')
        ),
        checkpointId: spec.checkpointId,
        spawnPoint: spec.spawnPoint ? new THREE.Vector3(...spec.spawnPoint) : undefined,
        spawnYaw: spec.spawnYaw,
        climbFacingYaw: spec.climbFacingYaw,
        bounceVelocity: spec.bounceVelocity,
        collected: false,
      };

      if (spec.shape === 'box') {
        const [sx, sy, sz] = spec.size ?? [2, 0.5, 2];
        collider.halfExtents = new THREE.Vector3(sx / 2, sy / 2, sz / 2);
        if (kind === 'ladder') {
          collider.ladderTopY = pos.y + sy / 2;
        }
      } else if (spec.shape === 'sphere') {
        collider.radius = spec.radius ?? 1.2;
      } else if (spec.shape === 'cylinder') {
        collider.radius = spec.radius ?? 1.0;
        collider.halfHeight = (spec.height ?? 2.0) / 2;
      }

      if (kind === 'checkpoint') {
        // Place sleek 3D Reference-Faithful Checkpoint Pad flush on top of the deck!
        const padPos = new THREE.Vector3(pos.x, pos.y - 0.9, pos.z);
        const padHandle = checkpointKit.createPad(
          floor.floorIndex,
          padPos,
          spec.rotation?.[1] ?? 0
        );
        targetGroup.add(padHandle.group);
        checkpoints.push(padHandle);
        if (typeof spec.checkpointId === 'number') {
          cpIdToHandle.set(spec.checkpointId, padHandle);
        }
      } else if (kind === 'collectible') {
        // True 3D Sculpted Golden Coin (segmented rim + clean raised 5-point star, NO crown/logo!)
        const coinMesh = summitCoin() ?? new THREE.Mesh(coinGeom, coinMat);
        coinMesh.position.copy(pos);
        coinMesh.castShadow = true;
        collider.mesh = coinMesh;
        targetGroup.add(coinMesh);
        coinVisuals.push({
          collider,
          mesh: coinMesh,
          baseY: pos.y,
          phase: coinVisuals.length * 0.72,
        });
      } else if (kind !== 'victory') {
        const isBlink = spec.motion?.type === 'blink';
        const isFireObby = spec.id.startsWith('fire-obby-');
        let mesh: THREE.Object3D;
        let blinkMaterial: THREE.MeshStandardMaterial | undefined;
        if (isFireObby) {
          const w = spec.size?.[0] ?? 2.8;
          const h = spec.size?.[1] ?? 0.7;
          const d = spec.size?.[2] ?? 2.8;
          const g = new THREE.Group();
          const matBase = new THREE.MeshStandardMaterial({
            color: spec.id.includes('shuttle') ? '#5c1a0f' : spec.id.includes('blink') ? '#9a3412' : '#241b19',
            roughness: 0.78,
            metalness: 0.22,
            emissive: spec.emissive ?? (isBlink ? '#ea580c' : '#3b1008'),
            emissiveIntensity: isBlink ? 0.58 : spec.emissiveIntensity ?? 0.22,
          });
          disposableMats.push(matBase);
          const bodyGeo = new THREE.BoxGeometry(w, h, d);
          disposableGeoms.push(bodyGeo);
          const body = new THREE.Mesh(bodyGeo, matBase);
          body.castShadow = true;
          body.receiveShadow = true;
          g.add(body);
          if (isBlink) blinkMaterial = matBase;

          // Beveled molten magma collar around top edge (zero icy-blue inlay!)
          const rimMat = new THREE.MeshBasicMaterial({
            color: isBlink ? '#fde047' : spec.id.includes('shuttle') ? '#fb923c' : '#f97316',
          });
          disposableMats.push(rimMat);
          const rimGeoX = new THREE.BoxGeometry(w + 0.08, 0.1, 0.12);
          const rimGeoZ = new THREE.BoxGeometry(0.12, 0.1, d + 0.08);
          disposableGeoms.push(rimGeoX, rimGeoZ);
          for (const sz of [-d / 2, d / 2]) {
            const r = new THREE.Mesh(rimGeoX, rimMat);
            r.position.set(0, h / 2 - 0.04, sz);
            g.add(r);
          }
          for (const sx of [-w / 2, w / 2]) {
            const r = new THREE.Mesh(rimGeoZ, rimMat);
            r.position.set(sx, h / 2 - 0.04, 0);
            g.add(r);
          }

          // Top volcanic basalt stepping slab
          const topMat = new THREE.MeshStandardMaterial({
            color: spec.id.includes('prize') || spec.id.includes('start') ? '#312321' : '#3a231e',
            roughness: 0.68,
            metalness: 0.28,
          });
          disposableMats.push(topMat);
          const topGeo = new THREE.BoxGeometry(Math.max(0.4, w - 0.26), 0.08, Math.max(0.4, d - 0.26));
          disposableGeoms.push(topGeo);
          const top = new THREE.Mesh(topGeo, topMat);
          top.position.set(0, h / 2 + 0.01, 0);
          top.receiveShadow = true;
          g.add(top);

          // Sculpted jagged volcanic rock keel underneath static floating platforms
          if (!spec.motion) {
            const keelR = Math.min(w, d) * 0.48;
            const keelH = spec.id.includes('prize') || spec.id.includes('start') ? 2.6 : 1.5;
            const keelGeo = new THREE.ConeGeometry(keelR, keelH, 6);
            keelGeo.rotateX(Math.PI);
            disposableGeoms.push(keelGeo);
            const keelMat = new THREE.MeshStandardMaterial({
              color: '#1b1413',
              roughness: 0.92,
              metalness: 0.1,
            });
            disposableMats.push(keelMat);
            const keel = new THREE.Mesh(keelGeo, keelMat);
            keel.position.set(0, -h / 2 - keelH / 2 + 0.1, 0);
            g.add(keel);
          }
          mesh = g;
        } else {
          const asset = summitObstacle(spec, floor.floorIndex, disposableMats);
          const built = asset
            ? { mesh: asset, blinkMaterial: isBlink ? asset.material : undefined }
            : platformKit.createObstacleMesh(spec, isBlink);
          mesh = built.mesh;
          blinkMaterial = built.blinkMaterial;
        }
        mesh.position.copy(pos);
        mesh.quaternion.copy(quat);

        if (kind === 'bounce') {
          const bRingGeom = new THREE.TorusGeometry((spec.radius ?? 1.0) * 0.85, 0.08, 10, 24);
          bRingGeom.rotateX(Math.PI / 2);
          disposableGeoms.push(bRingGeom);
          const bRingMat = new THREE.MeshBasicMaterial({
            color: '#ffffff',
            transparent: true,
            opacity: 0.88,
          });
          disposableMats.push(bRingMat);
          const bRing = new THREE.Mesh(bRingGeom, bRingMat);
          bRing.position.set(pos.x, pos.y + 0.3, pos.z);
          targetGroup.add(bRing);
          bounceRings.push({ ring: bRing, baseY: pos.y + 0.25, phase: bounceRings.length * 1.4 });
        }

        if (zoneEffect && !spec.motion && !isFireObby) {
          const rad =
            spec.shape === 'sphere'
              ? (spec.radius ?? 1.2) * 0.92
              : spec.shape === 'cylinder'
                ? (spec.radius ?? 1.1) * 0.95
                : Math.max(spec.size?.[0] ?? 2.2, spec.size?.[2] ?? 2.2) * 0.48;
          const topOff =
            spec.shape === 'sphere'
              ? (spec.radius ?? 1.2) * 0.76
              : spec.shape === 'cylinder'
                ? (spec.height ?? 1) * 0.5 + 0.04
                : (spec.size?.[1] ?? 0.7) * 0.5 + 0.03;
          const zRing = new THREE.Mesh(zoneRingGeom, zoneMats[zoneEffect]);
          zRing.position.set(pos.x, pos.y + topOff, pos.z);
          zRing.scale.set(rad, 1, rad);
          targetGroup.add(zRing);
          zoneRings.push({
            ring: zRing,
            zone: zoneEffect,
            floorIndex: floor.floorIndex,
            phase: zoneRings.length * 0.65,
          });
        }

        collider.mesh = mesh;
        targetGroup.add(mesh);

        if (spec.motion) {
          dynamics.push({
            collider,
            spec,
            basePos: pos.clone(),
            baseQuat: quat.clone(),
            mesh,
            material: blinkMaterial,
            motion: spec.motion,
          });
        }
      }

      colliders.push(collider);
    }
  }

  scene.add(group);

  const _rotQuat = new THREE.Quaternion();
  const _rotAxis = new THREE.Vector3();
  const _offset = new THREE.Vector3();
  const _pivot = new THREE.Vector3();

  let decorativeLevel: 'full' | 'reduced' | 'minimal' = 'full';
  let floorLodRadius: 1 | 2 | 3 = 3;
  let podiumAnimIntervalSec = 0;
  let lastPodiumAnimTime = -1;
  let floatBlockFrameToggle = false;
  let lastCenterFloor: number | null = null;
  let lastShowExterior = false;

  /**
   * Fine-grained Adaptive Quality control for the 3D Tower world.
   * Scales exterior decorative draw calls, InstancedMesh cadence, podium idle cadence,
   * and vertical floor LOD radius while preserving 100% of main gameplay geometry & readability.
   */
  const setAdaptiveProfile = (opts: {
    floorLodRadius: 1 | 2 | 3;
    decorativeLevel: 'full' | 'reduced' | 'minimal';
    podiumAnimIntervalSec: number;
  }): void => {
    floorLodRadius = opts.floorLodRadius;
    decorativeLevel = opts.decorativeLevel;
    podiumAnimIntervalSec = opts.podiumAnimIntervalSec;
    const showDecor = decorativeLevel !== 'minimal';
    for (let i = 0; i < orbitRings.length; i++) {
      orbitRings[i].mesh.visible = showDecor;
    }
    floatBlocks.visible = showDecor;
    motePoints.visible = decorativeLevel === 'full';
    setVisibleFloorRange(lastCenterFloor, lastShowExterior);
  };

  const setPerformanceMode = (ultraLow: boolean): void => {
    setAdaptiveProfile({
      floorLodRadius: ultraLow ? 1 : 3,
      decorativeLevel: ultraLow ? 'minimal' : 'full',
      podiumAnimIntervalSec: ultraLow ? 1 / 12 : 0,
    });
  };

  /**
   * Vertical Floor Visibility Culling (LOD):
   * - Pass `null` during Start Menu Exterior Orbit to show ALL 10 floors + base + summit!
   * - Pass `showExterior = true` when flying outside the Tower on a Carpet to reveal Sky Realm & exterior Tower!
   * - Pass player's `currentFloor` during interior gameplay to render `[floor-R .. floor+R]`.
   */
  const setVisibleFloorRange = (centerFloor: number | null, showExterior = false): void => {
    lastCenterFloor = centerFloor;
    lastShowExterior = showExterior;
    realm.world.visible = centerFloor === null || showExterior;
    if (centerFloor === null || showExterior) {
      for (let i = 0; i < floorGroups.length; i++) {
        floorGroups[i].visible = true;
      }
      return;
    }
    const maxDist = floorLodRadius;
    for (let i = 0; i < floorGroups.length; i++) {
      const dist = Math.abs(i - centerFloor);
      floorGroups[i].visible =
        dist <= maxDist || (centerFloor <= 1 && i === 0) || (centerFloor >= 9 && i === 11);
    }
  };

  const updateEffects = (dt: number, simTime: number): void => {
    if (realm.world.visible) realm.tick(simTime);
    // Hall of Fame Weekly Podium + All-Time Wall TV animations (only when Lobby visible!)
    if (floorGroups[0].visible) {
      lobby.update(simTime);
      allTimeWallTv.updateAnimation(simTime);
      if (
        podiumAnimIntervalSec <= 0 ||
        simTime - lastPodiumAnimTime >= podiumAnimIntervalSec ||
        simTime < lastPodiumAnimTime
      ) {
        lastPodiumAnimTime = simTime;
        hallOfFame.updateAnimation(simTime);
      }
    }

    if (decorativeLevel !== 'minimal') {
      for (let i = 0; i < orbitRings.length; i++) {
        const or = orbitRings[i];
        or.mesh.rotation.y = simTime * or.speed;
        or.mesh.position.y = or.baseY + Math.sin(simTime * 0.8 + i * 1.5) * 2.0;
      }

      // On 'reduced' (Balanced), update distant floating blocks at half-rate (30Hz) — visually identical, 50% less matrix work!
      floatBlockFrameToggle = !floatBlockFrameToggle;
      if (decorativeLevel === 'full' || floatBlockFrameToggle) {
        for (let i = 0; i < floatBlockMeta.length; i++) {
          const fb = floatBlockMeta[i];
          const a = fb.angle + simTime * 0.025;
          fbDummy.position.set(
            Math.cos(a) * fb.radius,
            fb.baseY + Math.sin(simTime * fb.bobSpeed + fb.phase) * 1.8,
            Math.sin(a) * fb.radius
          );
          fbDummy.rotation.set(simTime * fb.rotSpeed * 0.5, simTime * fb.rotSpeed, 0.15);
          fbDummy.scale.set(fb.sx, fb.sy, fb.sz);
          fbDummy.updateMatrix();
          floatBlocks.setMatrixAt(i, fbDummy.matrix);
        }
        if (floatBlockMeta.length) floatBlocks.instanceMatrix.needsUpdate = true;
      }

      if (motePoints.visible) {
        motePoints.rotation.y = simTime * 0.04;
      }
    }
    if (floorGroups[11].visible) {
      victoryFinish.update(simTime);
    }

    // Update 3D Checkpoint Pads (subtle glow & activation pulse wave)
    for (let i = 0; i < checkpoints.length; i++) {
      if (floorGroups[checkpoints[i].floorIndex].visible) checkpoints[i].update(dt, simTime);
    }

    // Update 3D Golden Coins (smooth continuous spin + gentle float)
    for (let i = 0; i < coinVisuals.length; i++) {
      const cv = coinVisuals[i];
      if (!cv.collider.collected && cv.mesh.visible && floorGroups[cv.collider.floorIndex].visible) {
        cv.mesh.rotation.y = simTime * 2.3 + cv.phase;
        cv.mesh.position.y = cv.baseY + Math.sin(simTime * 2.8 + cv.phase) * 0.18;
      }
    }

    // Update Bounce Pad pulse rings (skip hidden floors!)
    for (let i = 0; i < bounceRings.length; i++) {
      const br = bounceRings[i];
      if (!br.ring.parent?.visible) continue;
      const pulse = (simTime * 1.5 + br.phase) % 1;
      br.ring.position.y = br.baseY + pulse * 0.65;
      const s = 0.85 + pulse * 0.35;
      br.ring.scale.set(s, s, s);
      (br.ring.material as THREE.MeshBasicMaterial).opacity = 1 - pulse;
    }

    // Subtle Special Parkour Zone soft top-glow breathing (zero cluttered spinning hoops!)
    zoneMats.electric.opacity = 0.28 + Math.abs(Math.sin(simTime * 5.2)) * 0.26;
    zoneMats.fire.opacity = 0.30 + Math.abs(Math.sin(simTime * 4.2 + 1.1)) * 0.28;
    zoneMats.energy.opacity = 0.26 + Math.abs(Math.sin(simTime * 2.8 + 2.2)) * 0.26;

    // Update Floor 2-3 FREE ELECTRIC portal arcs, shaking figurine & floating Taser pedestal
    if (floorGroups[3].visible) {
      electricObby.tick(simTime);
    }
  };

  const updateDynamic = (dt: number, simTime: number): void => {
    stepObstacles(simTime);
    updateEffects(dt,simTime);
  };

  const stepObstacles = (simTime: number): void => {
    for (let i = 0; i < dynamics.length; i++) {
      const d = dynamics[i];
      const c = d.collider;
      if (floorGroups[c.floorIndex] && !floorGroups[c.floorIndex].visible) {
        continue;
      }

      c.prevPosition.copy(c.position);
      c.prevQuaternion.copy(c.quaternion);

      if (d.motion.type === 'linear') {
        const phase = d.motion.phase ?? 0;
        const s = Math.sin(simTime * d.motion.speed + phase) * d.motion.amplitude;
        c.position.set(
          d.basePos.x + d.motion.axis[0] * s,
          d.basePos.y + d.motion.axis[1] * s,
          d.basePos.z + d.motion.axis[2] * s
        );
        d.mesh.position.copy(c.position);
      } else if (d.motion.type === 'rotate') {
        const angle = (d.motion.initialAngle ?? 0) + simTime * d.motion.speed;
        if (d.motion.axis === 'y') _rotAxis.set(0, 1, 0);
        else if (d.motion.axis === 'x') _rotAxis.set(1, 0, 0);
        else _rotAxis.set(0, 0, 1);

        _rotQuat.setFromAxisAngle(_rotAxis, angle);
        _pivot.set(...d.motion.pivot);
        _offset.subVectors(d.basePos, _pivot).applyQuaternion(_rotQuat);

        c.position.copy(_pivot).add(_offset);
        c.quaternion.copy(_rotQuat).multiply(d.baseQuat);

        d.mesh.position.copy(c.position);
        d.mesh.quaternion.copy(c.quaternion);
      } else if (d.motion.type === 'blink') {
        const { onDuration, warnDuration, offDuration, phase = 0 } = d.motion;
        const cycle = onDuration + warnDuration + offDuration;
        const tCycle = (((simTime + phase) % cycle) + cycle) % cycle;

        if (tCycle < onDuration) {
          c.active = true;
          d.mesh.visible = true;
          d.mesh.position.copy(d.basePos);
          if (d.material) {
            d.material.opacity = 0.95;
            d.material.emissiveIntensity = 0.34;
          }
        } else if (tCycle < onDuration + warnDuration) {
          c.active = true;
          d.mesh.visible = true;
          const warnT = (tCycle - onDuration) / warnDuration;
          const flash = Math.sin(warnT * Math.PI * 10) * 0.5 + 0.5;
          d.mesh.position.set(
            d.basePos.x + (Math.random() - 0.5) * 0.05,
            d.basePos.y,
            d.basePos.z + (Math.random() - 0.5) * 0.05
          );
          if (d.material) {
            d.material.opacity = 0.45 + flash * 0.5;
            d.material.emissiveIntensity = 0.48 + flash * 1.3;
          }
        } else {
          c.active = false;
          d.mesh.visible = true;
          d.mesh.position.copy(d.basePos);
          if (d.material) {
            d.material.opacity = 0.14;
            d.material.emissiveIntensity = 0.04;
          }
        }
      }
    }
  };

  const resetDynamic = (): void => {
    for (const d of dynamics) {
      d.collider.position.copy(d.basePos);
      d.collider.prevPosition.copy(d.basePos);
      d.collider.quaternion.copy(d.baseQuat);
      d.collider.prevQuaternion.copy(d.baseQuat);
      d.collider.active = true;
      d.mesh.position.copy(d.basePos);
      d.mesh.quaternion.copy(d.baseQuat);
      d.mesh.visible = true;
      if (d.material) {
        d.material.opacity = 0.95;
        d.material.emissiveIntensity = 0.36;
      }
    }
    updateDynamic(0.016, 0);
  };

  const resetCollectibles = (): void => {
    for (const cv of coinVisuals) {
      cv.collider.collected = false;
      cv.collider.active = true;
      cv.mesh.visible = true;
    }
  };

  const markCheckpointActivated = (checkpointId: number, floorIndex: number): void => {
    const exact = cpIdToHandle.get(checkpointId);
    if (exact && !exact.activated) {
      exact.setActivated(true, true);
    }
    for (const cp of checkpoints) {
      if (cp.floorIndex < floorIndex && !cp.activated) {
        cp.setActivated(true, false);
      }
    }
  };

  const resetCheckpoints = (): void => {
    for (const cp of checkpoints) {
      cp.setActivated(false, false);
    }
  };

  const updateHallOfFame = (
    weeklyEntries: LeaderboardEntry[],
    status: LeaderboardSourceStatus,
    allTimeEntries?: LeaderboardEntry[]
  ): void => {
    hallOfFame.updateEntries(weeklyEntries, status);
    allTimeWallTv.updateEntries(allTimeEntries ?? weeklyEntries, status);
  };

  const dispose = (): void => {
    realm.dispose();
    lobby.dispose();
    group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
    checkpoints.forEach((c) => c.dispose());
    checkpointKit.dispose();
    platformKit.dispose();
    hallOfFame.dispose();
    allTimeWallTv.dispose();
    victoryFinish.dispose();
    electricObby.dispose();
    lightFixtures.dispose();
    mats.dispose();
    scene.remove(group);
  };

  return {
    group,
    colliders,
    dynamics,
    checkpoints,
    hallOfFame,
    allTimeWallTv,
    totalCoins: coinVisuals.length,
    updateDynamic,
    stepObstacles,
    updateEffects,
    setVisibleFloorRange,
    setPerformanceMode,
    setAdaptiveProfile,
    updateHallOfFame,
    resetDynamic,
    resetCollectibles,
    markCheckpointActivated,
    resetCheckpoints,
    dispose,
  };
}
