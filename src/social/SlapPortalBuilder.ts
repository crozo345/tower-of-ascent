import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

export interface SlapPortalHandle {
  group: T.Group;
  tick: (t: number) => void;
}

/**
 * Sculpted Commercial 3D "SLAP ZONE" Portal Archway faithfully reconstructed from reference:
 * - Circular purple-and-gold entry platform with concentric glowing lilac-white rings
 * - Twin dark-indigo/violet metallic pillars with golden bases, capitals & recessed purple LED tubes
 * - Chamfered hexagonal metallic header framed in beveled gold with side violet LED wing ears
 * - Sculpted 3D white/ice-blue cartoon slap hand crest flanked by 3 golden sunburst rays per side
 * - Crisp static 3D "SLAP ZONE" / "WALK IN - GLASS ROOM" marquee signage (zero Z-fighting!)
 * - Glossy translucent sky-blue architectural glass entrance curtain with soft animated glow
 */
export function buildSlapZonePortal(
  position: [number, number, number],
  rotationY = Math.PI / 2,
  subtitle = 'WALK IN - GLASS ROOM'
): SlapPortalHandle {
  const group = new T.Group();
  group.name = 'Slap Zone 3D Portal';
  group.position.set(...position);
  group.rotation.y = rotationY; // Local +Z faces outward toward approaching player!

  // Calibrated PBR Materials (metallic dark-indigo, satin gold, vibrant violet LEDs, sky glass)
  const darkMetal = new T.MeshStandardMaterial({
    color: 0x221b42,
    roughness: 0.34,
    metalness: 0.62,
  });
  const purpleMetal = new T.MeshStandardMaterial({
    color: 0x432372,
    roughness: 0.32,
    metalness: 0.48,
  });
  const goldMat = new T.MeshStandardMaterial({
    color: 0xffb82e,
    roughness: 0.24,
    metalness: 0.78,
    emissive: 0x854d0e,
    emissiveIntensity: 0.16,
  });
  const ledPurpleMat = new T.MeshStandardMaterial({
    color: 0xf5d0fe,
    emissive: 0xd946ef,
    emissiveIntensity: 1.55,
    roughness: 0.16,
    metalness: 0.08,
  });
  const ringWhiteMat = new T.MeshStandardMaterial({
    color: 0xfaf5ff,
    emissive: 0xe9d5ff,
    emissiveIntensity: 1.25,
    roughness: 0.18,
  });
  const handMat = new T.MeshStandardMaterial({
    color: 0xe6f4ff,
    emissive: 0xbae6fd,
    emissiveIntensity: 0.22,
    roughness: 0.26,
    metalness: 0.08,
  });
  const glassMat = new T.MeshPhysicalMaterial({
    color: 0x7dd3fc,
    emissive: 0x0284c7,
    emissiveIntensity: 0.22,
    roughness: 0.08,
    metalness: 0.06,
    transmission: 0.18,
    transparent: true,
    opacity: 0.32,
    depthWrite: false,
    side: T.DoubleSide,
  });
  const glassEdgeMat = new T.MeshStandardMaterial({
    color: 0xbae6fd,
    emissive: 0x38bdf8,
    emissiveIntensity: 1.15,
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
  });

  const addMesh = (
    geom: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = group
  ) => {
    const m = new T.Mesh(geom, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  // =========================================================================
  // 1. CIRCULAR PURPLE & GOLD ENTRY PLATFORM (Strictly stepped Y — zero Z-fighting!)
  // =========================================================================
  addMesh(new T.CylinderGeometry(2.58, 2.74, 0.12, 48), darkMetal, 0, 0.06, 0.35);
  addMesh(new T.CylinderGeometry(2.42, 2.48, 0.05, 48), purpleMetal, 0, 0.145, 0.35);

  // Outer golden curved front rim
  const outerGoldRing = addMesh(
    new T.TorusGeometry(2.54, 0.068, 10, 56),
    goldMat,
    0,
    0.135,
    0.35
  );
  outerGoldRing.rotation.x = Math.PI / 2;

  // Inner concentric glowing white/lilac energy rings
  const innerWhiteRing = addMesh(
    new T.TorusGeometry(1.78, 0.055, 10, 48),
    ringWhiteMat,
    0,
    0.18,
    0.35
  );
  innerWhiteRing.rotation.x = Math.PI / 2;

  const subtleMidRing = addMesh(
    new T.TorusGeometry(1.26, 0.025, 8, 40),
    ledPurpleMat,
    0,
    0.18,
    0.35
  );
  subtleMidRing.rotation.x = Math.PI / 2;

  // =========================================================================
  // 2. TWIN SCULPTED METALLIC SIDE PILLARS WITH GOLDEN BASES & PURPLE LED TUBES
  // =========================================================================
  const pillarX = 2.38;
  for (const side of [-1, 1]) {
    const px = side * pillarX;
    // Lower dark metal plinth pad
    addMesh(new RoundedBoxGeometry(1.12, 0.18, 1.06, 2, 0.04), darkMetal, px, 0.09, 0);
    // Beveled golden lower pillar shoe
    addMesh(new RoundedBoxGeometry(0.96, 0.56, 0.88, 2, 0.08), goldMat, px, 0.44, 0);
    // Recessed glowing purple horizontal LED vent in golden base (front + back)
    for (const fz of [-1, 1]) {
      addMesh(new RoundedBoxGeometry(0.46, 0.16, 0.08, 2, 0.03), darkMetal, px, 0.42, fz * 0.44);
      addMesh(new RoundedBoxGeometry(0.36, 0.09, 0.06, 2, 0.02), ledPurpleMat, px, 0.42, fz * 0.47);
    }

    // Tall dark-indigo beveled pillar column
    addMesh(new RoundedBoxGeometry(0.76, 2.75, 0.72, 2, 0.08), darkMetal, px, 2.08, 0);
    // Side metallic reinforcement ribs
    addMesh(new RoundedBoxGeometry(0.14, 2.55, 0.56, 2, 0.03), purpleMetal, px + side * 0.37, 2.08, 0);

    // Recessed vertical purple LED light tubes (front + back faces cleanly stepped proud!)
    for (const fz of [-1, 1]) {
      addMesh(new RoundedBoxGeometry(0.32, 2.32, 0.08, 2, 0.03), purpleMetal, px, 2.08, fz * 0.36);
      addMesh(new T.CapsuleGeometry(0.085, 1.98, 8, 12), ledPurpleMat, px, 2.08, fz * 0.41);
    }

    // Golden upper pillar capital collar
    addMesh(new RoundedBoxGeometry(0.98, 0.32, 0.90, 2, 0.06), goldMat, px, 3.58, 0);
  }

  // =========================================================================
  // 3. GRAND CHAMFERED HEXAGONAL HEADER FRAME + SIDE LED WING EARS
  // =========================================================================
  // Custom hexagonal beveled marquee silhouette matching Image 2!
  const makeHexShape = (w: number, h: number, cut: number) => {
    const s = new T.Shape();
    const hw = w / 2;
    const hh = h / 2;
    s.moveTo(-hw + cut, hh);
    s.lineTo(hw - cut, hh);
    s.lineTo(hw, hh - cut);
    s.lineTo(hw, -hh + cut);
    s.lineTo(hw - cut, -hh);
    s.lineTo(-hw + cut, -hh);
    s.lineTo(-hw, -hh + cut);
    s.lineTo(-hw, hh - cut);
    s.closePath();
    return s;
  };

  const headerY = 4.46;
  // Outer golden beveled armor backing (centered at z = 0, depth = 0.68)
  const goldFrameGeom = new T.ExtrudeGeometry(makeHexShape(5.95, 1.62, 0.42), {
    depth: 0.68,
    bevelEnabled: true,
    bevelThickness: 0.08,
    bevelSize: 0.08,
    bevelSegments: 2,
  });
  goldFrameGeom.translate(0, 0, -0.34);
  addMesh(goldFrameGeom, goldMat, 0, headerY, 0);

  // Inner dark metallic marquee core (depth = 0.86 -> cleanly proud on BOTH +Z & -Z by 0.09u!)
  const darkCoreGeom = new T.ExtrudeGeometry(makeHexShape(5.48, 1.28, 0.34), {
    depth: 0.86,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  darkCoreGeom.translate(0, 0, -0.43);
  addMesh(darkCoreGeom, darkMetal, 0, headerY, 0);

  // Top purple beveled accent crown rail along upper header rim
  addMesh(new RoundedBoxGeometry(4.65, 0.22, 0.78, 2, 0.05), purpleMetal, 0, headerY + 0.82, 0);

  // Left & right angular metallic side wing ears with glowing violet LED bars!
  for (const side of [-1, 1]) {
    const ear = new T.Group();
    ear.position.set(side * 3.16, headerY - 0.02, 0);
    ear.rotation.z = side * -0.18;
    addMesh(new RoundedBoxGeometry(0.58, 1.06, 0.72, 2, 0.07), purpleMetal, 0, 0, 0, ear);
    addMesh(new T.CapsuleGeometry(0.065, 0.56, 6, 10), ledPurpleMat, side * 0.06, 0, 0.36, ear);
    addMesh(new T.CapsuleGeometry(0.065, 0.56, 6, 10), ledPurpleMat, side * 0.06, 0, -0.36, ear);
    group.add(ear);
  }

  // Lower purple-rimmed sub-bar housing ("— WALK IN - GLASS ROOM —")
  addMesh(new RoundedBoxGeometry(4.18, 0.52, 0.78, 2, 0.08), purpleMetal, 0, headerY - 0.74, 0.08);
  addMesh(new RoundedBoxGeometry(4.02, 0.42, 0.84, 2, 0.06), darkMetal, 0, headerY - 0.74, 0.08);

  // Crisp static 3D Marquee Canvas Signage (Front +Z & Back -Z, zero Z-fighting!)
  const makeBannerFace = (
    text: string,
    w: number,
    h: number,
    fontSize: number,
    border: string | null
  ) => {
    const c = document.createElement('canvas');
    c.width = 1024;
    c.height = 256;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);

    if (border) {
      ctx.strokeStyle = border;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.roundRect(14, 14, c.width - 28, c.height - 28, 34);
      ctx.stroke();
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `900 ${fontSize}px "Space Grotesk", Arial, sans-serif`;

    // Bold dark outline + luminous white-to-lilac gradient fill matching Image 2!
    ctx.lineWidth = border ? 10 : 22;
    ctx.strokeStyle = '#1b1038';
    ctx.lineJoin = 'round';
    ctx.strokeText(text, c.width / 2, c.height / 2 + 6, c.width - 70);

    const grad = ctx.createLinearGradient(0, 32, 0, c.height - 32);
    grad.addColorStop(0, '#ffffff');
    grad.addColorStop(0.65, '#f5ecff');
    grad.addColorStop(1, '#d8b4fe');
    ctx.fillStyle = grad;
    ctx.fillText(text, c.width / 2, c.height / 2 + 6, c.width - 70);

    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    return new T.Mesh(
      new T.PlaneGeometry(w, h),
      new T.MeshBasicMaterial({ map, transparent: true, toneMapped: false })
    );
  };

  for (const fz of [-1, 1]) {
    const mainTxt = makeBannerFace('SLAP ZONE', 4.95, 1.15, 165, null);
    mainTxt.position.set(0, headerY + 0.04, fz * 0.50);
    if (fz < 0) mainTxt.rotation.y = Math.PI;
    group.add(mainTxt);

    const subTxt = makeBannerFace(`—  ${subtitle}  —`, 3.85, 0.36, 78, '#c084fc');
    subTxt.position.set(0, headerY - 0.74, fz * 0.52);
    if (fz < 0) subTxt.rotation.y = Math.PI;
    group.add(subTxt);
  }

  // =========================================================================
  // 4. SCULPTED 3D CARTOON SLAP HAND CREST + 6 GOLDEN MOTION RAYS AT APEX
  // =========================================================================
  const crestGroup = new T.Group();
  crestGroup.position.set(0, headerY + 1.18, 0.1);

  // Pointed golden-bordered purple shield crest behind the hand
  const shieldShape = new T.Shape();
  shieldShape.moveTo(0, 0.78);
  shieldShape.lineTo(0.76, 0.28);
  shieldShape.lineTo(0.68, -0.44);
  shieldShape.lineTo(-0.68, -0.44);
  shieldShape.lineTo(-0.76, 0.28);
  shieldShape.closePath();

  const shieldGoldGeom = new T.ExtrudeGeometry(shieldShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.05,
    bevelSize: 0.05,
    bevelSegments: 2,
  });
  shieldGoldGeom.translate(0, 0, -0.12);
  addMesh(shieldGoldGeom, goldMat, 0, 0, -0.12, crestGroup);

  const shieldInnerGeom = new T.ExtrudeGeometry(shieldShape, {
    depth: 0.30,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  shieldInnerGeom.scale(0.84, 0.84, 1);
  shieldInnerGeom.translate(0, 0, -0.15);
  addMesh(shieldInnerGeom, purpleMetal, 0, 0.02, -0.12, crestGroup);

  // Independent sculpted 3D White/Ice-Blue Cartoon Open Hand
  const handGroup = new T.Group();
  handGroup.position.set(0.02, -0.02, 0.22);
  handGroup.rotation.z = -0.14;
  addMesh(new RoundedBoxGeometry(0.56, 0.52, 0.22, 3, 0.09), handMat, 0, -0.05, 0, handGroup);
  // Four fanned fingers
  const fingers = [
    { x: -0.22, y: 0.30, h: 0.42, rot: 0.24 },
    { x: -0.07, y: 0.38, h: 0.50, rot: 0.07 },
    { x: 0.09, y: 0.36, h: 0.48, rot: -0.09 },
    { x: 0.24, y: 0.26, h: 0.38, rot: -0.28 },
  ];
  for (const f of fingers) {
    const fm = addMesh(
      new RoundedBoxGeometry(0.135, f.h, 0.175, 2, 0.062),
      handMat,
      f.x,
      f.y,
      0,
      handGroup
    );
    fm.rotation.z = f.rot;
  }
  // Expressive side thumb
  const thumb = addMesh(
    new RoundedBoxGeometry(0.16, 0.36, 0.17, 2, 0.068),
    handMat,
    0.34,
    -0.06,
    0.02,
    handGroup
  );
  thumb.rotation.z = -0.78;
  crestGroup.add(handGroup);

  // Three sculpted 3D golden motion-burst rays on BOTH left and right of the crest!
  const rayAngles = [0.46, 0.12, -0.24];
  for (const side of [-1, 1]) {
    rayAngles.forEach((ang, idx) => {
      const len = idx === 1 ? 0.52 : 0.40;
      const ray = addMesh(
        new RoundedBoxGeometry(len, 0.125, 0.14, 2, 0.045),
        goldMat,
        side * (1.02 + (idx === 1 ? 0.08 : 0)),
        0.18 + (1 - idx) * 0.24,
        -0.06,
        crestGroup
      );
      ray.rotation.z = side * ang;
    });
  }
  group.add(crestGroup);

  // =========================================================================
  // 5. TRANSPARENT SKY-BLUE ARCHITECTURAL GLASS ENTRANCE + SOFT LED AURA
  // =========================================================================
  const glassPane = addMesh(
    new T.PlaneGeometry(3.98, 3.38),
    glassMat,
    0,
    1.86,
    0
  );
  // Subtle recessed cyan light edges framing the inside of the glass doorway
  for (const side of [-1, 1]) {
    addMesh(new T.BoxGeometry(0.09, 3.28, 0.16), glassEdgeMat, side * 1.94, 1.86, 0);
  }
  addMesh(new T.BoxGeometry(3.96, 0.09, 0.16), glassEdgeMat, 0, 3.48, 0);

  // Soft balanced violet-sky portal accent light emanating inside the glass arch
  const portalLight = new T.PointLight(0xc084fc, 1.35, 11, 1.6);
  portalLight.position.set(0, 2.2, 0.85);
  group.add(portalLight);

  return {
    group,
    tick(t: number) {
      // Subtle living LED & glass shimmer + lively hand micro-wave
      const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
      ledPurpleMat.emissiveIntensity = 1.25 + pulse * 0.55;
      glassMat.opacity = 0.26 + pulse * 0.09;
      glassPane.scale.y = 0.995 + pulse * 0.005;
      handGroup.rotation.z = -0.14 + Math.sin(t * 3.4) * 0.09;
      portalLight.intensity = 1.15 + pulse * 0.35;
    },
  };
}
