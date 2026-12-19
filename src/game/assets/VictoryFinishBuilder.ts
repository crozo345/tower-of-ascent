import * as THREE from 'three';
import { summit } from './Summit';
import { FLOOR_HEIGHT, TOWER_RADIUS, TOWER_SIDES, VICTORY_Y } from '../constants';
import type { MaterialLibrary } from './MaterialLibrary';

export interface VictoryFinishHandle {
  group: THREE.Group;
  update: (simTime: number) => void;
  dispose: () => void;
}

/**
 * Creates a clean, thick, beveled 5-point 3D star matching the finish arch apex centerpiece.
 */
function createBeveledStarGeometry(
  outerR: number,
  innerR: number,
  depth: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const points = 5;
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outerR : innerR;
    const angle = (i * Math.PI) / points + Math.PI / 2;
    const x = Math.cos(angle) * r;
    const y = Math.sin(angle) * r;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: depth * 0.34,
    bevelSize: outerR * 0.08,
    bevelSegments: 3,
    curveSegments: 8,
  });
  geom.center();
  return geom;
}

/**
 * Creates a horseshoe arch 2D ring extruded into a crisp beveled 3D architectural frame.
 */
function createArchFrameGeometry(
  innerR: number,
  outerR: number,
  pillarHeight: number,
  depth: number,
  bevel = 0.09
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = 28;

  // Outer path: bottom-right -> up right pillar -> outer semicircle -> down left pillar -> bottom-left
  shape.moveTo(outerR, 0);
  shape.lineTo(outerR, pillarHeight);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    shape.lineTo(Math.cos(a) * outerR, pillarHeight + Math.sin(a) * outerR);
  }
  shape.lineTo(-outerR, 0);

  // Inner return path: bottom-left inner -> up left inner -> inner semicircle -> down right inner
  shape.lineTo(-innerR, 0);
  shape.lineTo(-innerR, pillarHeight);
  for (let i = segs; i >= 0; i--) {
    const a = (i / segs) * Math.PI;
    shape.lineTo(Math.cos(a) * innerR, pillarHeight + Math.sin(a) * innerR);
  }
  shape.lineTo(innerR, 0);
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

/**
 * Creates a curved partial arch shell (used for the pearl-white upper collar and cobalt-blue side armor plates).
 */
function createArcBandGeometry(
  innerR: number,
  outerR: number,
  startAngle: number,
  endAngle: number,
  pillarOffsetY: number,
  depth: number,
  bevel = 0.06
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = 22;

  for (let i = 0; i <= segs; i++) {
    const a = startAngle + (i / segs) * (endAngle - startAngle);
    const x = Math.cos(a) * outerR;
    const y = pillarOffsetY + Math.sin(a) * outerR;
    if (i === 0) shape.moveTo(x, y);
    else shape.lineTo(x, y);
  }
  for (let i = segs; i >= 0; i--) {
    const a = startAngle + (i / segs) * (endAngle - startAngle);
    const x = Math.cos(a) * innerR;
    const y = pillarOffsetY + Math.sin(a) * innerR;
    shape.lineTo(x, y);
  }
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

/**
 * Creates the exact horseshoe interior opening shape for the warm swirling golden energy curtain.
 */
function createPortalOpeningGeometry(innerR: number, pillarHeight: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const segs = 24;
  shape.moveTo(innerR, 0);
  shape.lineTo(innerR, pillarHeight);
  for (let i = 0; i <= segs; i++) {
    const a = (i / segs) * Math.PI;
    shape.lineTo(Math.cos(a) * innerR, pillarHeight + Math.sin(a) * innerR);
  }
  shape.lineTo(-innerR, 0);
  shape.closePath();

  const geom = new THREE.ShapeGeometry(shape);
  // Normalize UVs smoothly to [0..1] for seamless energy ribbon animation
  const pos = geom.attributes.position;
  const uvs = new Float32Array(pos.count * 2);
  const totalH = pillarHeight + innerR;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    uvs[i * 2] = (x + innerR) / (innerR * 2);
    uvs[i * 2 + 1] = y / totalH;
  }
  geom.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return geom;
}

/**
 * Creates a pointed heraldic wall pennant banner (royal blue inner with golden outer border).
 */
function createPennantBannerGeometry(
  width: number,
  height: number,
  pointDrop: number,
  depth: number
): THREE.BufferGeometry {
  const hw = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-hw, 0);
  shape.lineTo(hw, 0);
  shape.lineTo(hw, -(height - pointDrop));
  shape.lineTo(0, -height);
  shape.lineTo(-hw, -(height - pointDrop));
  shape.closePath();

  const geom = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  geom.translate(0, 0, -depth / 2);
  return geom;
}

/**
 * Generates a crisp 6x4 racing checkered flag texture.
 */
function createCheckeredFlagTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const cols = 6;
  const rows = 4;
  const cw = c.width / cols;
  const rh = c.height / rows;

  for (let r = 0; r < rows; r++) {
    for (let col = 0; col < cols; col++) {
      ctx.fillStyle = (r + col) % 2 === 0 ? '#1e293b' : '#f8fafc';
      ctx.fillRect(col * cw, r * rh, cw + 0.5, rh + 0.5);
    }
  }
  // Subtle fabric fold shading
  const shade = ctx.createLinearGradient(0, 0, c.width, 0);
  shade.addColorStop(0, 'rgba(15,23,42,0.14)');
  shade.addColorStop(0.45, 'rgba(255,255,255,0.10)');
  shade.addColorStop(0.78, 'rgba(15,23,42,0.10)');
  shade.addColorStop(1, 'rgba(255,255,255,0.06)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, c.width, c.height);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Generates a warm golden-amber swirling energy portal texture (tasteful luminous ribbons, zero harsh whiteout).
 */
function createGoldenPortalEnergyTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Rich warm golden radial base
  const bg = ctx.createRadialGradient(256, 290, 24, 256, 256, 270);
  bg.addColorStop(0, '#fff7cc');
  bg.addColorStop(0.38, '#fde047');
  bg.addColorStop(0.75, '#f59e0b');
  bg.addColorStop(1, '#d97706');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 512);

  // Flowing horizontal golden energy wisps (seamless vertical & horizontal repeat)
  for (let i = 0; i < 18; i++) {
    const baseY = (i / 18) * 512;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 251, 224, 0.52)' : 'rgba(254, 240, 138, 0.34)';
    ctx.lineWidth = 6 + (i % 4) * 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (let x = 0; x <= 512; x += 16) {
      const wave =
        Math.sin((x / 512) * Math.PI * 2 + i * 0.9) * 18 +
        Math.cos((x / 512) * Math.PI * 4 - i * 0.5) * 9;
      const y = baseY + wave;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  // Soft sparkling motes inside portal curtain
  for (let s = 0; s < 55; s++) {
    const sx = (s * 97) % 512;
    const sy = (s * 61) % 512;
    const r = 2.5 + (s % 4) * 1.4;
    const g = ctx.createRadialGradient(sx, sy, 0.5, sx, sy, r * 2.4);
    g.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
    g.addColorStop(1, 'rgba(255, 245, 190, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Builds the Commercial 3D Victory Finish Area & Sanctuary Hall (Y = VICTORY_Y = 320u)
 * faithfully inspired by the gold/pearl-white/royal-blue Finish Gate reference:
 * - Sculpted golden & pearl-white finish arch with royal cobalt-blue side armor plates
 * - Beveled 3D 5-point golden star at the arch apex
 * - Twin angled 3D waving checkered finish flags
 * - Warm animated golden energy portal curtain
 * - Royal-blue pointed wall pennant banners with golden borders
 * - Golden-trimmed summit arrival pad & cobalt perimeter safety curb
 * - Gentle floating 3D festive confetti motes
 */
export function buildVictoryFinishArea(
  mats: MaterialLibrary,
  wallGeom: THREE.BufferGeometry
): VictoryFinishHandle {
  const group = new THREE.Group();
  group.position.set(0, VICTORY_Y, 0);

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Shared calibrated satin PBR materials (warm gold, pearl white, royal cobalt blue)
  const goldMat = mats.getMetalMaterial('#f6b818', 0.26, 0.62, '#92400e', 0.14);
  const goldTrimMat = mats.getMetalMaterial('#fbbf24', 0.22, 0.72, '#b45309', 0.18);
  const pearlWhiteMat = mats.getPlatformMaterial('#edf2f8', undefined, 0, 0.36, 0.12);
  const cobaltMat = mats.getPlatformMaterial('#1e56d6', '#1e40af', 0.08, 0.32, 0.24);
  const cyanSlotMat = new THREE.MeshStandardMaterial({
    color: '#7dd3fc',
    emissive: '#38bdf8',
    emissiveIntensity: 0.78,
    roughness: 0.22,
  });
  disposableMats.push(cyanSlotMat);

  // =========================================================================
  // 1. SANCTUARY ARCHITECTURAL WALL (WITH OPEN EAST & WEST PANORAMIC SKY BALCONIES!)
  // =========================================================================
  const sanctuaryWallMat = new THREE.MeshStandardMaterial({
    color: '#dce6f5',
    map: mats.wallPanelTex,
    roughness: 0.56,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  disposableMats.push(sanctuaryWallMat);
  // Two 5-panel curved wall halves leaving panelIndex 3 (+X East) & panelIndex 9 (-X West) OPEN for Carpet Flyers!
  const segArc = (Math.PI * 2) / TOWER_SIDES;
  for (const halfStart of [Math.PI * 0.5 + segArc / 2, Math.PI * 1.5 + segArc / 2]) {
    const halfWallGeom = new THREE.CylinderGeometry(
      TOWER_RADIUS,
      TOWER_RADIUS,
      FLOOR_HEIGHT,
      5,
      1,
      true,
      halfStart,
      segArc * 5
    );
    disposableGeoms.push(halfWallGeom);
    const halfWall = new THREE.Mesh(halfWallGeom, sanctuaryWallMat);
    halfWall.position.y = FLOOR_HEIGHT / 2;
    halfWall.receiveShadow = true;
    group.add(halfWall);
  }
  void wallGeom;

  // Golden-framed East (+X) & West (-X) Sky Balcony Arch portals so players can fly cleanly into/out of the Summit!
  const balcApothem = TOWER_RADIUS * Math.cos(Math.PI / TOWER_SIDES);
  const balcPillarGeo = new THREE.BoxGeometry(0.55, 11.5, 0.65);
  const balcBeamGeo = new THREE.BoxGeometry(0.65, 0.65, 10.2);
  disposableGeoms.push(balcPillarGeo, balcBeamGeo);
  for (const sx of [-1, 1]) {
    for (const sz of [-4.8, 4.8]) {
      const p = new THREE.Mesh(balcPillarGeo, goldTrimMat);
      p.position.set(sx * balcApothem, 5.75, sz);
      group.add(p);
    }
    const topBeam = new THREE.Mesh(balcBeamGeo, goldTrimMat);
    topBeam.position.set(sx * balcApothem, 11.6, 0);
    group.add(topBeam);
  }

  // Royal cobalt-blue architectural perimeter railing/curb around the Victory Hall rim
  const curbGeom = new THREE.TorusGeometry(TOWER_RADIUS - 0.55, 0.42, 10, TOWER_SIDES * 2);
  curbGeom.rotateX(Math.PI / 2);
  disposableGeoms.push(curbGeom);
  const curbMesh = new THREE.Mesh(curbGeom, cobaltMat);
  curbMesh.position.y = 0.24;
  curbMesh.receiveShadow = true;
  group.add(curbMesh);

  // Subtle lower cobalt wainscot band along stairwell drop edge
  const wainscotGeom = new THREE.CylinderGeometry(
    TOWER_RADIUS - 0.14,
    TOWER_RADIUS - 0.14,
    2.6,
    TOWER_SIDES,
    1,
    true
  );
  wainscotGeom.rotateY(Math.PI / TOWER_SIDES);
  disposableGeoms.push(wainscotGeom);
  const wainscotMat = new THREE.MeshStandardMaterial({
    color: '#1d4ed8',
    roughness: 0.48,
    metalness: 0.18,
    side: THREE.BackSide,
  });
  disposableMats.push(wainscotMat);
  const wainscot = new THREE.Mesh(wainscotGeom, wainscotMat);
  wainscot.position.y = -1.6;
  group.add(wainscot);

  // =========================================================================
  // 2. GOLDEN SUMMIT ARRIVAL LANDING PAD DECOR (Visual upgrade around victory-hall-bridge)
  // =========================================================================
  // Bridge sits at (0, -0.4, -2.1), size [5.2, 0.8, 4.2] -> top surface at y = 0.0
  // Raised slightly above y = 0.012 so zero faces are coplanar with the deck top!
  const padFrameGroup = new THREE.Group();
  padFrameGroup.position.set(0, 0.016, -2.1);

  const railSideGeom = new THREE.BoxGeometry(0.32, 0.12, 4.28);
  const railFrontGeom = new THREE.BoxGeometry(5.32, 0.12, 0.32);
  const centerPlateGeom = new THREE.BoxGeometry(3.8, 0.05, 2.9);
  disposableGeoms.push(railSideGeom, railFrontGeom, centerPlateGeom);

  const leftBorder = new THREE.Mesh(railSideGeom, goldTrimMat);
  leftBorder.position.set(-2.5, 0.06, 0);
  const rightBorder = new THREE.Mesh(railSideGeom, goldTrimMat);
  rightBorder.position.set(2.5, 0.06, 0);
  const frontBorder = new THREE.Mesh(railFrontGeom, goldTrimMat);
  frontBorder.position.set(0, 0.06, -2.0);
  const backBorder = new THREE.Mesh(railFrontGeom, goldTrimMat);
  backBorder.position.set(0, 0.06, 2.0);
  const centerPlate = new THREE.Mesh(centerPlateGeom, pearlWhiteMat);
  centerPlate.position.set(0, 0.032, 0);
  centerPlate.receiveShadow = true;

  padFrameGroup.add(leftBorder, rightBorder, frontBorder, backBorder, centerPlate);
  group.add(padFrameGroup);

  // =========================================================================
  // 3. TWIN ROYAL-BLUE POINTED PENNANT BANNERS WITH GOLDEN TRIM (ZERO Z-FIGHTING!)
  // =========================================================================
  // Inner blue panel depth (0.22) is strictly proud of outer gold frame (0.12) on BOTH +Z & -Z!
  const bannerOuterGeom = createPennantBannerGeometry(3.15, 6.75, 1.05, 0.12);
  const bannerInnerGeom = createPennantBannerGeometry(2.65, 6.22, 0.92, 0.22);
  const rodGeom = new THREE.CylinderGeometry(0.11, 0.11, 3.65, 14);
  rodGeom.rotateZ(Math.PI / 2);
  const finialGeom = new THREE.SphereGeometry(0.18, 12, 10);
  disposableGeoms.push(bannerOuterGeom, bannerInnerGeom, rodGeom, finialGeom);

  for (const bx of [-7.4, 7.4]) {
    const bGroup = new THREE.Group();
    bGroup.position.set(bx, 11.4, 14.3);
    // Slight inward angle toward center sanctuary
    bGroup.rotation.y = bx < 0 ? 0.22 : -0.22;

    const outer = new THREE.Mesh(bannerOuterGeom, goldTrimMat);
    const inner = new THREE.Mesh(bannerInnerGeom, cobaltMat);
    inner.position.set(0, -0.22, 0);

    const rod = new THREE.Mesh(rodGeom, goldMat);
    rod.position.set(0, 0.06, 0);
    const finL = new THREE.Mesh(finialGeom, goldTrimMat);
    finL.position.set(-1.86, 0.06, 0);
    const finR = new THREE.Mesh(finialGeom, goldTrimMat);
    finR.position.set(1.86, 0.06, 0);

    bGroup.add(outer, inner, rod, finL, finR);
    group.add(bGroup);
  }

  // =========================================================================
  // 4. HERO 3D FINISH GATE ARCH (Centered at 0, 0.308, 10.2 atop victory-pedestal)
  // =========================================================================
  const gateGroup = new THREE.Group();
  gateGroup.position.set(0, 0.308, 10.2);

  const innerR = 2.62;
  const goldOuterR = 3.24;
  const pillarH = 2.65;

  // 4a. Golden Floor Threshold Sill + Corner Buttress Stabilizers + Cobalt Side Foot Pads
  const sillGeom = new THREE.BoxGeometry(7.2, 0.24, 1.55);
  const buttressGeom = new THREE.BoxGeometry(0.68, 0.72, 1.65);
  const footOuterGeom = new THREE.BoxGeometry(1.15, 0.42, 1.5);
  const footCapGeom = new THREE.BoxGeometry(0.86, 0.22, 1.24);
  disposableGeoms.push(sillGeom, buttressGeom, footOuterGeom, footCapGeom);

  const gateFoot = summit('GateFoot');
  if (gateFoot) gateGroup.add(gateFoot);
  else {
  const sillMesh = new THREE.Mesh(sillGeom, goldMat);
  sillMesh.position.set(0, 0.12, 0);
  sillMesh.receiveShadow = true;
  gateGroup.add(sillMesh);

  for (const side of [-1, 1]) {
    // Angled inner-front golden stabilizer wedges
    const buttress = new THREE.Mesh(buttressGeom, goldTrimMat);
    buttress.position.set(side * 2.95, 0.42, 0.08);
    buttress.castShadow = true;
    gateGroup.add(buttress);

    // Outer stepped gold base block
    const outerFoot = new THREE.Mesh(footOuterGeom, goldMat);
    outerFoot.position.set(side * 3.85, 0.21, 0);
    outerFoot.castShadow = true;
    gateGroup.add(outerFoot);

    // Royal cobalt-blue angled cap atop outer foot (matches reference left/right blue base bumper!)
    const blueCap = new THREE.Mesh(footCapGeom, cobaltMat);
    blueCap.position.set(side * 3.82, 0.5, 0);
    blueCap.castShadow = true;
    gateGroup.add(blueCap);
  }

  }
  // 4b. Main Thick Beveled Golden Horseshoe Arch
  const goldenArchGeom = createArchFrameGeometry(innerR, goldOuterR, pillarH, 0.92, 0.09);
  disposableGeoms.push(goldenArchGeom);
  const goldenArchMesh = new THREE.Mesh(goldenArchGeom, goldMat);
  goldenArchMesh.position.y = 0.2;
  goldenArchMesh.castShadow = true;
  goldenArchMesh.receiveShadow = true;
  gateGroup.add(goldenArchMesh);

  // 4c. Outer Pearl-White Curved Arch Collar Shell (wraps top & upper shoulders cleanly)
  const whiteCollarGeom = createArcBandGeometry(
    goldOuterR - 0.04,
    goldOuterR + 0.46,
    0.04,
    Math.PI - 0.04,
    pillarH + 0.2,
    0.76,
    0.06
  );
  disposableGeoms.push(whiteCollarGeom);
  const whiteCollarMesh = new THREE.Mesh(whiteCollarGeom, pearlWhiteMat);
  whiteCollarMesh.castShadow = true;
  gateGroup.add(whiteCollarMesh);

  // White vertical outer pillar sleeves connecting collar to base feet
  const whiteSleeveGeom = new THREE.BoxGeometry(0.48, pillarH - 0.15, 0.74);
  disposableGeoms.push(whiteSleeveGeom);
  for (const side of [-1, 1]) {
    const sleeve = new THREE.Mesh(whiteSleeveGeom, pearlWhiteMat);
    sleeve.position.set(side * (goldOuterR + 0.22), pillarH / 2 + 0.26, 0);
    sleeve.castShadow = true;
    gateGroup.add(sleeve);
  }

  // 4d. Royal Cobalt-Blue Curved Side Shoulder Armor Plates + Slim Cyan Accent Slots
  const armorGeom = new THREE.BoxGeometry(0.56, 2.35, 1.06);
  const slotGeom = new THREE.BoxGeometry(0.12, 0.72, 1.12);
  const shoulderCapGeom = new THREE.BoxGeometry(0.86, 0.46, 1.12);
  disposableGeoms.push(armorGeom, slotGeom, shoulderCapGeom);

  for (const side of [-1, 1]) {
    const armor = new THREE.Mesh(armorGeom, cobaltMat);
    armor.position.set(side * (innerR + 0.42), 1.72, 0);
    armor.castShadow = true;
    gateGroup.add(armor);

    // Subtle slim cyan accent strip near lower pillar seam (matching reference)
    const slot = new THREE.Mesh(slotGeom, cyanSlotMat);
    slot.position.set(side * (innerR + 0.42), 1.02, 0);
    gateGroup.add(slot);

    // Golden architectural collar bracket separating upper arch from lower blue shoulder
    const bracket = new THREE.Mesh(shoulderCapGeom, goldTrimMat);
    bracket.position.set(side * (innerR + 0.56), pillarH + 0.48, 0);
    bracket.rotation.z = side * -0.18;
    bracket.castShadow = true;
    gateGroup.add(bracket);
  }

  // 4e. Beveled 3D 5-Point Golden Star Apex Centerpiece (cleanly perched proud & unobstructed!)
  const starGeom = createBeveledStarGeometry(1.18, 0.54, 0.42);
  disposableGeoms.push(starGeom);
  const starMat = mats.getMetalMaterial('#ffd12a', 0.2, 0.76, '#f59e0b', 0.26);
  const starMesh = new THREE.Mesh(starGeom, starMat);
  const starBaseY = pillarH + goldOuterR + 0.9;
  starMesh.position.set(0, starBaseY, -0.26);
  starMesh.castShadow = true;
  gateGroup.add(starMesh);

  // 4f. Twin Angled 3D Waving Checkered Finish Flags (behind upper arch shoulders)
  const flagTex = createCheckeredFlagTexture();
  disposableTextures.push(flagTex);
  const flagMat = new THREE.MeshStandardMaterial({
    map: flagTex,
    roughness: 0.46,
    metalness: 0.06,
    side: THREE.DoubleSide,
  });
  disposableMats.push(flagMat);

  const poleGeom = new THREE.CylinderGeometry(0.085, 0.095, 2.55, 12);
  const poleBallGeom = new THREE.SphereGeometry(0.14, 10, 8);
  disposableGeoms.push(poleGeom, poleBallGeom);

  const wavingFlags: {
    geom: THREE.PlaneGeometry;
    basePositions: Float32Array;
    phaseOffset: number;
  }[] = [];

  for (const side of [-1, 1]) {
    const flagPivot = new THREE.Group();
    flagPivot.position.set(side * 2.1, pillarH + goldOuterR - 0.55, -0.34);
    flagPivot.rotation.z = side * -0.58; // Symmetric celebratory ~33° outward tilt

    const pole = new THREE.Mesh(poleGeom, goldTrimMat);
    pole.position.y = 0.85;
    const ball = new THREE.Mesh(poleBallGeom, goldTrimMat);
    ball.position.y = 2.16;

    // Subdivided 3D cloth plane for real vertex wind rippling
    const clothGeom = new THREE.PlaneGeometry(1.85, 1.25, 10, 5);
    // Anchor left or right edge directly to flagpole
    clothGeom.translate(side * 0.96, 1.48, 0);
    disposableGeoms.push(clothGeom);
    const basePositions = new Float32Array(clothGeom.attributes.position.array);
    wavingFlags.push({
      geom: clothGeom,
      basePositions,
      phaseOffset: side < 0 ? 0 : Math.PI * 0.65,
    });

    const clothMesh = new THREE.Mesh(clothGeom, flagMat);
    clothMesh.castShadow = true;

    flagPivot.add(pole, ball, clothMesh);
    gateGroup.add(flagPivot);
  }

  // 4g. Warm Golden Swirling Energy Portal Core
  const portalTex = createGoldenPortalEnergyTexture();
  disposableTextures.push(portalTex);
  const portalGeom = createPortalOpeningGeometry(innerR + 0.04, pillarH + 0.04);
  disposableGeoms.push(portalGeom);

  const portalMat = new THREE.MeshBasicMaterial({
    map: portalTex,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  disposableMats.push(portalMat);
  const portalMesh = new THREE.Mesh(portalGeom, portalMat);
  portalMesh.position.set(0, 0.2, 0);
  gateGroup.add(portalMesh);

  group.add(gateGroup);

  // =========================================================================
  // 5. GENTLE FLOATING 3D FESTIVE CONFETTI SQUARES (Lightweight InstancedMesh)
  // =========================================================================
  const confettiCount = 34;
  const confettiGeom = new THREE.BoxGeometry(0.32, 0.32, 0.03);
  disposableGeoms.push(confettiGeom);
  const confettiMat = new THREE.MeshStandardMaterial({
    color: '#ffffff',
    roughness: 0.35,
    metalness: 0.1,
    emissive: '#ffffff',
    emissiveIntensity: 0.22,
  });
  disposableMats.push(confettiMat);

  const confettiMesh = new THREE.InstancedMesh(confettiGeom, confettiMat, confettiCount);
  const confettiPalette = ['#38bdf8', '#f472b6', '#fde047', '#60a5fa'];
  const confettiMeta: {
    x: number;
    baseY: number;
    z: number;
    bobAmp: number;
    bobSpeed: number;
    rotSpeedX: number;
    rotSpeedY: number;
    phase: number;
  }[] = [];

  const cDummy = new THREE.Object3D();
  const cColor = new THREE.Color();

  for (let i = 0; i < confettiCount; i++) {
    const spreadX = ((i % 9) - 4) * 2.0 + Math.sin(i * 1.9) * 0.8;
    const baseY = 3.2 + (i % 7) * 1.35;
    const z = 7.4 + ((i * 1.7) % 6.2);
    confettiMeta.push({
      x: spreadX,
      baseY,
      z,
      bobAmp: 0.35 + (i % 4) * 0.12,
      bobSpeed: 0.9 + (i % 5) * 0.22,
      rotSpeedX: (i % 2 === 0 ? 1 : -1) * (0.8 + (i % 3) * 0.35),
      rotSpeedY: (i % 3 === 0 ? 1 : -1) * (1.0 + (i % 4) * 0.25),
      phase: i * 0.72,
    });
    cColor.set(confettiPalette[i % confettiPalette.length]);
    confettiMesh.setColorAt(i, cColor);
    cDummy.position.set(spreadX, baseY, z);
    cDummy.updateMatrix();
    confettiMesh.setMatrixAt(i, cDummy.matrix);
  }
  confettiMesh.instanceMatrix.needsUpdate = true;
  if (confettiMesh.instanceColor) confettiMesh.instanceColor.needsUpdate = true;
  group.add(confettiMesh);

  // =========================================================================
  // 6. SUMMIT SKY LOUNGE & CARPET FLYERS ROOFTOP TERRACE
  //    (Welcome Rooftop Messages + Sculpted Park Benches + Animated 3D Sky Swings!)
  // =========================================================================
  const woodMat = new THREE.MeshStandardMaterial({
    color: '#b45309',
    roughness: 0.58,
    metalness: 0.08,
  });
  const woodLightMat = new THREE.MeshStandardMaterial({
    color: '#d97706',
    roughness: 0.52,
    metalness: 0.08,
  });
  const navyMat = mats.getMetalMaterial('#1e3a8a', 0.34, 0.42, '#0f172a', 0.14);
  disposableMats.push(woodMat, woodLightMat);

  const buildParkBench = (x: number, y: number, z: number, rotY: number) => {
    const b = new THREE.Group();
    b.position.set(x, y, z);
    b.rotation.y = rotY;
    const seatGeo = new THREE.BoxGeometry(3.2, 0.16, 0.92);
    const backGeo = new THREE.BoxGeometry(3.2, 0.72, 0.14);
    const legGeo = new THREE.BoxGeometry(0.18, 0.62, 0.86);
    const armGeo = new THREE.BoxGeometry(0.16, 0.14, 0.96);
    disposableGeoms.push(seatGeo, backGeo, legGeo, armGeo);

    const seat = new THREE.Mesh(seatGeo, woodLightMat);
    seat.position.set(0, 0.64, 0);
    seat.castShadow = true;
    seat.receiveShadow = true;
    b.add(seat);

    const back = new THREE.Mesh(backGeo, woodMat);
    back.position.set(0, 1.12, -0.40);
    back.rotation.x = -0.14;
    back.castShadow = true;
    b.add(back);

    for (const sx of [-1.36, 0, 1.36]) {
      const leg = new THREE.Mesh(legGeo, goldTrimMat);
      leg.position.set(sx, 0.31, 0);
      b.add(leg);
    }
    for (const sx of [-1.52, 1.52]) {
      const arm = new THREE.Mesh(armGeo, goldTrimMat);
      arm.position.set(sx, 0.92, -0.02);
      b.add(arm);
    }
    group.add(b);
  };

  const animatedSwings: { pivot: THREE.Group; phase: number; amp: number }[] = [];
  const buildSkySwing = (x: number, y: number, z: number, rotY: number, phase: number) => {
    const s = new THREE.Group();
    s.position.set(x, y, z);
    s.rotation.y = rotY;

    const aLegGeo = new THREE.CylinderGeometry(0.10, 0.13, 4.15, 10);
    const topBarGeo = new THREE.CylinderGeometry(0.13, 0.13, 3.6, 12);
    topBarGeo.rotateZ(Math.PI / 2);
    const chainGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.75, 8);
    const seatGeo = new THREE.BoxGeometry(1.75, 0.14, 0.68);
    const canopyGeo = new THREE.BoxGeometry(3.75, 0.14, 1.1);
    disposableGeoms.push(aLegGeo, topBarGeo, chainGeo, seatGeo, canopyGeo);

    // Sculpted A-Frame brass & royal-navy swing pergola
    for (const sx of [-1.62, 1.62]) {
      for (const sz of [-1, 1]) {
        const leg = new THREE.Mesh(aLegGeo, navyMat);
        leg.position.set(sx, 1.98, sz * 0.62);
        leg.rotation.x = -sz * 0.28;
        leg.castShadow = true;
        s.add(leg);
      }
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.18, 10, 8), goldTrimMat);
      disposableGeoms.push(cap.geometry);
      cap.position.set(sx, 3.92, 0);
      s.add(cap);
    }
    const bar = new THREE.Mesh(topBarGeo, goldTrimMat);
    bar.position.set(0, 3.92, 0);
    s.add(bar);

    const canopy = new THREE.Mesh(canopyGeo, cobaltMat);
    canopy.position.set(0, 4.12, 0);
    s.add(canopy);

    // Pivoting hanging chains + warm oak swing seat (gently sways in the sky breeze!)
    const pivot = new THREE.Group();
    pivot.position.set(0, 3.88, 0);
    for (const cx of [-0.74, 0.74]) {
      const chain = new THREE.Mesh(chainGeo, goldTrimMat);
      chain.position.set(cx, -1.38, 0);
      pivot.add(chain);
    }
    const seat = new THREE.Mesh(seatGeo, woodLightMat);
    seat.position.set(0, -2.76, 0);
    seat.castShadow = true;
    pivot.add(seat);
    s.add(pivot);

    animatedSwings.push({ pivot, phase, amp: 0.24 });
    group.add(s);
  };

  const buildSummitMessageSign = (
    title: string,
    subtitle: string,
    x: number,
    y: number,
    z: number,
    rotY: number,
    w = 7.4,
    h = 2.4
  ) => {
    const signGroup = new THREE.Group();
    signGroup.position.set(x, y, z);
    signGroup.rotation.y = rotY;

    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 320;
    const ctx = c.getContext('2d');
    if (ctx) {
      const grad = ctx.createLinearGradient(0, 0, 0, 320);
      grad.addColorStop(0, '#0f2756');
      grad.addColorStop(1, '#183c82');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, 1024, 320);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 14;
      ctx.strokeRect(12, 12, 1000, 296);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.strokeRect(28, 28, 968, 264);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fde047';
      ctx.font = '900 66px "Space Grotesk", Arial, sans-serif';
      ctx.fillText(title, 512, 118, 920);
      ctx.fillStyle = '#e0f2fe';
      ctx.font = '800 36px "Space Grotesk", Arial, sans-serif';
      ctx.fillText(subtitle, 512, 214, 920);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    disposableTextures.push(tex);

    const frameGeo = new THREE.BoxGeometry(w + 0.36, h + 0.36, 0.28);
    const faceGeo = new THREE.PlaneGeometry(w, h);
    const postGeo = new THREE.CylinderGeometry(0.14, 0.18, 2.8, 10);
    disposableGeoms.push(frameGeo, faceGeo, postGeo);

    const faceMat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    disposableMats.push(faceMat);

    const frame = new THREE.Mesh(frameGeo, goldTrimMat);
    frame.position.y = 2.6;
    const frontFace = new THREE.Mesh(faceGeo, faceMat);
    frontFace.position.set(0, 2.6, 0.16);
    const backFace = new THREE.Mesh(faceGeo, faceMat);
    backFace.position.set(0, 2.6, -0.16);
    backFace.rotation.y = Math.PI;
    signGroup.add(frame, frontFace, backFace);

    for (const px of [-w * 0.38, w * 0.38]) {
      const post = new THREE.Mesh(postGeo, goldTrimMat);
      post.position.set(px, 1.35, 0);
      signGroup.add(post);
    }
    group.add(signGroup);
  };

  // A. Inside Victory Summit Hall Lounge (Y = 320 -> local Y = 0)
  buildParkBench(-9.8, 0, 5.4, 0.45);
  buildParkBench(9.8, 0, 5.4, -0.45);
  buildSkySwing(-11.4, 0, -5.8, Math.PI / 2, 0);
  buildSkySwing(11.4, 0, -5.8, -Math.PI / 2, Math.PI * 0.7);
  buildSummitMessageSign(
    '★ SKY SUMMIT LOUNGE ★',
    'YOU REACHED THE TOP! RELAX ON THE SWINGS & FLY OUTSIDE ✦',
    0,
    0.2,
    -14.2,
    0,
    7.6,
    2.25
  );

  // B. Open-Air Carpet Flyers Rooftop Sky Terrace (Y = 352.0 -> local Y = 32.0!)
  const roofY = FLOOR_HEIGHT;
  const roofGoldRingGeo = new THREE.TorusGeometry(18.75, 0.38, 10, 48);
  roofGoldRingGeo.rotateX(Math.PI / 2);
  const roofPostGeo = new THREE.CylinderGeometry(0.14, 0.16, 1.35, 10);
  const roofRailGeo = new THREE.TorusGeometry(18.3, 0.11, 8, 48);
  roofRailGeo.rotateX(Math.PI / 2);
  const roofMedallionGeo = new THREE.CylinderGeometry(5.6, 5.8, 0.12, 24);
  disposableGeoms.push(roofGoldRingGeo, roofPostGeo, roofRailGeo, roofMedallionGeo);

  const roofRim = new THREE.Mesh(roofGoldRingGeo, goldTrimMat);
  roofRim.position.y = roofY + 0.08;
  group.add(roofRim);

  const roofRail = new THREE.Mesh(roofRailGeo, goldTrimMat);
  roofRail.position.y = roofY + 1.25;
  group.add(roofRail);

  const roofCenter = new THREE.Mesh(roofMedallionGeo, cobaltMat);
  roofCenter.position.y = roofY + 0.06;
  group.add(roofCenter);

  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const post = new THREE.Mesh(roofPostGeo, goldTrimMat);
    post.position.set(Math.cos(a) * 18.3, roofY + 0.68, Math.sin(a) * 18.3);
    group.add(post);
  }

  // Rooftop Carpet Lounge Furniture: 2 Scenic Benches + 2 Swaying Sky Swings + Grand Rooftop Message!
  buildParkBench(-8.5, roofY, -2.0, Math.PI / 2);
  buildParkBench(8.5, roofY, -2.0, -Math.PI / 2);
  buildSkySwing(-7.8, roofY, 8.2, Math.PI * 0.78, 0.4);
  buildSkySwing(7.8, roofY, 8.2, -Math.PI * 0.78, 1.9);
  buildSummitMessageSign(
    '★ ABOVE THE CLOUDS ★',
    'CARPET FLYERS ROOFTOP · CHILL ON THE BENCHES & SWINGS ✦',
    0,
    roofY,
    -11.8,
    0,
    8.4,
    2.5
  );

  // =========================================================================
  // PER-FRAME FINISH GATE & SKY SWING ANIMATION
  // =========================================================================
  const update = (simTime: number): void => {
    // 0. Smooth Sky Lounge Swings gentle swaying in the breeze!
    for (let i = 0; i < animatedSwings.length; i++) {
      const sw = animatedSwings[i];
      sw.pivot.rotation.x = Math.sin(simTime * 1.45 + sw.phase) * sw.amp;
    }
    // 1. Warm golden energy portal gentle flow
    portalTex.offset.x = (simTime * 0.08) % 1;
    portalTex.offset.y = (simTime * 0.14) % 1;
    portalMat.opacity = 0.86 + Math.sin(simTime * 2.6) * 0.06;

    // 2. Apex 3D star subtle celebratory gleam & micro-hover
    starMesh.position.y = starBaseY + Math.sin(simTime * 2.4) * 0.05;
    starMesh.rotation.y = Math.sin(simTime * 1.1) * 0.12;

    // 3. Real cloth wind wave across both checkered finish flags
    for (const flag of wavingFlags) {
      const posAttr = flag.geom.attributes.position as THREE.BufferAttribute;
      const base = flag.basePositions;
      for (let i = 0; i < posAttr.count; i++) {
        const bx = base[i * 3];
        const by = base[i * 3 + 1];
        const distFromPole = Math.min(1, Math.abs(bx) / 1.85);
        const ripple =
          Math.sin(simTime * 4.2 + bx * 2.6 + flag.phaseOffset) * 0.11 * distFromPole +
          Math.cos(simTime * 2.9 + by * 1.8) * 0.03 * distFromPole;
        posAttr.setZ(i, ripple);
      }
      posAttr.needsUpdate = true;
    }

    // 4. Gentle floating 3D confetti flutter
    for (let i = 0; i < confettiCount; i++) {
      const m = confettiMeta[i];
      cDummy.position.set(
        m.x + Math.sin(simTime * 0.65 + m.phase) * 0.25,
        m.baseY + Math.sin(simTime * m.bobSpeed + m.phase) * m.bobAmp,
        m.z + Math.cos(simTime * 0.55 + m.phase) * 0.18
      );
      cDummy.rotation.set(
        simTime * m.rotSpeedX + m.phase,
        simTime * m.rotSpeedY,
        Math.sin(simTime + m.phase) * 0.4
      );
      cDummy.updateMatrix();
      confettiMesh.setMatrixAt(i, cDummy.matrix);
    }
    confettiMesh.instanceMatrix.needsUpdate = true;
  };

  const dispose = (): void => {
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
  };

  return { group, update, dispose };
}
