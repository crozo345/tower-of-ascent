import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { shopItems, prices, stallZ, courtHalf, courtX, type Item } from './protocol';
import { buildSlapZonePortal } from './SlapPortalBuilder';

const brass = 0xffbd3a;
const brassDark = 0xc98314;
const ink = 0x162d57;
const slate = 0x264b80;
const ivory = 0xf6efdc;
const cyan = 0x38d9f0;
const coral = 0xff6e4a;

function part(
  group: T.Group,
  g: T.BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
  opts?: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number }
) {
  const isMetal = color === brass || color === brassDark || color === 0xd4eaf2;
  const m = new T.Mesh(
    g,
    new T.MeshStandardMaterial({
      color,
      roughness: opts?.roughness ?? (isMetal ? 0.28 : 0.42),
      metalness: opts?.metalness ?? (isMetal ? 0.65 : 0.14),
      emissive: opts?.emissive ?? 0x000000,
      emissiveIntensity: opts?.emissiveIntensity ?? 0,
    })
  );
  m.position.set(x, y, z);
  group.add(m);
  return m;
}

function box(
  group: T.Group,
  color: number,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  radius = 0.055,
  opts?: { emissive?: number; emissiveIntensity?: number; roughness?: number; metalness?: number }
) {
  return part(group, new RoundedBoxGeometry(w, h, d, 2, Math.min(radius, Math.min(w, h, d) * 0.4)), color, x, y, z, opts);
}

/**
 * Sculpted 3D Tool Models (Grappling Hook, Slap Tool, Flying Carpet)
 * matching the Windward Isles stylized commercial art direction.
 */
