import * as THREE from 'three';
import type { CharacterOutfit, TShirtStyle } from './outfit';

export interface RigClothingAnchors {
  isGirl: boolean;
  hips: THREE.Group;
  torso: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightForearm: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  /** Original static clothing meshes hidden when custom outfit is active (Face & Hair stay visible!) */
  baseStaticMeshes: THREE.Object3D[];
}

export interface OutfitVisualController {
  apply: (outfit: CharacterOutfit) => void;
  dispose: () => void;
}

const SHARED_ROUND_BOX_CACHE = new Map<string, THREE.BufferGeometry>();

/**
 * Creates (or returns cached!) smooth, sculpted rounded-box BufferGeometry (centered at 0,0,0).
 * Sharing geometries globally across all players, bots & podium avatars cuts Lobby spawn CPU
 * and GPU vertex memory by >90% with 100% identical sculpted 3D silhouettes!
 */
function createRoundedBoxGeo(
  width: number,
  height: number,
  depth: number,
  radius = 0.045,
  bevelSegments = 3
): THREE.BufferGeometry {
  const key = `${width.toFixed(4)}|${height.toFixed(4)}|${depth.toFixed(4)}|${radius.toFixed(4)}|${bevelSegments}`;
  const cached = SHARED_ROUND_BOX_CACHE.get(key);
  if (cached) return cached;

  const r = Math.min(radius, width * 0.38, height * 0.38, depth * 0.38);
  const w = Math.max(0.01, width - r * 2);
  const h = Math.max(0.01, height - r * 2);
  const d = Math.max(0.01, depth - r * 2);

  const shape = new THREE.Shape();
  const hw = w / 2;
  const hh = h / 2;
  shape.moveTo(-hw, -hh);
  shape.lineTo(hw, -hh);
  shape.lineTo(hw, hh);
  shape.lineTo(-hw, hh);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: d,
    bevelEnabled: true,
    bevelThickness: r,
    bevelSize: r,
    bevelSegments,
    curveSegments: 5,
  });
  geo.center();
  geo.userData.sharedOutfitGeo = true;
  SHARED_ROUND_BOX_CACHE.set(key, geo);
  return geo;
}

function isLightHex(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 170;
}

function shadeHex(hex: string, factor: number): string {
  const n = parseInt(hex.replace('#', ''), 16);
  const clamp = (v: number) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(((n >> 16) & 255) * factor);
  const g = clamp(((n >> 8) & 255) * factor);
  const b = clamp((n & 255) * factor);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

/**
 * Shared procedural fabric weave micro-texture (cached once globally!)
 * Gives clothes crisp tactile woven cotton / nylon / denim depth with zero GPU bloat.
 */
let sharedFabricWeaveTex: THREE.CanvasTexture | null = null;
function getFabricWeaveTexture(): THREE.CanvasTexture {
  if (sharedFabricWeaveTex) return sharedFabricWeaveTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#efefef';
  ctx.fillRect(0, 0, 128, 128);
  // Diagonal twill & cross-stitch fabric weave
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(15,23,42,0.06)';
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.14)' : 'rgba(15,23,42,0.05)';
    ctx.fillRect(x, 0, 2, 128);
  }
  // Subtle tailored vertical seam line
  ctx.strokeStyle = 'rgba(15,23,42,0.12)';
  ctx.setLineDash([4, 3]);
  ctx.beginPath();
  ctx.moveTo(64, 0);
  ctx.lineTo(64, 128);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedFabricWeaveTex = tex;
  return tex;
}

const SHARED_TEE_TEX_CACHE = new Map<string, THREE.CanvasTexture>();

/**
 * High-resolution 512x512 procedural front T-Shirt texture (globally cached by style+color!)
 * with woven cotton grain, stitched collar, tailored shading, and detailed chest graphics.
 */
