import * as T from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { ELECTRIC_DOOR_Y, ELECTRIC_PRIZE_POS, ELECTRIC_RETURN_POS } from './protocol';
import { toolModel } from './models';

export interface ElectricObbyHandle {
  group: T.Group;
  tick: (t: number) => void;
  dispose: () => void;
}

/**
 * Generates a sharp 3D zigzag electric lightning bolt geometry between two 3D points.
 */
export function createLightningBoltGeometry(
  start: T.Vector3,
  end: T.Vector3,
  segments = 6,
  jitter = 0.24,
  thickness = 0.045
): T.BufferGeometry {
  const pts: T.Vector3[] = [];
  const dir = end.clone().sub(start);
  const up =
    Math.abs(dir.y / (dir.length() || 1)) > 0.85
      ? new T.Vector3(1, 0, 0)
      : new T.Vector3(0, 1, 0);
  const sideA = new T.Vector3().crossVectors(dir, up).normalize();
  const sideB = new T.Vector3().crossVectors(dir, sideA).normalize();

  for (let i = 0; i <= segments; i++) {
    const f = i / segments;
    const p = start.clone().lerp(end, f);
    if (i > 0 && i < segments) {
      const sign = i % 2 === 0 ? 1 : -1;
      p.addScaledVector(sideA, sign * jitter * (0.65 + (i % 3) * 0.25));
      p.addScaledVector(sideB, (i % 3 === 0 ? 1 : -1) * jitter * 0.45);
    }
    pts.push(p);
  }
  const curve = new T.CatmullRomCurve3(pts, false, 'catmullrom', 0.05);
  return new T.TubeGeometry(curve, segments * 2, thickness, 5, false);
}

function makeCanvasSign(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): T.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, width, height);
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/**
 * Builds the 10x Upgraded Commercial 3D "FREE ELECTRIC" High-Voltage Sky Facility:
 * 1. Monumental Tesla Sky Gateway at Floor 2->3 Opening (0, 64.0, -19.0) with twin copper/cobalt
 *    Tesla spires, spinning collector gyros, illuminated caution deck carpet, crisp backlit
 *    "FREE ELECTRIC" marquee & animated 3D Electrocuted Character Figurine!
 * 2. Full Aerial Sky Corridor (z = -22 .. -55): 4 pairs of floating Tesla Sky Pylons with
 *    anti-gravity thruster cones, overhead crackling plasma arches, underside hover pods beneath
 *    every static sky platform, and a giant rotating High-Voltage Gate Ring at mid-course!
 * 3. Grand Tesla Vault Reward Sanctuary (z = -59.5): 4 corner Tesla coil towers firing arcs into
 *    a floating crown halo, armored perimeter energy rails, multi-tier glass/gold Taser display
 *    pedestal with "FREE ELECTRIC TASER" signage, and a grand swirling "RETURN TO FLOOR 3" arch!
 */