export function toolModel(item: Item) {
  const g = new T.Group();
  g.name = item;

  if (item === 'hook') {
    // 1. Central mechanical launcher barrel & ribbed navy grip
    part(g, new T.CylinderGeometry(0.088, 0.098, 0.42, 16), ink, 0, -0.28, 0);
    // Ergonomic grip ribs
    for (let i = 0; i < 4; i++) {
      part(g, new T.TorusGeometry(0.092, 0.016, 8, 18), slate, 0, -0.40 + i * 0.075, 0).rotation.x = Math.PI / 2;
    }
    // Brass upper collar, guard housing & pommel
    part(g, new T.CylinderGeometry(0.135, 0.12, 0.11, 16), brass, 0, -0.05, 0);
    part(g, new T.CylinderGeometry(0.115, 0.10, 0.08, 16), brass, 0, -0.49, 0);
    part(g, new T.TorusGeometry(0.075, 0.024, 8, 18), brass, 0, -0.57, 0);

    // Glowing cyan energy core window + twin brass side rails
    part(g, new T.CylinderGeometry(0.068, 0.068, 0.14, 14), cyan, 0, 0.06, 0, {
      emissive: cyan,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    for (const s of [-1, 1]) {
      box(g, brass, s * 0.10, 0.06, 0, 0.036, 0.18, 0.05, 0.012);
    }

    // Side golden cable winch spool
    const spool = new T.Group();
    spool.position.set(0.135, -0.18, 0);
    spool.rotation.z = Math.PI / 2;
    part(spool, new T.CylinderGeometry(0.082, 0.082, 0.075, 16), brassDark, 0, 0, 0);
    part(spool, new T.CylinderGeometry(0.098, 0.098, 0.016, 16), brass, 0, 0.04, 0);
    part(spool, new T.CylinderGeometry(0.098, 0.098, 0.016, 16), brass, 0, -0.04, 0);
    g.add(spool);

    // 2. Sculpted 3-Prong Swept Grappling Anchor Head
    part(g, new T.CylinderGeometry(0.065, 0.095, 0.16, 14), 0xd4eaf2, 0, 0.20, 0);
    part(g, new T.OctahedronGeometry(0.072), brass, 0, 0.30, 0);

    for (let k = 0; k < 3; k++) {
      const prong = new T.Group();
      prong.position.set(0, 0.24, 0);
      prong.rotation.y = (k * Math.PI * 2) / 3;
      // Curved steel-cyan claw arc
      const arc = part(prong, new T.TorusGeometry(0.19, 0.036, 8, 18, Math.PI * 0.88), 0xd4eaf2, 0.18, 0.02, 0);
      arc.rotation.z = -0.18;
      // Sharp golden hook barb tip
      const barb = part(prong, new T.ConeGeometry(0.065, 0.16, 8), brass, 0.34, -0.07, 0);
      barb.rotation.z = 2.65;
      g.add(prong);
    }
  } else if (
    item === 'slap' ||
    item === 'slap_electric' ||
    item === 'slap_fire' ||
    item === 'slap_heavy' ||
    item === 'slap_rainbow'
  ) {
    // 5 Visually Distinct Sculpted 3D Slap Gloves!
    const isElectric = item === 'slap_electric';
    const isFire = item === 'slap_fire';
    const isHeavy = item === 'slap_heavy';
    const isRainbow = item === 'slap_rainbow';

    const palmColor = isElectric
      ? 0x0ea5e9
      : isFire
        ? 0xea580c
        : isHeavy
          ? 0x1e293b
          : isRainbow
            ? 0xd946ef
            : coral;
    const fingerColors = isRainbow
      ? [0xf43f5e, 0xfacc15, 0x34d399, 0x38bdf8]
      : isElectric
        ? [0x38bdf8, 0x7dd3fc, 0x38bdf8, 0x0284c7]
        : isFire
          ? [0xf97316, 0xfbbf24, 0xef4444, 0xf97316]
          : isHeavy
            ? [0x334155, 0x334155, 0x334155, 0x334155]
            : [0xff835f, 0xff835f, 0xff835f, 0xff835f];
    const cuffColor = isHeavy ? 0xf59e0b : isElectric ? 0x1e3a8a : isFire ? 0x7c2d12 : brass;
    const gemColor = isElectric ? 0xfef08a : isFire ? 0xfde047 : isHeavy ? 0xf59e0b : isRainbow ? 0x38bdf8 : cyan;

    // 1. Ergonomic Ribbed Handle & Pommel
    part(g, new T.CylinderGeometry(0.072, 0.082, 0.38, 16), ink, 0, -0.37, 0);
    for (let i = 0; i < 3; i++) {
      part(g, new T.TorusGeometry(0.078, 0.015, 8, 16), slate, 0, -0.45 + i * 0.08, 0).rotation.x = Math.PI / 2;
    }
    part(g, new T.SphereGeometry(0.095, 14, 10), cuffColor, 0, -0.57, 0);

    // 2. Wrist Cuff + Glowing Core Gem
    box(g, cuffColor, 0, -0.19, 0, 0.44, 0.15, 0.22, 0.045);
    for (const s of [-1, 1]) {
      box(g, ink, 0, -0.19, s * 0.105, 0.18, 0.10, 0.035, 0.014);
      part(g, new T.OctahedronGeometry(0.055), gemColor, 0, -0.19, s * 0.128, {
        emissive: gemColor,
        emissiveIntensity: 1.15,
      });
    }

    // 3. Sculpted Glove Palm + 4 Graduated Fingers + Thumb
    box(g, palmColor, 0, 0.06, 0, 0.50, 0.42, 0.20, 0.085, {
      emissive: isFire ? 0x9a3412 : isElectric ? 0x0369a1 : isRainbow ? 0x701a75 : 0x000000,
      emissiveIntensity: isFire || isElectric || isRainbow ? 0.35 : 0,
      metalness: isHeavy ? 0.72 : 0.18,
      roughness: isHeavy ? 0.24 : 0.38,
    });
    const fingerSpecs = [
      { x: -0.185, h: 0.30, y: 0.33 },
      { x: -0.062, h: 0.36, y: 0.36 },
      { x: 0.062, h: 0.34, y: 0.35 },
      { x: 0.185, h: 0.26, y: 0.31 },
    ];
    fingerSpecs.forEach((f, idx) => {
      box(g, fingerColors[idx], f.x, f.y, 0, 0.114, f.h, 0.165, 0.052, {
        metalness: isHeavy ? 0.72 : 0.18,
        roughness: isHeavy ? 0.25 : 0.38,
      });
      // Heavy gauntlet gold knuckle studs OR standard knuckle cushions
      part(
        g,
        new T.SphereGeometry(isHeavy ? 0.056 : 0.048, 10, 8),
        isHeavy ? brass : isElectric ? 0xe0f2fe : isFire ? 0xfef08a : 0xffa688,
        f.x,
        0.23,
        0.075,
        isElectric || isFire ? { emissive: gemColor, emissiveIntensity: 0.9 } : undefined
      );
    });
    const thumb = box(g, fingerColors[0], -0.29, 0.08, 0.03, 0.145, 0.28, 0.155, 0.06);
    thumb.rotation.z = 0.62;

    // 4. Ability-Specific Sculpted Signature Geometry!
    if (isElectric) {
      // Sleek floating crystalline electric spark shards (replaces wire torus coils!)
      const arcGroup = new T.Group();
      arcGroup.name = 'slapArcs';
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2;
        const shard = part(
          arcGroup,
          new T.OctahedronGeometry(0.055, 0),
          i % 2 === 0 ? 0x38bdf8 : 0xfef08a,
          Math.cos(a) * 0.34,
          0.16 + (i % 2) * 0.16,
          Math.sin(a) * 0.24,
          { emissive: i % 2 === 0 ? 0x38bdf8 : 0xfef08a, emissiveIntensity: 1.9 }
        );
        shard.scale.set(0.7, 1.8, 0.7);
      }
      g.add(arcGroup);
    } else if (isFire) {
      // Blazing sculpted 3D flame crown tips rising above fingers!
      for (let k = -2; k <= 2; k++) {
        const flame = part(
          g,
          new T.ConeGeometry(0.068, 0.24 + (2 - Math.abs(k)) * 0.04, 7),
          k % 2 === 0 ? 0xfbbf24 : 0xf97316,
          k * 0.11,
          0.54 + (2 - Math.abs(k)) * 0.03,
          0,
          { emissive: 0xf97316, emissiveIntensity: 1.6, roughness: 0.2 }
        );
        flame.rotation.z = -k * 0.12;
      }
    } else if (isHeavy) {
      // Heavy titan armored forearm plates + massive 1.24x scale!
      box(g, brass, 0, 0.06, 0, 0.56, 0.16, 0.25, 0.03);
      g.scale.setScalar(1.24);
    } else if (isRainbow) {
      // Floating prismatic diamond crystal sparkles (replaces wire halo ring!)
      const prismColors = [0xff4d6d, 0xfbbf24, 0x34d399, 0x38bdf8, 0xc084fc];
      const sparkGroup = new T.Group();
      sparkGroup.name = 'slapArcs';
      for (let i = 0; i < 5; i++) {
        const a = (i / 5) * Math.PI * 2;
        part(
          sparkGroup,
          new T.OctahedronGeometry(0.06, 0),
          prismColors[i],
          Math.cos(a) * 0.36,
          0.22 + Math.sin(a * 2) * 0.12,
          Math.sin(a) * 0.22,
          { emissive: prismColors[i], emissiveIntensity: 1.7 }
        );
      }
      g.add(sparkGroup);
    }

    // Bold Star Emblem on BOTH front palm & back of glove
    const starShape = new T.Shape();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 0.125 : 0.058;
      const a = (i * Math.PI) / 5 + Math.PI / 2;
      if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    starShape.closePath();
    const starGeom = new T.ExtrudeGeometry(starShape, { depth: 0.024, bevelEnabled: true, bevelThickness: 0.01, bevelSize: 0.008, bevelSegments: 2 });
    starGeom.center();
    for (const s of [-1, 1]) {
      part(g, starGeom.clone(), gemColor, 0, 0.05, s * 0.108, { emissive: gemColor, emissiveIntensity: 0.45 });
    }
    starGeom.dispose();
  } else if (item === 'carpet' || item === 'carpet_rainbow') {
    const isRainbow = item === 'carpet_rainbow';
    if (!isRainbow) {
      // A. Golden Carpet (Tower Summit Reward): Gleaming Radiant Gold Woven Magic Carpet + 4 Corner Tassels
      box(g, brassDark, 0, 0, 0, 1.32, 0.075, 1.98, 0.03, { roughness: 0.24, metalness: 0.72 });
      box(g, 0xfacc15, 0, 0.022, 0, 1.20, 0.068, 1.84, 0.025, {
        roughness: 0.22,
        metalness: 0.62,
        emissive: 0xca8a04,
        emissiveIntensity: 0.28,
      });
      box(g, 0xfef08a, 0, 0.048, 0, 0.96, 0.036, 1.54, 0.018, {
        roughness: 0.18,
        metalness: 0.58,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.22,
      });

      // Ornate golden filigree borders & corner diamond studs
      for (const s of [-1, 1]) {
        box(g, brassDark, s * 0.52, 0.064, 0, 0.042, 0.024, 1.66, 0.008);
        box(g, brassDark, 0, 0.064, s * 0.82, 1.06, 0.024, 0.042, 0.008);
        for (const tz of [-1, 1]) {
          const stud = box(g, 0xfffbeb, s * 0.36, 0.072, tz * 0.64, 0.13, 0.026, 0.13, 0.008, {
            emissive: 0xfde047,
            emissiveIntensity: 0.35,
            metalness: 0.7,
          });
          stud.rotation.y = Math.PI / 4;
        }
      }

      // Center sun medallion
      const medOuter = box(g, brassDark, 0, 0.072, 0, 0.58, 0.026, 0.58, 0.008);
      medOuter.rotation.y = Math.PI / 4;
      const gem = part(g, new T.OctahedronGeometry(0.135), 0xfef08a, 0, 0.118, 0, {
        emissive: 0xfacc15,
        emissiveIntensity: 0.85,
        roughness: 0.16,
        metalness: 0.5,
      });
      gem.scale.set(1, 0.45, 1);

      // Aerodynamic upturned front & rear curved flaps + 4 iconic sculpted corner golden tassels
      for (const s of [-1, 1]) {
        const flap = box(g, 0xeab308, 0, 0.072, s * 0.96, 1.26, 0.08, 0.24, 0.032, {
          roughness: 0.24,
          metalness: 0.64,
        });
        flap.rotation.x = -s * 0.42;
        const flapTrim = box(g, 0xfef08a, 0, 0.11, s * 1.06, 1.28, 0.045, 0.06, 0.015, {
          roughness: 0.2,
          metalness: 0.72,
        });
        flapTrim.rotation.x = -s * 0.42;
        for (const sx of [-1, 1]) {
          // Braided collar + teardrop corner tassel matching reference
          const collar = part(g, new T.CylinderGeometry(0.055, 0.055, 0.08, 10), 0xfef3c7, sx * 0.64, 0.08, s * 1.06);
          collar.rotation.z = sx * 0.35;
          collar.rotation.x = Math.PI / 2 - s * 0.22;
          const tuft = part(g, new T.ConeGeometry(0.078, 0.28, 10), brass, sx * 0.74, 0.05, s * 1.20, {
            emissive: 0xd97706,
            emissiveIntensity: 0.22,
          });
          tuft.rotation.z = -sx * 0.42;
          tuft.rotation.x = Math.PI / 2 + s * 0.38;
        }
      }
    } else {
      // B. Rainbow Trail Carpet (Shop Exclusive): Royal Purple & Gold Sculpted Frame + Smooth Prismatic Rainbow Woven Deck
      box(g, brass, 0, 0, 0, 1.36, 0.078, 2.02, 0.032, {
        roughness: 0.22,
        metalness: 0.74,
        emissive: 0x7e22ce,
        emissiveIntensity: 0.22,
      });
      box(g, 0x581c87, 0, 0.022, 0, 1.24, 0.068, 1.88, 0.026, {
        roughness: 0.32,
        metalness: 0.3,
        emissive: 0x6b21a8,
        emissiveIntensity: 0.35,
      });

      // Smooth prismatic rainbow canvas texture over the inner woven deck
      const rc = document.createElement('canvas');
      rc.width = 256;
      rc.height = 256;
      const rctx = rc.getContext('2d');
      if (rctx) {
        const grad = rctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0.0, '#7c3aed');
        grad.addColorStop(0.18, '#3b82f6');
        grad.addColorStop(0.38, '#22d3ee');
        grad.addColorStop(0.56, '#34d399');
        grad.addColorStop(0.76, '#facc15');
        grad.addColorStop(0.92, '#fb923c');
        grad.addColorStop(1.0, '#f43f5e');
        rctx.fillStyle = grad;
        rctx.fillRect(0, 0, 256, 256);
        // Subtle royal gold woven diamond filigree overlay
        rctx.strokeStyle = 'rgba(255, 224, 120, 0.48)';
        rctx.lineWidth = 6;
        rctx.strokeRect(10, 10, 236, 236);
        rctx.lineWidth = 3;
        rctx.beginPath();
        rctx.moveTo(128, 28);
        rctx.lineTo(222, 128);
        rctx.lineTo(128, 228);
        rctx.lineTo(34, 128);
        rctx.closePath();
        rctx.stroke();
      }
      const rainbowTex = new T.CanvasTexture(rc);
      rainbowTex.colorSpace = T.SRGBColorSpace;
      const deckMesh = new T.Mesh(
        new RoundedBoxGeometry(1.04, 0.042, 1.62, 2, 0.016),
        new T.MeshStandardMaterial({
          map: rainbowTex,
          roughness: 0.24,
          metalness: 0.26,
          emissive: 0xffffff,
          emissiveMap: rainbowTex,
          emissiveIntensity: 0.42,
        })
      );
      deckMesh.position.set(0, 0.05, 0);
      g.add(deckMesh);

      // Royal purple & gold filigree trims + prismatic center crystal
      for (const s of [-1, 1]) {
        box(g, brass, s * 0.55, 0.066, 0, 0.044, 0.024, 1.70, 0.008);
        box(g, brass, 0, 0.066, s * 0.85, 1.12, 0.024, 0.044, 0.008);
      }
      const gem = part(g, new T.OctahedronGeometry(0.145), 0xf0abfc, 0, 0.125, 0, {
        emissive: 0xc084fc,
        emissiveIntensity: 1.15,
        roughness: 0.14,
      });
      gem.scale.set(1, 0.46, 1);

      // Upturned purple-gold aerodynamic flaps + prismatic corner tassels
      const cornerColors = [0x38bdf8, 0xa855f7, 0x34d399, 0xfacc15];
      let cIdx = 0;
      for (const s of [-1, 1]) {
        const flap = box(g, 0x6b21a8, 0, 0.072, s * 0.98, 1.30, 0.08, 0.24, 0.032, {
          emissive: 0x581c87,
          emissiveIntensity: 0.35,
        });
        flap.rotation.x = -s * 0.42;
        const flapTrim = box(g, brass, 0, 0.11, s * 1.08, 1.32, 0.045, 0.06, 0.015);
        flapTrim.rotation.x = -s * 0.42;
        for (const sx of [-1, 1]) {
          const col = cornerColors[cIdx++ % cornerColors.length];
          const collar = part(g, new T.CylinderGeometry(0.056, 0.056, 0.085, 10), brass, sx * 0.66, 0.08, s * 1.08);
          collar.rotation.z = sx * 0.35;
          collar.rotation.x = Math.PI / 2 - s * 0.22;
          const tuft = part(g, new T.ConeGeometry(0.082, 0.30, 10), col, sx * 0.76, 0.05, s * 1.22, {
            emissive: col,
            emissiveIntensity: 0.65,
          });
          tuft.rotation.z = -sx * 0.42;
          tuft.rotation.x = Math.PI / 2 + s * 0.38;
        }
      }
    }
  } else if (item === 'taser') {
    // 4. Sculpted Handheld Blue & Matte-Black Electric Taser (Faithful to all 3 reference images!)
    const matteBlack = 0x151821;
    const taserBlue = 0x124ef2;
    const sparkCyan = 0x38e8ff;

    // Angled matte-black ergonomic pistol grip & lower receiver
    const grip = box(g, matteBlack, 0, -0.15, -0.14, 0.22, 0.30, 0.20, 0.055, { roughness: 0.55, metalness: 0.18 });
    grip.rotation.x = 0.48;
    box(g, matteBlack, 0, -0.06, 0.06, 0.23, 0.16, 0.38, 0.045, { roughness: 0.52, metalness: 0.2 });

    // Sleek curved glossy cobalt-blue upper shroud + sloped rear bridge (matching Image 1 & 2!)
    box(g, taserBlue, 0, 0.07, 0.09, 0.26, 0.22, 0.34, 0.065, { roughness: 0.22, metalness: 0.28 });
    const rearSlope = box(g, taserBlue, 0, 0.02, -0.13, 0.24, 0.16, 0.24, 0.055, { roughness: 0.22, metalness: 0.28 });
    rearSlope.rotation.x = -0.44;
    // Subtle dark body seam line
    box(g, matteBlack, 0, 0.07, 0.01, 0.266, 0.20, 0.016, 0.004);

    // Molded matte-black round side power buttons on BOTH sides
    for (const s of [-1, 1]) {
      const btn = part(g, new T.CylinderGeometry(0.056, 0.062, 0.045, 16), matteBlack, s * 0.132, -0.02, -0.06, {
        roughness: 0.42,
        metalness: 0.28,
      });
      btn.rotation.z = Math.PI / 2;
    }

    // Flat matte-black front plate with iconic Circular Yellow Lightning Emblem (Image 2 & 3!)
    box(g, matteBlack, 0, 0.05, 0.265, 0.19, 0.22, 0.04, 0.016, { roughness: 0.45, metalness: 0.22 });
    const emblemCanvas = document.createElement('canvas');
    emblemCanvas.width = 256;
    emblemCanvas.height = 256;
    const ectx = emblemCanvas.getContext('2d')!;
    ectx.fillStyle = '#151821';
    ectx.fillRect(0, 0, 256, 256);
    ectx.strokeStyle = '#facc15';
    ectx.lineWidth = 14;
    ectx.beginPath();
    ectx.arc(128, 128, 92, 0, Math.PI * 2);
    ectx.stroke();
    // Crisp jagged yellow lightning bolt inside circle
    ectx.fillStyle = '#facc15';
    ectx.beginPath();
    ectx.moveTo(140, 32);
    ectx.lineTo(84, 134);
    ectx.lineTo(126, 134);
    ectx.lineTo(108, 224);
    ectx.lineTo(176, 114);
    ectx.lineTo(134, 114);
    ectx.closePath();
    ectx.fill();
    const emblemTex = new T.CanvasTexture(emblemCanvas);
    emblemTex.colorSpace = T.SRGBColorSpace;
    const emblemFace = new T.Mesh(
      new T.PlaneGeometry(0.155, 0.155),
      new T.MeshBasicMaterial({ map: emblemTex, toneMapped: false })
    );
    emblemFace.position.set(0, 0.065, 0.292);
    g.add(emblemFace);

    // Dual recessed front electrode ports
    for (const ex of [-0.042, 0.042]) {
      const port = part(g, new T.CylinderGeometry(0.022, 0.022, 0.04, 10), 0x090b10, ex, -0.085, 0.255);
      port.rotation.x = Math.PI / 2;
      const tip = part(g, new T.CylinderGeometry(0.011, 0.011, 0.05, 8), 0x94a3b8, ex, -0.085, 0.275, {
        metalness: 0.85,
        roughness: 0.2,
      });
      tip.rotation.x = Math.PI / 2;
    }

    // Crackling 3D Cyan Zigzag Lightning Arcs shooting across front prongs (Image 3!)
    const arcGroup = new T.Group();
    arcGroup.name = 'taserArcs';
    for (let k = 0; k < 2; k++) {
      const zOff = 0.30 + k * 0.08;
      const seg = box(
        arcGroup,
        sparkCyan,
        (k === 0 ? -1 : 1) * 0.02,
        0.04 + k * 0.02,
        zOff,
        0.26,
        0.026,
        0.026,
        0.006,
        { emissive: sparkCyan, emissiveIntensity: 1.85, roughness: 0.12 }
      );
      seg.rotation.y = (k === 0 ? 1 : -1) * 0.34;
    }
    g.add(arcGroup);
  }
  return g;
}

