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
  /** Exterior 3D Volcano Sky Parkour scenery, lava sea, sky dome & prize temple (visible at X > 30). */
  arenaGroup: THREE.Group;
  update: (t: number) => void;
  dispose: () => void;
}

function makeCanvasTexture(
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

/** Soft radial glow sprite texture for rising volcanic embers (zero square confetti!). */
function makeGlowSpriteTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(64, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 1, w / 2, h / 2, w / 2);
    g.addColorStop(0, 'rgba(255,250,210,1)');
    g.addColorStop(0.28, 'rgba(251,146,60,0.92)');
    g.addColorStop(0.62, 'rgba(220,38,38,0.4)');
    g.addColorStop(1, 'rgba(69,10,10,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/**
 * Rich, natural volcanic magma texture: dark cooled basalt crust plates (~65%)
 * split by organic glowing amber-orange lava veins (~35%) — zero polka-dots!
 */
function makeOrganicLavaTexture(): THREE.CanvasTexture {
  const tex = makeCanvasTexture(512, 512, (ctx, w, h) => {
    // Deep glowing magma base
    const base = ctx.createLinearGradient(0, 0, w, h);
    base.addColorStop(0, '#9a3412');
    base.addColorStop(0.5, '#ea580c');
    base.addColorStop(1, '#7c2d12');
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, w, h);

    // Bright molten vein glow pockets
    for (let i = 0; i < 26; i++) {
      const x = (i * 97 + 31) % w;
      const y = (i * 151 + 47) % h;
      const r = 34 + (i % 4) * 18;
      const g = ctx.createRadialGradient(x, y, 2, x, y, r);
      g.addColorStop(0, 'rgba(254,240,138,0.85)');
      g.addColorStop(0.35, 'rgba(249,115,22,0.75)');
      g.addColorStop(1, 'rgba(154,52,18,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cooled dark basalt crust polygons floating on top of the magma (creates natural lava cracks!)
    for (let i = 0; i < 38; i++) {
      const cx = (i * 131 + 19) % w;
      const cy = (i * 179 + 63) % h;
      const rx = 28 + (i % 5) * 12;
      const ry = 22 + ((i * 3) % 5) * 11;
      const sides = 5 + (i % 3);

      // Wrap crust plates across edges for seamless tiling
      for (const ox of [-w, 0, w]) {
        for (const oy of [-h, 0, h]) {
          if (Math.abs(cx + ox - w / 2) > w * 0.72 || Math.abs(cy + oy - h / 2) > h * 0.72) continue;
          ctx.beginPath();
          for (let s = 0; s < sides; s++) {
            const a = (s / sides) * Math.PI * 2 + (i % 7) * 0.4;
            const jitter = 0.78 + ((s * 17 + i * 11) % 10) * 0.04;
            const px = cx + ox + Math.cos(a) * rx * jitter;
            const py = cy + oy + Math.sin(a) * ry * jitter;
            if (s === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          }
          ctx.closePath();
          ctx.fillStyle = i % 2 === 0 ? 'rgba(30,20,18,0.92)' : 'rgba(42,24,20,0.88)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(251,146,60,0.68)';
          ctx.lineWidth = 3;
          ctx.stroke();
        }
      }
    }
  });
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 5);
  return tex;
}

/** Moody sunset-volcanic sky backdrop hemisphere surrounding the arena. */
function makeVolcanoSkyTexture(): THREE.CanvasTexture {
  return makeCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0.0, '#1e1018'); // Deep smoky twilight zenith
    g.addColorStop(0.32, '#45121d'); // Volcanic crimson upper sky
    g.addColorStop(0.55, '#7c2d12'); // Glowing ash clouds
    g.addColorStop(0.74, '#ea580c'); // Horizon magma glow
    g.addColorStop(1.0, '#431407'); // Deep molten basin reflection
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}

/** Sculpted irregular 3D volcano peak with sunken lava caldera & glowing magma waterfall! */
function buildSculptedVolcano(
  radius: number,
  height: number,
  seed: number,
  rockMat: THREE.Material,
  magmaMat: THREE.Material,
  lavaStreamMat: THREE.Material
): THREE.Group {
  const g = new THREE.Group();
  const radialSegs = 12;
  const heightSegs = 5;
  const geo = new THREE.CylinderGeometry(radius * 0.28, radius, height, radialSegs, heightSegs, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.05) continue;
    const ny = (y + height / 2) / height; // 0 at base, 1 at crater rim
    const angle = Math.atan2(z, x);
    // Natural rocky ridge displacement
    const ridge =
      1 +
      Math.sin(angle * 3 + seed * 1.7) * 0.14 +
      Math.cos(angle * 5 - seed * 2.3 + ny * 3.0) * 0.09 +
      (1 - ny) * 0.12;
    pos.setX(i, x * ridge);
    pos.setZ(i, z * ridge);
    if (ny > 0.92) {
      // Jagged crater rim
      pos.setY(i, y + Math.sin(angle * 4 + seed) * 0.65);
    }
  }
  geo.computeVertexNormals();

  const body = new THREE.Mesh(geo, rockMat);
  body.position.y = height / 2;
  g.add(body);

  // Glowing sunken caldera lava pool at top
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(radius * 0.27, radius * 0.22, 0.35, 10), magmaMat);
  pool.position.y = height - 0.15;
  g.add(pool);

  // Cascading glowing magma lava stream down the flank facing the course
  const streamCount = seed % 2 === 0 ? 2 : 1;
  for (let s = 0; s < streamCount; s++) {
    const sa = s * 2.1 + (seed % 3) * 0.5;
    const stream = new THREE.Mesh(new THREE.BoxGeometry(0.55 + (seed % 3) * 0.18, height * 0.92, 0.35), lavaStreamMat);
    const dist = radius * 0.58;
    stream.position.set(Math.sin(sa) * dist, height * 0.44, Math.cos(sa) * dist);
    stream.rotation.y = sa;
    stream.rotation.x = -Math.atan2(radius * 0.72, height);
    g.add(stream);
  }

  return g;
}