function makeTeeFrontTexture(style: TShirtStyle, baseHex: string): THREE.CanvasTexture {
  const cacheKey = `${style}:${baseHex.toLowerCase()}`;
  const hit = SHARED_TEE_TEX_CACHE.get(cacheKey);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Base cotton fill + subtle sculpted chest shading
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // Micro cotton weave grain
  for (let y = 0; y < 512; y += 6) {
    ctx.fillStyle = y % 12 === 0 ? 'rgba(255,255,255,0.045)' : 'rgba(0,0,0,0.035)';
    ctx.fillRect(0, y, 512, 3);
  }

  // Soft studio fold & chest contour shading
  const shade = ctx.createLinearGradient(0, 0, 0, 512);
  shade.addColorStop(0, 'rgba(255,255,255,0.16)');
  shade.addColorStop(0.35, 'rgba(255,255,255,0.04)');
  shade.addColorStop(0.75, 'rgba(0,0,0,0.08)');
  shade.addColorStop(1, 'rgba(0,0,0,0.22)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, 512, 512);

  const sideContour = ctx.createLinearGradient(0, 0, 512, 0);
  sideContour.addColorStop(0, 'rgba(0,0,0,0.16)');
  sideContour.addColorStop(0.18, 'rgba(0,0,0,0)');
  sideContour.addColorStop(0.82, 'rgba(0,0,0,0)');
  sideContour.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = sideContour;
  ctx.fillRect(0, 0, 512, 512);

  const isLight = isLightHex(baseHex);
  const contrast = isLight ? '#10305d' : '#f8fafc';
  const accent =
    baseHex.toLowerCase() === '#facc15' || baseHex.toLowerCase() === '#ca8a04'
      ? '#0ea5e9'
      : '#ffda57';
  const subAccent = baseHex.toLowerCase() === '#0ea5e9' ? '#ffda57' : '#38bdf8';

  // Sculpted Crew or V-Neck collar neckline with ribbed trim & double stitch
  ctx.save();
  ctx.beginPath();
  if (style === 'vneck') {
    ctx.moveTo(166, 0);
    ctx.lineTo(256, 98);
    ctx.lineTo(346, 0);
  } else {
    ctx.arc(256, 0, 86, 0, Math.PI);
  }
  ctx.closePath();
  ctx.fillStyle = '#f2dcd0';
  ctx.fill();
  ctx.lineWidth = 18;
  ctx.strokeStyle = shadeHex(baseHex, isLight ? 0.86 : 1.18);
  ctx.stroke();
  ctx.lineWidth = 5;
  ctx.strokeStyle = contrast;
  ctx.stroke();
  ctx.restore();

  if (style === 'classic') {
    // Tailored chest pocket with contrast stitch trim + subtle hem stitch
    const px = 304;
    const py = 158;
    ctx.fillStyle = shadeHex(baseHex, isLight ? 0.92 : 1.15);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(px + 92, py);
    ctx.lineTo(px + 92, py + 76);
    ctx.lineTo(px + 46, py + 96);
    ctx.lineTo(px, py + 76);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = contrast;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 4;
    ctx.setLineDash([8, 5]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    // Pocket top accent piping
    ctx.fillStyle = accent;
    ctx.fillRect(px, py, 92, 10);
  } else if (style === 'stripe') {
    // Dual bold racing chest bands + chevron tick marks
    ctx.fillStyle = contrast;
    ctx.fillRect(0, 174, 512, 62);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 246, 512, 24);
    ctx.fillStyle = subAccent;
    ctx.fillRect(0, 158, 512, 10);
    // Glossy center highlight on stripe
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    ctx.fillRect(0, 174, 512, 14);
  } else if (style === 'vneck') {
    // Pro Championship Jersey: mesh side panels, shoulder trim & bold "01" chest print
    ctx.fillStyle = contrast;
    ctx.globalAlpha = 0.16;
    ctx.fillRect(0, 0, 74, 512);
    ctx.fillRect(438, 0, 74, 512);
    ctx.globalAlpha = 1;
    ctx.fillStyle = accent;
    ctx.fillRect(74, 0, 10, 512);
    ctx.fillRect(428, 0, 10, 512);

    // Bold jersey number "01"
    ctx.font = '900 148px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 10;
    ctx.strokeStyle = isLight ? '#ffffff' : '#0f172a';
    ctx.strokeText('01', 256, 268);
    ctx.fillStyle = contrast;
    ctx.fillText('01', 256, 268);

    // Underscore bar
    ctx.fillStyle = accent;
    ctx.fillRect(166, 344, 180, 14);
  } else if (style === 'graphic') {
    // Layered Winged Summit Emblem (Tower of Ascent signature badge!)
    ctx.save();
    ctx.translate(256, 252);

    // Outer hexagonal shield frame
    ctx.beginPath();
    ctx.moveTo(0, -106);
    ctx.lineTo(94, -52);
    ctx.lineTo(94, 52);
    ctx.lineTo(0, 106);
    ctx.lineTo(-94, 52);
    ctx.lineTo(-94, -52);
    ctx.closePath();
    ctx.fillStyle = isLight ? '#0f2954' : '#0a2044';
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = accent;
    ctx.stroke();

    // Stylized wings left/right
    ctx.fillStyle = subAccent;
    for (const s of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(s * 92, -16);
      ctx.lineTo(s * 168, -46);
      ctx.lineTo(s * 144, 4);
      ctx.lineTo(s * 92, 18);
      ctx.closePath();
      ctx.fill();
    }

    // Twin peaks inside shield
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(0, -64);
    ctx.lineTo(58, 44);
    ctx.lineTo(-58, 44);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(36, 44);
    ctx.lineTo(-36, 44);
    ctx.closePath();
    ctx.fill();

    // Star apex
    ctx.fillStyle = '#ffdf57';
    ctx.beginPath();
    ctx.arc(0, -78, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Bottom hem double stitch
  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = 3;
  ctx.setLineDash([8, 6]);
  ctx.beginPath();
  ctx.moveTo(0, 486);
  ctx.lineTo(512, 486);
  ctx.stroke();
  ctx.setLineDash([]);

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  if (SHARED_TEE_TEX_CACHE.size < 64) {
    SHARED_TEE_TEX_CACHE.set(cacheKey, tex);
  }
  return tex;
}

/**
 * Attaches a sculpted, tailored, multi-layered modular 3D clothing system onto Leo/Maya
 * without altering face, hair, gloves, proportions, or animations!
 */
export function attachModularOutfitLayer(anchors: RigClothingAnchors): OutfitVisualController {
  const disposables: Array<{ dispose: () => void }> = [];
  const addedNodes: THREE.Object3D[] = [];
  let teeTex: THREE.CanvasTexture | null = null;

  const weaveTex = getFabricWeaveTexture();

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    if (!g.userData.sharedOutfitGeo) {
      disposables.push(g);
    }
    return g;
  };
  const trackMat = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial(p);
    disposables.push(m);
    return m;
  };

  const wScale = anchors.isGirl ? 0.92 : 1.0;

  // Tailored PBR Materials with subtle woven texture & metallic hardware
  const skinMat = trackMat({ color: '#f3d8c6', roughness: 0.44, metalness: 0.02 });
  const teeSideMat = trackMat({ color: '#f8fafc', map: weaveTex, roughness: 0.64, metalness: 0.03 });
  const teeFrontMat = trackMat({
    color: '#ffffff',
    roughness: 0.56,
    metalness: 0.03,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const jacketMat = trackMat({ color: '#2563eb', map: weaveTex, roughness: 0.52, metalness: 0.08 });
  const jacketDarkMat = trackMat({ color: '#17386e', map: weaveTex, roughness: 0.62, metalness: 0.06 });
  const sleeveMat = trackMat({ color: '#2563eb', map: weaveTex, roughness: 0.52, metalness: 0.08 });
  const cuffMat = trackMat({ color: '#0f2547', roughness: 0.68, metalness: 0.04, side: THREE.DoubleSide });
  const trimStripeMat = trackMat({ color: '#f8fafc', roughness: 0.42, metalness: 0.05 });
  const metalMat = trackMat({ color: '#e2e8f0', roughness: 0.24, metalness: 0.88 });
  const goldMetalMat = trackMat({ color: '#fbbf24', roughness: 0.26, metalness: 0.85 });
  const cordMat = trackMat({ color: '#f8fafc', roughness: 0.55, metalness: 0.04 });
  const bottomMat = trackMat({ color: '#1e293b', map: weaveTex, roughness: 0.7, metalness: 0.04 });
  const bottomAccentMat = trackMat({ color: '#0f172a', roughness: 0.65, metalness: 0.05 });
  const bottomStripeMat = trackMat({ color: '#f8fafc', roughness: 0.45, metalness: 0.05 });
  const sockMat = trackMat({ color: '#f8fafc', roughness: 0.72, metalness: 0.02 });
  const shoeMat = trackMat({ color: '#0ea5e9', roughness: 0.38, metalness: 0.12 });
  const shoeDarkMat = trackMat({ color: '#0c2340', roughness: 0.5, metalness: 0.1 });
  const soleMat = trackMat({ color: '#f8fafc', roughness: 0.34, metalness: 0.04 });
  const treadMat = trackMat({ color: '#1e293b', roughness: 0.78, metalness: 0.04 });
  const laceMat = trackMat({ color: '#ffffff', roughness: 0.55, metalness: 0.02 });
  const shoeAccentMat = trackMat({ color: '#ffda57', roughness: 0.32, metalness: 0.16 });

  const addTo = (parent: THREE.Object3D, obj: THREE.Object3D): void => {
    parent.add(obj);
    addedNodes.push(obj);
  };

  // =========================================================================
  // 1. SCULPTED TORSO: Tailored T-Shirt + Collar + Layered Jackets
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'CustomTorsoLayer';
  addTo(anchors.torso, torsoGroup);

  // Subtle neck skin cylinder bridging head & collar cleanly
  const neckMesh = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.115, 0.125, 0.14, 14)),
    skinMat
  );
  neckMesh.position.set(0, 0.66, 0);
  torsoGroup.add(neckMesh);

  // Sculpted rounded T-shirt torso core (broad enough to meet shoulder joints seamlessly!)
  const teeBodyMesh = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.59 * wScale, 0.64, 0.31, 0.055, 3)),
    teeSideMat
  );
  teeBodyMesh.position.set(0, 0.33, 0);
  teeBodyMesh.castShadow = true;
  teeBodyMesh.receiveShadow = true;
  torsoGroup.add(teeBodyMesh);

  // Crisp front graphic print panel sitting flush on the chest (+Z)
  const teeFrontPlane = new THREE.Mesh(
    trackGeo(new THREE.PlaneGeometry(0.49 * wScale, 0.55)),
    teeFrontMat
  );
  teeFrontPlane.position.set(0, 0.335, 0.157);
  torsoGroup.add(teeFrontPlane);

  // Sculpted ribbed crew collar ring around neck
  const teeCollarRing = new THREE.Mesh(
    trackGeo(new THREE.TorusGeometry(0.145, 0.024, 8, 18)),
    teeSideMat
  );
  teeCollarRing.rotation.x = Math.PI / 2;
  teeCollarRing.scale.set(1.05, 0.9, 1);
  teeCollarRing.position.set(0, 0.64, 0.01);
  torsoGroup.add(teeCollarRing);

  // -------------------------------------------------------------------------
  // JACKET GROUP (Bomber / Hoodie / Varsity / Puffer Vest)
  // -------------------------------------------------------------------------
  const jacketGroup = new THREE.Group();
  torsoGroup.add(jacketGroup);

  // Sculpted rounded back & open side lapels
  const jBack = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.61 * wScale, 0.62, 0.19, 0.05, 3)),
    jacketMat
  );
  jBack.position.set(0, 0.33, -0.095);
  jBack.castShadow = true;
  jacketGroup.add(jBack);

  const jSideL = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.20 * wScale, 0.62, 0.355, 0.045, 3)),
    jacketMat
  );
  jSideL.position.set(-0.22 * wScale, 0.33, 0.0);
  jSideL.castShadow = true;
  jacketGroup.add(jSideL);

  const jSideR = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.20 * wScale, 0.62, 0.355, 0.045, 3)),
    jacketMat
  );
  jSideR.position.set(0.22 * wScale, 0.33, 0.0);
  jSideR.castShadow = true;
  jacketGroup.add(jSideR);

  // Sculpted stand-up ribbed jacket collar
  const jCollar = new THREE.Mesh(
    trackGeo(new THREE.CylinderGeometry(0.22 * wScale, 0.24 * wScale, 0.11, 18, 1, true, Math.PI * 0.22, Math.PI * 1.56)),
    cuffMat
  );
  jCollar.material = cuffMat;
  jCollar.position.set(0, 0.64, -0.01);
  jacketGroup.add(jCollar);

  // Ribbed waist hem band + accent trim stripe
  const jHem = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.62 * wScale, 0.085, 0.365, 0.025, 2)),
    cuffMat
  );
  jHem.position.set(0, 0.045, 0);
  jacketGroup.add(jHem);

  const jHemStripe = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.628 * wScale, 0.022, 0.372, 0.008, 1)),
    trimStripeMat
  );
  jHemStripe.position.set(0, 0.048, 0);
  jacketGroup.add(jHemStripe);

  // BOMBER / VEST Metallic Zipper Rails + Pull Tab
  const zipperGroup = new THREE.Group();
  const zipRailGeo = trackGeo(new THREE.BoxGeometry(0.02, 0.53, 0.018));
  for (const sx of [-1, 1]) {
    const rail = new THREE.Mesh(zipRailGeo, metalMat);
    rail.position.set(sx * 0.118 * wScale, 0.34, 0.176);
    zipperGroup.add(rail);
  }
  const zipPull = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.028, 0.05, 0.024)), goldMetalMat);
  zipPull.position.set(0.118 * wScale, 0.52, 0.184);
  zipperGroup.add(zipPull);
  jacketGroup.add(zipperGroup);

  // PARKOUR HOODIE: Closed Sculpted Chest, Kangaroo Pocket, Drawstrings + Aglets, Draped 3D Hood!
  const hoodieGroup = new THREE.Group();
  const hoodieFront = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.32 * wScale, 0.56, 0.08, 0.03, 2)),
    jacketMat
  );
  hoodieFront.position.set(0, 0.33, 0.145);
  hoodieGroup.add(hoodieFront);

  // Sculpted Kangaroo front pouch + darker inner opening edges
  const kangarooPocket = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.40 * wScale, 0.185, 0.065, 0.025, 2)),
    jacketDarkMat
  );
  kangarooPocket.position.set(0, 0.18, 0.175);
  hoodieGroup.add(kangarooPocket);

  const pocketTrim = new THREE.Mesh(
    trackGeo(new THREE.BoxGeometry(0.36 * wScale, 0.018, 0.02)),
    trimStripeMat
  );
  pocketTrim.position.set(0, 0.265, 0.205);
  hoodieGroup.add(pocketTrim);

  // Twin 3D drawstring cords with metallic aglets hanging down chest
  const cordGeo = trackGeo(new THREE.CylinderGeometry(0.012, 0.012, 0.22, 8));
  const agletGeo = trackGeo(new THREE.CylinderGeometry(0.015, 0.015, 0.036, 8));
  for (const sx of [-1, 1]) {
    const cord = new THREE.Mesh(cordGeo, cordMat);
    cord.position.set(sx * 0.065 * wScale, 0.50, 0.192);
    cord.rotation.z = sx * 0.05;
    hoodieGroup.add(cord);
    const aglet = new THREE.Mesh(agletGeo, metalMat);
    aglet.position.set(sx * 0.072 * wScale, 0.385, 0.194);
    hoodieGroup.add(aglet);
  }

  // Sculpted multi-layered draped 3D back hood
  const hoodOuter = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.45 * wScale, 0.24, 0.22, 0.075, 3)),
    jacketMat
  );
  hoodOuter.position.set(0, 0.59, -0.22);
  hoodOuter.rotation.x = 0.26;
  hoodOuter.castShadow = true;
  hoodieGroup.add(hoodOuter);

  const hoodInner = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.36 * wScale, 0.17, 0.12, 0.045, 2)),
    jacketDarkMat
  );
  hoodInner.position.set(0, 0.62, -0.17);
  hoodInner.rotation.x = 0.26;
  hoodieGroup.add(hoodInner);
  jacketGroup.add(hoodieGroup);

  // VARSITY JACKET: Snap-Button Placket + Letterman Chest Crest Patch
  const varsityGroup = new THREE.Group();
  const varsityPlacket = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.28 * wScale, 0.55, 0.06, 0.02, 2)),
    jacketMat
  );
  varsityPlacket.position.set(0, 0.33, 0.15);
  varsityGroup.add(varsityPlacket);

  const snapGeo = trackGeo(new THREE.CylinderGeometry(0.018, 0.018, 0.016, 10));
  snapGeo.rotateX(Math.PI / 2);
  for (const sy of [0.16, 0.26, 0.36, 0.46, 0.55]) {
    const snap = new THREE.Mesh(snapGeo, metalMat);
    snap.position.set(0, sy, 0.184);
    varsityGroup.add(snap);
  }
  // Embroidered left-chest varsity badge patch
  const letterPatch = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.11, 0.12, 0.018, 0.015, 2)),
    goldMetalMat
  );
  letterPatch.position.set(0.16 * wScale, 0.45, 0.182);
  varsityGroup.add(letterPatch);
  jacketGroup.add(varsityGroup);

  // PUFFER VEST: Open-front sculpted quilted horizontal baffles (back + left/right chest panels so T-Shirt shows cleanly!)
  const vestRibs = new THREE.Group();
  for (const ry of [0.165, 0.285, 0.405, 0.525]) {
    const backBaffle = new THREE.Mesh(
      trackGeo(createRoundedBoxGeo(0.64 * wScale, 0.10, 0.19, 0.04, 3)),
      jacketMat
    );
    backBaffle.position.set(0, ry, -0.095);
    backBaffle.castShadow = true;
    vestRibs.add(backBaffle);

    for (const sx of [-1, 1]) {
      const frontBaffle = new THREE.Mesh(
        trackGeo(createRoundedBoxGeo(0.21 * wScale, 0.10, 0.37, 0.038, 3)),
        jacketMat
      );
      frontBaffle.position.set(sx * 0.22 * wScale, ry, 0.005);
      frontBaffle.castShadow = true;
      vestRibs.add(frontBaffle);
    }
  }
  jacketGroup.add(vestRibs);

  // =========================================================================
  // 2. ARMS, SLEEVES, FOREARMS & STYLIZED HANDS (Zero baked glove-cuff clash!)
  // =========================================================================
  const shoulderCapGeo = trackGeo(new THREE.SphereGeometry(0.118, 14, 12));
  const sleeveGeoUpper = trackGeo(createRoundedBoxGeo(0.225, 0.31, 0.225, 0.055, 3));
  const sleeveGeoShort = trackGeo(createRoundedBoxGeo(0.228, 0.19, 0.228, 0.052, 3));
  const upperSkinGeo = trackGeo(new THREE.CylinderGeometry(0.082, 0.078, 0.21, 14));
  const elbowJointGeo = trackGeo(new THREE.SphereGeometry(0.078, 12, 10));

  // Forearm pivot sits at y = -0.295 relative to shoulder; extends downward to hand!
  const lowerSleeveGeo = trackGeo(createRoundedBoxGeo(0.21, 0.21, 0.21, 0.05, 3));
  const cuffGeo = trackGeo(createRoundedBoxGeo(0.218, 0.062, 0.218, 0.022, 2));
  const cuffStripeGeo = trackGeo(createRoundedBoxGeo(0.224, 0.018, 0.224, 0.008, 1));
  const lowerArmSkinGeo = trackGeo(new THREE.CylinderGeometry(0.076, 0.068, 0.22, 14));
  const handGeo = trackGeo(createRoundedBoxGeo(0.145, 0.155, 0.145, 0.048, 3));
  const sleevePocketGeo = trackGeo(createRoundedBoxGeo(0.036, 0.11, 0.09, 0.012, 2));

  const longUpperSleeves: THREE.Group[] = [];
  const shortUpperSleeves: THREE.Group[] = [];
  const bareUpperArms: THREE.Mesh[] = [];
  const longForearmSleeves: THREE.Group[] = [];
  const bareForearms: THREE.Group[] = [];
  const bomberSleevePockets: THREE.Mesh[] = [];

  const arms: Array<{ shoulder: THREE.Group; forearm: THREE.Group; side: -1 | 1 }> = [
    { shoulder: anchors.leftShoulder, forearm: anchors.leftForearm, side: -1 },
    { shoulder: anchors.rightShoulder, forearm: anchors.rightForearm, side: 1 },
  ];

  for (const arm of arms) {
    // Upper arm group attached to shoulder pivot
    const sg = new THREE.Group();
    addTo(arm.shoulder, sg);

    const longGrp = new THREE.Group();
    const longCap = new THREE.Mesh(shoulderCapGeo, sleeveMat);
    longCap.position.set(0, -0.01, 0);
    const longSl = new THREE.Mesh(sleeveGeoUpper, sleeveMat);
    longSl.position.set(0, -0.155, 0);
    longSl.castShadow = true;
    longGrp.add(longCap, longSl);
    sg.add(longGrp);
    longUpperSleeves.push(longGrp);

    if (arm.side === -1) {
      const sp = new THREE.Mesh(sleevePocketGeo, jacketDarkMat);
      sp.position.set(-0.114, -0.13, 0);
      sg.add(sp);
      bomberSleevePockets.push(sp);
    }

    const shortGrp = new THREE.Group();
    const shortCap = new THREE.Mesh(shoulderCapGeo, teeSideMat);
    shortCap.position.set(0, -0.01, 0);
    const shortSl = new THREE.Mesh(sleeveGeoShort, teeSideMat);
    shortSl.position.set(0, -0.085, 0);
    shortSl.castShadow = true;
    shortGrp.add(shortCap, shortSl);
    sg.add(shortGrp);
    shortUpperSleeves.push(shortGrp);

    const bareUp = new THREE.Mesh(upperSkinGeo, skinMat);
    bareUp.position.set(0, -0.21, 0);
    bareUp.castShadow = true;
    sg.add(bareUp);
    bareUpperArms.push(bareUp);

    // Lower arm + cuff + stylized hand attached to forearm pivot!
    const fg = new THREE.Group();
    addTo(arm.forearm, fg);

    const longForeGrp = new THREE.Group();
    const lowerSl = new THREE.Mesh(lowerSleeveGeo, sleeveMat);
    lowerSl.position.set(0, -0.075, 0);
    lowerSl.castShadow = true;
    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0, -0.18, 0);
    const cuffLine = new THREE.Mesh(cuffStripeGeo, trimStripeMat);
    cuffLine.position.set(0, -0.18, 0);
    longForeGrp.add(lowerSl, cuff, cuffLine);
    fg.add(longForeGrp);
    longForearmSleeves.push(longForeGrp);

    const bareForeGrp = new THREE.Group();
    const elbowCap = new THREE.Mesh(elbowJointGeo, skinMat);
    elbowCap.position.set(0, 0.0, 0);
    const bareLow = new THREE.Mesh(lowerArmSkinGeo, skinMat);
    bareLow.position.set(0, -0.105, 0);
    bareLow.castShadow = true;
    bareForeGrp.add(elbowCap, bareLow);
    fg.add(bareForeGrp);
    bareForearms.push(bareForeGrp);

    // Clean stylized rounded hand always seamlessly attached at the wrist
    const hand = new THREE.Mesh(handGeo, skinMat);
    hand.position.set(0, -0.245, 0);
    hand.castShadow = true;
    fg.add(hand);
  }

  // =========================================================================
  // 3. HIPS, WAISTBAND (Belt Buckle / Drawstring), SHORTS & PANTS + SCULPTED SHOES
  // =========================================================================
  const waistBand = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.56 * wScale, 0.15, 0.31, 0.04, 3)),
    bottomMat
  );
  waistBand.position.set(0, 0.025, 0);
  addTo(anchors.hips, waistBand);

  // Belt + Metallic Buckle (Jeans / Cargo Pants)
  const beltGroup = new THREE.Group();
  const beltStrap = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.58 * wScale, 0.052, 0.326, 0.012, 2)),
    treadMat
  );
  beltStrap.position.set(0, 0.055, 0);
  const beltBuckle = new THREE.Mesh(
    trackGeo(createRoundedBoxGeo(0.11, 0.068, 0.032, 0.01, 2)),
    metalMat
  );
  beltBuckle.position.set(0, 0.055, 0.162);
  beltGroup.add(beltStrap, beltBuckle);
  addTo(anchors.hips, beltGroup);

  // Waist Drawstring Tie (Joggers / Track / Shorts)
  const waistCordGroup = new THREE.Group();
  for (const sx of [-1, 1]) {
    const wc = new THREE.Mesh(trackGeo(new THREE.CylinderGeometry(0.01, 0.01, 0.12, 8)), cordMat);
    wc.position.set(sx * 0.04, 0.005, 0.162);
    wc.rotation.z = sx * 0.18;
    waistCordGroup.add(wc);
  }
  addTo(anchors.hips, waistCordGroup);

  // Sculpted leg geometries
  const thighGeo = trackGeo(createRoundedBoxGeo(0.24, 0.36, 0.25, 0.055, 3));
  const cargoPocketGeo = trackGeo(createRoundedBoxGeo(0.055, 0.15, 0.155, 0.016, 2));
  const cargoFlapGeo = trackGeo(createRoundedBoxGeo(0.062, 0.045, 0.16, 0.012, 2));
  const thighStripeGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.33, 0.024));
  const lowerPantsGeo = trackGeo(createRoundedBoxGeo(0.225, 0.275, 0.235, 0.05, 3));
  const lowerSkinGeo = trackGeo(new THREE.CylinderGeometry(0.084, 0.076, 0.235, 12));
  const sockGeo = trackGeo(new THREE.CylinderGeometry(0.094, 0.092, 0.115, 14));
  const sockStripeGeo = trackGeo(new THREE.CylinderGeometry(0.098, 0.098, 0.016, 14));
  const joggerCuffGeo = trackGeo(createRoundedBoxGeo(0.235, 0.065, 0.245, 0.022, 2));
  const denimCuffGeo = trackGeo(createRoundedBoxGeo(0.242, 0.055, 0.252, 0.018, 2));
  const shinStripeGeo = trackGeo(new THREE.BoxGeometry(0.022, 0.25, 0.024));

  // SCULPTED 3D SHOE GEOMETRIES (Toe-Box, Layered Midsole + Tread, Laces, Tongue, Heel Tab, High-Top Strap, Boot Guard, Runner Swoosh)
  const shoeMidsoleGeo = trackGeo(createRoundedBoxGeo(0.26, 0.052, 0.37, 0.02, 2));
  const shoeTreadGeo = trackGeo(createRoundedBoxGeo(0.266, 0.024, 0.376, 0.01, 1));
  const shoeUpperGeo = trackGeo(createRoundedBoxGeo(0.242, 0.125, 0.32, 0.048, 3));
  const shoeToeCapGeo = trackGeo(new THREE.SphereGeometry(0.118, 14, 10));
  const shoeTongueGeo = trackGeo(createRoundedBoxGeo(0.135, 0.11, 0.042, 0.016, 2));
  const shoeLaceGeo = trackGeo(new THREE.CylinderGeometry(0.011, 0.011, 0.135, 8));
  shoeLaceGeo.rotateZ(Math.PI / 2);
  const shoeHeelTabGeo = trackGeo(createRoundedBoxGeo(0.065, 0.075, 0.03, 0.01, 1));
  const shoeCollarGeo = trackGeo(createRoundedBoxGeo(0.236, 0.095, 0.245, 0.04, 3));
  const highTopStrapGeo = trackGeo(createRoundedBoxGeo(0.254, 0.036, 0.258, 0.012, 2));
  const runnerSwooshGeo = trackGeo(createRoundedBoxGeo(0.255, 0.036, 0.18, 0.014, 2));
  const bootBumperGeo = trackGeo(createRoundedBoxGeo(0.254, 0.055, 0.12, 0.022, 2));

  const cargoPockets: THREE.Group[] = [];
  const sideStripes: THREE.Group[] = [];
  const lowerPantsMeshes: THREE.Mesh[] = [];
  const lowerSkinMeshes: THREE.Mesh[] = [];
  const sockGroups: THREE.Group[] = [];
  const joggerCuffs: THREE.Mesh[] = [];
  const denimCuffs: THREE.Mesh[] = [];
  const shoeCollars: THREE.Mesh[] = [];
  const highTopStraps: THREE.Mesh[] = [];
  const runnerAccents: THREE.Mesh[] = [];
  const bootBumpers: THREE.Mesh[] = [];

  const legs: Array<{ hip: THREE.Group; shin: THREE.Group; side: -1 | 1 }> = [
    { hip: anchors.leftHip, shin: anchors.leftShin, side: -1 },
    { hip: anchors.rightHip, shin: anchors.rightShin, side: 1 },
  ];

  for (const leg of legs) {
    const hipG = new THREE.Group();
    addTo(leg.hip, hipG);

    const thigh = new THREE.Mesh(thighGeo, bottomMat);
    thigh.position.set(0, -0.175, 0);
    thigh.castShadow = true;
    hipG.add(thigh);

    // 3D Cargo Pocket + Folded Flap + Metallic Button
    const pocketG = new THREE.Group();
    const pocketBox = new THREE.Mesh(cargoPocketGeo, bottomAccentMat);
    pocketBox.position.set(leg.side * 0.128, -0.195, 0.01);
    const pocketFlap = new THREE.Mesh(cargoFlapGeo, bottomMat);
    pocketFlap.position.set(leg.side * 0.132, -0.125, 0.01);
    const pocketBtn = new THREE.Mesh(snapGeo, metalMat);
    pocketBtn.rotation.y = Math.PI / 2;
    pocketBtn.position.set(leg.side * 0.164, -0.125, 0.01);
    pocketG.add(pocketBox, pocketFlap, pocketBtn);
    hipG.add(pocketG);
    cargoPockets.push(pocketG);

    // Dual racing side stripes on thigh
    const tStripeG = new THREE.Group();
    for (const sz of [-0.024, 0.024]) {
      const s = new THREE.Mesh(thighStripeGeo, bottomStripeMat);
      s.position.set(leg.side * 0.118, -0.175, sz);
      tStripeG.add(s);
    }
    hipG.add(tStripeG);
    sideStripes.push(tStripeG);

    // Shin + Sculpted Shoe
    const shinG = new THREE.Group();
    addTo(leg.shin, shinG);

    const lowerP = new THREE.Mesh(lowerPantsGeo, bottomMat);
    lowerP.position.set(0, -0.125, 0);
    lowerP.castShadow = true;
    shinG.add(lowerP);
    lowerPantsMeshes.push(lowerP);

    const sStripeG = new THREE.Group();
    for (const sz of [-0.024, 0.024]) {
      const s = new THREE.Mesh(shinStripeGeo, bottomStripeMat);
      s.position.set(leg.side * 0.112, -0.125, sz);
      sStripeG.add(s);
    }
    shinG.add(sStripeG);
    sideStripes.push(sStripeG);

    const jCuff = new THREE.Mesh(joggerCuffGeo, cuffMat);
    jCuff.position.set(0, -0.23, 0);
    shinG.add(jCuff);
    joggerCuffs.push(jCuff);

    const dCuff = new THREE.Mesh(denimCuffGeo, bottomAccentMat);
    dCuff.position.set(0, -0.23, 0);
    shinG.add(dCuff);
    denimCuffs.push(dCuff);

    const lowerSkin = new THREE.Mesh(lowerSkinGeo, skinMat);
    lowerSkin.position.set(0, -0.105, 0);
    lowerSkin.castShadow = true;
    shinG.add(lowerSkin);
    lowerSkinMeshes.push(lowerSkin);

    // Ribbed Crew Sock with twin athletic stripes
    const sockG = new THREE.Group();
    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.position.set(0, -0.20, 0);
    const sockLine1 = new THREE.Mesh(sockStripeGeo, shoeMat);
    sockLine1.position.set(0, -0.16, 0);
    const sockLine2 = new THREE.Mesh(sockStripeGeo, shoeAccentMat);
    sockLine2.position.set(0, -0.182, 0);
    sockG.add(sock, sockLine1, sockLine2);
    shinG.add(sockG);
    sockGroups.push(sockG);

    // Sculpted 3D Shoe Assembly (seated solidly flush at ground Y = 0.0!)
    const shoeGrp = new THREE.Group();
    shoeGrp.position.set(0, -0.305, 0.042);

    const shoeTread = new THREE.Mesh(shoeTreadGeo, treadMat);
    shoeTread.position.set(0, -0.078, 0);
    shoeGrp.add(shoeTread);

    const shoeMidsole = new THREE.Mesh(shoeMidsoleGeo, soleMat);
    shoeMidsole.position.set(0, -0.048, 0);
    shoeGrp.add(shoeMidsole);

    const shoeUpper = new THREE.Mesh(shoeUpperGeo, shoeMat);
    shoeUpper.position.set(0, 0.015, -0.015);
    shoeUpper.castShadow = true;
    shoeGrp.add(shoeUpper);

    // Sculpted curved sneaker toe-box
    const toeCap = new THREE.Mesh(shoeToeCapGeo, shoeMat);
    toeCap.scale.set(1.0, 0.54, 0.85);
    toeCap.position.set(0, 0.0, 0.115);
    shoeGrp.add(toeCap);

    // Angled shoe tongue + 4 3D lace bars
    const tongue = new THREE.Mesh(shoeTongueGeo, shoeDarkMat);
    tongue.position.set(0, 0.088, 0.038);
    tongue.rotation.x = -0.32;
    shoeGrp.add(tongue);

    for (let li = 0; li < 4; li++) {
      const lace = new THREE.Mesh(shoeLaceGeo, laceMat);
      lace.position.set(0, 0.068 - li * 0.016, 0.045 + li * 0.028);
      shoeGrp.add(lace);
    }

    // Rear heel pull tab
    const heelTab = new THREE.Mesh(shoeHeelTabGeo, shoeAccentMat);
    heelTab.position.set(0, 0.082, -0.165);
    heelTab.rotation.x = -0.25;
    shoeGrp.add(heelTab);

    // High-top / Boot tall padded ankle collar
    const collar = new THREE.Mesh(shoeCollarGeo, shoeMat);
    collar.position.set(0, 0.108, -0.042);
    shoeGrp.add(collar);
    shoeCollars.push(collar);

    // High-Top Velcro Ankle Strap
    const htStrap = new THREE.Mesh(highTopStrapGeo, shoeAccentMat);
    htStrap.position.set(0, 0.116, -0.042);
    shoeGrp.add(htStrap);
    highTopStraps.push(htStrap);

    // Aero Runner side speed swoosh
    const swoosh = new THREE.Mesh(runnerSwooshGeo, shoeAccentMat);
    swoosh.position.set(0, 0.014, 0.015);
    swoosh.rotation.x = -0.12;
    shoeGrp.add(swoosh);
    runnerAccents.push(swoosh);

    // Climb Boot rugged dark toe bumper
    const bootBumper = new THREE.Mesh(bootBumperGeo, treadMat);
    bootBumper.position.set(0, -0.004, 0.135);
    shoeGrp.add(bootBumper);
    bootBumpers.push(bootBumper);

    shinG.add(shoeGrp);
  }

  const apply = (outfit: CharacterOutfit): void => {
    // Hide baked static meshes so custom sculpted 3D outfit shines cleanly with zero clipping
    for (const m of anchors.baseStaticMeshes) {
      m.visible = false;
    }

    // 1. T-Shirt + Cached High-Res 512x512 Front Texture
    teeSideMat.color.set(outfit.tshirtColor);
    if (teeTex && !SHARED_TEE_TEX_CACHE.has(`${outfit.tshirtStyle}:${outfit.tshirtColor.toLowerCase()}`)) {
      // Only dispose non-cached textures
      let isCached = false;
      for (const v of SHARED_TEE_TEX_CACHE.values()) {
        if (v === teeTex) {
          isCached = true;
          break;
        }
      }
      if (!isCached) teeTex.dispose();
    }
    teeTex = makeTeeFrontTexture(outfit.tshirtStyle, outfit.tshirtColor);
    teeFrontMat.map = teeTex;
    teeFrontMat.needsUpdate = true;

    // 2. Jacket Style & Color Harmony
    const hasJacket = outfit.jacketStyle !== 'none';
    const isHoodie = outfit.jacketStyle === 'hoodie';
    const isVarsity = outfit.jacketStyle === 'varsity';
    const isVest = outfit.jacketStyle === 'vest';
    const isBomber = outfit.jacketStyle === 'bomber';
    const jacketLight = isLightHex(outfit.jacketColor);

    jacketGroup.visible = hasJacket;
    jacketMat.color.set(outfit.jacketColor);
    jacketDarkMat.color.set(shadeHex(outfit.jacketColor, jacketLight ? 0.82 : 0.72));
    cuffMat.color.set(jacketLight ? '#1e293b' : '#0f172a');
    trimStripeMat.color.set(jacketLight ? '#0ea5e9' : '#f8fafc');
    cordMat.color.set(jacketLight ? '#1e293b' : '#f8fafc');

    // Open torso vs closed hoodie/varsity + puffer vest baffles
    jSideL.visible = !isVest;
    jSideR.visible = !isVest;
    jBack.visible = !isVest;
    jHem.visible = hasJacket;
    jHemStripe.visible = isBomber || isVarsity;
    zipperGroup.visible = isBomber || isVest;
    hoodieGroup.visible = isHoodie;
    varsityGroup.visible = isVarsity;
    vestRibs.visible = isVest;

    // Show T-shirt graphic cleanly when no jacket, bomber, or vest!
    teeFrontPlane.visible = !isHoodie && !isVarsity;

    // Sleeves: full articulated long sleeves + cuffs for Bomber/Hoodie/Varsity;
    // crisp short T-shirt sleeves + bare elbows/forearms for No Jacket & Puffer Vest!
    const useLongSleeves = hasJacket && !isVest;
    sleeveMat.color.set(isVarsity ? (jacketLight ? '#1e293b' : '#f8fafc') : outfit.jacketColor);
    for (const s of longUpperSleeves) s.visible = useLongSleeves;
    for (const f of longForearmSleeves) f.visible = useLongSleeves;
    for (const p of bomberSleevePockets) p.visible = isBomber;
    for (const s of shortUpperSleeves) s.visible = !useLongSleeves;
    for (const b of bareUpperArms) b.visible = !useLongSleeves;
    for (const bf of bareForearms) bf.visible = !useLongSleeves;

    // 3. Shorts vs Pants
    const isShorts = outfit.bottomType === 'shorts';
    const bottomColor = isShorts ? outfit.shortsColor : outfit.pantsColor;
    const bLight = isLightHex(bottomColor);
    bottomMat.color.set(bottomColor);
    bottomAccentMat.color.set(shadeHex(bottomColor, bLight ? 0.82 : 1.25));
    bottomStripeMat.color.set(bLight ? '#10305d' : '#f8fafc');

    const showCargo = isShorts ? outfit.shortsStyle === 'cargo' : outfit.pantsStyle === 'cargo';
    const showStripe = isShorts ? outfit.shortsStyle === 'sport' : outfit.pantsStyle === 'track';
    const showJoggers = !isShorts && outfit.pantsStyle === 'joggers';
    const showJeans = !isShorts && outfit.pantsStyle === 'jeans';

    beltGroup.visible = !isShorts && (showJeans || outfit.pantsStyle === 'cargo');
    waistCordGroup.visible = !beltGroup.visible;

    for (const p of cargoPockets) p.visible = showCargo;
    for (let i = 0; i < sideStripes.length; i++) {
      // Even indices = thigh stripes, Odd indices = shin stripes
      sideStripes[i].visible = showStripe && (i % 2 === 0 || !isShorts);
    }
    for (const lp of lowerPantsMeshes) lp.visible = !isShorts;
    for (const jc of joggerCuffs) jc.visible = showJoggers;
    for (const dc of denimCuffs) dc.visible = showJeans;
    for (const ls of lowerSkinMeshes) ls.visible = isShorts;
    for (const sk of sockGroups) sk.visible = isShorts;

    // 4. Sculpted 3D Shoes
    const shoeLight = isLightHex(outfit.shoeColor);
    shoeMat.color.set(outfit.shoeColor);
    shoeDarkMat.color.set(shadeHex(outfit.shoeColor, shoeLight ? 0.78 : 0.68));
    soleMat.color.set(outfit.shoeStyle === 'boots' ? '#1e293b' : '#f8fafc');
    laceMat.color.set(outfit.shoeStyle === 'boots' ? '#f59e0b' : shoeLight ? '#1e293b' : '#ffffff');
    shoeAccentMat.color.set(
      outfit.shoeStyle === 'runners'
        ? '#ffda57'
        : shoeLight
          ? '#0ea5e9'
          : '#f8fafc'
    );

    const tallCollar = outfit.shoeStyle === 'hightops' || outfit.shoeStyle === 'boots';
    for (const sc of shoeCollars) sc.visible = tallCollar;
    for (const st of highTopStraps) st.visible = outfit.shoeStyle === 'hightops';
    for (const ra of runnerAccents) ra.visible = outfit.shoeStyle === 'runners';
    for (const bb of bootBumpers) bb.visible = outfit.shoeStyle === 'boots';
  };

  const dispose = (): void => {
    if (teeTex) {
      let isCached = false;
      for (const v of SHARED_TEE_TEX_CACHE.values()) {
        if (v === teeTex) {
          isCached = true;
          break;
        }
      }
      if (!isCached) teeTex.dispose();
      teeTex = null;
    }
    for (const node of addedNodes) {
      node.parent?.remove(node);
    }
    for (const d of disposables) {
      d.dispose();
    }
    for (const m of anchors.baseStaticMeshes) {
      m.visible = true;
    }
  };

  return { apply, dispose };
}