export function plaque(text: string, accentHex = '#38bdf8') {
  const c = document.createElement('canvas');
  c.width = 448;
  c.height = 104;
  const ctx = c.getContext('2d')!;

  // Sleek frosted translucent pill with skin-accent rim & crisp legibility
  const grad = ctx.createLinearGradient(0, 6, 0, 98);
  grad.addColorStop(0, 'rgba(18, 42, 82, 0.90)');
  grad.addColorStop(1, 'rgba(10, 24, 52, 0.86)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.roundRect(6, 8, 436, 88, 36);
  ctx.fill();

  // Subtle top glass sheen
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 420, 34, 24);
  ctx.fill();

  // Glowing skin-accent border
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.roundRect(6, 8, 436, 88, 36);
  ctx.stroke();

  // Crisp player name with subtle dark drop-shadow
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '800 44px "Space Grotesk", system-ui, Arial, sans-serif';
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.fillText(text, 226, 56, 390);
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(text, 224, 54, 390);

  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  const s = new T.Sprite(
    new T.SpriteMaterial({ map, transparent: true, depthWrite: false, toneMapped: false })
  );
  s.scale.set(1.98, 0.46, 1);
  return s;
}

export function release(group: T.Object3D) {
  group.traverse((m) => {
    if (m instanceof T.Mesh) {
      m.geometry.dispose();
      const mat = m.material;
      if (Array.isArray(mat)) mat.forEach((x) => x.dispose());
      else {
        if ('map' in mat && mat.map) (mat.map as T.Texture).dispose();
        mat.dispose();
      }
    }
    if (m instanceof T.Sprite) {
      m.material.map?.dispose();
      m.material.dispose();
    }
  });
  group.removeFromParent();
}

