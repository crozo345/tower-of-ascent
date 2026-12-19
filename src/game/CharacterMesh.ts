import * as THREE from 'three';
import type { CharacterId, CharacterSkin } from '../types/game';
import { CHARACTER_SKINS } from './constants';
import { summit } from './assets/Summit';
import { createLightningBoltGeometry } from '../social/ElectricObbyBuilder';
import type { CharacterOutfit } from './outfit';
import { attachModularOutfitLayer, type OutfitVisualController } from './OutfitLayer';

export const runnerPortraits: Partial<Record<CharacterId, string>> = {};

interface CharacterRig {
  group: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  hairBounceGroup: THREE.Group;
  backHairSway?: THREE.Group;
  leftShoulder: THREE.Group;
  leftForearm: THREE.Group;
  rightShoulder: THREE.Group;
  rightForearm: THREE.Group;
  leftHip: THREE.Group;
  leftShin: THREE.Group;
  rightHip: THREE.Group;
  rightShin: THREE.Group;
  primaryFlashMat: THREE.MeshStandardMaterial;
  baseStaticMeshes?: THREE.Object3D[];
  outfitLayer?: OutfitVisualController;
}

/**
 * Generates a real sculpted tapered 3D hair ribbon/lock mesh along a 3D curve!
 * Uses a sleek diamond/lenticular cross-section that tapers cleanly to a sharp, silky tip
 * (zero ugly round capsule/sausage ends!).
 */
function createTaperedHairLock(
  points: [number, number, number][],
  maxWidth: number,
  maxThickness: number,
  segments = 14
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(
    points.map((p) => new THREE.Vector3(p[0], p[1], p[2]))
  );
  const frames = curve.computeFrenetFrames(segments, false);
  const ringSides = 16;
  const tones: number[] = [];

  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const binormal = new THREE.Vector3();
  const vertex = new THREE.Vector3();

  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    curve.getPointAt(t, pt);
    normal.copy(frames.normals[i]);
    binormal.copy(frames.binormals[i]);

    // Keep the locks broad through the bend, then round off their ends.
    const rootEase = Math.min(1, t * 5 + 0.42);
    const tipTaper = Math.pow(1 - t ** 5, 0.42);
    const w = maxWidth * rootEase * tipTaper;
    const h = maxThickness * rootEase * tipTaper;

    for (let s = 0; s < ringSides; s++) {
      const a = (s / ringSides) * Math.PI * 2;
      const streak = (1 + Math.cos(5 * a + t * 0.6)) * 0.5;
      const shine = Math.exp(-(((t - 0.44 - 0.08 * Math.sin(a)) / 0.18) ** 2));
      const value = (0.48 + 0.68 * streak + shine * (0.45 + streak)) * (1 - 0.44 * t ** 3);
      tones.push(value, value * (0.72 + shine * 0.58), value * 0.7);
      const cx = Math.cos(a) * w;
      const cy = Math.sin(a) * h;

      vertex
        .copy(pt)
        .addScaledVector(binormal, cx)
        .addScaledVector(normal, cy);
      positions.push(vertex.x, vertex.y, vertex.z);
      uvs.push(s / ringSides, t);
    }
  }

  for (let i = 0; i < segments; i++) {
    for (let s = 0; s < ringSides; s++) {
      const nextS = (s + 1) % ringSides;
      const a = i * ringSides + s;
      const b = i * ringSides + nextS;
      const c = (i + 1) * ringSides + nextS;
      const d = (i + 1) * ringSides + s;
      // The cross section runs from binormal to normal: wind outwards.
      indices.push(a, d, b);
      if (i < segments - 1) indices.push(b, d, c);
    }
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geom.setAttribute('color', new THREE.Float32BufferAttribute(tones, 3));
  geom.setIndex(indices);
  geom.computeVertexNormals();
  return geom;
}

/**
 * Generates a smooth, clean hair cap shell covering ONLY the upper skull & back of the head,
 * explicitly cropped well ABOVE the eyes so the face is NEVER covered or clipped!
 */
function createCleanHairCap(radius: number): THREE.BufferGeometry {
  // Partial sphere dome covering top crown down to just above brow line (~62 deg from zenith)
  const geom = new THREE.SphereGeometry(
    radius,
    24,
    14,
    0,
    Math.PI * 2,
    0,
    Math.PI * 0.44
  );
  return geom;
}