/** Sculpted ancient obsidian & forged-gold brazier with multi-layered flame tongues & soft glow halo. */
function buildRoyalBrazier(
  obsidianMat: THREE.Material,
  goldMat: THREE.Material,
  magmaMat: THREE.Material,
  flameOuterMat: THREE.Material,
  flameCoreMat: THREE.Material,
  glowMat: THREE.SpriteMaterial,
  flamesOut: Array<{ mesh: THREE.Object3D; phase: number; baseY: number; baseScale: number }>
): THREE.Group {
  const g = new THREE.Group();
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.72, 0.34, 8), obsidianMat);
  foot.position.y = 0.17;
  g.add(foot);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.46, 0.9, 8), obsidianMat);
  col.position.y = 0.78;
  g.add(col);
  const trim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.06, 8, 16), goldMat);
  trim.rotation.x = Math.PI / 2;
  trim.position.y = 1.18;
  g.add(trim);
  const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.36, 0.44, 8), goldMat);
  bowl.position.y = 1.38;
  g.add(bowl);
  const coals = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.54, 0.12, 8), magmaMat);
  coals.position.y = 1.56;
  g.add(coals);

  const phase = Math.random() * Math.PI * 2;
  // 3 sculpted flame tongues swirling upward instead of 1 plain cone!
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2;
    const tongue = new THREE.Mesh(
      new THREE.ConeGeometry(i === 0 ? 0.36 : 0.24, i === 0 ? 1.35 : 0.95, 6),
      i === 0 ? flameCoreMat : flameOuterMat
    );
    tongue.position.set(Math.cos(a) * (i === 0 ? 0 : 0.22), 1.98, Math.sin(a) * (i === 0 ? 0 : 0.22));
    tongue.rotation.z = Math.sin(a) * 0.18;
    g.add(tongue);
    flamesOut.push({ mesh: tongue, phase: phase + i * 1.4, baseY: 1.98, baseScale: 1 });
  }

  // Soft additive warm glow sprite
  const halo = new THREE.Sprite(glowMat);
  halo.scale.set(2.8, 2.8, 1);
  halo.position.y = 2.05;
  g.add(halo);
  return g;
}

/** Sculpted obsidian & forged-gold rune gate arch framing narrow catwalks (replaces washed-out peach hoops!). */
function buildRuneGateArch(
  obsidianMat: THREE.Material,
  goldMat: THREE.Material,
  magmaMat: THREE.Material,
  width: number,
  height: number
): THREE.Group {
  const g = new THREE.Group();
  for (const sx of [-width / 2, width / 2]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.48, height, 0.56), obsidianMat);
    pillar.position.set(sx, height / 2, 0);
    g.add(pillar);
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.1, height - 0.5, 0.6), magmaMat);
    vein.position.set(sx, height / 2, 0);
    g.add(vein);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.28, 0.72), goldMat);
    cap.position.set(sx, height + 0.08, 0);
    g.add(cap);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(width + 1.1, 0.48, 0.66), obsidianMat);
  cross.position.set(0, height + 0.34, 0);
  g.add(cross);
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), goldMat);
  crest.position.set(0, height + 0.85, 0);
  g.add(crest);
  const emberGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), magmaMat);
  emberGem.position.set(0, height + 0.85, 0.22);
  g.add(emberGem);
  return g;
}