/**
 * 100% STATIC fixed world-space 3D sign (NEVER moves, NEVER bobs, NEVER rotates toward camera!).
 */
function staticSign(
  parent: T.Group,
  text: string,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  angle: number,
  opts?: { bg?: string; border?: string; textColor?: string; subtext?: string }
) {
  const canvas = document.createElement('canvas');
  canvas.width = 768;
  canvas.height = 224;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = opts?.bg ?? '#0e2547';
  ctx.fillRect(0, 0, 768, 224);

  // Subtle top bevel sheen
  const g = ctx.createLinearGradient(0, 0, 0, 224);
  g.addColorStop(0, 'rgba(255,255,255,0.10)');
  g.addColorStop(1, 'rgba(0,0,0,0.16)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 768, 224);

  ctx.strokeStyle = opts?.border ?? '#f8be3c';
  ctx.lineWidth = 12;
  ctx.strokeRect(8, 8, 752, 208);

  ctx.fillStyle = opts?.textColor ?? '#fff4c2';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  if (opts?.subtext) {
    ctx.font = '900 104px "Space Grotesk", Arial, sans-serif';
    ctx.fillText(text, 384, 88, 690);
    ctx.fillStyle = '#7dd3fc';
    ctx.font = '700 42px "Space Grotesk", Arial, sans-serif';
    ctx.fillText(opts.subtext, 384, 168, 680);
  } else {
    ctx.font = '900 120px "Space Grotesk", Arial, sans-serif';
    ctx.fillText(text, 384, 118, 690);
  }

  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const face = new T.Mesh(
    new T.PlaneGeometry(w, h),
    new T.MeshBasicMaterial({ map, toneMapped: false })
  );
  face.position.set(x, y, z);
  face.rotation.y = angle;
  parent.add(face);
  return face;
}

/**
 * Upgraded Windward Isles ITEM SHOP Pavilion & SLAP ZONE Entrance Portal.
 * - "ITEM SHOP" marquee & all pedestal price tags are 100% STATIC world-space 3D signs (zero movement!).
 * - Warm lighting emanates visibly from twin hanging 3D brass boutique lanterns.
 * - Only the 3D display tools gently float/spin above their pedestals.
 */
export function shop() {
  const g = new T.Group();
  g.name = 'Item Shop';

  // =========================================================================
  // 1. ELEVATED WINDWARD ITEM SHOP BOUTIQUE PAVILION (x = 12..16.2, z = -5..+5)
  // =========================================================================
  // Stepped navy & brass boutique deck (lifted cleanly above y=0 with zero Z-fighting)
  box(g, ink, 14.0, 0.08, 0, 4.45, 0.16, 10.4, 0.04);
  box(g, slate, 14.05, 0.17, 0, 4.1, 0.05, 9.9, 0.02);
  box(g, brass, 11.82, 0.16, 0, 0.14, 0.06, 10.1, 0.02);

  // Decorative rear boutique showcase wall with framed brass bays
  box(g, ink, 16.05, 2.25, 0, 0.34, 4.4, 10.0, 0.05);
  for (const z of [-3, 0, 3]) {
    box(g, slate, 15.86, 2.1, z, 0.10, 3.2, 2.35, 0.03);
    box(g, brass, 15.82, 3.74, z, 0.16, 0.12, 2.48, 0.03);
  }

  // Four sculpted corner columns (navy shafts + brass bases & capitals)
  for (const cx of [12.02, 15.88]) {
    for (const cz of [-4.72, 4.72]) {
      box(g, ink, cx, 2.25, cz, 0.38, 4.2, 0.38, 0.05);
      box(g, brass, cx, 0.36, cz, 0.56, 0.44, 0.56, 0.06);
      box(g, brass, cx, 4.18, cz, 0.52, 0.28, 0.52, 0.05);
    }
  }

  // Boutique roof beam + scalloped teal-and-ivory striped awning canopy (ZERO Z-fighting!)
  box(g, ink, 14.08, 4.44, 0, 4.22, 0.32, 10.2, 0.05);
  // Golden fascia beam sits strictly ABOVE the valance drops (y = 4.46..4.60) and behind front edge
  box(g, brass, 11.96, 4.53, 0, 0.16, 0.14, 10.24, 0.03);
  for (let i = 0; i < 10; i++) {
    const z = (i - 4.5) * 0.99;
    const stripeColor = i % 2 === 0 ? 0x168d9b : ivory;
    // Slanted canopy roof tiles cleanly elevated above roof beam
    const roofSlant = box(g, stripeColor, 12.92, 4.78, z, 2.28, 0.15, 0.94, 0.035);
    roofSlant.rotation.z = 0.2;
    // Front scalloped valance drops cleanly PROUD in front of the fascia beam (x = 11.72, y = 4.00..4.38)
    box(g, stripeColor, 11.72, 4.19, z, 0.16, 0.38, 0.94, 0.045);
  }

  // Twin Hanging 3D Brass Shop Lanterns flanking front corners (physical light sources!)
  for (const lz of [-4.25, 4.25]) {
    const lantern = new T.Group();
    lantern.position.set(11.68, 3.65, lz);
    part(lantern, new T.CylinderGeometry(0.025, 0.025, 0.55, 8), brass, 0, 0.44, 0);
    part(lantern, new T.ConeGeometry(0.24, 0.18, 10), ink, 0, 0.18, 0);
    part(lantern, new T.CylinderGeometry(0.15, 0.15, 0.36, 12), 0xfff7d6, 0, -0.06, 0, {
      emissive: 0xfde68a,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    });
    part(lantern, new T.CylinderGeometry(0.18, 0.12, 0.08, 10), brass, 0, -0.27, 0);
    // Use emissive lantern globe instead of dynamic PointLight (prevents Three.js NUM_POINT_LIGHTS shader recompile freezes!)
    g.add(lantern);
  }

  // 100% STATIC Grand "ITEM SHOP" Marquee Sign mounted rigidly above awning (ZERO overlap / Z-fighting!)
  box(g, brass, 11.82, 5.42, 0, 0.26, 1.34, 5.28, 0.06);
  box(g, ink, 11.68, 5.42, 0, 0.18, 1.18, 5.06, 0.04);
  staticSign(g, 'ITEM SHOP', 11.55, 5.42, 0, 4.86, 1.06, -Math.PI / 2, {
    subtext: 'WINDWARD TOOLS',
  });

  // 3 Illuminated Tool Pedestals + 100% STATIC Price Plaques (NEVER MOVE!)
  const labelMap: Record<typeof shopItems[number], string> = {
    hook: 'HOOK',
    slap: 'SLAP',
    carpet: 'RAINBOW CARPET',
  };
  const accentMap = [cyan, coral, 0xc084fc];

  const displays = shopItems.map((item, i) => {
    const z = stallZ[item];
    const accent = accentMap[i];
    // Carpet stall exclusively showcases & sells the Rainbow Trail Carpet (Golden Carpet is Tower Summit reward!)
    const displayItem: Item = item === 'carpet' ? 'carpet_rainbow' : item;
    const stallPrice = item === 'carpet' ? prices.carpet_rainbow : prices[item];

    // Tiered stone & brass pedestal
    part(g, new T.CylinderGeometry(1.02, 1.12, 0.22, 24), ink, 13.35, 0.26, z);
    part(g, new T.CylinderGeometry(0.84, 0.90, 0.66, 24), ivory, 13.35, 0.68, z);
    part(g, new T.CylinderGeometry(0.95, 0.92, 0.12, 24), brass, 13.35, 1.05, z);
    part(g, new T.CylinderGeometry(0.82, 0.82, 0.06, 24), accent, 13.35, 1.13, z, {
      emissive: accent,
      emissiveIntensity: 0.45,
      roughness: 0.25,
    });

    // Floating 3D tool showcase (ONLY the tool itself gently floats/turns!)
    const model = toolModel(displayItem);
    model.position.set(13.35, 1.98, z);
    if (item === 'carpet') {
      model.scale.setScalar(0.74);
      model.rotation.x = 0.48;
    } else {
      model.scale.setScalar(1.08);
    }
    g.add(model);

    // 100% STATIC Pedestal Price Stand & 3D Coin Icon (Strictly stepped X — ZERO Z-fighting!)
    box(g, brass, 12.34, 0.56, z, 0.18, 0.72, 1.78, 0.04);
    box(g, ink, 12.22, 0.56, z, 0.14, 0.62, 1.66, 0.03);
    staticSign(g, `    ${stallPrice}`, 12.12, 0.56, z, 1.56, 0.54, -Math.PI / 2, {
      subtext: labelMap[item],
    });
    // Static sculpted 3D golden coin icon inset cleanly proud of the price sign
    const coinDisk = part(g, new T.CylinderGeometry(0.14, 0.14, 0.055, 20), brass, 12.06, 0.63, z - 0.44);
    coinDisk.rotation.z = Math.PI / 2;
    const coinRim = part(g, new T.TorusGeometry(0.115, 0.015, 8, 18), 0xffe478, 12.025, 0.63, z - 0.44);
    coinRim.rotation.y = Math.PI / 2;

    return model;
  });

  // =========================================================================
  // 2. GRAND 3D "SLAP ZONE" PORTAL RECONSTRUCTED FROM REFERENCE (x = -12, z = 0)
  // =========================================================================
  const slapPortal = buildSlapZonePortal([-12, 0, 0], Math.PI / 2, 'WALK IN - GLASS ROOM');
  g.add(slapPortal.group);

  return {
    g,
    tick(t: number) {
      // ONLY the 3D display tools float & gently turn — all prices and shop signs stay 100% STATIC!
      displays.forEach((m, i) => {
        m.position.y = 1.98 + 0.075 * Math.sin(t * 2.1 + i);
        m.rotation.y = -Math.PI / 2 + Math.sin(t * 1.1 + i) * 0.55;
      });
      slapPortal.tick(t);
    },
  };
}

/**
 * Enlarged Panoramic Glass-Walled Slap Zone Room OUTSIDE the Tower!
 * Dimensions: 36m × 36m (courtHalf = 18), 11m tall panoramic glass walls,
 * floating Windward deck foundation, inlaid battle court markings, overhead skylight truss,
 * 4 physical 3D corner floodlight lanterns, and a static "LOBBY EXIT" return arch.
 */
export function glassCourt() {
  const g = new T.Group();
  const r = courtHalf; // 18m half-extent => 36m × 36m spacious arena!
  const wallH = 11.0;
  g.position.x = courtX; // -62 (completely outside the 20m radius tower!)
  g.name = 'Sky Glass Slap Arena';

  // 1. Floating Sky-Deck Foundation & Multi-Tone Sports Court Floor
  box(g, ink, 0, -0.75, 0, 2 * r + 1.8, 1.35, 2 * r + 1.8, 0.14);
  box(g, brass, 0, -0.14, 0, 2 * r + 1.2, 0.18, 2 * r + 1.2, 0.05);
  box(g, 0x2a5a91, 0, -0.06, 0, 2 * r, 0.12, 2 * r, 0.02);

  // Subtle inlaid Windward battle-court rings & compass lines (distinct Y steps — zero Z-fighting!)
  const centerFill = part(g, new T.CircleGeometry(5.4, 64), 0x224978, 0, 0.014, 0);
  centerFill.rotation.x = -Math.PI / 2;
  const ringDefs = [
    [5.5, 0xff825c, 0.022],
    [11.2, 0xf4e5c5, 0.026],
    [15.6, cyan, 0.030],
  ] as const;
  for (const [radius, col, ry] of ringDefs) {
    const ring = part(g, new T.RingGeometry(radius - 0.14, radius + 0.06, 80), col, 0, ry, 0);
    ring.rotation.x = -Math.PI / 2;
  }

  // 2. Four 11m-Tall Panoramic Glass Walls + Architectural Mullions + Overhead Skylight Beams
  const glassMat = new T.MeshStandardMaterial({
    color: 0x9ceeff,
    roughness: 0.12,
    metalness: 0.18,
    transparent: true,
    opacity: 0.22,
    depthWrite: false,
    side: T.DoubleSide,
  });

  for (let i = 0; i < 4; i++) {
    const side = new T.Group();
    side.rotation.y = (i * Math.PI) / 2;
    g.add(side);

    const accentColor = i % 2 === 0 ? coral : cyan;

    // Panoramic transparent glass wall pane
    const pane = new T.Mesh(new T.PlaneGeometry(2 * r - 0.4, wallH - 0.6), glassMat);
    pane.position.set(0, wallH / 2, r);
    side.add(pane);

    // Bottom safety curb, mid-height architectural transom rail, and top roof cornice beam
    box(side, ink, 0, 0.34, r, 2 * r + 0.3, 0.68, 0.46, 0.06);
    box(side, accentColor, 0, 0.36, r - 0.25, 2 * r - 0.8, 0.14, 0.08, 0.02, {
      emissive: accentColor,
      emissiveIntensity: 0.55,
    });
    box(side, slate, 0, wallH * 0.52, r, 2 * r, 0.2, 0.26, 0.04);
    box(side, ink, 0, wallH, r, 2 * r + 0.5, 0.56, 0.52, 0.06);
    box(side, brass, 0, wallH - 0.34, r - 0.26, 2 * r - 0.8, 0.12, 0.09, 0.02);

    // Heavy corner pillar + sleek vertical glass mullions every 6m
    box(side, ink, -r, wallH / 2, r, 0.72, wallH + 0.4, 0.72, 0.08);
    box(side, brass, -r, 0.72, r, 0.84, 0.28, 0.84, 0.05);
    box(side, brass, -r, wallH - 0.5, r, 0.84, 0.24, 0.84, 0.05);

    for (let x = -12; x <= 12; x += 6) {
      box(side, 0x8cc3dd, x, wallH / 2, r, 0.14, wallH - 0.5, 0.22, 0.03);
    }

    // Court perimeter warning border stripe & mid-court axis line (cleanly stepped Y — zero Z-fighting!)
    box(side, accentColor, 0, 0.028, r - 0.9, 2 * r - 2.1, 0.024, 0.22, 0.008);
    box(side, accentColor, 0, 0.036, 10.6, 0.18, 0.024, 9.4, 0.008);
  }

  // 3. Overhead Open Glass-Roof Skylight Truss + 4 Physical 3D Corner Floodlight Lanterns
  for (const angle of [0, Math.PI / 2]) {
    const beam = box(g, ink, 0, wallH + 0.08, 0, 2 * r + 0.2, 0.36, 0.42, 0.05);
    beam.rotation.y = angle;
  }
  const skyHub = part(g, new T.TorusGeometry(3.4, 0.22, 10, 32), brass, 0, wallH + 0.04, 0);
  skyHub.rotation.x = Math.PI / 2;

  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const lamp = new T.Group();
      lamp.position.set(sx * (r - 2.4), wallH - 0.9, sz * (r - 2.4));
      part(lamp, new T.CylinderGeometry(0.06, 0.06, 0.9, 8), ink, 0, 0.55, 0);
      part(lamp, new T.ConeGeometry(0.55, 0.32, 12), ink, 0, 0.12, 0);
      part(lamp, new T.SphereGeometry(0.32, 14, 10), 0xfff8dc, 0, -0.14, 0, {
        emissive: 0xfde68a,
        emissiveIntensity: 1.55,
        roughness: 0.18,
      });
      // Emissive floodlights + studio sun/fill light illuminate the Glass Court with zero shader recompile stalls!
      g.add(lamp);
    }
  }

  // 4. Matching 3D Return-to-Lobby Portal Arch on East Wall (facing tower at +X)
  const exitPortal = buildSlapZonePortal([r - 1.5, 0, 0], -Math.PI / 2, 'WALK BACK TO LOBBY');
  exitPortal.group.scale.setScalar(0.88);
  g.add(exitPortal.group);

  return g;
}

