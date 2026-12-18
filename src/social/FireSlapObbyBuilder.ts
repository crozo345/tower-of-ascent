import * as THREE from 'three';
import { toolModel } from './models';
import {
  FIRE_ARENA_X,
  FIRE_LOBBY_GATE_POS,
  FIRE_PRIZE_POS,
  FIRE_RETURN_POS,
} from './protocol';

export interface FireSlapObbyHandle {
  /** Monumental Lobby entrance gateway (visible when inside Lobby). */
  gateGroup: THREE.Group;
  /** Exterior 3D Volcano Sky Parkour scenery, lava sea & prize island (visible at X > 30). */
  arenaGroup: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
}

function makeCanvasSign(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function makeLavaTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#450a0a';
  ctx.fillRect(0, 0, 512, 512);

  // Dark basalt crust blobs + blazing molten cracks
  for (let i = 0; i < 48; i++) {
    const x = (i * 113) % 512;
    const y = (i * 197) % 512;
    const r = 24 + (i % 5) * 14;
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, '#fef08a');
    g.addColorStop(0.28, '#f97316');
    g.addColorStop(0.68, '#b91c1c');
    g.addColorStop(1, 'rgba(69,10,10,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Molten lava rivers
  ctx.strokeStyle = '#fb923c';
  ctx.lineWidth = 6;
  ctx.globalAlpha = 0.55;
  for (let i = 0; i < 8; i++) {
    ctx.beginPath();
    const y0 = i * 64 + 16;
    ctx.moveTo(0, y0);
    for (let x = 0; x <= 512; x += 64) {
      ctx.lineTo(x, y0 + Math.sin((x + i * 70) * 0.025) * 18);
    }
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  return tex;
}

/**
 * Builds a sculpted 3D Stone & Magma Brazier with animated layered flame cones.
 */
function buildBrazier(
  obsidianMat: THREE.Material,
  goldMat: THREE.Material,
  flameOuterMat: THREE.Material,
  flameCoreMat: THREE.Material,
  flamesOut: Array<{ mesh: THREE.Mesh; phase: number; baseY: number; baseScale: number }>
): THREE.Group {
  const g = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.58, 0.9, 8), obsidianMat);
  base.position.y = 0.45;
  g.add(base);

  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.34, 0.42, 8), goldMat);
  bowl.position.y = 1.05;
  g.add(bowl);

  const emberDisk = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.08, 8), flameOuterMat);
  emberDisk.position.y = 1.24;
  g.add(emberDisk);

  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.25, 7), flameOuterMat);
  outer.position.y = 1.78;
  g.add(outer);

  const core = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.82, 6), flameCoreMat);
  core.position.y = 1.56;
  g.add(core);

  const phase = Math.random() * Math.PI * 2;
  flamesOut.push({ mesh: outer, phase, baseY: 1.78, baseScale: 1 });
  flamesOut.push({ mesh: core, phase: phase + 1.1, baseY: 1.56, baseScale: 1 });
  return g;
}

/**
 * Builds the commercial-grade 3D "FREE FIRE SLAP" Volcanic Sky Parkour:
 * - Lobby Portal Archway (`gateGroup`) positioned cleanly in Lobby NW facing spawn.
 * - Exterior Floating Volcano Sky Arena (`arenaGroup`) with scrolling molten lava sea,
 *   8 sculpted jagged basalt volcano spires, blazing obsidian braziers, rotating flame rings,
 *   pooled instanced rising embers, Prize Sanctuary with hovering 3D Fire Slap Glove,
 *   and Return-to-Lobby portal arch.
 * Uses zero dynamic PointLights so browser 60 FPS remains locked.
 */