/**
 * Builds the 10x Upgraded AAA 3D "FREE FIRE SLAP" Volcanic Sky Sanctuary:
 * - Monumental Lobby Portal Archway (`gateGroup`) facing spawn directly.
 * - Dramatic Volcanic Sky Dome backdrop (`arenaGroup`).
 * - Dual-scrolling organic cooled-basalt & glowing-magma lava sea.
 * - 8 custom vertex-displaced cratered volcano mountains with magma waterfalls.
 * - Real soft-glow rising ember spark particles (`THREE.Points` + additive radial sprite).
 * - Sculpted obsidian rune gate arches & multi-tongue flame braziers.
 * - Grand Prize Temple cradling the spinning 3D Fire Slap Glove + Return Portal.
 * Zero dynamic PointLights — locks rock-solid 60 FPS!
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
      color: '#1f1817',
      roughness: 0.72,
      metalness: 0.3,
    })
  );
  const basaltRockMat = track(
    new THREE.MeshStandardMaterial({
      color: '#2d201d',
      roughness: 0.9,
      metalness: 0.1,
    })
  );
  const goldMat = track(
    new THREE.MeshStandardMaterial({
      color: '#f59e0b',
      roughness: 0.28,
      metalness: 0.86,
    })
  );
  const magmaMat = track(
    new THREE.MeshStandardMaterial({
      color: '#fed7aa',
      emissive: '#f97316',
      emissiveIntensity: 1.65,
      roughness: 0.3,
      metalness: 0.08,
    })
  );
  const lavaStreamMat = track(
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.85,
    })
  );
  const flameOuterMat = track(
    new THREE.MeshBasicMaterial({
      color: '#f97316',
      transparent: true,
      opacity: 0.82,
    })
  );
  const flameCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fef08a',
      transparent: true,
      opacity: 0.95,
    })
  );
  const portalCoreMat = track(
    new THREE.MeshBasicMaterial({
      color: '#ea580c',
      transparent: true,
      opacity: 0.44,
      side: THREE.DoubleSide,
    })
  );
  const glassMat = track(
    new THREE.MeshPhysicalMaterial({
      color: '#fdba74',
      transparent: true,
      opacity: 0.18,
      roughness: 0.1,
      metalness: 0.06,
      side: THREE.DoubleSide,
    })
  );
  const returnPortalMat = track(
    new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
    })
  );

  const glowTex = track(makeGlowSpriteTexture());
  const glowSpriteMat = track(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: '#fb923c',
      transparent: true,
      opacity: 0.52,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const animatedFlames: Array<{ mesh: THREE.Object3D; phase: number; baseY: number; baseScale: number }> = [];
  const spinningRings: Array<{ mesh: THREE.Object3D; ax: number; ay: number; az: number }> = [];

  // =========================================================================
  // 1. MONUMENTAL LOBBY "FREE FIRE SLAP" VOLCANIC PORTAL GATE
  // =========================================================================
  gateGroup.position.set(FIRE_LOBBY_GATE_POS[0], FIRE_LOBBY_GATE_POS[1], FIRE_LOBBY_GATE_POS[2]);
  gateGroup.rotation.y = Math.atan2(0 - FIRE_LOBBY_GATE_POS[0], 2.5 - FIRE_LOBBY_GATE_POS[2]);

  const dais = new THREE.Mesh(new THREE.CylinderGeometry(2.55, 2.95, 0.24, 10), obsidianMat);
  dais.position.y = 0.12;
  gateGroup.add(dais);

  // Clean soft glowing floor aura (replaces harsh torus dais ring!)
  const daisGlow = new THREE.Sprite(glowSpriteMat);
  daisGlow.scale.set(5.4, 5.4, 1);
  daisGlow.position.set(0, 1.3, 0.15);
  gateGroup.add(daisGlow);

  for (const sx of [-1.85, 1.85]) {
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.92, 4.9, 1.05), obsidianMat);
    pillar.position.set(sx, 2.45, 0);
    pillar.rotation.z = sx < 0 ? -0.06 : 0.06;
    gateGroup.add(pillar);

    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.16, 4.2, 1.09), magmaMat);
    vein.position.set(sx, 2.4, 0);
    vein.rotation.z = sx < 0 ? -0.06 : 0.06;
    gateGroup.add(vein);

    const collar = new THREE.Mesh(new THREE.BoxGeometry(1.14, 0.34, 1.24), goldMat);
    collar.position.set(sx, 0.38, 0);
    gateGroup.add(collar);
    const cap = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.36, 1.28), goldMat);
    cap.position.set(sx, 4.82, 0);
    gateGroup.add(cap);

    const brazier = buildRoyalBrazier(
      obsidianMat,
      goldMat,
      magmaMat,
      flameOuterMat,
      flameCoreMat,
      glowSpriteMat,
      animatedFlames
    );
    brazier.scale.setScalar(0.7);
    brazier.position.set(sx * 1.48, 0, 0.92);
    gateGroup.add(brazier);
  }

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(4.95, 1.05, 1.18), obsidianMat);
  lintel.position.set(0, 5.25, 0);
  gateGroup.add(lintel);

  const gateDisc = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 4.45), portalCoreMat);
  gateDisc.position.set(0, 2.45, 0);
  gateGroup.add(gateDisc);

  // Clean upward volumetric energy sheen inside portal doorway (zero floating circle!)
  const portalBeamMat = track(
    new THREE.MeshBasicMaterial({
      color: '#fb923c',
      transparent: true,
      opacity: 0.24,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
  );
  const portalBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.45, 4.2, 14, 1, true), portalBeamMat);
  portalBeam.position.set(0, 2.15, 0);
  gateGroup.add(portalBeam);

  const gateSignTex = track(
    makeCanvasTexture(768, 224, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#2a0808');
      bg.addColorStop(1, '#5c1808');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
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

  const gateGlove = toolModel('slap_fire');
  gateGlove.scale.setScalar(2.05);
  gateGlove.position.set(0, 7.2, 0);
  gateGroup.add(gateGlove);

  // Clean volumetric fire aura behind floating glove (replaces spinning torus hoop!)
  const gateAura = new THREE.Sprite(glowSpriteMat);
  gateAura.scale.set(3.8, 3.8, 1);
  gateAura.position.set(0, 7.2, 0);
  gateGroup.add(gateAura);

  // =========================================================================
  // 2. DRAMATIC VOLCANIC SKY BACKDROP DOME & ORGANIC LAVA SEA
  // =========================================================================
  const skyTex = track(makeVolcanoSkyTexture());
  const skyDomeMat = track(
    new THREE.MeshBasicMaterial({
      map: skyTex,
      side: THREE.BackSide,
      fog: false,
    })
  );
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(68, 24, 16), skyDomeMat);
  skyDome.position.set(FIRE_ARENA_X, 6, -4);
  arenaGroup.add(skyDome);

  // Organic cooled-basalt crust lava sea
  const lavaTex = track(makeOrganicLavaTexture());
  const lavaSeaMat = track(new THREE.MeshBasicMaterial({ map: lavaTex }));
  const lavaSea = new THREE.Mesh(new THREE.PlaneGeometry(92, 118), lavaSeaMat);
  lavaSea.rotation.x = -Math.PI / 2;
  lavaSea.position.set(FIRE_ARENA_X, -4.6, -4);
  arenaGroup.add(lavaSea);

  // 8 Sculpted Cratered Volcano Mountains with glowing magma waterfalls!
  const spireSpecs: Array<[number, number, number, number]> = [
    [FIRE_ARENA_X - 18.5, 22, 19, 6.4],
    [FIRE_ARENA_X + 19.0, 20, 22, 7.2],
    [FIRE_ARENA_X - 20.5, 2, 24, 7.8],
    [FIRE_ARENA_X + 19.2, -3, 21, 6.8],
    [FIRE_ARENA_X - 19.0, -18, 27, 8.2],
    [FIRE_ARENA_X + 19.8, -21, 24, 7.4],
    [FIRE_ARENA_X - 15.5, -42, 31, 9.2],
    [FIRE_ARENA_X + 15.5, -42, 29, 8.8],
  ];
  for (let i = 0; i < spireSpecs.length; i++) {
    const [sx, sz, h, r] = spireSpecs[i];
    const volcano = buildSculptedVolcano(r, h, i + 1, basaltRockMat, magmaMat, lavaStreamMat);
    volcano.position.set(sx, -4.6, sz);
    arenaGroup.add(volcano);
  }

  // Start Sanctuary Royal Braziers flanking [62, 0, 24]
  for (const sx of [-2.55, 2.55]) {
    const br = buildRoyalBrazier(
      obsidianMat,
      goldMat,
      magmaMat,
      flameOuterMat,
      flameCoreMat,
      glowSpriteMat,
      animatedFlames
    );
    br.scale.setScalar(0.86);
    br.position.set(FIRE_ARENA_X + sx, 0, 21.5);
    arenaGroup.add(br);
  }

  // Sculpted Obsidian & Gold Rune Gate Arches framing the narrow bridges (zero cheap hoops!)
  const arch1 = buildRuneGateArch(obsidianMat, goldMat, magmaMat, 3.8, 3.6);
  arch1.position.set(FIRE_ARENA_X, 0.7, 9.6);
  arenaGroup.add(arch1);

  const arch2 = buildRuneGateArch(obsidianMat, goldMat, magmaMat, 3.8, 3.6);
  arch2.position.set(FIRE_ARENA_X, 3.7, -22.2);
  arenaGroup.add(arch2);

  // =========================================================================
  // 3. GRAND FLOATING VOLCANO PRIZE TEMPLE ([62, 4.4, -30.2])
  // =========================================================================
  const islandY = FIRE_PRIZE_POS[1];
  for (const [ox, oz] of [
    [-4.1, -26.3],
    [4.1, -26.3],
    [-4.1, -34.0],
    [4.1, -34.0],
  ] as Array<[number, number]>) {
    const br = buildRoyalBrazier(
      obsidianMat,
      goldMat,
      magmaMat,
      flameOuterMat,
      flameCoreMat,
      glowSpriteMat,
      animatedFlames
    );
    br.scale.setScalar(0.82);
    br.position.set(FIRE_ARENA_X + ox, islandY, oz);
    arenaGroup.add(br);
  }

  const prizeGroup = new THREE.Group();
  prizeGroup.position.set(FIRE_PRIZE_POS[0], FIRE_PRIZE_POS[1], FIRE_PRIZE_POS[2]);
  arenaGroup.add(prizeGroup);

  const pedBase = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.95, 0.48, 8), obsidianMat);
  pedBase.position.y = 0.24;
  prizeGroup.add(pedBase);
  const pedTrim = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.1, 8, 24), goldMat);
  pedTrim.rotation.x = Math.PI / 2;
  pedTrim.position.y = 0.48;
  prizeGroup.add(pedTrim);

  // 4 forged-gold claw pillars framing the hovering Fire Slap Glove
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    const claw = new THREE.Mesh(new THREE.BoxGeometry(0.18, 2.3, 0.18), goldMat);
    claw.position.set(Math.cos(a) * 1.24, 1.55, Math.sin(a) * 1.24);
    claw.rotation.z = Math.cos(a) * 0.14;
    claw.rotation.x = -Math.sin(a) * 0.14;
    prizeGroup.add(claw);
  }

  const glassCase = new THREE.Mesh(new THREE.CylinderGeometry(1.16, 1.16, 2.55, 16, 1, true), glassMat);
  glassCase.position.y = 1.72;
  prizeGroup.add(glassCase);

  const prizeGlove = toolModel('slap_fire');
  prizeGlove.scale.setScalar(2.65);
  prizeGlove.position.set(0, 1.88, 0);
  prizeGroup.add(prizeGlove);

  // Clean volumetric fire aura + rising energy light beam + swirling ember sparks (zero crossing hoops!)
  const prizeAura = new THREE.Sprite(glowSpriteMat);
  prizeAura.scale.set(4.6, 4.6, 1);
  prizeAura.position.y = 1.9;
  prizeGroup.add(prizeAura);

  const prizeBeam = new THREE.Mesh(new THREE.CylinderGeometry(1.12, 0.72, 3.4, 14, 1, true), portalBeamMat);
  prizeBeam.position.y = 1.7;
  prizeGroup.add(prizeBeam);

  const swirlCount = 26;
  const swirlPos = new Float32Array(swirlCount * 3);
  const swirlGeo = track(new THREE.BufferGeometry());
  swirlGeo.setAttribute('position', new THREE.BufferAttribute(swirlPos, 3));
  const swirlMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: '#fde047',
      size: 0.55,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const swirlPoints = new THREE.Points(swirlGeo, swirlMat);
  prizeGroup.add(swirlPoints);

  const prizeSignTex = track(
    makeCanvasTexture(768, 152, (ctx, w, h) => {
      ctx.fillStyle = 'rgba(42,8,8,0.92)';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.font = '900 54px system-ui, Arial Black, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fef08a';
      ctx.fillText('FREE FIRE SLAP', w / 2, h / 2, 700);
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
    makeCanvasTexture(512, 112, (ctx, w, h) => {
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

  // Soft-Glow Rising Volcanic Embers (THREE.Points + radial additive glow sprite — zero yellow squares!)
  const emberCount = 140;
  const emberPositions = new Float32Array(emberCount * 3);
  const emberSeeds = Array.from({ length: emberCount }, (_, i) => ({
    x: FIRE_ARENA_X + ((i * 37.3) % 42) - 21,
    z: -38 + ((i * 53.7) % 68),
    speed: 1.3 + (i % 7) * 0.34,
    phase: i * 1.17,
    drift: 0.45 + (i % 4) * 0.25,
  }));
  const emberGeo = track(new THREE.BufferGeometry());
  emberGeo.setAttribute('position', new THREE.BufferAttribute(emberPositions, 3));
  const emberMat = track(
    new THREE.PointsMaterial({
      map: glowTex,
      color: '#fbbf24',
      size: 0.85,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.88,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const emberPoints = new THREE.Points(emberGeo, emberMat);
  arenaGroup.add(emberPoints);

  const update = (t: number): void => {
    // Only animate the Lobby Fire Portal when inside the Lobby (zero off-screen CPU cost!)
    if (gateGroup.visible) {
      gateGlove.rotation.y = t * 1.75;
      gateGlove.position.y = 7.2 + Math.sin(t * 2.9) * 0.14;
    }

    // Only animate Volcano Arena prize, rings, flames & embers when actually inside the Fire Volcano!
    if (arenaGroup.visible) {
      prizeGlove.rotation.y = t * 1.5;
      prizeGlove.position.y = 1.88 + Math.sin(t * 2.6) * 0.16;

      for (const r of spinningRings) {
        r.mesh.rotation.x = t * r.ax;
        r.mesh.rotation.y = t * r.ay;
        r.mesh.rotation.z = t * r.az;
      }

      for (const f of animatedFlames) {
        const flicker = 0.88 + Math.sin(t * 9.5 + f.phase) * 0.14 + Math.cos(t * 14.3 + f.phase) * 0.08;
        f.mesh.scale.set(
          flicker * f.baseScale,
          (0.9 + (flicker - 0.88) * 1.5) * f.baseScale,
          flicker * f.baseScale
        );
        f.mesh.position.y = f.baseY + (flicker - 0.92) * 0.16;
      }

      lavaTex.offset.y = (t * 0.032) % 1;
      lavaTex.offset.x = Math.sin(t * 0.16) * 0.04;

      // Calm organic drifting ember wisps rising cleanly around the Prize Fire Slap Glove (no helical spiral!)
      const sAttr = swirlGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < swirlCount; i++) {
        const speed = 0.28 + (i % 5) * 0.08;
        const cycle = (t * speed + i * 0.37) % 1;
        const baseAngle = i * 2.399; // Golden-angle spacing so wisps look completely natural
        const rad = 0.72 + (i % 4) * 0.24;
        const swayX = Math.sin(t * 1.15 + i * 1.7) * 0.14;
        const swayZ = Math.cos(t * 0.95 + i * 1.3) * 0.14;
        sAttr.setXYZ(i, Math.cos(baseAngle) * rad + swayX, 0.55 + cycle * 2.65, Math.sin(baseAngle) * rad + swayZ);
      }
      sAttr.needsUpdate = true;

      const attr = emberGeo.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < emberCount; i++) {
        const s = emberSeeds[i];
        const cycle = (t * s.speed + s.phase) % 14;
        attr.setXYZ(
          i,
          s.x + Math.sin(t * 1.4 + s.phase) * s.drift,
          -4.0 + cycle,
          s.z + Math.cos(t * 1.1 + s.phase) * s.drift
        );
      }
      attr.needsUpdate = true;
    }
  };

  const dispose = (): void => {
    for (const d of disposables) d.dispose();
  };

  return { gateGroup, arenaGroup, update, dispose };
}