let _sharedRainbowTrailTex: T.CanvasTexture | null = null;
function getRainbowTrailTexture(): T.CanvasTexture {
  if (_sharedRainbowTrailTex) return _sharedRainbowTrailTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Horizontal U = trail length (0 at carpet -> 1 at tail fadeout), Vertical V = rainbow bands across width
    const bandGrad = ctx.createLinearGradient(0, 0, 0, 128);
    bandGrad.addColorStop(0.0, '#ff4d6d');
    bandGrad.addColorStop(0.18, '#fb923c');
    bandGrad.addColorStop(0.36, '#facc15');
    bandGrad.addColorStop(0.54, '#34d399');
    bandGrad.addColorStop(0.74, '#38bdf8');
    bandGrad.addColorStop(0.90, '#a855f7');
    bandGrad.addColorStop(1.0, '#ec4899');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, 0, 128, 128);

    // Smooth alpha fade along length (U=0 strong -> U=1 transparent) and soft edges on V
    ctx.globalCompositeOperation = 'destination-in';
    const fadeLen = ctx.createLinearGradient(0, 0, 128, 0);
    fadeLen.addColorStop(0.0, 'rgba(255,255,255,0.88)');
    fadeLen.addColorStop(0.45, 'rgba(255,255,255,0.58)');
    fadeLen.addColorStop(0.82, 'rgba(255,255,255,0.20)');
    fadeLen.addColorStop(1.0, 'rgba(255,255,255,0.0)');
    ctx.fillStyle = fadeLen;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new T.CanvasTexture(c);
  tex.colorSpace = T.SRGBColorSpace;
  tex.wrapS = T.ClampToEdgeWrapping;
  tex.wrapT = T.ClampToEdgeWrapping;
  _sharedRainbowTrailTex = tex;
  return tex;
}

