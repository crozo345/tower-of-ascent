import * as THREE from 'three';
import { FLOOR_METAS, TOTAL_FLOORS, TOWER_RADIUS, VICTORY_Y } from '../constants';
import type { MaterialLibrary } from './MaterialLibrary';

export interface BuiltLightFixtures {
  lobbyGroup: THREE.Group;
  floorLampGroups: THREE.Group[]; // index 0..9 corresponding to Floors 1..10
  victoryGroup: THREE.Group;
  dispose: () => void;
}

/**
 * Commercial 3D Architectural Lamp & Light Fixture Kit.
 * Ensures every light source across the Lobby, all 10 Tower Floors, and the Victory Sanctuary
 * originates visibly from clean, sculpted 3D architectural lamp models:
 *  - Lobby: 6 metallic courtyard & Hall of Fame lantern posts with glowing frosted diffusers & warm point lights
 *  - Floors 1–10: Sculpted wall-mounted industrial/futuristic sconce lamps (8 per floor, 2 tiers)
 *  - Victory Sanctuary: Twin gold/cobalt Triumph Lantern Columns flanking the Finish Gate + overhead skylight crown
 */
export function buildTowerLightFixtures(mats: MaterialLibrary): BuiltLightFixtures {
  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];

  const gunmetalMat = mats.getMetalMaterial('#1e293b', 0.34, 0.72);
  const darkHousingMat = mats.getMetalMaterial('#0f172a', 0.4, 0.64);
  const brushedGoldMat = mats.getMetalMaterial('#f6b818', 0.24, 0.74, '#92400e', 0.14);
  const cobaltMat = mats.getPlatformMaterial('#1e56d6', '#1e40af', 0.08, 0.32, 0.24);
  const warmGlassMat = new THREE.MeshStandardMaterial({
    color: '#fffbeb',
    emissive: '#fde68a',
    emissiveIntensity: 1.45,
    roughness: 0.18,
    metalness: 0.05,
  });
  const coolGlassMat = new THREE.MeshStandardMaterial({
    color: '#f0f9ff',
    emissive: '#bae6fd',
    emissiveIntensity: 1.35,
    roughness: 0.18,
    metalness: 0.05,
  });
  disposableMats.push(warmGlassMat, coolGlassMat);

  // =========================================================================
  // 1. LOBBY ARCHITECTURAL LAMP POSTS (6 Courtyard & Hall of Fame Lanterns)
  // =========================================================================
  const lobbyGroup = new THREE.Group();
  const postBaseGeom = new THREE.CylinderGeometry(0.32, 0.44, 0.36, 12);
  const postShaftGeom = new THREE.CylinderGeometry(0.11, 0.15, 3.6, 12);
  const postCollarGeom = new THREE.CylinderGeometry(0.24, 0.2, 0.22, 12);
  const lanternGlassGeom = new THREE.CylinderGeometry(0.22, 0.22, 0.68, 12);
  const lanternCapGeom = new THREE.ConeGeometry(0.38, 0.28, 12);
  disposableGeoms.push(
    postBaseGeom,
    postShaftGeom,
    postCollarGeom,
    lanternGlassGeom,
    lanternCapGeom
  );

  const lobbyLampSpecs: { x: number; z: number; warm: boolean; emitLight: boolean }[] = [
    // Flanking the Global Top 3 Hall of Fame podiums
    { x: -6.8, z: 9.6, warm: true, emitLight: true },
    { x: 6.8, z: 9.6, warm: true, emitLight: true },
    // Flanking the Starter Ladder approach
    { x: -5.8, z: -9.8, warm: false, emitLight: true },
    { x: 5.8, z: -9.8, warm: false, emitLight: false },
    // Courtyard side accents
  ];

  for (const spec of lobbyLampSpecs) {
    const post = new THREE.Group();
    post.position.set(spec.x, 0.006, spec.z);

    const base = new THREE.Mesh(postBaseGeom, gunmetalMat);
    base.position.y = 0.18;
    base.castShadow = true;

    const shaft = new THREE.Mesh(postShaftGeom, darkHousingMat);
    shaft.position.y = 2.1;
    shaft.castShadow = true;

    const lowerCollar = new THREE.Mesh(postCollarGeom, spec.warm ? brushedGoldMat : gunmetalMat);
    lowerCollar.position.y = 3.92;

    const glass = new THREE.Mesh(lanternGlassGeom, spec.warm ? warmGlassMat : coolGlassMat);
    glass.position.y = 4.35;

    const cap = new THREE.Mesh(lanternCapGeom, darkHousingMat);
    cap.position.y = 4.82;

    post.add(base, shaft, lowerCollar, glass, cap);

    if (spec.emitLight) {
      const lampLight = new THREE.PointLight(
        spec.warm ? '#fef08a' : '#bae6fd',
        spec.warm ? 1.05 : 0.85,
        18,
        1.6
      );
      lampLight.position.set(0, 4.35, 0);
      post.add(lampLight);
    }

    lobbyGroup.add(post);
  }

  // =========================================================================
  // 2. FLOORS 1–10 ARCHITECTURAL WALL SCONCE LAMPS (8 per floor, per-floor LOD!)
  // =========================================================================
  const sconceMountGeom = new THREE.BoxGeometry(0.56, 2.35, 0.24);
  const sconceHoodGeom = new THREE.BoxGeometry(0.68, 0.22, 0.54);
  const sconceBulbGeom = new THREE.CylinderGeometry(0.14, 0.14, 1.85, 10);
  disposableGeoms.push(sconceMountGeom, sconceHoodGeom, sconceBulbGeom);

  const floorLampGroups: THREE.Group[] = [];
  const dummy = new THREE.Object3D();

  for (let f = 0; f < TOTAL_FLOORS; f++) {
    const meta = FLOOR_METAS[f];
    const fg = new THREE.Group();

    const bulbMat = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      emissive: meta.accentColor,
      emissiveIntensity: 1.25,
      roughness: 0.2,
      metalness: 0.05,
    });
    disposableMats.push(bulbMat);

    // 8 sculpted wall sconces per floor (4 at lower tier + 4 staggered at upper tier)
    const count = 8;
    const mounts = new THREE.InstancedMesh(sconceMountGeom, darkHousingMat, count);
    const hoodsTop = new THREE.InstancedMesh(sconceHoodGeom, gunmetalMat, count);
    const hoodsBot = new THREE.InstancedMesh(sconceHoodGeom, gunmetalMat, count);
    const bulbs = new THREE.InstancedMesh(sconceBulbGeom, bulbMat, count);

    const wallR = TOWER_RADIUS - 0.52;
    let idx = 0;
    for (let tier = 0; tier < 2; tier++) {
      const y = meta.baseY + (tier === 0 ? 8.5 : 22.5);
      const angleOffset = tier === 0 ? Math.PI / 4 : Math.PI / 12;
      for (let k = 0; k < 4; k++) {
        const a = angleOffset + (k / 4) * Math.PI * 2;
        const x = Math.sin(a) * wallR;
        const z = Math.cos(a) * wallR;

        // Orient mount cleanly facing tower center (0, y, 0)
        dummy.position.set(x, y, z);
        dummy.lookAt(0, y, 0);
        dummy.updateMatrix();
        mounts.setMatrixAt(idx, dummy.matrix);

        // Glowing frosted lamp cylinder inset slightly inward from mount
        const bulbR = wallR - 0.2;
        dummy.position.set(Math.sin(a) * bulbR, y, Math.cos(a) * bulbR);
        dummy.lookAt(0, y, 0);
        dummy.updateMatrix();
        bulbs.setMatrixAt(idx, dummy.matrix);

        // Top & bottom architectural reflector caps framing the lamp tube
        const hoodR = wallR - 0.16;
        dummy.position.set(Math.sin(a) * hoodR, y + 1.06, Math.cos(a) * hoodR);
        dummy.lookAt(0, y + 1.06, 0);
        dummy.updateMatrix();
        hoodsTop.setMatrixAt(idx, dummy.matrix);

        dummy.position.set(Math.sin(a) * hoodR, y - 1.06, Math.cos(a) * hoodR);
        dummy.lookAt(0, y - 1.06, 0);
        dummy.updateMatrix();
        hoodsBot.setMatrixAt(idx, dummy.matrix);

        idx++;
      }
    }

    mounts.instanceMatrix.needsUpdate = true;
    hoodsTop.instanceMatrix.needsUpdate = true;
    hoodsBot.instanceMatrix.needsUpdate = true;
    bulbs.instanceMatrix.needsUpdate = true;
    fg.add(mounts, hoodsTop, hoodsBot, bulbs);

    floorLampGroups.push(fg);
  }

  // =========================================================================
  // 3. VICTORY SANCTUARY TRIUMPH LANTERN COLUMNS + OVERHEAD SKYLIGHT RING
  // =========================================================================
  const victoryGroup = new THREE.Group();
  victoryGroup.position.set(0, VICTORY_Y, 0);

  const vPedGeom = new THREE.CylinderGeometry(0.46, 0.58, 0.5, 12);
  const vShaftGeom = new THREE.CylinderGeometry(0.18, 0.24, 3.2, 12);
  const vGlobeGeom = new THREE.SphereGeometry(0.42, 16, 12);
  const vRingGeom = new THREE.TorusGeometry(0.48, 0.07, 10, 20);
  vRingGeom.rotateX(Math.PI / 2);
  disposableGeoms.push(vPedGeom, vShaftGeom, vGlobeGeom, vRingGeom);

  for (const side of [-1, 1]) {
    const col = new THREE.Group();
    col.position.set(side * 5.8, 0.008, 8.2);

    const ped = new THREE.Mesh(vPedGeom, cobaltMat);
    ped.position.y = 0.25;
    ped.castShadow = true;

    const shaft = new THREE.Mesh(vShaftGeom, brushedGoldMat);
    shaft.position.y = 2.1;
    shaft.castShadow = true;

    const ring = new THREE.Mesh(vRingGeom, brushedGoldMat);
    ring.position.y = 3.72;

    const globe = new THREE.Mesh(vGlobeGeom, warmGlassMat);
    globe.position.y = 4.02;

    const crown = new THREE.Mesh(lanternCapGeom, cobaltMat);
    crown.position.y = 4.55;

    // Physical warm light originating directly inside each 3D Victory Lantern!
    const vLight = new THREE.PointLight('#fde68a', 1.15, 22, 1.5);
    vLight.position.set(0, 4.02, 0);

    col.add(ped, shaft, ring, globe, crown, vLight);
    victoryGroup.add(col);
  }

  // Sleek overhead architectural skylight luminaire ring near Sanctuary ceiling
  const skyRingFrameGeom = new THREE.TorusGeometry(9.6, 0.34, 10, 36);
  skyRingFrameGeom.rotateX(Math.PI / 2);
  const skyRingLensGeom = new THREE.TorusGeometry(9.6, 0.16, 10, 36);
  skyRingLensGeom.rotateX(Math.PI / 2);
  disposableGeoms.push(skyRingFrameGeom, skyRingLensGeom);

  const skyRingFrame = new THREE.Mesh(skyRingFrameGeom, gunmetalMat);
  skyRingFrame.position.set(0, 17.5, 4.0);
  const skyRingLens = new THREE.Mesh(skyRingLensGeom, warmGlassMat);
  skyRingLens.position.set(0, 17.24, 4.0);
  victoryGroup.add(skyRingFrame, skyRingLens);

  const dispose = (): void => {
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
  };

  return { lobbyGroup, floorLampGroups, victoryGroup, dispose };
}