export function buildElectricObbyVisuals(): ElectricObbyHandle {
  const group = new T.Group();
  group.name = 'Free Electric Sky Facility';

  const disposables: (T.BufferGeometry | T.Material | T.Texture)[] = [];
  const track = <X extends T.BufferGeometry | T.Material | T.Texture>(x: X): X => {
    disposables.push(x);
    return x;
  };

  // Commercial PBR Material Palette
  const darkObsidian = track(
    new T.MeshStandardMaterial({ color: 0x111726, roughness: 0.34, metalness: 0.68 })
  );
  const gunmetal = track(
    new T.MeshStandardMaterial({ color: 0x26344d, roughness: 0.38, metalness: 0.62 })
  );
  const elecBlue = track(
    new T.MeshStandardMaterial({ color: 0x1254f5, roughness: 0.24, metalness: 0.45 })
  );
  const copperCoil = track(
    new T.MeshStandardMaterial({
      color: 0xe68a2e,
      emissive: 0x7c3408,
      emissiveIntensity: 0.24,
      roughness: 0.28,
      metalness: 0.82,
    })
  );
  const cautionYellow = track(
    new T.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xca8a04,
      emissiveIntensity: 0.32,
      roughness: 0.24,
      metalness: 0.52,
    })
  );
  const cyanArcMat = track(
    new T.MeshStandardMaterial({
      color: 0xe0fbff,
      emissive: 0x22e3ff,
      emissiveIntensity: 2.0,
      roughness: 0.12,
    })
  );
  const yellowArcMat = track(
    new T.MeshStandardMaterial({
      color: 0xfef9c3,
      emissive: 0xfacc15,
      emissiveIntensity: 1.85,
      roughness: 0.12,
    })
  );
  const plasmaGlowMat = track(
    new T.MeshBasicMaterial({
      color: 0x38e8ff,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: T.DoubleSide,
    })
  );
  const glassDomeMat = track(
    new T.MeshPhysicalMaterial({
      color: 0x93c5fd,
      roughness: 0.1,
      metalness: 0.05,
      transparent: true,
      opacity: 0.26,
      depthWrite: false,
    })
  );

  const add = (
    geom: T.BufferGeometry,
    mat: T.Material,
    x: number,
    y: number,
    z: number,
    parent: T.Object3D = group
  ) => {
    track(geom);
    const m = new T.Mesh(geom, mat);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };

  const sparks: T.Mesh[] = [];
  const spinningRings: { mesh: T.Object3D; ax: number; ay: number; az: number }[] = [];
  const floatingPylons: { group: T.Group; baseY: number; phase: number }[] = [];

  // =========================================================================
  // 1. MONUMENTAL "FREE ELECTRIC" TESLA SKY GATEWAY (0, 64.0, -19.0)
  // =========================================================================
  const gate = new T.Group();
  gate.position.set(0, ELECTRIC_DOOR_Y, -19.0);
  group.add(gate);

  // Illuminated High-Voltage Caution Chevron Runway Mat flush on elec-bridge
  const chevronTex = track(
    makeCanvasSign(512, 512, (ctx, w, h) => {
      ctx.fillStyle = '#0c1629';
      ctx.fillRect(0, 0, w, h);
      // Glowing cyan side runners
      ctx.fillStyle = '#22e3ff';
      ctx.fillRect(18, 0, 22, h);
      ctx.fillRect(w - 40, 0, 22, h);
      // Bold forward-pointing glowing yellow/cyan chevrons
      for (let i = 0; i < 4; i++) {
        const cy = 78 + i * 116;
        ctx.strokeStyle = i % 2 === 0 ? '#facc15' : '#38e8ff';
        ctx.lineWidth = 24;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(116, cy + 44);
        ctx.lineTo(w / 2, cy - 28);
        ctx.lineTo(w - 116, cy + 44);
        ctx.stroke();
      }
    })
  );
  const runwayMat = track(new T.MeshBasicMaterial({ map: chevronTex, toneMapped: false }));
  const runway = add(new T.PlaneGeometry(3.85, 4.9), runwayMat, 0, 0.025, -0.5, gate);
  runway.rotation.x = -Math.PI / 2;

  // Twin Armored Side Pillars + Rising Copper/Cobalt Tesla Spires + Spinning Collector Orbs!
  for (const side of [-1, 1]) {
    const px = side * 2.65;
    // Heavy beveled pedestal foot
    add(new RoundedBoxGeometry(1.12, 0.56, 1.18, 2, 0.09), cautionYellow, px, 0.28, 0, gate);
    add(new RoundedBoxGeometry(0.92, 0.24, 0.96, 2, 0.05), darkObsidian, px, 0.64, 0, gate);
    // Main column housing + ribbed cobalt armor plates
    add(new RoundedBoxGeometry(0.78, 4.2, 0.82, 2, 0.08), darkObsidian, px, 2.8, 0, gate);
    add(new RoundedBoxGeometry(0.28, 3.7, 0.14, 2, 0.04), elecBlue, px, 2.8, 0.44, gate);
    add(new RoundedBoxGeometry(0.28, 3.7, 0.14, 2, 0.04), elecBlue, px, 2.8, -0.44, gate);
    // 5 Copper & Glowing Cyan Tesla Transformer Rings per pillar
    for (let k = 0; k < 5; k++) {
      const coil = add(
        new T.TorusGeometry(0.50, 0.055, 8, 22),
        k % 2 === 0 ? cyanArcMat : copperCoil,
        px,
        1.25 + k * 0.78,
        0,
        gate
      );
      coil.rotation.x = Math.PI / 2;
    }
    // Upper Spire Crown + Copper Coil Spire + Glowing Collector Orb + Spinning Gyro!
    add(new RoundedBoxGeometry(0.96, 0.36, 0.96, 2, 0.06), elecBlue, px, 5.0, 0, gate);
    add(new T.CylinderGeometry(0.18, 0.34, 1.55, 14), gunmetal, px, 5.95, 0, gate);
    for (let c = 0; c < 3; c++) {
      const spRing = add(
        new T.TorusGeometry(0.32 - c * 0.04, 0.04, 8, 18),
        copperCoil,
        px,
        5.55 + c * 0.36,
        0,
        gate
      );
      spRing.rotation.x = Math.PI / 2;
    }
    add(new T.SphereGeometry(0.34, 18, 14), cyanArcMat, px, 6.95, 0, gate);
    const gyro = add(new T.TorusGeometry(0.56, 0.045, 8, 24), cautionYellow, px, 6.95, 0, gate);
    spinningRings.push({ mesh: gyro, ax: 1.8 * side, ay: 2.3, az: 0.9 });
  }

  // Grand Armored Top Header Frame ("FREE ELECTRIC") — strictly stepped Z (zero Z-fighting!)
  const headerY = 5.45;
  add(new RoundedBoxGeometry(6.55, 1.58, 0.68, 2, 0.09), cautionYellow, 0, headerY, 0, gate);
  add(new RoundedBoxGeometry(6.14, 1.26, 0.84, 2, 0.07), darkObsidian, 0, headerY, 0, gate);
  add(new RoundedBoxGeometry(5.8, 0.24, 0.92, 2, 0.05), elecBlue, 0, headerY + 0.82, 0, gate);
  add(new RoundedBoxGeometry(5.8, 0.20, 0.90, 2, 0.04), elecBlue, 0, headerY - 0.80, 0, gate);

  // Backlit High-Resolution "FREE ELECTRIC" Sign on BOTH Front (+Z) and Back (-Z)!
  const signTex = track(
    makeCanvasSign(1024, 256, (ctx, w, h) => {
      const bg = ctx.createLinearGradient(0, 0, 0, h);
      bg.addColorStop(0, '#071022');
      bg.addColorStop(1, '#0d1f42');
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, w, h);

      // Subtle electric grid lines
      ctx.strokeStyle = 'rgba(56, 232, 255, 0.14)';
      ctx.lineWidth = 2;
      for (let gx = 40; gx < w; gx += 48) {
        ctx.beginPath();
        ctx.moveTo(gx, 0);
        ctx.lineTo(gx, h);
        ctx.stroke();
      }
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 12;
      ctx.strokeRect(10, 10, w - 20, h - 20);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = '900 124px "Space Grotesk", Arial, sans-serif';
      ctx.lineWidth = 18;
      ctx.strokeStyle = '#07132c';
      ctx.strokeText('FREE ELECTRIC', w / 2, 104, 920);
      const grad = ctx.createLinearGradient(0, 24, 0, 178);
      grad.addColorStop(0, '#fef08a');
      grad.addColorStop(0.5, '#38e8ff');
      grad.addColorStop(1, '#3b82f6');
      ctx.fillStyle = grad;
      ctx.fillText('FREE ELECTRIC', w / 2, 104, 920);

      ctx.fillStyle = '#facc15';
      ctx.font = '800 42px "Space Grotesk", Arial, sans-serif';
      ctx.fillText('⚡ HIGH-VOLTAGE SKY PARKOUR · FREE TASER ⚡', w / 2, 200, 930);
    })
  );
  const signMat = track(new T.MeshBasicMaterial({ map: signTex, toneMapped: false }));
  add(new T.PlaneGeometry(5.72, 1.08), signMat, 0, headerY, 0.46, gate);
  const signBack = add(new T.PlaneGeometry(5.72, 1.08), signMat, 0, headerY, -0.46, gate);
  signBack.rotation.y = Math.PI;

  // =========================================================================
  // 2. EXPRESSIVE 3D ELECTROCUTED CHARACTER FIGURINE ON TOP OF THE GATE!
  // =========================================================================
  const zappedFig = new T.Group();
  zappedFig.position.set(1.55, headerY + 0.96, 0.14);
  zappedFig.scale.setScalar(1.16);
  gate.add(zappedFig);

  const figBodyMat = track(
    new T.MeshStandardMaterial({
      color: 0x0b1224,
      emissive: 0x1d4ed8,
      emissiveIntensity: 0.85,
      roughness: 0.28,
    })
  );
  const figBoneMat = track(
    new T.MeshStandardMaterial({
      color: 0xffffff,
      emissive: 0xe0fbff,
      emissiveIntensity: 1.85,
      roughness: 0.12,
    })
  );
  const figHairMat = track(
    new T.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0xeab308,
      emissiveIntensity: 0.65,
      roughness: 0.25,
    })
  );

  // Figurine legs & boots
  for (const sx of [-0.16, 0.16]) {
    const leg = add(
      new RoundedBoxGeometry(0.18, 0.58, 0.18, 2, 0.04),
      figBodyMat,
      sx,
      0.29,
      0,
      zappedFig
    );
    leg.rotation.z = sx * -0.55;
  }
  // Torso + Flashing Cartoon X-Ray Skeleton Ribcage & Skull Overlay!
  add(new RoundedBoxGeometry(0.56, 0.60, 0.28, 2, 0.06), figBodyMat, 0, 0.86, 0, zappedFig);
  const figBones = new T.Group();
  add(new T.BoxGeometry(0.08, 0.46, 0.32), figBoneMat, 0, 0.86, 0, figBones);
  for (const ry of [0.71, 0.84, 0.97]) {
    add(new T.BoxGeometry(0.38, 0.062, 0.33), figBoneMat, 0, ry, 0, figBones);
  }
  // Skull teeth flash bar on face
  add(new T.BoxGeometry(0.22, 0.08, 0.06), figBoneMat, 0, 1.24, 0.23, figBones);
  zappedFig.add(figBones);

  // Splayed electrocuted arms
  for (const sx of [-1, 1]) {
    const arm = add(
      new RoundedBoxGeometry(0.16, 0.54, 0.16, 2, 0.04),
      figBodyMat,
      sx * 0.48,
      1.04,
      0,
      zappedFig
    );
    arm.rotation.z = sx * 1.18;
  }
  // Head + wide shocked eyes + 9 wild bright-yellow electrocuted hair bolts!
  add(new T.CylinderGeometry(0.25, 0.24, 0.38, 16), figBodyMat, 0, 1.37, 0, zappedFig);
  for (const sx of [-0.088, 0.088]) {
    add(new T.SphereGeometry(0.06, 10, 8), figBoneMat, sx, 1.42, 0.23, zappedFig);
  }
  for (let i = -4; i <= 4; i++) {
    const spike = add(
      new T.ConeGeometry(0.065, 0.38 + (i % 2 === 0 ? 0.12 : 0), 6),
      figHairMat,
      i * 0.064,
      1.66 + (4 - Math.abs(i)) * 0.028,
      (i % 2) * 0.05,
      zappedFig
    );
    spike.rotation.z = -i * 0.24;
  }

  // Mini glowing Electric Taser Trophy perched on the LEFT side of the top header to balance the Figurine!
  const headerTaser = toolModel('taser');
  headerTaser.scale.setScalar(1.85);
  headerTaser.position.set(-1.65, headerY + 1.45, 0.14);
  gate.add(headerTaser);
  const headerTaserHalo = add(
    new T.TorusGeometry(0.68, 0.045, 8, 24),
    cyanArcMat,
    -1.65,
    headerY + 1.45,
    0.14,
    gate
  );
  spinningRings.push({ mesh: headerTaserHalo, ax: 1.5, ay: 2.2, az: 0.7 });

  // Crackling high-voltage arcs leaping between the twin Tesla spires, across the sign & around the figurine!
  const gateArcSpecs: [T.Vector3, T.Vector3, boolean][] = [
    [new T.Vector3(-2.65, 6.95, 0), new T.Vector3(2.65, 6.95, 0), true],
    [new T.Vector3(-2.65, 6.85, 0.15), new T.Vector3(-1.65, headerY + 1.45, 0.15), false],
    [new T.Vector3(2.65, 6.85, 0.15), new T.Vector3(1.55, headerY + 2.2, 0.15), true],
    [new T.Vector3(-2.65, 1.2, 0.48), new T.Vector3(-2.65, 4.7, 0.48), true],
    [new T.Vector3(2.65, 1.2, 0.48), new T.Vector3(2.65, 4.7, 0.48), false],
    [new T.Vector3(0.85, headerY + 1.1, 0.25), new T.Vector3(2.25, headerY + 2.4, 0.25), false],
  ];
  for (const [a, b, isCyan] of gateArcSpecs) {
    sparks.push(
      add(createLightningBoltGeometry(a, b, 7, 0.24, 0.048), isCyan ? cyanArcMat : yellowArcMat, 0, 0, 0, gate)
    );
  }

  const gateLight = new T.PointLight(0x38e8ff, 1.8, 18, 1.4);
  gateLight.position.set(0, 3.4, 1.2);
  gate.add(gateLight);

  // =========================================================================
  // 3. AERIAL SKY CORRIDOR — HOVER THRUSTER PODS, SKY PYLONS & GIANT ENERGY RING!
  // =========================================================================
  // Underside Anti-Gravity Thruster Pods mounted strictly BELOW static sky platforms (zero collisions!)
  const staticPods: [number, number, number, number][] = [
    [0, ELECTRIC_DOOR_Y - 0.72, -19.5, 1.55],
    [0, ELECTRIC_DOOR_Y - 0.38, -26.8, 0.72],
    [-2.1, ELECTRIC_DOOR_Y + 0.10, -32.6, 0.88],
    [2.1, ELECTRIC_DOOR_Y + 0.60, -36.9, 0.84],
    [0, ELECTRIC_DOOR_Y + 2.34, -53.8, 0.68],
  ];
  for (const [px, py, pz, r] of staticPods) {
    add(new T.CylinderGeometry(r * 0.92, r * 0.56, 0.42, 12), gunmetal, px, py - 0.22, pz);
    const hoverRing = add(new T.TorusGeometry(r * 0.62, 0.055, 8, 20), cyanArcMat, px, py - 0.44, pz);
    hoverRing.rotation.x = Math.PI / 2;
    const cone = add(new T.ConeGeometry(r * 0.44, 1.15, 12, 1, true), plasmaGlowMat, px, py - 1.02, pz);
    cone.rotation.x = Math.PI;
  }

  // 4 Pairs of Floating High-Voltage Tesla Sky Pylons flanking the exterior parkour corridor!
  const pylonZList = [-26.5, -35.0, -44.0, -52.0];
  for (let idx = 0; idx < pylonZList.length; idx++) {
    const pz = pylonZList[idx];
    const baseY = ELECTRIC_DOOR_Y + 0.8 + idx * 0.75;

    for (const side of [-1, 1]) {
      const pylon = new T.Group();
      pylon.position.set(side * 6.5, baseY, pz);
      group.add(pylon);
      floatingPylons.push({ group: pylon, baseY, phase: idx * 1.3 + (side > 0 ? 0.6 : 0) });

      // Sleek matte-black & cobalt floating pylon body
      add(new T.CylinderGeometry(0.32, 0.48, 3.6, 8), darkObsidian, 0, 1.2, 0, pylon);
      add(new T.CylinderGeometry(0.42, 0.36, 0.7, 8), elecBlue, 0, 2.75, 0, pylon);
      // Copper transformer rings
      for (let r = 0; r < 3; r++) {
        const ring = add(new T.TorusGeometry(0.52 - r * 0.05, 0.05, 8, 16), copperCoil, 0, 1.1 + r * 0.65, 0, pylon);
        ring.rotation.x = Math.PI / 2;
      }
      // Top glowing plasma orb beacon
      add(new T.SphereGeometry(0.36, 14, 12), idx % 2 === 0 ? cyanArcMat : yellowArcMat, 0, 3.48, 0, pylon);
      // Bottom anti-gravity hover engine + plasma plume
      add(new T.CylinderGeometry(0.45, 0.22, 0.55, 8), gunmetal, 0, -0.82, 0, pylon);
      const plume = add(new T.ConeGeometry(0.34, 1.4, 10, 1, true), plasmaGlowMat, 0, -1.75, 0, pylon);
      plume.rotation.x = Math.PI;
    }

    // Overhead crackling lightning arc bridging Left Pylon <-> Right Pylon high above the parkour!
    const arcY = baseY + 3.5;
    sparks.push(
      add(
        createLightningBoltGeometry(new T.Vector3(-6.4, arcY, pz), new T.Vector3(6.4, arcY, pz), 9, 0.38, 0.055),
        idx % 2 === 0 ? cyanArcMat : yellowArcMat,
        0,
        0,
        0,
        group
      )
    );
  }

  // Dramatic Giant Rotating High-Voltage Sky Ring framing the mid-course moving shuttle (z = -41.5)!
  const midRingGroup = new T.Group();
  midRingGroup.position.set(0, ELECTRIC_DOOR_Y + 3.0, -41.5);
  group.add(midRingGroup);
  add(new T.TorusGeometry(5.1, 0.24, 10, 40), darkObsidian, 0, 0, 0, midRingGroup);
  add(new T.TorusGeometry(4.82, 0.08, 8, 40), cyanArcMat, 0, 0, 0, midRingGroup);
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const node = add(
      new RoundedBoxGeometry(0.55, 0.38, 0.48, 2, 0.05),
      k % 2 === 0 ? cautionYellow : elecBlue,
      Math.cos(a) * 5.1,
      Math.sin(a) * 5.1,
      0,
      midRingGroup
    );
    node.rotation.z = a;
  }
  spinningRings.push({ mesh: midRingGroup, ax: 0, ay: 0, az: 0.42 });

  // =========================================================================
  // 4. GRAND TESLA VAULT REWARD SANCTUARY (elec-prize-island at 0, 67.15, -59.5)
  // =========================================================================
  const islandTopY = ELECTRIC_PRIZE_POS[1]; // 67.15
  const sanctuary = new T.Group();
  sanctuary.position.set(0, islandTopY, -59.5);
  group.add(sanctuary);

  // Massive underside Anti-Gravity Sky Core beneath the 7.4m x 6.8m sanctuary island
  add(new T.CylinderGeometry(3.2, 1.9, 1.35, 12), darkObsidian, 0, -1.55, 0, sanctuary);
  add(new T.CylinderGeometry(2.2, 1.4, 0.55, 12), elecBlue, 0, -2.35, 0, sanctuary);
  const coreRing = add(new T.TorusGeometry(2.55, 0.14, 10, 32), cyanArcMat, 0, -1.8, 0, sanctuary);
  coreRing.rotation.x = Math.PI / 2;
  const corePlume = add(new T.ConeGeometry(1.5, 3.6, 16, 1, true), plasmaGlowMat, 0, -4.3, 0, sanctuary);
  corePlume.rotation.x = Math.PI;

  // Illuminated Perimeter Circuit Floor Trim (leaving the +Z entry open!)
  const railMat = elecBlue;
  add(new RoundedBoxGeometry(0.24, 0.28, 6.7, 2, 0.04), railMat, -3.58, 0.14, 0, sanctuary);
  add(new RoundedBoxGeometry(0.24, 0.28, 6.7, 2, 0.04), railMat, 3.58, 0.14, 0, sanctuary);
  add(new RoundedBoxGeometry(7.35, 0.28, 0.24, 2, 0.04), railMat, 0, 0.14, -3.28, sanctuary);
  // Subtle glowing energy strips along side edges
  add(new T.BoxGeometry(0.08, 0.06, 6.4), cyanArcMat, -3.42, 0.04, 0, sanctuary);
  add(new T.BoxGeometry(0.08, 0.06, 6.4), cyanArcMat, 3.42, 0.04, 0, sanctuary);

  // 4 Corner Tesla Coil Towers firing arcs upward into a hovering Crown Energy Halo!
  const cornerCoords: [number, number][] = [
    [-3.35, 3.05],
    [3.35, 3.05],
    [-3.35, -3.05],
    [3.35, -3.05],
  ];
  for (let i = 0; i < cornerCoords.length; i++) {
    const [cx, cz] = cornerCoords[i];
    add(new RoundedBoxGeometry(0.68, 0.42, 0.68, 2, 0.06), cautionYellow, cx, 0.21, cz, sanctuary);
    add(new T.CylinderGeometry(0.18, 0.28, 3.2, 12), darkObsidian, cx, 1.95, cz, sanctuary);
    for (let k = 0; k < 4; k++) {
      const cRing = add(
        new T.TorusGeometry(0.32 - k * 0.03, 0.04, 8, 16),
        k % 2 === 0 ? copperCoil : cyanArcMat,
        cx,
        1.15 + k * 0.62,
        cz,
        sanctuary
      );
      cRing.rotation.x = Math.PI / 2;
    }
    add(new T.SphereGeometry(0.28, 14, 12), cyanArcMat, cx, 3.72, cz, sanctuary);
    // Arc from corner Tesla orb to central overhead Crown Halo
    sparks.push(
      add(
        createLightningBoltGeometry(new T.Vector3(cx, 3.72, cz), new T.Vector3(0, 4.65, 0.7), 6, 0.22, 0.042),
        i % 2 === 0 ? cyanArcMat : yellowArcMat,
        0,
        0,
        0,
        sanctuary
      )
    );
  }
  const crownHalo = add(new T.TorusGeometry(1.75, 0.09, 10, 36), cautionYellow, 0, 4.65, 0.7, sanctuary);
  crownHalo.rotation.x = Math.PI / 2;
  const crownInner = add(new T.TorusGeometry(1.45, 0.055, 8, 36), cyanArcMat, 0, 4.65, 0.7, sanctuary);
  crownInner.rotation.x = Math.PI / 2;
  spinningRings.push({ mesh: crownHalo, ax: 0, ay: 0, az: 1.1 });

  // Multi-Tiered Glass & Gold Electric Taser Prize Containment Pedestal at ELECTRIC_PRIZE_POS
  const prizeGroup = new T.Group();
  prizeGroup.position.set(ELECTRIC_PRIZE_POS[0], ELECTRIC_PRIZE_POS[1], ELECTRIC_PRIZE_POS[2]);
  group.add(prizeGroup);

  add(new T.CylinderGeometry(1.55, 1.8, 0.24, 28), darkObsidian, 0, 0.12, 0, prizeGroup);
  add(new T.CylinderGeometry(1.32, 1.44, 0.18, 28), elecBlue, 0, 0.33, 0, prizeGroup);
  add(new T.CylinderGeometry(1.08, 1.18, 0.12, 28), cautionYellow, 0, 0.48, 0, prizeGroup);
  const prizeRing = add(new T.TorusGeometry(1.44, 0.075, 10, 36), cyanArcMat, 0, 0.44, 0, prizeGroup);
  prizeRing.rotation.x = Math.PI / 2;

  // Translucent protective glass energy cylinder around hovering Taser
  add(new T.CylinderGeometry(1.02, 1.02, 2.2, 24, 1, true), glassDomeMat, 0, 1.64, 0, prizeGroup);

  const taserDisplay = toolModel('taser');
  taserDisplay.scale.setScalar(2.35);
  taserDisplay.position.set(0, 1.72, 0);
  prizeGroup.add(taserDisplay);

  const prizeArcRingA = add(new T.TorusGeometry(1.12, 0.048, 8, 32), cyanArcMat, 0, 1.72, 0, prizeGroup);
  const prizeArcRingB = add(new T.TorusGeometry(0.92, 0.04, 8, 32), cautionYellow, 0, 1.72, 0, prizeGroup);
  spinningRings.push({ mesh: prizeArcRingA, ax: 1.9, ay: 1.4, az: 0.6 });
  spinningRings.push({ mesh: prizeArcRingB, ax: -1.3, ay: 2.1, az: -0.9 });

  const prizeLight = new T.PointLight(0x38e8ff, 2.0, 16, 1.4);
  prizeLight.position.set(0, 2.0, 0);
  prizeGroup.add(prizeLight);

  // Floating Crisp Static "CLAIM FREE ELECTRIC TASER" Sign above pedestal
  const claimTex = track(
    makeCanvasSign(768, 192, (ctx, w, h) => {
      ctx.fillStyle = '#081326';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 10;
      ctx.strokeRect(8, 8, w - 16, h - 16);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#38e8ff';
      ctx.font = '900 66px "Space Grotesk", Arial, sans-serif';
      ctx.fillText('⚡ FREE ELECTRIC TASER ⚡', w / 2, 74, 710);
      ctx.fillStyle = '#fef08a';
      ctx.font = '800 36px "Space Grotesk", Arial, sans-serif';
      ctx.fillText('WALK HERE TO UNLOCK · WORKS EVERYWHERE', w / 2, 142, 710);
    })
  );
  const claimMat = track(new T.MeshBasicMaterial({ map: claimTex, toneMapped: false }));
  add(new RoundedBoxGeometry(3.4, 0.92, 0.14, 2, 0.04), darkObsidian, 0, 3.45, -0.1, prizeGroup);
  add(new T.PlaneGeometry(3.22, 0.80), claimMat, 0, 3.45, -0.01, prizeGroup);

  // Grand Sculpted Return-to-Tower Portal Arch at ELECTRIC_RETURN_POS ([0, 67.15, -61.2])
  const retGroup = new T.Group();
  retGroup.position.set(ELECTRIC_RETURN_POS[0], ELECTRIC_RETURN_POS[1], ELECTRIC_RETURN_POS[2]);
  group.add(retGroup);

  const retBase = add(new T.TorusGeometry(1.25, 0.09, 10, 32), cautionYellow, 0, 0.09, 0, retGroup);
  retBase.rotation.x = Math.PI / 2;
  const retFloorGlow = add(new T.CircleGeometry(1.16, 32), cyanArcMat, 0, 0.04, 0, retGroup);
  retFloorGlow.rotation.x = -Math.PI / 2;
  // Sculpted return portal arch framing the warp pad
  const retArch = add(new T.TorusGeometry(1.42, 0.14, 10, 30, Math.PI), elecBlue, 0, 1.35, -0.65, retGroup);
  void retArch;
  const retArchTrim = add(new T.TorusGeometry(1.24, 0.05, 8, 28, Math.PI), cyanArcMat, 0, 1.35, -0.65, retGroup);
  void retArchTrim;
  for (const sx of [-1.42, 1.42]) {
    add(new T.CylinderGeometry(0.15, 0.2, 1.35, 10), darkObsidian, sx, 0.68, -0.65, retGroup);
  }
  const retVortex = add(new T.CircleGeometry(1.18, 28), plasmaGlowMat, 0, 1.35, -0.65, retGroup);
  spinningRings.push({ mesh: retVortex, ax: 0, ay: 0, az: 1.8 });

  const retSignTex = track(
    makeCanvasSign(512, 128, (ctx, w, h) => {
      ctx.fillStyle = '#091529';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#38e8ff';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillStyle = '#facc15';
      ctx.font = '900 50px "Space Grotesk", Arial, sans-serif';
      ctx.fillText('RETURN TO FLOOR 3', w / 2, 66, 470);
    })
  );
  const retSignMat = track(new T.MeshBasicMaterial({ map: retSignTex, toneMapped: false }));
  add(new RoundedBoxGeometry(2.3, 0.56, 0.14, 2, 0.04), darkObsidian, 0, 3.05, -0.65, retGroup);
  add(new T.PlaneGeometry(2.14, 0.46), retSignMat, 0, 3.05, -0.56, retGroup);

  return {
    group,
    tick(t: number) {
      // Rapid cartoon electrocution vibration on the gate figurine + flashing skeleton!
      zappedFig.position.x = 1.55 + Math.sin(t * 56) * 0.075;
      zappedFig.rotation.z = Math.sin(t * 48) * 0.13;
      figBones.visible = Math.sin(t * 38) > 0;

      // Floating header Taser spin
      headerTaser.rotation.y = t * 1.9;
      headerTaser.position.y = headerY + 1.45 + Math.sin(t * 3.1) * 0.12;

      // Flickering crackling lightning bolts
      for (let idx = 0; idx < sparks.length; idx++) {
        const s = sparks[idx];
        s.visible = Math.sin(t * (17 + (idx % 5) * 5) + idx * 1.7) > -0.22;
        s.scale.y = 0.92 + Math.sin(t * 30 + idx) * 0.1;
      }

      // Gently hovering flanking Sky Tesla Pylons
      for (let i = 0; i < floatingPylons.length; i++) {
        const fp = floatingPylons[i];
        fp.group.position.y = fp.baseY + Math.sin(t * 1.65 + fp.phase) * 0.34;
      }

      // Spinning gyro rings, mid-course gate ring, crown halo & vortex
      for (let i = 0; i < spinningRings.length; i++) {
        const r = spinningRings[i];
        if (r.ax) r.mesh.rotation.x = t * r.ax;
        if (r.ay) r.mesh.rotation.y = t * r.ay;
        if (r.az) r.mesh.rotation.z = t * r.az;
      }

      // Floating spinning Free Electric Taser prize
      taserDisplay.position.y = 1.74 + Math.sin(t * 2.6) * 0.16;
      taserDisplay.rotation.y = t * 1.5;
      gateLight.intensity = 1.45 + Math.sin(t * 15) * 0.4;
      prizeLight.intensity = 1.75 + Math.sin(t * 11) * 0.35;
    },
    dispose() {
      disposables.forEach((d) => d.dispose());
    },
  };
}