/**
 * Pooled, zero-allocation 3D Rainbow Ribbon Trail flowing smoothly behind the Rainbow Trail Carpet.
 */
export class RainbowCarpetTrail {
  private static readonly SEGMENTS = 22;
  private readonly centers: T.Vector3[] = [];
  private readonly rights: T.Vector3[] = [];
  private readonly positions: Float32Array;
  private readonly geom: T.BufferGeometry;
  private readonly mat: T.MeshBasicMaterial;
  public readonly mesh: T.Mesh;
  private initialized = false;
  private sampleAccum = 0;

  constructor(scene: T.Scene) {
    const N = RainbowCarpetTrail.SEGMENTS;
    for (let i = 0; i < N; i++) {
      this.centers.push(new T.Vector3());
      this.rights.push(new T.Vector3(1, 0, 0));
    }
    this.positions = new Float32Array(N * 2 * 3);
    const uvs = new Float32Array(N * 2 * 2);
    const indices: number[] = [];
    for (let i = 0; i < N; i++) {
      const u = i / (N - 1);
      uvs[i * 4 + 0] = u;
      uvs[i * 4 + 1] = 0;
      uvs[i * 4 + 2] = u;
      uvs[i * 4 + 3] = 1;
      if (i < N - 1) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        indices.push(a, b, c, b, d, c);
      }
    }
    this.geom = new T.BufferGeometry();
    const posAttr = new T.BufferAttribute(this.positions, 3);
    posAttr.setUsage(T.DynamicDrawUsage);
    this.geom.setAttribute('position', posAttr);
    this.geom.setAttribute('uv', new T.BufferAttribute(uvs, 2));
    this.geom.setIndex(indices);