export function buildFireSlapObbyVisuals(): FireSlapObbyHandle {
  const gateGroup = new THREE.Group();
  gateGroup.name = 'Fire Slap Lobby Gate';

  const arenaGroup = new THREE.Group();
  arenaGroup.name = 'Fire Slap Volcano Sky Arena';

  const disposables: Array<{ dispose: () => void }> = [];
  const track = <T extends { dispose: () => void }>(item: T): T => {
    disposables.push(item);
    return item;
  };

  // Shared PBR Materials
  const obsidianMat = track(
    new THREE.MeshStandardMaterial({
      color: '#1c1917',
      roughness: 0.72,
      metalness: 0.25,
    })
  );
  const basaltMat = track(
    new THREE.MeshStandardMaterial({
      color: '#292524',
      roughness: 0.86,
      metalness: 0.14,
    })
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.3,
      metalness: 0.82,
    })
  );
  const magmaMat = track(
    new THREE.MeshStandardMaterial({
      color: '#ffedd5',
      emissive: '#f97316',
      emissiveIntensity: 1.75,
      roughness: 0.28,
      metalness: 0.1,
    })
  );
  const flameOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.86,
    })
  );
  const flameCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.94,
    })
  );
  const portalCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: '#ea580c',
      transparent: true,
      opacity: 0.42,
      side: THREE.DoubleSide,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#fdba74',
      transparent: true,
      opacity: 0.22,
      roughness: 0.12,
      metalness: 0.05,
      side: THREE.DoubleSide,
    })
  );
  const returnPortalMat = track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.48,
      side: THREE.DoubleSide,
    })
  );

  const animatedFlames: Array<{ mesh: THREE.Mesh; phase: number; baseY: number; baseScale: number }> = [];
  const spinningRings: Array<{ mesh: THREE.Object3D; ax: number; ay: number; az: number }> = [];

  // =========================================================================
  // 1. MONUMENTAL LOBBY "FREE FIRE SLAP" VOLCANIC PORTAL GATE
  // =========================================================================
  gateGroup.position.set(FIRE_LOBBY_GATE_POS[0], FIRE_LOBBY_GATE_POS[1], FIRE_LOBBY_GATE_POS[2]);
  // Face directly toward Lobby center spawn (0, 0, 2.5)
  gateGroup.rotation.y = Math.atan2(0 - FIRE_LOBBY_GATE_POS[0], 2.5 - FIRE_LOBBY_GATE_POS[2]);

  // Stepped circular basalt dais
  const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.95, 0.24, 10), obsidianMat);
  dais.position.y = 0.12;
  gateGroup.add(dais);

  const daisRing = new THREE.Mesh(new THREE.TorusGeometry(2.25, 0.1, 10, 28), magmaMat);
  daisRing.rotation.x = Math.PI / 2;
  daisRing.position.y = 0.24;
  gateGroup.add(daisRing);

  // Sculpted tapered basalt archway pillars
  for (const sx of [-1.85, 1.85]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 4.9, 1.05), obsidianMat);
    pillar.position.set(sx, 2.45, 0);
    pillar.rotation.z = sx < 0 ? -0.06 : 0.06;
    gateGroup.add(pillar);

    // Magma vein inlay down the front face of each pillar
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.2, 1.09), magmaMat);
    vein.position.set(sx, 2.4, 0);
    vein.rotation.z = sx < 0 ? -0.06 : 0.06;
    gateGroup.add(vein);

    // Gold base collar & capital
    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.34, 1.24), goldMat);
    collar.position.set(sx, 0.38, 0);
    gateGroup.add(collar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 1.28), goldMat);
    cap.position.set(sx, 4.82, 0);
    gateGroup.add(cap);

    // Flanking stone fire braziers
    const brazier = buildBrazier(obsidianMat, goldMat, flameOuterMat, flameCoreMat, animatedFlames);
    brazier.scale.setScalar(0.76);
    brazier.position.set(sx * 1.48, 0, 0.92);
    gateGroup.add(brazier);
  }

  // Grand arched obsidian lintel & keystone
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.95, 1.05, 1.18), obsidianMat);
  lintel.position.set(0, 5.25, 0);
  gateGroup.add(lintel);
  const keystone = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), goldMat);
  keystone.position.set(0, 5.95, 0);
  gateGroup.add(keystone);

  // Swirling volcanic portal disc
  const gateDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 4.45), portalCoreMat);
  gateDisc.position.set(0, 2.45, 0);
  gateGroup.add(gateDisc);

  const gateVortex = new THREE.Mesh(new THREE.TorusGeometry(1.38, 0.09, 10, 28), magmaMat);
  gateVortex.position.set(0, 2.45, 0.05);
  gateGroup.add(gateVortex);
  spinningRings.push({ mesh: gateVortex, ax: 0, ay: 0, az: 1.4 });

  // High-resolution backlit "FREE FIRE SLAP" banner sign (front & back)
  const gateSignTex = track(
    makeCanvasSign(768, 224, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#450a0a');
      bg.addColorStop(1, '#7c2d12');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 84px system-ui, Arial Black, sans-serif';
      ctx.lineWidth = 12;
      ctx.strokeStyle = '#1c1917';
      ctx.strokeText('FREE FIRE SLAP', w / 2, 92, 700);
      const grad = ctx.createLinearGradient(0, 44, 0, 138);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.55, '#fb923c');
      grad.addColorStop(1, '#ef4444');
      ctx.fillStyle = grad;
      ctx.fillText('FREE FIRE SLAP', w / 2, 92, 700);

      ctx.font = '800 32px system-ui, Arial, sans-serif';
      ctx.fillStyle = '#fed7aa';
      ctx.fillText('VOLCANO 3D PARKOUR · ENTER PORTAL', w / 2, 174, 700);
    })
  );
  const gateSignMat = track(new THREE.MeshBasicMaterial({ map: gateSignTex }));
  const gateSignFront = new THREE.Mesh(new THREE.PlaneGeometry(4.35, 1.24), gateSignMat);
  gateSignFront.position.set(0, 5.25, 0.62);
  gateGroup.add(gateSignFront);
  const gateSignBack = new THREE.Mesh(new THREE.PlaneGeometry(4.35, 1.24), gateSignMat);
  gateSignBack.position.set(0, 5.25, -0.62);
  gateSignBack.rotation.y = Math.PI;
  gateGroup.add(gateSignBack);

  // Floating animated 3D Fire Slap Glove Trophy over the Lobby Portal!
  const gateGlove = toolModel('slap_fire');
  gateGlove.scale.setScalar(2.05);
  gateGlove.position.set(0, 7.15, 0);
  gateGroup.add(gateGlove);

  const gateHalo1 = new THREE.Mesh(new THREE.TorusGeometry(1.18, 0.06, 8, 28), magmaMat);
  gateHalo1.position.set(0, 7.15, 0);
  gateGroup.add(gateHalo1);
  spinningRings.push({ mesh: gateHalo1, ax: 1.4, ay: 1.8, az: 0.4 });

  // =========================================================================
  // 2. EXTERIOR 3D VOLCANO SKY PARKOUR SCENERY (X = +62, Z = +24 -> -30)
  // =========================================================================
  const lavaTex = track(makeLavaTexture());
  const lavaSeaMat = track(
    new THREE.MeshBasicMaterial({
      map: lavaTex,
    })
  );
  const lavaSea = new THREE.Mesh(new THREE.PlaneGeometry(54, 84), lavaSeaMat);
  lavaSea.rotation.x = -Math.PI / 2;
  lavaSea.position.set(FIRE_ARENA_X, -4.6, -4);
  arenaGroup.add(lavaSea);

  // Glowing containment rim around the volcanic basin
  const rimGeo = new THREE.BoxGeometry(54.8, 1.8, 0.9);
  for (const rz of [-46, 38]) {
    const rim = new THREE.Mesh(rimGeo, obsidianMat);
    rim.position.set(FIRE_ARENA_X, -3.9, rz);
    arenaGroup.add(rim);
  }
  const sideRimGeo = new THREE.BoxGeometry(0.9, 1.8, 84.8);
  for (const rx of [FIRE_ARENA_X - 27, FIRE_ARENA_X + 27]) {
    const rim = new THREE.Mesh(sideRimGeo, obsidianMat);
    rim.position.set(rx, -3.9, -4);
    arenaGroup.add(rim);
  }

  // 8 Sculpted Jagged 3D Basalt Volcano Spires rising from the lava sea
  const spireSpecs: Array<[number, number, number, number]> = [
    [FIRE_ARENA_X - 15.5, 22, 16, 4.2],
    [FIRE_ARENA_X + 16.0, 20, 19, 4.6],
    [FIRE_ARENA_X - 17.0, 2, 22, 5.2],
    [FIRE_ARENA_X + 15.8, -3, 17, 4.4],
    [FIRE_ARENA_X - 16.2, -18, 25, 5.6],
    [FIRE_ARENA_X + 16.5, -21, 21, 4.8],
    [FIRE_ARENA_X - 13.0, -39, 28, 6.2],
    [FIRE_ARENA_X + 13.0, -39, 26, 5.9],
  ];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [sx, sz, h, r] = spireSpecs[i];
    const spire = new THREE.Mesh(new THREE.ConeGeometry(r, h, 6), basaltMat);
    spire.position.set(sx, -4.6 + h / 2, sz);
    spire.rotation.y = i * 0.85;
    arenaGroup.add(spire);

    // Molten glowing crater ring around spire top
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.34, 0.14, 8, 16), magmaMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, -4.6 + h * 0.72, sz);
    arenaGroup.add(ring);
  }

  // Start Sanctuary Braziers flanking [62, 0, 24]
  for (const sx of [-2.6, 2.6]) {
    const br = buildBrazier(obsidianMat, goldMat, flameOuterMat, flameCoreMat, animatedFlames);
    br.position.set(FIRE_ARENA_X + sx, 0, 21.5);
    arenaGroup.add(br);
  }

  // Floating decorative spinning Flame Rings framing the narrow catwalks
  for (const [rz, ry] of [
    [9.6, 2.6],
    [-22.2, 5.5],
  ] as Array<[number, number]>) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(2.5, 0.12, 8, 28), magmaMat);
    hoop.position.set(FIRE_ARENA_X, ry, rz);
    arenaGroup.add(hoop);
    spinningRings.push({ mesh: hoop, ax: 0, ay: 0, az: 1.1 });
  }

  // =========================================================================
  // 3. GRAND FLOATING VOLCANO PRIZE ISLAND ([62, 4.4, -30.2])
  // =========================================================================
  const islandY = FIRE_PRIZE_POS[1];
  // Armored corner flame obelisks on the Prize Sanctuary
  for (const [ox, oz] of [
    [-4.1, -26.3],
    [4.1, -26.3],
    [-4.1, -34.0],
    [4.1, -34.0],
  ] as Array<[number, number]>) {
    const br = buildBrazier(obsidianMat, goldMat, flameOuterMat, flameCoreMat, animatedFlames);
    br.position.set(FIRE_ARENA_X + ox, islandY, oz);
    arenaGroup.add(br);
  }

  // Prize Pedestal with hovering giant 3D Fire Slap Glove!
  const prizeGroup = new THREE.Group();
  prizeGroup.position.set(FIRE_PRIZE_POS[0], FIRE_PRIZE_POS[1], FIRE_PRIZE_POS[2]);
  arenaGroup.add(prizeGroup);

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.85, 0.45, 10), obsidianMat);
  pedBase.position.y = 0.22;
  prizeGroup.add(pedBase);
  const pedTrim = new THREE.Mesh(new THREE.TorusGeometry(1.48, 0.09, 8, 24), goldMat);
  pedTrim.rotation.x = Math.PI / 2;
  pedTrim.position.y = 0.45;
  prizeGroup.add(pedTrim);

  const glassCase = new THREE.Mesh(new THREE.CylinderGeometry(1.18, 1.18, 2.55, 16, 1, true), glassMat);
  glassCase.position.y = 1.72;
  prizeGroup.add(glassCase);

  const prizeGlove = toolModel('slap_fire');
  prizeGlove.scale.setScalar(2.65);
  prizeGlove.position.set(0, 1.85, 0);
  prizeGroup.add(prizeGlove);

  const prizeHaloA = new THREE.Mesh(new THREE.TorusGeometry(1.42, 0.06, 8, 28), magmaMat);
  prizeHaloA.position.y = 1.85;
  prizeGroup.add(prizeHaloA);
  spinningRings.push({ mesh: prizeHaloA, ax: 1.5, ay: 1.2, az: 0.3 });

  const prizeHaloB = new THREE.Mesh(new THREE.TorusGeometry(1.68, 0.05, 8, 28), goldMat);
  prizeHaloB.position.y = 1.85;
  prizeGroup.add(prizeHaloB);
  spinningRings.push({ mesh: prizeHaloB, ax: -1.1, ay: 1.7, az: -0.5 });

  // Floating "CLAIM FREE FIRE SLAP" Sign above pedestal
  const prizeSignTex = track(
    makeCanvasSign(768, 152, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(69,10,10,0.92)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 54px system-ui, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('🔥 FREE FIRE SLAP 🔥', w / 2, h / 2, 700);
    })
  );
  const prizeSignMat = track(new THREE.MeshBasicMaterial({ map: prizeSignTex, side: THREE.DoubleSide }));
  const prizeSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.88), prizeSignMat);
  prizeSign.position.set(0, 3.65, 0);
  prizeGroup.add(prizeSign);

  // Grand Return-to-Lobby Portal Arch at FIRE_RETURN_POS ([62, 4.4, -32.2])
  const retGroup = new THREE.Group();
  retGroup.position.set(FIRE_RETURN_POS[0], FIRE_RETURN_POS[1], FIRE_RETURN_POS[2]);
  arenaGroup.add(retGroup);

  const retArch = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.24, 10, 28, Math.PI), goldMat);
  retArch.position.y = 1.5;
  retGroup.add(retArch);
  for (const sx of [-1.75, 1.75]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.46, 1.75, 0.46), obsidianMat);
    leg.position.set(sx, 0.85, 0);
    retGroup.add(leg);
  }
  const retCore = new THREE.Mesh(new THREE.CircleGeometry(1.58, 24), returnPortalMat);
  retCore.position.set(0, 1.65, 0);
  retGroup.add(retCore);

  const retSignTex = track(
    makeCanvasSign(512, 112, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(12,74,110,0.92)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 6;
      ctx.strokeRect(5, 5, w - 10, h - 10);
      ctx.font = '900 40px system-ui, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#e0f2fe';
      ctx.fillText('RETURN TO LOBBY', w / 2, h / 2, 460);
    })
  );
  const retSignMat = track(new THREE.MeshBasicMaterial({ map: retSignTex, side: THREE.DoubleSide }));
  const retSign = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 0.72), retSignMat);
  retSign.position.set(0, 3.65, 0);
  retGroup.add(retSign);

  // Single Pooled InstancedMesh of 42 Rising Glowing Volcanic Embers!
  const emberCount = 42;
  const emberGeo = track(new THREE.OctahedronGeometry(0.18, 0));
  const emberMat = track(new THREE.MeshBasicMaterial({ color: '#fde047' }));
  const emberMesh = new THREE.InstancedMesh(emberGeo, emberMat, emberCount);
  arenaGroup.add(emberMesh);
  const emberDummy = new THREE.Object3D();
  const emberSeeds = Array.from({ length: emberCount }, (_, i) => ({
    x: FIRE_ARENA_X + ((i * 37) % 34) - 17,
    z: -34 + ((i * 53) % 62),
    speed: 1.4 + (i % 7) * 0.35,
    phase: i * 1.17,
    scale: 0.65 + (i % 5) * 0.28,
  }));

  const update = (t: number): void => {
    // Gate floating glove
    gateGlove.rotation.y = t * 1.75;
    gateGlove.position.y = 7.15 + Math.sin(t * 2.9) * 0.14;

    // Prize floating glove
    prizeGlove.rotation.y = t * 1.5;
    prizeGlove.position.y = 1.85 + Math.sin(t * 2.6) * 0.16;

    // Spinning molten halos & portal rings
    for (const r of spinningRings) {
      r.mesh.rotation.x = t * r.ax;
      r.mesh.rotation.y = t * r.ay;
      r.mesh.rotation.z = t * r.az;
    }

    // Animated layered flames on every brazier
    for (const f of animatedFlames) {
      const flicker = 0.88 + Math.sin(t * 9.5 + f.phase) * 0.14 + Math.cos(t * 14.3 + f.phase) * 0.08;
      f.mesh.scale.set(flicker * f.baseScale, (0.9 + (flicker - 0.88) * 1.6) * f.baseScale, flicker * f.baseScale);
      f.mesh.position.y = f.baseY + (flicker - 0.92) * 0.16;
    }

    // Scroll molten lava sea texture smoothly
    if (arenaGroup.visible) {
      lavaTex.offset.y = (t * 0.045) % 1;
      lavaTex.offset.x = Math.sin(t * 0.2) * 0.08;

      for (let i = 0; i < emberCount; i++) {
        const s = emberSeeds[i];
        const cycle = ((t * s.speed + s.phase) % 11.5);
        const y = -3.8 + cycle;
        emberDummy.position.set(
          s.x + Math.sin(t * 1.8 + s.phase) * 0.55,
          y,
          s.z + Math.cos(t * 1.4 + s.phase) * 0.55
        );
        emberDummy.rotation.set(t * 1.5 + s.phase, t * 2.1, 0);
        const fade = cycle > 9.5 ? Math.max(0.05, (11.5 - cycle) / 2.0) : 1;
        emberDummy.scale.setScalar(s.scale * fade);
        emberDummy.updateMatrix();
        emberMesh.setMatrixAt(i, emberDummy.matrix);
      }
      emberMesh.instanceMatrix.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return { gateGroup, arenaGroup, update, dispose };
}