function createFaceTexture(isGirl: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d')!;

  // Clean warm fair skin tone
  ctx.fillStyle = '#f4f0eb';
  ctx.fillRect(0, 0, 512, 512);

  // Soft rosy blush on cheeks
  const cheek = (x: number, y: number, alpha: number) => {
    const g = ctx.createRadialGradient(x, y, 6, x, y, 42);
    g.addColorStop(0, `rgba(244, 114, 182, ${alpha})`);
    g.addColorStop(1, 'rgba(244, 114, 182, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, 42, 0, Math.PI * 2);
    ctx.fill();
  };
  cheek(154, 306, isGirl ? 0.34 : 0.16);
  cheek(358, 306, isGirl ? 0.34 : 0.16);

  // Clean expressive eyebrows positioned cleanly above eyes (well below hairline!)
  ctx.strokeStyle = isGirl ? '#8a3210' : '#57280a';
  ctx.lineWidth = isGirl ? 8 : 10;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(156, 200);
  ctx.quadraticCurveTo(192, 186, 224, 198);
  ctx.moveTo(288, 198);
  ctx.quadraticCurveTo(320, 186, 356, 200);
  ctx.stroke();

  // Subtle cute eyelashes for Maya
  if (isGirl) {
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(166, 232);
    ctx.lineTo(148, 220);
    ctx.moveTo(164, 248);
    ctx.lineTo(150, 244);
    ctx.moveTo(346, 232);
    ctx.lineTo(364, 220);
    ctx.moveTo(348, 248);
    ctx.lineTo(362, 244);
    ctx.stroke();
  }

  // Crisp bright stylized eyes centered comfortably in middle of face
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.ellipse(192, 254, isGirl ? 22 : 20, isGirl ? 32 : 30, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(320, 254, isGirl ? 22 : 20, isGirl ? 32 : 30, 0, 0, Math.PI * 2);
  ctx.fill();

  // Warm eye shimmer
  ctx.fillStyle = isGirl ? '#38bdf8' : '#64748b';
  ctx.globalAlpha = 0.28;
  ctx.beginPath();
  ctx.arc(192, 268, 12, 0, Math.PI * 2);
  ctx.arc(320, 268, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;

  // Dual crisp white catchlights
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(184, 240, 7.5, 0, Math.PI * 2);
  ctx.arc(312, 240, 7.5, 0, Math.PI * 2);
  ctx.arc(200, 264, 3.6, 0, Math.PI * 2);
  ctx.arc(328, 264, 3.6, 0, Math.PI * 2);
  ctx.fill();

  // Cheerful friendly smile
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 13;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.arc(256, 294, 58, 0.2 * Math.PI, 0.8 * Math.PI);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBoyTorsoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = '#141822';
  ctx.fillRect(0, 0, 256, 256);

  ctx.fillStyle = '#242c3d';
  ctx.fillRect(4, 0, 14, 256);
  ctx.fillRect(238, 0, 14, 256);

  // Vibrant cobalt graphic tee
  const teeGrad = ctx.createLinearGradient(0, 0, 0, 256);
  teeGrad.addColorStop(0, '#38bdf8');
  teeGrad.addColorStop(0.35, '#1d7cd6');
  teeGrad.addColorStop(1, '#144c8a');
  ctx.fillStyle = teeGrad;
  ctx.fillRect(72, 0, 112, 256);

  // Clean stylized emblem
  ctx.fillStyle = '#090e1a';
  ctx.beginPath();
  ctx.arc(108, 128, 15, 0, Math.PI * 2);
  ctx.arc(152, 128, 15, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#090e1a';
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(96, 118);
  ctx.lineTo(126, 96);
  ctx.lineTo(156, 118);
  ctx.lineTo(124, 128);
  ctx.closePath();
  ctx.stroke();

  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(71, 0);
  ctx.lineTo(71, 256);
  ctx.moveTo(185, 0);
  ctx.lineTo(185, 256);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createGirlTorsoTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;

  // Cream & soft grey horizontal-striped inner top
  ctx.fillStyle = '#f2f0ec';
  ctx.fillRect(0, 0, 256, 256);
  ctx.fillStyle = '#cfccc6';
  for (let y = 16; y < 256; y += 26) {
    ctx.fillRect(0, y, 256, 10);
  }

  // Open cropped blue denim jacket panels (clean hem, zero Z-fighting!)
  const denimGrad = ctx.createLinearGradient(0, 0, 0, 212);
  denimGrad.addColorStop(0, '#1c72b8');
  denimGrad.addColorStop(1, '#0e4778');
  ctx.fillStyle = denimGrad;
  ctx.fillRect(0, 0, 74, 212);
  ctx.fillRect(182, 0, 74, 212);

  // Denim pockets & subtle gold stitching
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(14, 68, 44, 42);
  ctx.strokeRect(198, 68, 44, 42);

  // Silver jacket buttons
  ctx.fillStyle = '#e2e8f0';
  for (const by of [44, 96, 148, 194]) {
    ctx.beginPath();
    ctx.arc(64, by, 4, 0, Math.PI * 2);
    ctx.arc(192, by, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFabricTexture(baseHex: string, speckHex: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 128, 128);
  ctx.fillStyle = speckHex;
  for (let y = 0; y < 128; y += 6) {
    for (let x = y % 12 === 0 ? 0 : 3; x < 128; x += 6) {
      ctx.fillRect(x, y, 2, 3);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * Dual playable articulated 3D Characters (Leo & Maya) built with real custom tapered
 * 3D hair ribbons/locks (ZERO sausage/balloon primitives!), crystal-clear expressive faces,
 * sleek outfits with zero Z-fighting, smooth run/jump/fall/climb animations, and first-person hide support.
 */
export class CharacterMesh {
  public readonly root = new THREE.Group();
  public readonly shadowIndicator: THREE.Mesh;

  private readonly boyRig: CharacterRig;
  private readonly girlRig: CharacterRig;
  private activeId: CharacterId = 'boy';
  private firstPersonHidden = false;

  private readonly haloMesh: THREE.Mesh;
  private readonly haloMat: THREE.MeshStandardMaterial;
  private currentOutfit: CharacterOutfit | null = null;
  private shockSkeletonGroup: THREE.Group | null = null;
  private shockArcsGroup: THREE.Group | null = null;
  private shockArcMeshes: THREE.Mesh[] = [];
  private readonly podiumMode: boolean;
  private readonly textures: THREE.Texture[] = [];
  private readonly materials: THREE.Material[] = [];

  private animPhase = 0;
  private fallPhase = 0;
  private climbPhase = 0;
  private idleTimer = 0;
  private squash = 0;
  private squashStrength = 1;
  private jumpStretch = 0;
  private jumpLeadSign = 1;
  private hurtFlash = 0;
  private shockTimer = 0;
  private wasShocked = false;
  private ragdollTimer = 0;
  private wasRagdolled = false;
  private smoothSpeed = 0;
  private sprintBlend = 0;
  private airborneBlend = 0;
  private fallBlend = 0;
  private airTime = 0;
  private climbBlend = 0;

  constructor(
    scene: THREE.Object3D,
    initialCharacter: CharacterId = 'boy',
    initialSkin: CharacterSkin = CHARACTER_SKINS[0],
    options?: { podiumMode?: boolean }
  ) {
    const podiumMode = Boolean(options?.podiumMode);
    this.podiumMode = podiumMode;
    this.haloMat = new THREE.MeshStandardMaterial({
      color: initialSkin.accent,
      emissive: initialSkin.primary,
      emissiveIntensity: 1.5,
      roughness: 0.2,
      metalness: 0.3,
    });
    this.materials.push(this.haloMat);

    this.boyRig = this.buildSummitRunner('Leo') ?? this.buildFallback(false);
    this.girlRig = this.buildSummitRunner('Maya') ?? this.buildFallback(true);

    this.root.add(this.boyRig.group);
    this.root.add(this.girlRig.group);

    // Head halo permanently removed across Character Studio, Lobby, Podium & Gameplay
    this.haloMesh = new THREE.Mesh(
      new THREE.TorusGeometry(0.36, 0.042, 6, 12),
      this.haloMat
    );
    this.haloMesh.visible = false;

    this.setCharacter(initialCharacter);
    scene.add(this.root);

    const shadowGeom = new THREE.RingGeometry(0.05, 0.44, 28);
    shadowGeom.rotateX(-Math.PI / 2);
    const shadowMat = new THREE.MeshBasicMaterial({
      color: 0x050816,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    });
    this.materials.push(shadowMat);
    this.shadowIndicator = new THREE.Mesh(shadowGeom, shadowMat);
    this.shadowIndicator.renderOrder = 2;
    this.shadowIndicator.visible = !podiumMode;
    if (!podiumMode) {
      scene.add(this.shadowIndicator);
    }
  }

  private buildFallback(girl: boolean): CharacterRig {
    const face = createFaceTexture(girl);
    const torso = girl ? createGirlTorsoTexture() : createBoyTorsoTexture();
    const pants = girl ? createFabricTexture('#852846', '#a83c5e') : createFabricTexture('#131b19', '#243530');
    this.textures.push(face, torso, pants);
    return girl ? this.buildGirlRig(face, torso, pants) : this.buildBoyRig(face, torso, pants);
  }

  /**
   * Builds a hilarious 3D Cartoon X-Ray Skeleton + Electric Silhouette + 6 crackling 3D
   * zigzag lightning arcs that flash rapidly when a player is electrocuted by the Taser!
   */
  private buildCartoonXRaySkeleton(): {
    skeletonGroup: THREE.Group;
    arcsGroup: THREE.Group;
    arcMeshes: THREE.Mesh[];
  } {
    const skeletonGroup = new THREE.Group();
    skeletonGroup.visible = false;

    const boneMat = new THREE.MeshBasicMaterial({ color: '#f8fafc' });
    const eyeSocketMat = new THREE.MeshBasicMaterial({ color: '#020617' });
    const xrayShellMat = new THREE.MeshBasicMaterial({
      color: '#1d4ed8',
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    const arcCyanMat = new THREE.MeshBasicMaterial({ color: '#67e8f9' });
    const arcYellowMat = new THREE.MeshBasicMaterial({ color: '#fef08a' });
    this.materials.push(boneMat, eyeSocketMat, xrayShellMat, arcCyanMat, arcYellowMat);

    // Translucent dark-blue X-Ray cartoon silhouette shell around body & head
    const bodyShell = new THREE.Mesh(new THREE.CapsuleGeometry(0.42, 0.92, 6, 12), xrayShellMat);
    bodyShell.position.y = 1.02;
    skeletonGroup.add(bodyShell);

    // Cartoon Skull (bright glowing white cranium + blocky jaw + big dark eye sockets + chattering teeth!)
    const skullGroup = new THREE.Group();
    skullGroup.position.set(0, 1.56, 0);
    skeletonGroup.add(skullGroup);

    const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.24, 16, 12), boneMat);
    cranium.scale.set(1.02, 0.96, 1.0);
    cranium.position.y = 0.08;
    skullGroup.add(cranium);

    const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.22), boneMat);
    jaw.position.set(0, -0.09, 0.04);
    skullGroup.add(jaw);

    // Big expressive cartoon eye sockets
    for (const side of [-1, 1]) {
      const socket = new THREE.Mesh(new THREE.SphereGeometry(0.068, 10, 8), eyeSocketMat);
      socket.scale.set(1, 1.12, 0.55);
      socket.position.set(side * 0.085, 0.075, 0.205);
      skullGroup.add(socket);
    }
    // Triangular nose cavity
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.055, 3), eyeSocketMat);
    nose.position.set(0, -0.005, 0.232);
    skullGroup.add(nose);
    // Cartoon teeth grid lines across the jaw
    const mouthLine = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.018, 0.02), eyeSocketMat);
    mouthLine.position.set(0, -0.09, 0.155);
    skullGroup.add(mouthLine);
    for (let t = -2; t <= 2; t++) {
      const toothGap = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.085, 0.02), eyeSocketMat);
      toothGap.position.set(t * 0.036, -0.09, 0.155);
      skullGroup.add(toothGap);
    }

    // Spine column + 4 Cartoon Rib Hoops + Pelvis
    const spine = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.042, 0.68, 8), boneMat);
    spine.position.set(0, 1.08, -0.02);
    skeletonGroup.add(spine);

    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(new THREE.TorusGeometry(0.175 - r * 0.012, 0.024, 6, 16), boneMat);
      rib.rotation.x = Math.PI / 2;
      rib.scale.set(1.18, 0.72, 1);
      rib.position.set(0, 1.32 - r * 0.11, 0.01);
      skeletonGroup.add(rib);
    }

    const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.14), boneMat);
    pelvis.position.set(0, 0.74, 0);
    skeletonGroup.add(pelvis);

    // Collarbone + Splayed Arm & Forearm Bones (with rounded cartoon joint knobs!)
    const collar = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.048, 0.06), boneMat);
    collar.position.set(0, 1.34, 0);
    skeletonGroup.add(collar);

    const boneLimbGeom = new THREE.CylinderGeometry(0.032, 0.032, 0.32, 8);
    const jointKnobGeom = new THREE.SphereGeometry(0.052, 8, 6);
    for (const side of [-1, 1]) {
      const upperArm = new THREE.Mesh(boneLimbGeom, boneMat);
      upperArm.position.set(side * 0.44, 1.24, 0.02);
      upperArm.rotation.z = side * 0.65;
      skeletonGroup.add(upperArm);

      const elbow = new THREE.Mesh(jointKnobGeom, boneMat);
      elbow.position.set(side * 0.56, 1.12, 0.04);
      skeletonGroup.add(elbow);

      const foreArm = new THREE.Mesh(boneLimbGeom, boneMat);
      foreArm.position.set(side * 0.64, 1.0, 0.14);
      foreArm.rotation.set(-0.6, 0, side * 0.42);
      skeletonGroup.add(foreArm);

      // Thigh + Knee + Shin Bones
      const thigh = new THREE.Mesh(boneLimbGeom, boneMat);
      thigh.position.set(side * 0.15, 0.55, 0);
      skeletonGroup.add(thigh);

      const knee = new THREE.Mesh(jointKnobGeom, boneMat);
      knee.position.set(side * 0.15, 0.38, 0.01);
      skeletonGroup.add(knee);

      const shin = new THREE.Mesh(boneLimbGeom, boneMat);
      shin.position.set(side * 0.15, 0.21, 0);
      skeletonGroup.add(shin);

      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.055, 0.22), boneMat);
      foot.position.set(side * 0.15, 0.05, 0.05);
      skeletonGroup.add(foot);
    }

    // 6 Crackling 3D Zigzag Lightning Arcs surrounding the electrocuted character!
    const arcsGroup = new THREE.Group();
    arcsGroup.visible = false;
    const arcMeshes: THREE.Mesh[] = [];
    const arcPairs: [THREE.Vector3, THREE.Vector3, number][] = [
      [new THREE.Vector3(-0.55, 1.85, 0.22), new THREE.Vector3(0.55, 1.55, -0.18), 11],
      [new THREE.Vector3(0.52, 1.4, 0.28), new THREE.Vector3(-0.48, 0.95, -0.22), 23],
      [new THREE.Vector3(-0.5, 0.85, 0.25), new THREE.Vector3(0.45, 0.22, -0.2), 37],
      [new THREE.Vector3(0.0, 2.02, 0.0), new THREE.Vector3(0.46, 1.25, 0.32), 51],
      [new THREE.Vector3(-0.44, 1.58, -0.26), new THREE.Vector3(0.05, 0.62, 0.34), 67],
      [new THREE.Vector3(0.42, 0.72, -0.28), new THREE.Vector3(-0.38, 1.72, 0.26), 83],
    ];
    for (let i = 0; i < arcPairs.length; i++) {
      const [a, b] = arcPairs[i];
      const geom = createLightningBoltGeometry(a, b, 6, 0.16);
      const mesh = new THREE.Mesh(geom, i % 2 === 0 ? arcCyanMat : arcYellowMat);
      arcsGroup.add(mesh);
      arcMeshes.push(mesh);
    }

    return { skeletonGroup, arcsGroup, arcMeshes };
  }

  private get activeRig(): CharacterRig {
    return this.activeId === 'boy' ? this.boyRig : this.girlRig;
  }

  public makePortraits(renderer: THREE.WebGLRenderer) {
    if (runnerPortraits.girl || !this.boyRig.group.getObjectByName('LeoFace')) return;
    const studio = new THREE.Scene();
    const key = new THREE.DirectionalLight(0xfff6ed, 2);
    key.position.set(-2, 4, 4);
    studio.add(key, new THREE.HemisphereLight(0xffffff, 0xc8dcff, 1.5));
    const camera = new THREE.OrthographicCamera(-.53,.53,.53,-.53,.1,10);
    camera.position.set(0,1.65,4);
    const size = 160;
    const target = new THREE.WebGLRenderTarget(size,size);
    target.texture.colorSpace = THREE.SRGBColorSpace;
    const pixels = new Uint8Array(size*size*4);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d');
    const previous = renderer.getRenderTarget();
    const clear = renderer.getClearColor(new THREE.Color());
    const alpha = renderer.getClearAlpha();
    try {
      if (!ctx) return;
      renderer.setClearColor(0,0);
      renderer.setRenderTarget(target);
      for (const [id,rig] of [['boy',this.boyRig],['girl',this.girlRig]] as const) {
        const model = rig.group.clone();
        model.visible = true;
        model.rotation.y = id === 'boy' ? .22 : -.22;
        model.traverse(o => { if (o instanceof THREE.Mesh && !o.userData.libraryGeometry) o.visible = false; });
        studio.add(model);
        renderer.clear();
        renderer.render(studio,camera);
        renderer.readRenderTargetPixels(target,0,0,size,size,pixels);
        const image = ctx.createImageData(size,size);
        for (let row=0; row<size; row++) {
          image.data.set(pixels.subarray(row*size*4,(row+1)*size*4),(size-1-row)*size*4);
        }
        ctx.putImageData(image,0,0);
        runnerPortraits[id] = canvas.toDataURL();
        studio.remove(model);
      }
    } finally {
      renderer.setRenderTarget(previous);
      renderer.setClearColor(clear,alpha);
      target.dispose();
    }
  }

  private buildSummitRunner(id: 'Leo' | 'Maya'): CharacterRig | undefined {
    const jacket = summit(`${id}Jacket`);
    if (!jacket) return;
    jacket.material = jacket.material.clone();
    this.materials.push(jacket.material);
    const group = new THREE.Group();
    function joint(parent: THREE.Group, x: number, y: number, part?: THREE.Mesh) {
      const pivot = new THREE.Group();
      pivot.position.set(x,y,0);
      if (part) {
        part.userData.libraryGeometry = true;
        pivot.add(part);
      }
      parent.add(pivot);
      return pivot;
    }
    const hips = joint(group,0,.74);
    const torso = joint(hips,0,0,jacket);
    const maya = id === 'Maya';
    const head = joint(torso,0,maya ? .65 : .66,summit(`${id}Face`));
    const hairBounceGroup = joint(head,0,0,summit(`${id}Hair`));
    const backHairSway = maya ? joint(hairBounceGroup,0,.42,summit('MayaBack')) : undefined;
    if (backHairSway) backHairSway.position.z = -.18;
    const width = maya ? .375 : .4;
    const lSleeveMesh = summit(`${id}Sleeve`);
    const rSleeveMesh = summit(`${id}Sleeve`);
    const lGloveMesh = summit(`${id}Glove`);
    const rGloveMesh = summit(`${id}Glove`);
    const lThighMesh = summit(`${id}Thigh`);
    const rThighMesh = summit(`${id}Thigh`);
    const lBootMesh = summit(`${id}Boot`);
    const rBootMesh = summit(`${id}Boot`);
    const leftShoulder = joint(torso,-width,maya ? .55 : .57,lSleeveMesh);
    const rightShoulder = joint(torso,width,maya ? .55 : .57,rSleeveMesh);
    leftShoulder.rotation.order = 'XZY';
    rightShoulder.rotation.order = 'XZY';
    const leftHip = joint(hips,-.15,0,lThighMesh);
    const rightHip = joint(hips,.15,0,rThighMesh);
    const baseStaticMeshes: THREE.Object3D[] = [jacket];
    for (const m of [lSleeveMesh, rSleeveMesh, lGloveMesh, rGloveMesh, lThighMesh, rThighMesh, lBootMesh, rBootMesh]) {
      if (m) baseStaticMeshes.push(m);
    }
    return { group, hips, torso, head, hairBounceGroup, backHairSway, leftShoulder, rightShoulder, leftHip, rightHip,
      leftForearm: joint(leftShoulder,0,-.295,lGloveMesh),
      rightForearm: joint(rightShoulder,0,-.295,rGloveMesh),
      leftShin: joint(leftHip,0,-.34,lBootMesh),
      rightShin: joint(rightHip,0,-.34,rBootMesh),
      primaryFlashMat: jacket.material,
      baseStaticMeshes };
  }

  private makeMat(params: THREE.MeshStandardMaterialParameters): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial(params);
    this.materials.push(m);
    return m;
  }

  private createRoundedHead(faceTex: THREE.CanvasTexture): {
    headGroup: THREE.Group;
    skinMat: THREE.MeshStandardMaterial;
  } {
    const headGroup = new THREE.Group();
    const skinMat = this.makeMat({ color: '#f4f0eb', roughness: 0.36, metalness: 0.03 });
    const faceMat = this.makeMat({ map: faceTex, roughness: 0.34, metalness: 0.03 });

    // Classic stylized rounded cylindrical head
    const headCyl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.24, 0.235, 0.36, 24),
      skinMat
    );
    headCyl.position.y = 0.25;
    headCyl.castShadow = true;
    headGroup.add(headCyl);

    const headTop = new THREE.Mesh(
      new THREE.SphereGeometry(0.24, 22, 12, 0, Math.PI * 2, 0, Math.PI / 2),
      skinMat
    );
    headTop.scale.set(1, 0.45, 1);
    headTop.position.y = 0.43;
    headGroup.add(headTop);

    const headBot = new THREE.Mesh(
      new THREE.SphereGeometry(0.235, 22, 12, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2),
      skinMat
    );
    headBot.scale.set(1, 0.38, 1);
    headBot.position.y = 0.07;
    headGroup.add(headBot);

    // Curved front face aligned cleanly (+Z) with zero clipping
    const facePlane = new THREE.Mesh(
      new THREE.CylinderGeometry(
        0.244,
        0.239,
        0.35,
        20,
        1,
        true,
        -Math.PI * 0.36,
        Math.PI * 0.72
      ),
      faceMat
    );
    facePlane.position.y = 0.25;
    headGroup.add(facePlane);

    return { headGroup, skinMat };
  }

  private createArticulatedLimb(
    upperMat: THREE.Material,
    lowerMat: THREE.Material,
    cuffMat: THREE.Material | null,
    isLeg: boolean
  ): { upperPivot: THREE.Group; lowerPivot: THREE.Group } {
    const upperPivot = new THREE.Group();
    const lowerPivot = new THREE.Group();

    if (!isLeg) {
      // Sleek stylized beveled blocky-rounded arm (matching classic Roblox proportions cleanly)
      const upperArm = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.31, 0.20), upperMat);
      upperArm.position.y = -0.14;
      upperArm.castShadow = true;
      upperPivot.add(upperArm);

      lowerPivot.position.set(0, -0.295, 0);
      if (cuffMat) {
        const cuff = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.068, 0.21), cuffMat);
        cuff.position.y = -0.02;
        lowerPivot.add(cuff);
      }
      const forearm = new THREE.Mesh(new THREE.BoxGeometry(0.185, 0.25, 0.185), lowerMat);
      forearm.position.y = -0.14;
      forearm.castShadow = true;
      lowerPivot.add(forearm);

      const hand = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.09, 0.17), lowerMat);
      hand.position.set(0, -0.275, 0.01);
      lowerPivot.add(hand);

      upperPivot.add(lowerPivot);
    } else {
      const upperLeg = new THREE.Mesh(new THREE.BoxGeometry(0.23, 0.34, 0.23), upperMat);
      upperLeg.position.y = -0.17;
      upperLeg.castShadow = true;
      upperPivot.add(upperLeg);

      lowerPivot.position.set(0, -0.34, 0);
      const shin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.22), lowerMat);
      shin.position.y = -0.14;
      shin.castShadow = true;
      lowerPivot.add(shin);

      const shoeBlack = this.makeMat({ color: '#111827', roughness: 0.42 });
      const shoeWhite = this.makeMat({ color: '#f8fafc', roughness: 0.32 });

      const shoeBody = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.31), shoeBlack);
      shoeBody.position.set(0, -0.31, 0.04);
      shoeBody.castShadow = true;
      lowerPivot.add(shoeBody);

      const shoeSole = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.055, 0.325), shoeWhite);
      shoeSole.position.set(0, -0.37, 0.04);
      lowerPivot.add(shoeSole);

      const shoeToe = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.07, 0.08), shoeWhite);
      shoeToe.position.set(0, -0.33, 0.18);
      lowerPivot.add(shoeToe);

      const lace = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.022, 0.10), shoeWhite);
      lace.position.set(0, -0.248, 0.10);
      lowerPivot.add(lace);

      upperPivot.add(lowerPivot);
    }

    return { upperPivot, lowerPivot };
  }

  private buildBoyRig(
    faceTex: THREE.CanvasTexture,
    torsoTex: THREE.CanvasTexture,
    jeansTex: THREE.CanvasTexture
  ): CharacterRig {
    const group = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.y = 0.74;
    group.add(hips);

    const torso = new THREE.Group();
    hips.add(torso);

    const jacketBackMat = this.makeMat({ color: '#141822', roughness: 0.44, metalness: 0.12 });
    const torsoFrontMat = this.makeMat({ map: torsoTex, roughness: 0.38, metalness: 0.08 });
    const whiteSkinMat = this.makeMat({ color: '#f4f0eb', roughness: 0.36 });
    const jeansMat = this.makeMat({ map: jeansTex, roughness: 0.65, metalness: 0.05 });

    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.64, 0.32), [
      jacketBackMat,
      jacketBackMat,
      jacketBackMat,
      jacketBackMat,
      torsoFrontMat,
      jacketBackMat,
    ]);
    torsoMesh.position.y = 0.32;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torso.add(torsoMesh);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.20, 0.075, 16), jacketBackMat);
    collar.position.set(0, 0.65, -0.01);
    torso.add(collar);

    // =========================================================================
    // BOY SCULPTED TAPERED SWEPT HAIR (ZERO SAUSAGES — EYES 100% CLEAR!)
    // =========================================================================
    const { headGroup } = this.createRoundedHead(faceTex);
    headGroup.position.set(0, 0.66, 0);
    torso.add(headGroup);

    const hairBounceGroup = new THREE.Group();
    headGroup.add(hairBounceGroup);

    const hairDark = this.makeMat({ color: '#693009', roughness: 0.45, vertexColors: true });
    const hairMain = this.makeMat({ color: '#a85413', roughness: 0.38, vertexColors: true });
    const hairWarm = this.makeMat({ color: '#c47521', roughness: 0.36, vertexColors: true });

    // Clean upper skull hair shell sitting strictly ABOVE brow line!
    const chestnutBase = this.makeMat({ color: '#713307', roughness: 0.5 });
    const hairCap = new THREE.Mesh(createCleanHairCap(0.268), chestnutBase);
    hairCap.scale.set(1.03, 0.88, 1.06);
    hairCap.position.set(0, 0.345, -0.015);
    hairCap.castShadow = true;
    hairBounceGroup.add(hairCap);

    // Smooth rear-hemisphere hair shell covering back of head cleanly (ear-to-ear on -Z only, never touches face!)
    const boyBackShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.256, 0.246, 0.27, 20, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      chestnutBase
    );
    boyBackShell.position.set(0, 0.27, -0.01);
    boyBackShell.castShadow = true;
    hairBounceGroup.add(boyBackShell);

    // Off-centre part with a loose forelock between the eyes.
    const boyStrands: { pts: [number, number, number][]; w: number; h: number; mat: THREE.Material }[] = [
      { pts: [[-0.064,0.535,0.1],[-0.03,0.575,0.205],[0.018,0.465,0.266],[0.026,0.265,0.27]],
        w: 0.058, h: 0.041, mat: hairWarm },
      { pts: [[-0.065,0.53,0.09],[0.115,0.557,0.14],[0.255,0.405,0.14],[0.28,0.13,0.075]],
        w: 0.09, h: 0.061, mat: hairMain },
      { pts: [[-0.055,0.53,0.08],[-0.19,0.52,0.155],[-0.255,0.37,0.14],[-0.245,0.125,0.135]],
        w: 0.079, h: 0.055, mat: hairMain },
      {
        pts: [
          [-0.02, 0.54, 0.02],
          [0.08, 0.52, 0.17],
          [0.18, 0.45, 0.24],
          [0.25, 0.35, 0.20],
        ],
        w: 0.068,
        h: 0.036,
        mat: hairWarm,
      },
      {
        pts: [
          [0.01, 0.55, 0.05],
          [0.09, 0.53, 0.195],
          [0.194, 0.44, 0.2],
          [0.25, 0.21, 0.145],
        ],
        w: 0.064,
        h: 0.034,
        mat: hairMain,
      },
      // Left-sweeping forehead locks (pointed tapered tips above left brow)
      {
        pts: [
          [-0.02, 0.54, 0.02],
          [-0.10, 0.51, 0.18],
          [-0.19, 0.44, 0.24],
          [-0.25, 0.34, 0.19],
        ],
        w: 0.068,
        h: 0.036,
        mat: hairWarm,
      },
      {
        pts: [
          [-0.04, 0.54, 0.06],
          [-0.06, 0.50, 0.215],
          [-0.11, 0.43, 0.265],
          [-0.16, 0.37, 0.255],
        ],
        w: 0.062,
        h: 0.032,
        mat: hairDark,
      },
      // Dynamic stylized swept top crown locks (sleek layered volume!)
      {
        pts: [
          [0.0, 0.53, -0.08],
          [-0.08, 0.59, 0.02],
          [-0.18, 0.56, 0.12],
          [-0.27, 0.46, 0.14],
        ],
        w: 0.072,
        h: 0.038,
        mat: hairWarm,
      },
      {
        pts: [
          [0.0, 0.53, -0.08],
          [0.08, 0.59, 0.02],
          [0.18, 0.56, 0.12],
          [0.27, 0.46, 0.14],
        ],
        w: 0.072,
        h: 0.038,
        mat: hairMain,
      },
      {
        pts: [
          [0.0, 0.52, -0.14],
          [0.0, 0.59, -0.02],
          [0.02, 0.57, 0.12],
          [0.06, 0.48, 0.22],
        ],
        w: 0.068,
        h: 0.036,
        mat: hairWarm,
      },
      // Clean sideburns & tapered back hair strands hugging the skull
      {
        pts: [
          [-0.18, 0.48, 0.02],
          [-0.265, 0.38, 0.05],
          [-0.27, 0.26, 0.04],
          [-0.24, 0.17, 0.02],
        ],
        w: 0.065,
        h: 0.032,
        mat: hairMain,
      },
      {
        pts: [
          [0.18, 0.48, 0.02],
          [0.265, 0.38, 0.05],
          [0.27, 0.26, 0.04],
          [0.24, 0.17, 0.02],
        ],
        w: 0.065,
        h: 0.032,
        mat: hairMain,
      },
    ];

    // Add 7 overlapping tapered back strands covering back of head cleanly
    for (let i = -3; i <= 3; i++) {
      const a = i * 0.34;
      const sx = Math.sin(a);
      const cz = -Math.cos(a);
      boyStrands.push({
        pts: [
          [sx * 0.12, 0.52, cz * 0.12 - 0.02],
          [sx * 0.25, 0.42, cz * 0.24],
          [sx * 0.27, 0.28, cz * 0.26],
          [sx * 0.251, 0.116 + 0.009 * (i % 2), cz * 0.256],
        ],
        w: 0.072,
        h: 0.058,
        mat: i % 2 === 0 ? hairDark : hairMain,
      });
    }

    for (const s of boyStrands) {
      const mesh = new THREE.Mesh(createTaperedHairLock(s.pts, s.w, s.h, 12), s.mat);
      mesh.castShadow = true;
      hairBounceGroup.add(mesh);
    }

    const leftArm = this.createArticulatedLimb(jacketBackMat, whiteSkinMat, null, false);
    leftArm.upperPivot.position.set(-0.40, 0.57, 0);
    leftArm.upperPivot.rotation.order = 'XZY';
    torso.add(leftArm.upperPivot);

    const rightArm = this.createArticulatedLimb(jacketBackMat, whiteSkinMat, null, false);
    rightArm.upperPivot.position.set(0.40, 0.57, 0);
    rightArm.upperPivot.rotation.order = 'XZY';
    torso.add(rightArm.upperPivot);

    const leftLeg = this.createArticulatedLimb(jeansMat, jeansMat, null, true);
    leftLeg.upperPivot.position.set(-0.15, 0, 0);
    hips.add(leftLeg.upperPivot);

    const rightLeg = this.createArticulatedLimb(jeansMat, jeansMat, null, true);
    rightLeg.upperPivot.position.set(0.15, 0, 0);
    hips.add(rightLeg.upperPivot);

    return {
      group,
      hips,
      torso,
      head: headGroup,
      hairBounceGroup,
      leftShoulder: leftArm.upperPivot,
      leftForearm: leftArm.lowerPivot,
      rightShoulder: rightArm.upperPivot,
      rightForearm: rightArm.lowerPivot,
      leftHip: leftLeg.upperPivot,
      leftShin: leftLeg.lowerPivot,
      rightHip: rightLeg.upperPivot,
      rightShin: rightLeg.lowerPivot,
      primaryFlashMat: jacketBackMat,
    };
  }

  private buildGirlRig(
    faceTex: THREE.CanvasTexture,
    torsoTex: THREE.CanvasTexture,
    pantsTex: THREE.CanvasTexture
  ): CharacterRig {
    const group = new THREE.Group();
    const hips = new THREE.Group();
    hips.position.y = 0.74;
    group.add(hips);

    const torso = new THREE.Group();
    hips.add(torso);

    const denimMat = this.makeMat({ color: '#1663a8', roughness: 0.42, metalness: 0.1 });
    const torsoFrontMat = this.makeMat({ map: torsoTex, roughness: 0.38, metalness: 0.06 });
    const cuffMat = this.makeMat({ color: '#bae6fd', roughness: 0.35 });
    const whiteSkinMat = this.makeMat({ color: '#f4f0eb', roughness: 0.36 });
    const pantsMat = this.makeMat({ map: pantsTex, roughness: 0.6, metalness: 0.05 });

    // Clean torso box (removed overlapping Z-fighting hem cylinder!)
    const torsoMesh = new THREE.Mesh(new THREE.BoxGeometry(0.54, 0.62, 0.30), [
      denimMat,
      denimMat,
      denimMat,
      denimMat,
      torsoFrontMat,
      denimMat,
    ]);
    torsoMesh.position.y = 0.31;
    torsoMesh.castShadow = true;
    torsoMesh.receiveShadow = true;
    torso.add(torsoMesh);

    // Tidy denim collar
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.065, 16), denimMat);
    collar.position.set(0, 0.635, -0.01);
    torso.add(collar);

    // =========================================================================
    // GIRL (MAYA) — SILKY SCULPTED TAPERED AUBURN HAIR + SLEEK TOP BUN!
    // (ZERO SAUSAGES! EYES, LASHES & BROWS 100% UNOBSTRUCTED & GORGEOUS!)
    // =========================================================================
    const { headGroup } = this.createRoundedHead(faceTex);
    headGroup.position.set(0, 0.65, 0);
    torso.add(headGroup);

    const hairBounceGroup = new THREE.Group();
    headGroup.add(hairBounceGroup);

    const gingerDeep = this.makeMat({ color: '#991d06', roughness: 0.42, vertexColors: true });
    const gingerMain = this.makeMat({ color: '#dd380a', roughness: 0.36, vertexColors: true });
    const gingerGlow = this.makeMat({ color: '#f95a10', roughness: 0.34, vertexColors: true });
    const hairTieMat = this.makeMat({
      color: '#802008',
      roughness: 0.3,
    });

    // Clean upper skull hair dome cropped strictly ABOVE her eyebrows!
    const copperBase = this.makeMat({ color: '#b72b08', roughness: 0.46 });
    const hairCap = new THREE.Mesh(createCleanHairCap(0.27), copperBase);
    hairCap.scale.set(1.04, 0.88, 1.06);
    hairCap.position.set(0, 0.345, -0.015);
    hairCap.castShadow = true;
    hairBounceGroup.add(hairCap);

    // Smooth rear-hemisphere hair shell covering back of head cleanly (ear-to-ear on -Z only!)
    const girlBackShell = new THREE.Mesh(
      new THREE.CylinderGeometry(0.258, 0.252, 0.32, 20, 1, false, Math.PI * 0.54, Math.PI * 0.92),
      copperBase
    );
    girlBackShell.position.set(0, 0.24, -0.01);
    girlBackShell.castShadow = true;
    hairBounceGroup.add(girlBackShell);

    // Copper knot with a dark tie tucked under the wrap.
    const scrunchie = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.032, 12, 24), hairTieMat);
    scrunchie.rotation.x = Math.PI / 2;
    scrunchie.position.set(0, 0.565, -0.055);
    hairBounceGroup.add(scrunchie);

    const bunDome = new THREE.Mesh(new THREE.SphereGeometry(0.145, 22, 16), copperBase);
    bunDome.scale.set(1.08, 0.88, 1.06);
    bunDome.position.set(0, 0.645, -0.055);
    bunDome.castShadow = true;
    hairBounceGroup.add(bunDome);

    // Subtle twisted glossy hair wrap ribbon circling the bun smoothly
    const bunSwirl = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.042, 12, 24), copperBase);
    bunSwirl.rotation.set(Math.PI / 2 + 0.16, 0.2, 0);
    bunSwirl.position.set(0, 0.625, -0.055);
    hairBounceGroup.add(bunSwirl);

    // Tapered parted front bangs + silky cheek-framing side locks (framing her face cleanly!)
    const girlStrands: { pts: [number, number, number][]; w: number; h: number; mat: THREE.Material }[] = [
      ...[-1, 1].map((side) => ({
        pts: [[0,0.57,-0.065],[side*0.118,0.65,-0.085],[side*0.122,0.732,-0.04],[0,0.69,0.04]] as [number, number, number][],
        w: 0.074, h: 0.061, mat: gingerDeep,
      })),
      {
        pts: [
          [0.0, 0.555, 0.04],
          [-0.08, 0.52, 0.19],
          [-0.18, 0.43, 0.255],
          [-0.255, 0.29, 0.21],
        ],
        w: 0.072,
        h: 0.032,
        mat: gingerGlow,
      },
      // The larger sweep overlaps the shorter fringe on the left.
      {
        pts: [
          [-0.11, 0.545, 0.065],
          [-0.045, 0.55, 0.22],
          [0.078, 0.418, 0.265],
          [0.215, 0.332, 0.195],
        ],
        w: 0.09,
        h: 0.061,
        mat: gingerGlow,
      },
      {
        pts: [
          [-0.085, 0.55, 0.06],
          [-0.119, 0.5, 0.21],
          [-0.092, 0.446, 0.26],
          [-0.056, 0.365, 0.262],
        ],
        w: 0.052,
        h: 0.026,
        mat: gingerMain,
      },
      {
        pts: [
          [0.0, 0.55, 0.06],
          [0.05, 0.50, 0.225],
          [0.11, 0.42, 0.268],
          [0.15, 0.37, 0.26],
        ],
        w: 0.052,
        h: 0.026,
        mat: gingerMain,
      },
      // Long graceful face-framing side waves tapering softly down past jaw to shoulders!
      {
        pts: [
          [-0.16, 0.51, 0.02],
          [-0.27, 0.39, 0.08],
          [-0.265, 0.22, 0.15],
          [-0.24, 0.09, 0.16],
          [-0.265, 0.015, 0.155],
        ],
        w: 0.074,
        h: 0.034,
        mat: gingerMain,
      },
      {
        pts: [
          [0.16, 0.51, 0.02],
          [0.27, 0.39, 0.08],
          [0.265, 0.22, 0.15],
          [0.24, 0.09, 0.16],
          [0.265, 0.015, 0.155],
        ],
        w: 0.074,
        h: 0.034,
        mat: gingerMain,
      },
      // Secondary outer volume waves behind the cheek locks
      {
        pts: [
          [-0.18, 0.49, -0.06],
          [-0.275, 0.34, -0.03],
          [-0.28, 0.16, -0.01],
          [-0.245, -0.01, 0.02],
        ],
        w: 0.078,
        h: 0.036,
        mat: gingerDeep,
      },
      {
        pts: [
          [0.18, 0.49, -0.06],
          [0.275, 0.34, -0.03],
          [0.28, 0.16, -0.01],
          [0.245, -0.01, 0.02],
        ],
        w: 0.078,
        h: 0.036,
        mat: gingerDeep,
      },
    ];

    for (const s of girlStrands) {
      const mesh = new THREE.Mesh(createTaperedHairLock(s.pts, s.w, s.h, 14), s.mat);
      mesh.castShadow = true;
      hairBounceGroup.add(mesh);
    }

    // Dynamic Swaying Flowing Back Hair Curtain (7 lush tapered curved strands!)
    const backHairSway = new THREE.Group();
    backHairSway.position.set(0, 0.42, -0.18);
    hairBounceGroup.add(backHairSway);

    for (let i = -3; i <= 3; i++) {
      const a = i * 0.31;
      const sx = Math.sin(a);
      const cz = -Math.cos(a);
      const lenDrop = -0.34 - Math.abs(i) * 0.019;
      const pts: [number, number, number][] = [
        [sx * 0.14, 0.11, cz * 0.04],
        [sx * 0.24, -0.04, cz * 0.11],
        [sx * 0.26, -0.24, cz * 0.14],
        [sx * 0.23, lenDrop, cz * 0.11],
      ];
      const strand = new THREE.Mesh(
        createTaperedHairLock(pts, 0.082, 0.056, 14),
        i % 2 === 0 ? gingerMain : i === -1 || i === 1 ? gingerGlow : gingerDeep
      );
      strand.castShadow = true;
      backHairSway.add(strand);
    }

    const leftArm = this.createArticulatedLimb(denimMat, whiteSkinMat, cuffMat, false);
    leftArm.upperPivot.position.set(-0.375, 0.55, 0);
    leftArm.upperPivot.rotation.order = 'XZY';
    torso.add(leftArm.upperPivot);

    const rightArm = this.createArticulatedLimb(denimMat, whiteSkinMat, cuffMat, false);
    rightArm.upperPivot.position.set(0.375, 0.55, 0);
    rightArm.upperPivot.rotation.order = 'XZY';
    torso.add(rightArm.upperPivot);

    const leftLeg = this.createArticulatedLimb(pantsMat, pantsMat, null, true);
    leftLeg.upperPivot.position.set(-0.14, 0, 0);
    hips.add(leftLeg.upperPivot);

    const rightLeg = this.createArticulatedLimb(pantsMat, pantsMat, null, true);
    rightLeg.upperPivot.position.set(0.14, 0, 0);
    hips.add(rightLeg.upperPivot);

    return {
      group,
      hips,
      torso,
      head: headGroup,
      hairBounceGroup,
      backHairSway,
      leftShoulder: leftArm.upperPivot,
      leftForearm: leftArm.lowerPivot,
      rightShoulder: rightArm.upperPivot,
      rightForearm: rightArm.lowerPivot,
      leftHip: leftLeg.upperPivot,
      leftShin: leftLeg.lowerPivot,
      rightHip: rightLeg.upperPivot,
      rightShin: rightLeg.lowerPivot,
      primaryFlashMat: denimMat,
    };
  }

  public setCharacter(characterId: CharacterId): void {
    this.activeId = characterId;
    this.boyRig.group.visible = !this.firstPersonHidden && characterId === 'boy';
    this.girlRig.group.visible = !this.firstPersonHidden && characterId === 'girl';
    this.haloMesh.visible = false;
    if (this.currentOutfit) {
      this.applyOutfitToRig(this.activeRig, characterId === 'girl', this.currentOutfit);
    }
  }

  private applyOutfitToRig(rig: CharacterRig, isGirl: boolean, outfit: CharacterOutfit): void {
    if (!rig.outfitLayer) {
      let staticMeshes = rig.baseStaticMeshes;
      if (!staticMeshes) {
        staticMeshes = [];
        for (const child of rig.torso.children) {
          if (child !== rig.head && child !== rig.leftShoulder && child !== rig.rightShoulder) {
            staticMeshes.push(child);
          }
        }
        for (const limb of [rig.leftShoulder, rig.rightShoulder, rig.leftForearm, rig.rightForearm, rig.leftHip, rig.rightHip, rig.leftShin, rig.rightShin]) {
          for (const child of limb.children) {
            if (child !== rig.leftForearm && child !== rig.rightForearm && child !== rig.leftShin && child !== rig.rightShin) {
              staticMeshes.push(child);
            }
          }
        }
      }
      rig.outfitLayer = attachModularOutfitLayer({
        isGirl,
        hips: rig.hips,
        torso: rig.torso,
        leftShoulder: rig.leftShoulder,
        rightShoulder: rig.rightShoulder,
        leftForearm: rig.leftForearm,
        rightForearm: rig.rightForearm,
        leftHip: rig.leftHip,
        rightHip: rig.rightHip,
        leftShin: rig.leftShin,
        rightShin: rig.rightShin,
        baseStaticMeshes: staticMeshes,
      });
    }
    rig.outfitLayer.apply(outfit);
  }

  public applyOutfit(outfit?: CharacterOutfit | null): void {
    if (!outfit) return;
    this.currentOutfit = outfit;
    this.applyOutfitToRig(this.activeRig, this.activeId === 'girl', outfit);
  }

  /**
   * Cleanly hides the character mesh while in First-Person POV so camera never clips inside the head!
   */
  public setFirstPersonHidden(hidden: boolean): void {
    if (this.firstPersonHidden === hidden) return;
    this.firstPersonHidden = hidden;
    this.boyRig.group.visible = !hidden && this.activeId === 'boy';
    this.girlRig.group.visible = !hidden && this.activeId === 'girl';
  }

  public applySkin(skin: CharacterSkin, _showHalo: boolean): void {
    this.haloMat.color.set(skin.accent);
    this.haloMat.emissive.set(skin.primary);
    this.haloMesh.visible = false;
  }

  public triggerJumpStretch(): void {
    this.jumpStretch = 1.0;
    this.squash = 0;
    // Alternate lead knee on each jump so repeated hops feel lively & natural
    this.jumpLeadSign = -this.jumpLeadSign;
  }

  public triggerLandingSquash(impactSpeed = 10): void {
    this.squash = 1.0;
    this.jumpStretch = 0;
    this.squashStrength = Math.max(0.35, Math.min(1.15, (impactSpeed - 2.5) / 16));
  }

  public triggerHurtFlash(): void {
    this.hurtFlash = 0.4;
  }

  public update(
    dt: number,
    position: THREE.Vector3,
    facingYaw: number,
    horizontalSpeed: number,
    verticalVel: number,
    grounded: boolean,
    groundBelowY: number | null,
    isClimbing = false,
    climbSpeed = 0,
    isSprinting = false,
    isDevFlying = false,
    isRidingCarpet = false,
    shockedSeconds = 0,
    ragdollSeconds = 0
  ): void {
    this.root.position.copy(position);
    this.root.rotation.y = facingYaw;

    const rig = this.activeRig;
    const smoothLerp = 1 - Math.exp(-14 * dt);

    // =========================================================================
    // CARTOON X-RAY SKELETON ELECTROCUTION EFFECT (2.5s Taser Freeze — Lazy-Built!)
    // =========================================================================
    if (shockedSeconds > 0) {
      if (!this.shockSkeletonGroup && !this.podiumMode) {
        const shockVfx = this.buildCartoonXRaySkeleton();
        this.shockSkeletonGroup = shockVfx.skeletonGroup;
        this.shockArcsGroup = shockVfx.arcsGroup;
        this.shockArcMeshes = shockVfx.arcMeshes;
        this.root.add(this.shockSkeletonGroup, this.shockArcsGroup);
      }
      this.shockTimer += dt;
      this.wasShocked = true;
      const shakeX = Math.sin(this.shockTimer * 68) * 0.055;
      const shakeZ = Math.cos(this.shockTimer * 79) * 0.045;
      const xrayFlashOn = Math.floor(this.shockTimer * 13) % 2 === 0;

      if (!this.firstPersonHidden && this.shockSkeletonGroup && this.shockArcsGroup) {
        this.shockSkeletonGroup.visible = xrayFlashOn;
        rig.group.visible = !xrayFlashOn;
        this.shockArcsGroup.visible = true;
      } else {
        if (this.shockSkeletonGroup) this.shockSkeletonGroup.visible = false;
        rig.group.visible = false;
        if (this.shockArcsGroup) this.shockArcsGroup.visible = false;
      }

      // Shake skeleton & character violently in place
      if (this.shockSkeletonGroup) {
        this.shockSkeletonGroup.position.set(shakeX, Math.abs(Math.sin(this.shockTimer * 44)) * 0.04, shakeZ);
        this.shockSkeletonGroup.rotation.z = Math.sin(this.shockTimer * 52) * 0.08;
      }

      // Rigid electrocuted convulsion pose on visible alternating frames
      rig.group.scale.set(1.03, 1.02, 1.03);
      rig.hips.position.set(shakeX, 0.76 + Math.abs(Math.sin(this.shockTimer * 44)) * 0.04, shakeZ);
      rig.hips.rotation.z = Math.sin(this.shockTimer * 52) * 0.10;
      rig.torso.rotation.set(-0.08, Math.sin(this.shockTimer * 60) * 0.14, 0);
      rig.head.rotation.set(-0.18 + Math.sin(this.shockTimer * 75) * 0.14, Math.cos(this.shockTimer * 63) * 0.18, 0);
      rig.hairBounceGroup.position.y = 0.05 + Math.abs(Math.sin(this.shockTimer * 55)) * 0.04;
      rig.leftShoulder.rotation.set(-0.65, 0, -0.82 - Math.sin(this.shockTimer * 50) * 0.12);
      rig.rightShoulder.rotation.set(-0.65, 0, 0.82 + Math.sin(this.shockTimer * 50) * 0.12);
      rig.leftForearm.rotation.x = -0.52;
      rig.rightForearm.rotation.x = -0.52;
      rig.leftHip.rotation.x = -0.12;
      rig.rightHip.rotation.x = 0.12;
      rig.leftShin.rotation.x = 0.24;
      rig.rightShin.rotation.x = 0.24;

      rig.primaryFlashMat.emissive.set(xrayFlashOn ? '#38bdf8' : '#fef08a');
      rig.primaryFlashMat.emissiveIntensity = 1.2;

      // Flicker & spin crackling 3D electric arcs rapidly
      if (this.shockArcsGroup) this.shockArcsGroup.rotation.y = this.shockTimer * 9.5;
      for (let i = 0; i < this.shockArcMeshes.length; i++) {
        const a = this.shockArcMeshes[i];
        a.visible = ((Math.floor(this.shockTimer * 24) + i) % 3) !== 0;
        a.scale.setScalar(0.88 + Math.sin(this.shockTimer * 40 + i * 2) * 0.18);
      }

      if (groundBelowY !== null && !this.firstPersonHidden) {
        this.shadowIndicator.visible = true;
        this.shadowIndicator.position.set(position.x, groundBelowY + 0.025, position.z);
        this.shadowIndicator.scale.setScalar(0.95);
      } else {
        this.shadowIndicator.visible = false;
      }
      return;
    } else if (this.wasShocked) {
      this.wasShocked = false;
      this.shockTimer = 0;
      if (this.shockSkeletonGroup) this.shockSkeletonGroup.visible = false;
      if (this.shockArcsGroup) this.shockArcsGroup.visible = false;
      rig.group.visible = !this.firstPersonHidden;
      rig.hips.position.x = 0;
      rig.hips.position.z = 0;
      if (this.hurtFlash <= 0) {
        rig.primaryFlashMat.emissive.set('#000000');
        rig.primaryFlashMat.emissiveIntensity = 0;
      }
    }

    // =========================================================================
    // 2.0-SECOND PHYSICAL RAGDOLL TUMBLE, FLOOR FLOP & GET-UP RECOVERY!
    // =========================================================================
    if (ragdollSeconds > 0) {
      this.ragdollTimer += dt;
      this.wasRagdolled = true;
      const t = this.ragdollTimer;
      // Smooth elastic stand-up recovery over final 0.35s so character never snaps harshly!
      const blend = ragdollSeconds < 0.35 ? ragdollSeconds / 0.35 : 1.0;
      const smoothBlend = blend * blend * (3 - 2 * blend);
      const speedFactor = Math.min(1.4, horizontalSpeed / 9.0);
      const wobbleDecay = Math.exp(-t * 1.45);
      const flopOsc = Math.sin(t * 11.5) * wobbleDecay;
      const flopCos = Math.cos(t * 9.2) * wobbleDecay;

      // Airborne backward tumble -> flat sprawled floor flop!
      const isAir = !grounded && (groundBelowY === null || position.y - groundBelowY > 0.25);
      const airSpin = isAir ? Math.min(1.65, t * 4.8) : 0;
      const targetPitchX = isAir
        ? -1.25 - airSpin * 0.45
        : -Math.PI * 0.48 + Math.abs(flopOsc) * 0.14;
      const targetRollZ = isAir
        ? Math.sin(t * 7.5) * 0.55
        : (0.28 + flopCos * 0.24) * (speedFactor > 0.25 ? 1.2 : 0.85);
      const targetHipsY = isAir ? 0.68 : 0.26 + Math.abs(flopOsc) * 0.08;

      rig.group.scale.set(1, 1, 1);
      rig.hips.position.set(0, 0.74 + (targetHipsY - 0.74) * smoothBlend, 0);
      rig.hips.rotation.x = targetPitchX * smoothBlend;
      rig.hips.rotation.z = targetRollZ * smoothBlend;

      // Limp floppy torso & lolling head
      rig.torso.rotation.x = (-0.18 + flopOsc * 0.28) * smoothBlend;
      rig.torso.rotation.y = (0.32 * flopCos) * smoothBlend;
      rig.torso.rotation.z = (-0.22 + flopOsc * 0.22) * smoothBlend;
      rig.head.rotation.x = (0.38 + flopCos * 0.32) * smoothBlend;
      rig.head.rotation.y = (0.45 * Math.sin(t * 4.2)) * smoothBlend;
      rig.head.rotation.z = (0.48 + flopOsc * 0.26) * smoothBlend;
      rig.hairBounceGroup.position.y = 0.03 * smoothBlend;

      // Flung-out ragdoll arms (strictly outward Z via XZY order so zero head/torso clipping!)
      rig.leftShoulder.rotation.x = (-2.35 + flopOsc * 0.68 + speedFactor * 0.35) * smoothBlend;
      rig.rightShoulder.rotation.x = (-1.65 - flopCos * 0.72 - speedFactor * 0.25) * smoothBlend;
      rig.leftShoulder.rotation.z = -(0.68 + Math.abs(flopCos) * 0.38) * smoothBlend - 0.12 * (1 - smoothBlend);
      rig.rightShoulder.rotation.z = (0.82 + Math.abs(flopOsc) * 0.38) * smoothBlend + 0.12 * (1 - smoothBlend);
      rig.leftForearm.rotation.x = (-0.52 + flopCos * 0.42) * smoothBlend;
      rig.rightForearm.rotation.x = (-0.68 - flopOsc * 0.44) * smoothBlend;

      // Splayed limp ragdoll legs & knees
      rig.leftHip.rotation.x = (0.28 + flopCos * 0.45) * smoothBlend;
      rig.rightHip.rotation.x = (-0.36 - flopOsc * 0.48) * smoothBlend;
      rig.leftHip.rotation.z = -0.34 * smoothBlend;
      rig.rightHip.rotation.z = 0.38 * smoothBlend;
      rig.leftShin.rotation.x = (0.64 + Math.abs(flopOsc) * 0.45) * smoothBlend;
      rig.rightShin.rotation.x = (0.86 + Math.abs(flopCos) * 0.42) * smoothBlend;

      if (rig.backHairSway) {
        rig.backHairSway.rotation.x = (0.55 + flopOsc * 0.25) * smoothBlend;
        rig.backHairSway.rotation.z = (0.3 * flopCos) * smoothBlend;
      }

      if (this.hurtFlash > 0) {
        this.hurtFlash = Math.max(0, this.hurtFlash - dt);
        rig.primaryFlashMat.emissive.set(this.hurtFlash > 0 ? '#ef4444' : '#000000');
        rig.primaryFlashMat.emissiveIntensity = this.hurtFlash > 0 ? 0.95 : 0;
      }

      if (groundBelowY !== null && !this.firstPersonHidden) {
        const dist = Math.max(0, position.y - groundBelowY);
        const s = Math.max(0.55, 1.35 - dist * 0.06);
        this.shadowIndicator.visible = true;
        this.shadowIndicator.position.set(position.x, groundBelowY + 0.025, position.z);
        this.shadowIndicator.scale.set(s, s, s);
      } else {
        this.shadowIndicator.visible = false;
      }
      return;
    } else if (this.wasRagdolled) {
      this.wasRagdolled = false;
      this.ragdollTimer = 0;
      rig.hips.rotation.x = 0;
      rig.hips.rotation.y = 0;
      rig.hips.rotation.z = 0;
      rig.torso.rotation.z = 0;
      rig.head.rotation.z = 0;
      rig.leftHip.rotation.z = 0;
      rig.rightHip.rotation.z = 0;
    }

    this.smoothSpeed += (horizontalSpeed - this.smoothSpeed) * smoothLerp;

    const hoveringMode = isDevFlying || isRidingCarpet;

    // Bulletproof grounded / airborne hysteresis so micro contact seams NEVER trap player in falling pose!
    const distAboveGround =
      groundBelowY !== null ? Math.max(0, position.y - groundBelowY) : 999;
    const effectivelyGrounded =
      grounded ||
      (!hoveringMode && !isClimbing && verticalVel <= 0.6 && distAboveGround < 0.22);

    if (effectivelyGrounded || isClimbing || hoveringMode) {
      this.airTime = 0;
    } else {
      this.airTime += dt;
    }

    const isJumpingUp = !effectivelyGrounded && !isClimbing && !hoveringMode && verticalVel > 1.2;
    const isTrulyFalling =
      !effectivelyGrounded &&
      !isClimbing &&
      !hoveringMode &&
      verticalVel < -2.2 &&
      distAboveGround > 0.34 &&
      this.airTime > 0.08;
    const isTrulyAirborne =
      !hoveringMode &&
      !isClimbing &&
      !effectivelyGrounded &&
      (isJumpingUp || (distAboveGround > 0.28 && this.airTime > 0.07));

    const targetAir = isTrulyAirborne ? 1 : 0;
    // Snap back to ground locomotion very crisply on touchdown!
    const airRate = targetAir === 0 ? 28 : 16;
    this.airborneBlend += (targetAir - this.airborneBlend) * (1 - Math.exp(-airRate * dt));
    const targetClimb = isClimbing ? 1 : 0;
    this.climbBlend += (targetClimb - this.climbBlend) * (1 - Math.exp(-18 * dt));

    // Distinct slow-walk vs fast-sprint blend weight
    const targetSprint =
      effectivelyGrounded &&
      !isClimbing &&
      !hoveringMode &&
      (isSprinting || this.smoothSpeed > 8.1) &&
      this.smoothSpeed > 1.8
        ? 1
        : 0;
    this.sprintBlend += (targetSprint - this.sprintBlend) * (1 - Math.exp(-10 * dt));

    // Smooth jump-ascent vs falling-descent blend (never triggers while standing/walking!)
    const targetFall = isTrulyFalling ? 1 : 0;
    const fallRate = targetFall === 0 ? 24 : 11;
    this.fallBlend += (targetFall - this.fallBlend) * (1 - Math.exp(-fallRate * dt));

    // Elastic takeoff stretch & impact-scaled landing squash
    if (this.jumpStretch > 0) {
      this.jumpStretch = Math.max(0, this.jumpStretch - dt * 6.5);
    }
    if (this.squash > 0) {
      this.squash = Math.max(0, this.squash - dt * 5.6);
    }
    const stretchCurve = Math.sin(this.jumpStretch * Math.PI);
    const squashCurve = Math.sin(this.squash * Math.PI) * this.squashStrength;
    const sy = 1 + stretchCurve * 0.12 - squashCurve * 0.18;
    const sxz = 1 - stretchCurve * 0.06 + squashCurve * 0.11;
    rig.group.scale.set(sxz, sy, sxz);

    if (this.hurtFlash > 0) {
      this.hurtFlash = Math.max(0, this.hurtFlash - dt);
      rig.primaryFlashMat.emissive.set(this.hurtFlash > 0 ? '#ef4444' : '#000000');
      rig.primaryFlashMat.emissiveIntensity = this.hurtFlash > 0 ? 0.95 : 0;
    }

    if (this.haloMesh.visible) {
      const baseH = this.activeId === 'girl' ? 0.86 : 0.72;
      this.haloMesh.position.y = baseH + Math.sin(performance.now() * 0.0045) * 0.04;
      this.haloMesh.rotation.z += dt * 1.6;
    }

    // Cadence scales distinctively between relaxed slow walk and energetic fast sprint
    const moveRatio = isDevFlying ? 0 : Math.min(1, this.smoothSpeed / 6.8);
    const sb = this.sprintBlend;
    if (this.smoothSpeed > 0.25 && effectivelyGrounded && !isClimbing && !isDevFlying) {
      const walkFreq = 6.2 + this.smoothSpeed * 0.48;
      const sprintFreq = 10.8 + this.smoothSpeed * 0.62;
      const freq = walkFreq + (sprintFreq - walkFreq) * sb;
      this.animPhase += dt * freq;
      this.idleTimer = 0;
    } else {
      this.idleTimer += dt;
    }

    // Freefall air-flail oscillation speeds up with fall velocity
    const fallIntensity = Math.max(0, Math.min(1, (-verticalVel - 2.0) / 18.0));
    if (isTrulyFalling) {
      this.fallPhase += dt * (9.0 + fallIntensity * 9.5);
    } else {
      this.fallPhase = 0;
    }

    if (isClimbing) {
      this.climbPhase += dt * climbSpeed * 1.75;
    }

    const stride = Math.sin(this.animPhase);
    const strideCos = Math.cos(this.animPhase);
    const idleBreathe = Math.sin(this.idleTimer * 2.5);
    const idleSway = Math.sin(this.idleTimer * 1.25);

    // =========================================================================
    // 1. SLOW MOVEMENT (RELAXED NATURAL WALK) vs IDLE
    // =========================================================================
    const walkLegAmp = 0.56 * moveRatio;
    const walkArmAmp = 0.46 * moveRatio;
    const wLeftHipX = stride * walkLegAmp;
    const wRightHipX = -stride * walkLegAmp;
    const wLeftShinX = Math.max(0, -strideCos) * 0.52 * moveRatio;
    const wRightShinX = Math.max(0, strideCos) * 0.52 * moveRatio;
    const wLeftArmX = -stride * walkArmAmp;
    const wRightArmX = stride * walkArmAmp;
    const wLeftForearmX = -0.06 - (0.14 + Math.max(0, stride) * 0.28) * moveRatio;
    const wRightForearmX = -0.06 - (0.14 + Math.max(0, -stride) * 0.28) * moveRatio;
    const wArmZ = 0.12 + 0.04 * moveRatio + (1 - moveRatio) * idleBreathe * 0.018;
    const wHipsY =
      0.74 +
      Math.abs(strideCos) * 0.036 * moveRatio +
      (1 - moveRatio) * idleBreathe * 0.015;
    const wHipsRollZ = stride * 0.022 * moveRatio;
    const wTorsoLeanX = 0.055 * moveRatio;
    const wTorsoTwistY = -stride * 0.09 * moveRatio;
    const wHeadX = -0.02 * moveRatio;
    const wHeadYaw = (1 - moveRatio) * idleSway * 0.12 + stride * 0.035 * moveRatio;
    const wHairBounceY = Math.abs(strideCos) * 0.012 * moveRatio;

    // =========================================================================
    // 2. FAST MOVEMENT (ATHLETIC SPRINT: FORWARD LEAN, BENT ELBOWS, HIGH KNEES)
    // =========================================================================
    const sLeftHipX = stride * 1.12 - 0.08;
    const sRightHipX = -stride * 1.12 - 0.08;
    const sLeftShinX = 0.16 + Math.max(0, -strideCos) * 1.24;
    const sRightShinX = 0.16 + Math.max(0, strideCos) * 1.24;
    const sLeftArmX = -stride * 1.12 - 0.10;
    const sRightArmX = stride * 1.12 - 0.10;
    const sLeftForearmX = -0.88 - Math.max(0, stride) * 0.40;
    const sRightForearmX = -0.88 - Math.max(0, -stride) * 0.40;
    const sArmZ = 0.22;
    const sHipsY = 0.715 + Math.abs(strideCos) * 0.098;
    const sHipsRollZ = stride * 0.065;
    const sTorsoLeanX = 0.30;
    const sTorsoTwistY = -stride * 0.24;
    const sHeadX = -0.22;
    const sHeadYaw = stride * 0.07;
    const sHairBounceY = Math.abs(strideCos) * 0.032;

    const mixWS = (w: number, s: number) => w + (s - w) * sb;

    // Ground pose = smooth blend of Idle/Walk -> Sprint + landing knee cushion
    const landKneeCushion = squashCurve * 0.42;
    const gLeftHipX = mixWS(wLeftHipX, sLeftHipX) - landKneeCushion * 0.5;
    const gRightHipX = mixWS(wRightHipX, sRightHipX) - landKneeCushion * 0.5;
    const gLeftShinX = mixWS(wLeftShinX, sLeftShinX) + landKneeCushion;
    const gRightShinX = mixWS(wRightShinX, sRightShinX) + landKneeCushion;
    const gLeftArmX = mixWS(wLeftArmX, sLeftArmX);
    const gRightArmX = mixWS(wRightArmX, sRightArmX);
    const gLeftForearmX = mixWS(wLeftForearmX, sLeftForearmX);
    const gRightForearmX = mixWS(wRightForearmX, sRightForearmX);
    const gArmZ = mixWS(wArmZ, sArmZ) + squashCurve * 0.14;
    const gHipsY = mixWS(wHipsY, sHipsY) - squashCurve * 0.09;
    const gHipsRollZ = mixWS(wHipsRollZ, sHipsRollZ);
    const gTorsoLeanX = mixWS(wTorsoLeanX, sTorsoLeanX) + squashCurve * 0.14;
    const gTorsoTwistY = mixWS(wTorsoTwistY, sTorsoTwistY);
    const gHeadX = mixWS(wHeadX, sHeadX);
    const gHeadYaw = mixWS(wHeadYaw, sHeadYaw);
    const gHairBounceY = mixWS(wHairBounceY, sHairBounceY);

    // =========================================================================
    // 3. JUMP ASCENT POSE (HEROIC PARKOUR LEAP — LEAD KNEE HIGH, ARMS REACHING UP)
    // =========================================================================
    const leadLeft = this.jumpLeadSign >= 0;
    const jLeftHipX = leadLeft ? -0.94 : 0.48;
    const jRightHipX = leadLeft ? 0.48 : -0.94;
    const jLeftShinX = leadLeft ? 1.26 : 0.42;
    const jRightShinX = leadLeft ? 0.42 : 1.26;
    const jLeftArmX = leadLeft ? -1.85 : -2.35;
    const jRightArmX = leadLeft ? -2.35 : -1.85;
    const jLeftForearmX = -0.44;
    const jRightForearmX = -0.44;
    const jArmZ = 0.38;
    const jHipsY = 0.78;
    const jTorsoX = 0.15;
    const jTorsoY = leadLeft ? -0.14 : 0.14;
    const jHeadX = -0.18;
    const jHairY = -0.015;

    // =========================================================================
    // 4. FALLING DESCENT POSE (ARMS SPREAD & WINDMILLING, LEGS PEDALING, WIND RUSH)
    // =========================================================================
    const flail = Math.sin(this.fallPhase);
    const flailCos = Math.cos(this.fallPhase);
    const flailAmp = 0.20 + fallIntensity * 0.34;
    const fLeftArmX = -2.18 - fallIntensity * 0.30 + flail * flailAmp;
    const fRightArmX = -2.18 - fallIntensity * 0.30 - flail * flailAmp;
    const fLeftForearmX = -0.32 - fallIntensity * 0.16 + flailCos * 0.12;
    const fRightForearmX = -0.32 - fallIntensity * 0.16 - flailCos * 0.12;
    const fArmZ = 0.72 + fallIntensity * 0.34;
    const kickAmp = 0.18 + fallIntensity * 0.28;
    const fLeftHipX = -0.26 + flail * kickAmp;
    const fRightHipX = -0.26 - flail * kickAmp;
    const fLeftShinX = 0.56 + Math.max(0, -flailCos) * (0.35 + fallIntensity * 0.32);
    const fRightShinX = 0.56 + Math.max(0, flailCos) * (0.35 + fallIntensity * 0.32);
    const fHipsY = 0.75;
    const fTorsoX = -0.12 - fallIntensity * 0.14;
    const fTorsoY = flail * (0.08 + fallIntensity * 0.10);
    const fHeadX = 0.22 + fallIntensity * 0.12;
    const fHairY = 0.02 + fallIntensity * 0.032;

    const fb = this.fallBlend;
    const mixJF = (j: number, f: number) => j + (f - j) * fb;

    const aLeftHipX = mixJF(jLeftHipX, fLeftHipX);
    const aRightHipX = mixJF(jRightHipX, fRightHipX);
    const aLeftShinX = mixJF(jLeftShinX, fLeftShinX);
    const aRightShinX = mixJF(jRightShinX, fRightShinX);
    const aLeftArmX = mixJF(jLeftArmX, fLeftArmX);
    const aRightArmX = mixJF(jRightArmX, fRightArmX);
    const aLeftForearmX = mixJF(jLeftForearmX, fLeftForearmX);
    const aRightForearmX = mixJF(jRightForearmX, fRightForearmX);
    const aArmZ = mixJF(jArmZ, fArmZ);
    const aHipsY = mixJF(jHipsY, fHipsY);
    const aTorsoX = mixJF(jTorsoX, fTorsoX);
    const aTorsoY = mixJF(jTorsoY, fTorsoY);
    const aHeadX = mixJF(jHeadX, fHeadX);
    const aHairY = mixJF(jHairY, fHairY);

    const ab = this.airborneBlend;
    const mixGA = (g: number, a: number) => g + (a - g) * ab;

    let hipsY = mixGA(gHipsY, aHipsY);
    let hipsRollZ = mixGA(gHipsRollZ, 0);
    let torsoX = mixGA(gTorsoLeanX, aTorsoX);
    let torsoY = mixGA(gTorsoTwistY, aTorsoY);
    let headX = mixGA(gHeadX, aHeadX);
    let headY = mixGA(gHeadYaw, 0);
    let leftHipX = mixGA(gLeftHipX, aLeftHipX);
    let rightHipX = mixGA(gRightHipX, aRightHipX);
    let leftShinX = mixGA(gLeftShinX, aLeftShinX);
    let rightShinX = mixGA(gRightShinX, aRightShinX);
    let leftArmX = mixGA(gLeftArmX, aLeftArmX);
    let rightArmX = mixGA(gRightArmX, aRightArmX);
    let leftForearmX = mixGA(gLeftForearmX, aLeftForearmX);
    let rightForearmX = mixGA(gRightForearmX, aRightForearmX);
    let armZ = mixGA(gArmZ, aArmZ);
    const hairY = mixGA(gHairBounceY, aHairY);

    // Ladder Climbing Animation Blend
    if (this.climbBlend > 0.005) {
      const cb = this.climbBlend;
      const cSin = Math.sin(this.climbPhase);
      const cCos = Math.cos(this.climbPhase);
      const mixC = (base: number, target: number) => base + (target - base) * cb;

      leftArmX = mixC(leftArmX, -1.95 + cSin * 0.72);
      rightArmX = mixC(rightArmX, -1.95 - cSin * 0.72);
      leftForearmX = mixC(leftForearmX, -0.68 - Math.max(0, -cSin) * 0.34);
      rightForearmX = mixC(rightForearmX, -0.68 - Math.max(0, cSin) * 0.34);
      armZ = mixC(armZ, 0.24);

      leftHipX = mixC(leftHipX, -0.42 - cSin * 0.52);
      rightHipX = mixC(rightHipX, -0.42 + cSin * 0.52);
      leftShinX = mixC(leftShinX, 0.65 + Math.max(0, -cSin) * 0.55);
      rightShinX = mixC(rightShinX, 0.65 + Math.max(0, cSin) * 0.55);

      hipsY = mixC(hipsY, 0.76 + Math.abs(cCos) * 0.04);
      hipsRollZ = mixC(hipsRollZ, cSin * 0.04);
      torsoX = mixC(torsoX, -0.06);
      torsoY = mixC(torsoY, cSin * 0.14);
      headX = mixC(headX, -0.26);
      headY = mixC(headY, -cSin * 0.08);
    }

    // Dynamic Flying Carpet Surfing / Riding Animation (horizontal cruise, nose-up climb, nose-down dive!)
    if (isRidingCarpet) {
      const hover = Math.sin(this.idleTimer * 5.2);
      const climbRatio = Math.max(-1, Math.min(1, verticalVel / 8.5));
      const cruiseLean = Math.min(0.22, this.smoothSpeed * 0.02);
      hipsY = 0.72 + hover * 0.045;
      // Lean back gently when climbing UP, lean forward when diving DOWN or cruising horizontally!
      torsoX = cruiseLean - climbRatio * 0.30;
      torsoY = 0.16;
      headX = -torsoX * 0.7;
      headY = -0.14;
      // Athletic surfer balance arms (strictly outward via XZY — zero head clipping!)
      leftArmX = -0.35 - climbRatio * 0.45;
      rightArmX = 0.18 - climbRatio * 0.35;
      leftForearmX = -0.32;
      rightForearmX = -0.32;
      armZ = 0.56 + Math.abs(climbRatio) * 0.18 + hover * 0.04;
      // Athletic bent-knee surfer stance riding on top of the carpet
      leftHipX = -0.34 - climbRatio * 0.14;
      rightHipX = 0.24 - climbRatio * 0.12;
      leftShinX = 0.52;
      rightShinX = 0.42;
    } else if (isDevFlying) {
      // Clean calm hover pose during DEV Fly Mode (zero falling flail!)
      const hover = Math.sin(this.idleTimer * 3.0);
      hipsY = 0.78 + hover * 0.04;
      torsoX = Math.min(0.24, this.smoothSpeed * 0.01);
      headX = -torsoX * 0.6;
      leftArmX = -0.22;
      rightArmX = -0.22;
      leftForearmX = -0.24;
      rightForearmX = -0.24;
      armZ = 0.46 + hover * 0.04;
      leftHipX = -0.18;
      rightHipX = 0.16;
      leftShinX = 0.38;
      rightShinX = 0.22;
    }

    rig.hips.position.y = hipsY;
    rig.hips.rotation.z = hipsRollZ;
    rig.torso.rotation.x = torsoX;
    rig.torso.rotation.y = torsoY;
    rig.head.rotation.x = headX;
    rig.head.rotation.y = headY;
    rig.hairBounceGroup.position.y = hairY;

    if (rig.backHairSway) {
      const targetSwayX = isClimbing
        ? 0.20 + Math.abs(Math.sin(this.climbPhase)) * 0.08
        : isTrulyAirborne
          ? Math.max(-0.14, Math.min(0.86, -verticalVel * 0.048 + 0.18))
          : 0.05 + moveRatio * 0.18 + sb * 0.34 + Math.abs(strideCos) * (0.06 + sb * 0.08) * moveRatio;
      const targetSwayZ = isClimbing
        ? Math.sin(this.climbPhase) * 0.08
        : isTrulyAirborne
          ? flail * 0.14 * fallIntensity
          : -stride * (0.07 + sb * 0.08) * moveRatio;
      rig.backHairSway.rotation.x += (targetSwayX - rig.backHairSway.rotation.x) * smoothLerp;
      rig.backHairSway.rotation.z += (targetSwayZ - rig.backHairSway.rotation.z) * smoothLerp;
    }

    rig.leftHip.rotation.x = leftHipX;
    rig.rightHip.rotation.x = rightHipX;
    rig.leftShin.rotation.x = leftShinX;
    rig.rightShin.rotation.x = rightShinX;
    rig.leftShoulder.rotation.x = leftArmX;
    rig.rightShoulder.rotation.x = rightArmX;
    // With shoulder rotation.order = 'XZY', -armZ on left (-X) and +armZ on right (+X)
    // is STRICTLY outward away from head & torso at EVERY pitch angle!
    const safeArmZ = Math.max(0.12, armZ);
    rig.leftShoulder.rotation.z = -safeArmZ;
    rig.rightShoulder.rotation.z = safeArmZ;
    rig.leftForearm.rotation.x = leftForearmX;
    rig.rightForearm.rotation.x = rightForearmX;

    if (groundBelowY !== null && !isClimbing && !this.firstPersonHidden) {
      const dist = Math.max(0, position.y - groundBelowY);
      const scale = Math.max(0.42, 1.0 - dist * 0.055);
      this.shadowIndicator.visible = true;
      this.shadowIndicator.position.set(position.x, groundBelowY + 0.025, position.z);
      this.shadowIndicator.scale.set(scale, scale, scale);
      (this.shadowIndicator.material as THREE.MeshBasicMaterial).opacity =
        Math.max(0.12, 0.5 - dist * 0.035);
    } else {
      this.shadowIndicator.visible = false;
    }
  }

  /**
   * Joyful celebratory Victory Animation played when the player crosses the Finish Gate.
   * Both arms cheer upward in a triumphant V-pose with rhythmic celebration hops.
   */
  public updateVictory(
    dt: number,
    position: THREE.Vector3,
    facingYaw: number,
    victoryTime: number
  ): void {
    this.setFirstPersonHidden(false);
    this.root.position.copy(position);

    // Smoothly turn character toward celebrating camera
    let diff = facingYaw - this.root.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    this.root.rotation.y += diff * Math.min(1, dt * 8);

    const rig = this.activeRig;
    const hopCycle = Math.abs(Math.sin(victoryTime * 4.4));
    const cheerWave = Math.sin(victoryTime * 6.5);
    const hopHeight = hopCycle * 0.42;

    rig.group.scale.set(1 - hopCycle * 0.05, 1 + hopCycle * 0.08, 1 - hopCycle * 0.05);
    rig.hips.position.y = 0.74 + hopHeight;
    rig.hips.rotation.z = Math.sin(victoryTime * 3.2) * 0.06;
    rig.torso.rotation.x = -0.08 + hopCycle * 0.08;
    rig.torso.rotation.y = Math.sin(victoryTime * 2.2) * 0.16;
    rig.head.rotation.x = -0.1 + Math.sin(victoryTime * 4.4) * 0.08;
    rig.head.rotation.y = Math.sin(victoryTime * 2.2) * 0.12;
    rig.hairBounceGroup.position.y = hopCycle * 0.035;

    // Triumphant raised V-arms cheering (strictly outward via XZY order — zero head clipping!)
    const cheerOut = 0.54 + hopCycle * 0.14;
    rig.leftShoulder.rotation.x = -2.56 + cheerWave * 0.16;
    rig.rightShoulder.rotation.x = -2.56 - cheerWave * 0.16;
    rig.leftShoulder.rotation.z = -cheerOut;
    rig.rightShoulder.rotation.z = cheerOut;
    rig.leftForearm.rotation.x = -0.28 + cheerWave * 0.1;
    rig.rightForearm.rotation.x = -0.28 - cheerWave * 0.1;

    // Playful celebratory leg tuck on hop
    rig.leftHip.rotation.x = -hopCycle * 0.42;
    rig.rightHip.rotation.x = hopCycle * 0.24;
    rig.leftShin.rotation.x = hopCycle * 0.72;
    rig.rightShin.rotation.x = hopCycle * 0.48;

    if (rig.backHairSway) {
      rig.backHairSway.rotation.x = 0.22 + hopCycle * 0.25;
      rig.backHairSway.rotation.z = Math.sin(victoryTime * 3.2) * 0.1;
    }

    if (this.haloMesh.visible) {
      const baseH = this.activeId === 'girl' ? 0.86 : 0.72;
      this.haloMesh.position.y = baseH + Math.sin(victoryTime * 5.0) * 0.05;
      this.haloMesh.rotation.z += dt * 2.4;
    }

    this.shadowIndicator.visible = true;
    this.shadowIndicator.position.set(position.x, position.y + 0.025, position.z);
    const s = Math.max(0.6, 1 - hopHeight * 0.55);
    this.shadowIndicator.scale.set(s, s, s);
    (this.shadowIndicator.material as THREE.MeshBasicMaterial).opacity = 0.42 - hopHeight * 0.25;
  }

  public get toolHand(){return this.activeRig.rightForearm;}

  /**
   * Expressive 3-phase full-body Slap / Tool Swing Animation (`progress` in 0..1):
   *  - 0.00..0.28: Athletic wind-up (torso twists right, arm draws wide back)
   *  - 0.28..0.66: Explosive forehand slap arc sweep (torso snaps left, arm whips wide forward)
   *  - 0.66..1.00: Crisp follow-through recovery (strictly outward via XZY — zero head clip!)
   */
  public swingTool(progress: number): void {
    const t = Math.max(0, Math.min(1, progress));
    const rig = this.activeRig;

    let armPitch = 0;
    let armOut = 0;
    let forearmBend = 0;
    let torsoTwist = 0;
    let torsoLean = 0;
    let leftArmCounter = 0;

    if (t < 0.28) {
      // Wind-up
      const k = Math.sin((t / 0.28) * (Math.PI / 2));
      armPitch = 0.55 * k;
      armOut = 0.72 * k;
      forearmBend = -0.65 * k;
      torsoTwist = -0.45 * k;
      torsoLean = -0.10 * k;
      leftArmCounter = -0.35 * k;
    } else if (t < 0.66) {
      // Explosive horizontal forehand slap arc!
      const k = (t - 0.28) / 0.38;
      const ease = 1 - Math.pow(1 - k, 3);
      armPitch = 0.55 - 2.35 * ease;
      armOut = 0.72 + Math.sin(k * Math.PI) * 0.42 - 0.22 * ease;
      forearmBend = -0.65 + 0.42 * ease;
      torsoTwist = -0.45 + 1.05 * ease;
      torsoLean = -0.10 + 0.32 * ease;
      leftArmCounter = -0.35 + 0.72 * ease;
    } else {
      // Smooth follow-through settle
      const k = 1 - (t - 0.66) / 0.34;
      const smooth = k * k * (3 - 2 * k);
      armPitch = -1.80 * smooth;
      armOut = 0.50 * smooth;
      forearmBend = -0.23 * smooth;
      torsoTwist = 0.60 * smooth;
      torsoLean = 0.22 * smooth;
      leftArmCounter = 0.37 * smooth;
    }

    rig.torso.rotation.y += torsoTwist;
    rig.torso.rotation.x += torsoLean;
    rig.rightShoulder.rotation.x = armPitch;
    rig.rightShoulder.rotation.z = Math.max(0.28, rig.rightShoulder.rotation.z + armOut);
    rig.rightForearm.rotation.x = forearmBend;
    rig.leftShoulder.rotation.x += leftArmCounter;
    rig.leftShoulder.rotation.z = Math.min(-0.24, rig.leftShoulder.rotation.z - armOut * 0.3);
  }

  /**
   * Lightweight, zero-allocation heroic idle & champion pose for 3D Lobby Hall of Fame podiums.
   * Uses the exact gameplay rig while keeping per-frame CPU overhead minimal.
   */
  public updatePodiumIdle(simTime: number, rank: 1 | 2 | 3): void {
    const rig = this.activeRig;
    const phase = simTime * 2.1 + rank * 1.4;
    const breathe = Math.sin(phase) * 0.018;

    rig.hips.position.set(0, 0.78 + breathe, 0);
    rig.hips.rotation.set(0, 0, 0);
    rig.torso.rotation.set(0.03, Math.sin(simTime * 0.8 + rank) * 0.08, 0);
    rig.head.rotation.set(
      Math.sin(phase * 0.7) * 0.05,
      Math.sin(simTime * 0.9 + rank * 1.1) * 0.14,
      0
    );

    if (rank === 1) {
      // Champion #1 proud raised victory wave!
      rig.rightShoulder.rotation.set(-2.35 + Math.sin(simTime * 3.8) * 0.16, 0, 0.34);
      rig.rightForearm.rotation.set(-0.35 + Math.sin(simTime * 3.8) * 0.18, 0, 0);
      rig.leftShoulder.rotation.set(0.1, 0, -0.22);
      rig.leftForearm.rotation.set(-0.32, 0, 0);
    } else if (rank === 2) {
      // #2 confident athletic stance
      rig.leftShoulder.rotation.set(-0.12, 0, -0.26);
      rig.leftForearm.rotation.set(-0.42, 0, 0);
      rig.rightShoulder.rotation.set(0.12, 0, 0.24);
      rig.rightForearm.rotation.set(-0.28, 0, 0);
    } else {
      // #3 relaxed proud pose
      rig.leftShoulder.rotation.set(0.08, 0, -0.22);
      rig.leftForearm.rotation.set(-0.26, 0, 0);
      rig.rightShoulder.rotation.set(-0.1, 0, 0.24);
      rig.rightForearm.rotation.set(-0.38, 0, 0);
    }

    rig.leftHip.rotation.set(0.04, 0, -0.04);
    rig.leftShin.rotation.set(0.04, 0, 0);
    rig.rightHip.rotation.set(-0.04, 0, 0.04);
    rig.rightShin.rotation.set(0.04, 0, 0);

    if (this.haloMesh.visible) {
      this.haloMesh.rotation.z = simTime * 1.4;
      this.haloMesh.position.y = (this.activeId === 'girl' ? 0.86 : 0.72) + Math.sin(simTime * 2.8) * 0.025;
    }
  }

  public dispose(): void {
    this.boyRig.outfitLayer?.dispose();
    this.girlRig.outfitLayer?.dispose();
    this.root.removeFromParent();
    this.shadowIndicator.removeFromParent();
    this.root.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.libraryGeometry) {
        obj.geometry.dispose();
      }
    });
    this.materials.forEach((m) => m.dispose());
    this.textures.forEach((t) => t.dispose());
    this.shadowIndicator.geometry.dispose();
  }
}