    this.mat = new T.MeshBasicMaterial({
      map: getRainbowTrailTexture(),
      transparent: true,
      opacity: 0.9,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.NormalBlending,
      toneMapped: false,
    });
    this.mesh = new T.Mesh(this.geom, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    this.mesh.renderOrder = 4;
    scene.add(this.mesh);
  }

  public reset(): void {
    this.initialized = false;
    this.sampleAccum = 0;
    this.mesh.visible = false;
  }

  public update(
    dt: number,
    active: boolean,
    anchorX: number,
    anchorY: number,
    anchorZ: number,
    yaw: number,
    t: number
  ): void {
    if (!active) {
      if (this.mesh.visible) this.reset();
      return;
    }
    const N = RainbowCarpetTrail.SEGMENTS;
    // Carpet rear center (behind player facing yaw) + perpendicular right vector
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const rearX = anchorX - fwdX * 0.92;
    const rearY = anchorY + 0.04;
    const rearZ = anchorZ - fwdZ * 0.92;

    if (!this.initialized) {
      for (let i = 0; i < N; i++) {
        this.centers[i].set(rearX - fwdX * i * 0.14, rearY, rearZ - fwdZ * i * 0.14);
        this.rights[i].set(rightX, 0, rightZ);
      }
      this.initialized = true;
    }

    this.sampleAccum += dt;
    const movedSq =
      (rearX - this.centers[0].x) ** 2 +
      (rearY - this.centers[0].y) ** 2 +
      (rearZ - this.centers[0].z) ** 2;

    // Shift trail history cleanly at steady cadence (or when carpet moves) so hovering still shows gentle flow
    if (this.sampleAccum >= 0.022 || movedSq > 0.06) {
      this.sampleAccum = 0;
      for (let i = N - 1; i > 0; i--) {
        this.centers[i].copy(this.centers[i - 1]);
        this.rights[i].copy(this.rights[i - 1]);
        // Subtle dreamy hover drift behind carpet even when hovering slowly
        if (movedSq < 0.008) {
          this.centers[i].x -= fwdX * 0.09;
          this.centers[i].z -= fwdZ * 0.09;
        }
      }
    }
    this.centers[0].set(rearX, rearY, rearZ);
    this.rights[0].set(rightX, 0, rightZ);

    const pos = this.positions;
    for (let i = 0; i < N; i++) {
      const f = i / (N - 1);
      const halfW = 0.56 * (1 - f * 0.62);
      const waveY = Math.sin(t * 7.5 - i * 0.45) * 0.045 * f;
      const c = this.centers[i];
      const r = this.rights[i];
      const idx = i * 6;
      pos[idx + 0] = c.x - r.x * halfW;
      pos[idx + 1] = c.y + waveY;
      pos[idx + 2] = c.z - r.z * halfW;
      pos[idx + 3] = c.x + r.x * halfW;
      pos[idx + 4] = c.y + waveY;
      pos[idx + 5] = c.z + r.z * halfW;
    }
    (this.geom.getAttribute('position') as T.BufferAttribute).needsUpdate = true;
    this.mesh.visible = true;
  }

  public dispose(): void {
    this.mesh.removeFromParent();
    this.geom.dispose();
    this.mat.dispose();
  }
}
