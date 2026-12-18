import * as THREE from 'three';
import type { CharacterOutfit, TShirtStyle } from './outfit';

export interface RigClothingAnchors {
  isGirl: boolean;
  hips: THREE.Group;
  torso: THREE.Group;
  leftShoulder: THREE.Group;
  rightShoulder: THREE.Group;
  leftHip: THREE.Group;
  rightHip: THREE.Group;
  leftShin: THREE.Group;
  rightShin: THREE.Group;
  /** Original static clothing meshes hidden when custom outfit is active (Face/Hair/Gloves stay visible!) */
  baseStaticMeshes: THREE.Object3D[];
}

export interface OutfitVisualController {
  apply: (outfit: CharacterOutfit) => void;
  dispose: () => void;
}

function makeTeeFrontTexture(style: TShirtStyle, baseHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Base fabric fill
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 256);

  // Subtle fabric shading top-to-bottom
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(255,255,255,0.12)');
  grad.addColorStop(0.55, 'rgba(255,255,255,0)');
  grad.addColorStop(1, 'rgba(0,0,0,0.18)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const isLight = isLightHex(baseHex);
  const contrast = isLight ? '#1e293b' : '#f8fafc';
  const accent = baseHex.toLowerCase() === '#dc2626' ? '#fbbf24' : '#ef4444';

  // Crew / V-neck collar line at top
  ctx.fillStyle = '#f4f0eb';
  ctx.beginPath();
  if (style === 'vneck') {
    ctx.moveTo(86, 0);
    ctx.lineTo(128, 44);
    ctx.lineTo(170, 0);
  } else {
    ctx.arc(128, 0, 42, 0, Math.PI);
  }
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = contrast;
  ctx.lineWidth = 5;
  ctx.stroke();

  if (style === 'stripe') {
    ctx.fillStyle = contrast;
    ctx.fillRect(0, 88, 256, 36);
    ctx.fillStyle = accent;
    ctx.fillRect(0, 128, 256, 12);
  } else if (style === 'vneck') {
    // Pro jersey vertical center panels + chest number stripe
    ctx.fillStyle = contrast;
    ctx.globalAlpha = 0.18;
    ctx.fillRect(0, 0, 38, 256);
    ctx.fillRect(218, 0, 38, 256);
    ctx.globalAlpha = 1;
    ctx.fillStyle = contrast;
    ctx.fillRect(62, 108, 132, 10);
    ctx.fillStyle = accent;
    ctx.fillRect(88, 126, 80, 7);
  } else if (style === 'graphic') {
    // Crisp geometric mountain / summit chevron emblem
    ctx.fillStyle = contrast;
    ctx.beginPath();
    ctx.moveTo(128, 72);
    ctx.lineTo(176, 152);
    ctx.lineTo(80, 152);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(128, 96);
    ctx.lineTo(154, 144);
    ctx.lineTo(102, 144);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function isLightHex(hex: string): boolean {
  const n = parseInt(hex.replace('#', ''), 16);
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return r * 0.299 + g * 0.587 + b * 0.114 > 175;
}

/**
 * Attaches a real, sculpted, joint-articulated modular 3D clothing layer onto an existing
 * Leo/Maya `CharacterRig` without altering face, hair, gloves, proportions, or animations!
 */
export function attachModularOutfitLayer(anchors: RigClothingAnchors): OutfitVisualController {
  const disposables: Array<{ dispose: () => void }> = [];
  const addedNodes: THREE.Object3D[] = [];
  let teeTex: THREE.CanvasTexture | null = null;

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposables.push(g);
    return g;
  };
  const trackMat = (p: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial => {
    const m = new THREE.MeshStandardMaterial(p);
    disposables.push(m);
    return m;
  };

  const wScale = anchors.isGirl ? 0.91 : 1.0;

  // Shared materials dynamically recolored on every selection
  const skinMat = trackMat({ color: '#f4dfd0', roughness: 0.42, metalness: 0.02 });
  const teeSideMat = trackMat({ color: '#f8fafc', roughness: 0.62, metalness: 0.04 });
  const teeFrontMat = trackMat({ color: '#ffffff', roughness: 0.58, metalness: 0.04 });
  const jacketMat = trackMat({ color: '#dc2626', roughness: 0.56, metalness: 0.08 });
  const sleeveMat = trackMat({ color: '#dc2626', roughness: 0.56, metalness: 0.08 });
  const cuffMat = trackMat({ color: '#1e293b', roughness: 0.65, metalness: 0.06 });
  const bottomMat = trackMat({ color: '#1e293b', roughness: 0.72, metalness: 0.04 });
  const bottomStripeMat = trackMat({ color: '#f8fafc', roughness: 0.5, metalness: 0.05 });
  const sockMat = trackMat({ color: '#f1f5f9', roughness: 0.7, metalness: 0.02 });
  const shoeMat = trackMat({ color: '#dc2626', roughness: 0.42, metalness: 0.1 });
  const soleMat = trackMat({ color: '#f8fafc', roughness: 0.36, metalness: 0.06 });
  const shoeAccentMat = trackMat({ color: '#f8fafc', roughness: 0.35, metalness: 0.1 });

  const addTo = (parent: THREE.Object3D, obj: THREE.Object3D): void => {
    parent.add(obj);
    addedNodes.push(obj);
  };

  // =========================================================================
  // 1. TORSO: T-Shirt + Open/Pullover Jacket Panels + Sculpted Hoodie Hood
  // =========================================================================
  const torsoGroup = new THREE.Group();
  torsoGroup.name = 'CustomTorsoLayer';
  addTo(anchors.torso, torsoGroup);

  // Inner fitted T-shirt torso (material array puts graphic canvas strictly on +Z front!)
  const teeGeo = trackGeo(new THREE.BoxGeometry(0.56 * wScale, 0.63, 0.30));
  const teeMesh = new THREE.Mesh(teeGeo, [
    teeSideMat,
    teeSideMat,
    teeSideMat,
    teeSideMat,
    teeFrontMat, // +Z front
    teeSideMat,
  ]);
  teeMesh.position.set(0, 0.33, 0);
  teeMesh.castShadow = true;
  teeMesh.receiveShadow = true;
  torsoGroup.add(teeMesh);

  // Jacket group (open front panels + back panel + collar + hood + vest ribs)
  const jacketGroup = new THREE.Group();
  torsoGroup.add(jacketGroup);

  const jBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.60 * wScale, 0.61, 0.17)), jacketMat);
  jBack.position.set(0, 0.33, -0.09);
  jBack.castShadow = true;
  jacketGroup.add(jBack);

  const jSideL = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18 * wScale, 0.61, 0.34)), jacketMat);
  jSideL.position.set(-0.22 * wScale, 0.33, 0);
  jSideL.castShadow = true;
  jacketGroup.add(jSideL);

  const jSideR = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.18 * wScale, 0.61, 0.34)), jacketMat);
  jSideR.position.set(0.22 * wScale, 0.33, 0);
  jSideR.castShadow = true;
  jacketGroup.add(jSideR);

  // Raised jacket collar framing the neck cleanly
  const jCollar = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.46 * wScale, 0.10, 0.33)), jacketMat);
  jCollar.position.set(0, 0.64, -0.02);
  jacketGroup.add(jCollar);

  // Bottom hem band
  const jHem = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.61 * wScale, 0.08, 0.345)), cuffMat);
  jHem.position.set(0, 0.04, 0);
  jacketGroup.add(jHem);

  // Hoodie front closed panel + kangaroo pocket + 3D back hood
  const hoodieFront = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.28 * wScale, 0.54, 0.05)), jacketMat);
  hoodieFront.position.set(0, 0.31, 0.155);
  jacketGroup.add(hoodieFront);

  const hoodiePocket = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.38 * wScale, 0.18, 0.06)), cuffMat);
  hoodiePocket.position.set(0, 0.16, 0.168);
  jacketGroup.add(hoodiePocket);

  const hoodBack = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.44 * wScale, 0.22, 0.18)), jacketMat);
  hoodBack.position.set(0, 0.60, -0.20);
  hoodBack.rotation.x = 0.22;
  hoodBack.castShadow = true;
  jacketGroup.add(hoodBack);

  // Puffer vest horizontal stitched baffles
  const vestRibs = new THREE.Group();
  for (const ry of [0.22, 0.36, 0.50]) {
    const rib = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.62 * wScale, 0.03, 0.355)), cuffMat);
    rib.position.set(0, ry, 0);
    vestRibs.add(rib);
  }
  jacketGroup.add(vestRibs);

  // =========================================================================
  // 2. ARMS / SLEEVES (T-Shirt Short Sleeves + Skin vs Full Jacket Sleeves)
  // =========================================================================
  const sleeveGeoLong = trackGeo(new THREE.BoxGeometry(0.22, 0.33, 0.22));
  const sleeveGeoShort = trackGeo(new THREE.BoxGeometry(0.225, 0.17, 0.225));
  const armSkinGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.22, 0.18));
  const cuffGeo = trackGeo(new THREE.BoxGeometry(0.23, 0.06, 0.23));

  const longSleeves: THREE.Mesh[] = [];
  const shortSleeves: THREE.Mesh[] = [];
  const bareArms: THREE.Mesh[] = [];
  const sleeveCuffs: THREE.Mesh[] = [];

  for (const shoulder of [anchors.leftShoulder, anchors.rightShoulder]) {
    const g = new THREE.Group();
    addTo(shoulder, g);

    const longSl = new THREE.Mesh(sleeveGeoLong, sleeveMat);
    longSl.position.set(0, -0.15, 0);
    longSl.castShadow = true;
    g.add(longSl);
    longSleeves.push(longSl);

    const cuff = new THREE.Mesh(cuffGeo, cuffMat);
    cuff.position.set(0, -0.29, 0);
    g.add(cuff);
    sleeveCuffs.push(cuff);

    const shortSl = new THREE.Mesh(sleeveGeoShort, teeSideMat);
    shortSl.position.set(0, -0.075, 0);
    shortSl.castShadow = true;
    g.add(shortSl);
    shortSleeves.push(shortSl);

    const bare = new THREE.Mesh(armSkinGeo, skinMat);
    bare.position.set(0, -0.21, 0);
    bare.castShadow = true;
    g.add(bare);
    bareArms.push(bare);
  }

  // =========================================================================
  // 3. HIPS, SHORTS & PANTS + LOWER LEGS & SHOES
  // =========================================================================
  // Waistband connecting both hips seamlessly
  const waistBand = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.55 * wScale, 0.14, 0.29)), bottomMat);
  waistBand.position.set(0, 0.02, 0);
  addTo(anchors.hips, waistBand);

  const thighGeo = trackGeo(new THREE.BoxGeometry(0.23, 0.35, 0.24));
  const pocketGeo = trackGeo(new THREE.BoxGeometry(0.05, 0.14, 0.14));
  const thighStripeGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.33, 0.05));
  const lowerPantsGeo = trackGeo(new THREE.BoxGeometry(0.22, 0.26, 0.23));
  const lowerSkinGeo = trackGeo(new THREE.BoxGeometry(0.175, 0.22, 0.18));
  const sockGeo = trackGeo(new THREE.BoxGeometry(0.19, 0.10, 0.195));
  const joggerCuffGeo = trackGeo(new THREE.BoxGeometry(0.23, 0.06, 0.235));
  const shinStripeGeo = trackGeo(new THREE.BoxGeometry(0.03, 0.24, 0.05));

  // Shoes
  const shoeBodyGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.13, 0.33));
  const shoeSoleGeo = trackGeo(new THREE.BoxGeometry(0.255, 0.055, 0.35));
  const shoeCollarGeo = trackGeo(new THREE.BoxGeometry(0.23, 0.09, 0.24));
  const shoeAccentGeo = trackGeo(new THREE.BoxGeometry(0.25, 0.04, 0.16));

  const cargoPockets: THREE.Mesh[] = [];
  const sideStripes: THREE.Mesh[] = [];
  const lowerPantsMeshes: THREE.Mesh[] = [];
  const lowerSkinMeshes: THREE.Mesh[] = [];
  const sockMeshes: THREE.Mesh[] = [];
  const joggerCuffs: THREE.Mesh[] = [];
  const shoeCollars: THREE.Mesh[] = [];
  const shoeAccents: THREE.Mesh[] = [];

  const legs: Array<{ hip: THREE.Group; shin: THREE.Group; side: -1 | 1 }> = [
    { hip: anchors.leftHip, shin: anchors.leftShin, side: -1 },
    { hip: anchors.rightHip, shin: anchors.rightShin, side: 1 },
  ];

  for (const leg of legs) {
    const hipG = new THREE.Group();
    addTo(leg.hip, hipG);

    const thigh = new THREE.Mesh(thighGeo, bottomMat);
    thigh.position.set(0, -0.17, 0);
    thigh.castShadow = true;
    hipG.add(thigh);

    const pocket = new THREE.Mesh(pocketGeo, cuffMat);
    pocket.position.set(leg.side * 0.125, -0.19, 0.01);
    hipG.add(pocket);
    cargoPockets.push(pocket);

    const tStripe = new THREE.Mesh(thighStripeGeo, bottomStripeMat);
    tStripe.position.set(leg.side * 0.118, -0.17, 0);
    hipG.add(tStripe);
    sideStripes.push(tStripe);

    const shinG = new THREE.Group();
    addTo(leg.shin, shinG);

    // Full-length pants calf
    const lPants = new THREE.Mesh(lowerPantsGeo, bottomMat);
    lPants.position.set(0, -0.13, 0);
    lPants.castShadow = true;
    shinG.add(lPants);
    lowerPantsMeshes.push(lPants);

    const sStripe = new THREE.Mesh(shinStripeGeo, bottomStripeMat);
    sStripe.position.set(leg.side * 0.112, -0.13, 0);
    shinG.add(sStripe);
    sideStripes.push(sStripe);

    const jCuff = new THREE.Mesh(joggerCuffGeo, cuffMat);
    jCuff.position.set(0, -0.24, 0);
    shinG.add(jCuff);
    joggerCuffs.push(jCuff);

    // Shorts bare calf + athletic socks
    const lSkin = new THREE.Mesh(lowerSkinGeo, skinMat);
    lSkin.position.set(0, -0.10, 0);
    lSkin.castShadow = true;
    shinG.add(lSkin);
    lowerSkinMeshes.push(lSkin);

    const sock = new THREE.Mesh(sockGeo, sockMat);
    sock.position.set(0, -0.22, 0);
    shinG.add(sock);
    sockMeshes.push(sock);

    // Sculpted 3D Shoes
    const shoeBody = new THREE.Mesh(shoeBodyGeo, shoeMat);
    shoeBody.position.set(0, -0.31, 0.04);
    shoeBody.castShadow = true;
    shinG.add(shoeBody);

    const shoeSole = new THREE.Mesh(shoeSoleGeo, soleMat);
    shoeSole.position.set(0, -0.38, 0.04);
    shinG.add(shoeSole);

    const collar = new THREE.Mesh(shoeCollarGeo, shoeMat);
    collar.position.set(0, -0.23, 0.01);
    shinG.add(collar);
    shoeCollars.push(collar);

    const accent = new THREE.Mesh(shoeAccentGeo, shoeAccentMat);
    accent.position.set(0, -0.31, 0.06);
    shinG.add(accent);
    shoeAccents.push(accent);
  }

  let appliedOnce = false;

  const apply = (outfit: CharacterOutfit): void => {
    if (!appliedOnce) {
      appliedOnce = true;
      for (const m of anchors.baseStaticMeshes) {
        m.visible = false;
      }
    }

    // 1. T-Shirt texture & color
    teeSideMat.color.set(outfit.tshirtColor);
    const nextTex = makeTeeFrontTexture(outfit.tshirtStyle, outfit.tshirtColor);
    if (teeTex) teeTex.dispose();
    teeTex = nextTex;
    teeFrontMat.map = nextTex;
    teeFrontMat.needsUpdate = true;

    // 2. Jacket style & color
    const hasJacket = outfit.jacketStyle !== 'none';
    const isHoodie = outfit.jacketStyle === 'hoodie';
    const isVarsity = outfit.jacketStyle === 'varsity';
    const isVest = outfit.jacketStyle === 'vest';
    const hasLongSleeves = hasJacket && !isVest;

    jacketGroup.visible = hasJacket;
    jacketMat.color.set(outfit.jacketColor);
    sleeveMat.color.set(isVarsity ? '#f1f5f9' : outfit.jacketColor);
    cuffMat.color.set(isLightHex(outfit.jacketColor) ? '#1e293b' : '#0f172a');

    hoodieFront.visible = isHoodie;
    hoodiePocket.visible = isHoodie;
    hoodBack.visible = isHoodie;
    vestRibs.visible = isVest;

    for (let i = 0; i < longSleeves.length; i++) {
      longSleeves[i].visible = hasLongSleeves;
      sleeveCuffs[i].visible = hasLongSleeves;
      shortSleeves[i].visible = !hasLongSleeves;
      bareArms[i].visible = !hasLongSleeves;
    }

    // 3. Shorts vs Pants
    const isShorts = outfit.bottomType === 'shorts';
    const activeBottomColor = isShorts ? outfit.shortsColor : outfit.pantsColor;
    bottomMat.color.set(activeBottomColor);
    bottomStripeMat.color.set(isLightHex(activeBottomColor) ? '#1e293b' : '#f8fafc');

    const showCargo = isShorts ? outfit.shortsStyle === 'cargo' : outfit.pantsStyle === 'cargo';
    const showStripes = isShorts ? outfit.shortsStyle === 'sport' : outfit.pantsStyle === 'track';
    const showCuffs = !isShorts && outfit.pantsStyle === 'joggers';

    for (const p of cargoPockets) p.visible = showCargo;
    for (let i = 0; i < sideStripes.length; i++) {
      // Index 0,2 are thighs; 1,3 are shins
      const isShinStripe = i % 2 === 1;
      sideStripes[i].visible = showStripes && (!isShorts || !isShinStripe);
    }
    for (const m of lowerPantsMeshes) m.visible = !isShorts;
    for (const m of joggerCuffs) m.visible = showCuffs;
    for (const m of lowerSkinMeshes) m.visible = isShorts;
    for (const m of sockMeshes) m.visible = isShorts;

    // 4. Shoes
    shoeMat.color.set(outfit.shoeColor);
    const isBoots = outfit.shoeStyle === 'boots';
    const isHighTops = outfit.shoeStyle === 'hightops';
    const isRunners = outfit.shoeStyle === 'runners';

    soleMat.color.set(isBoots ? '#18181b' : '#f8fafc');
    shoeAccentMat.color.set(isLightHex(outfit.shoeColor) ? '#dc2626' : '#f8fafc');
    for (const c of shoeCollars) c.visible = isHighTops || isBoots;
    for (const a of shoeAccents) a.visible = isRunners || isHighTops;
  };

  const dispose = (): void => {
    if (teeTex) {
      teeTex.dispose();
      teeTex = null;
    }
    for (const n of addedNodes) n.removeFromParent();
    for (const d of disposables) d.dispose();
  };

  return { apply, dispose };
}
