import * as THREE from 'three';
import { summit } from './assets/Summit';
import type {
  CharacterId,
  LeaderboardEntry,
  LeaderboardSourceStatus,
} from '../types/game';
import { formatTimeMs } from '../storage/persistence';
import type { MaterialLibrary } from './assets/MaterialLibrary';

interface PodiumSlot {
  rank: 1 | 2 | 3;
  topY: number;
  x: number;
  avatarGroup: THREE.Group;
  boyAvatar: THREE.Group;
  girlAvatar: THREE.Group;
  ghostAvatar: THREE.Group;
  plateCanvas: HTMLCanvasElement;
  plateTex: THREE.CanvasTexture;
}

/**
 * Lightweight stylized 3D trophy statue / character avatar for the Lobby Hall of Fame podiums.
 * Matches Leo (boy) and Maya (girl) visual identities cleanly without heavy per-frame rig cost.
 */
function createPodiumAvatar(kind: CharacterId | 'ghost'): THREE.Group {
  const g = new THREE.Group();

  if (kind === 'ghost') {
    const ghostMat = new THREE.MeshStandardMaterial({
      color: '#64748b',
      emissive: '#38bdf8',
      emissiveIntensity: 0.25,
      transparent: true,
      opacity: 0.34,
      roughness: 0.4,
    });
    const head = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.34, 16), ghostMat);
    head.position.y = 1.52;
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.6, 0.28), ghostMat);
    torso.position.y = 1.02;
    const legL = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.64, 0.2), ghostMat);
    legL.position.set(-0.14, 0.34, 0);
    const legR = legL.clone();
    legR.position.x = 0.14;
    g.add(head, torso, legL, legR);
    return g;
  }

  const isGirl = kind === 'girl';
  const skinMat = new THREE.MeshStandardMaterial({ color: '#f4f0eb', roughness: 0.38 });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: isGirl ? '#1663a8' : '#141822',
    roughness: 0.4,
  });
  const innerMat = new THREE.MeshStandardMaterial({
    color: isGirl ? '#ebe8e3' : '#1d7cd6',
    roughness: 0.4,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: isGirl ? '#852846' : '#182421',
    roughness: 0.6,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: isGirl ? '#cf420e' : '#8a4312',
    roughness: 0.35,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: '#111827', roughness: 0.4 });

  // Legs + shoes
  for (const sx of [-0.14, 0.14]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.64, 0.22), pantsMat);
    leg.position.set(sx, 0.4, 0);
    leg.castShadow = true;
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.14, 0.3), shoeMat);
    shoe.position.set(sx, 0.07, 0.04);
    g.add(leg, shoe);
  }

  // Torso + inner shirt stripe
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.62, 0.3), jacketMat);
  torso.position.y = 1.04;
  torso.castShadow = true;
  const shirt = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.61, 0.31), innerMat);
  shirt.position.y = 1.04;
  g.add(torso, shirt);

  // Arms in confident victory stance
  for (const sx of [-0.38, 0.38]) {
    const upper = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.3, 0.18), jacketMat);
    upper.position.set(sx, 1.18, 0);
    upper.rotation.z = sx < 0 ? 0.14 : -0.14;
    const lower = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.28, 0.17), skinMat);
    lower.position.set(sx * 1.05, 0.9, 0.02);
    g.add(upper, lower);
  }

  // Head + clean hair silhouette
  const head = new THREE.Mesh(new THREE.CylinderGeometry(0.23, 0.23, 0.35, 18), skinMat);
  head.position.y = 1.56;
  head.castShadow = true;
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.26, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.46),
    hairMat
  );
  hairCap.position.y = 1.64;
  g.add(head, hairCap);

  if (isGirl) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.135, 16, 12), hairMat);
    bun.position.set(0, 1.93, -0.04);
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.24, 0.36, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      hairMat
    );
    backHair.position.set(0, 1.52, -0.01);
    g.add(bun, backHair);
  } else {
    const backHair = new THREE.Mesh(
      new THREE.CylinderGeometry(0.25, 0.24, 0.26, 16, 1, false, Math.PI * 0.55, Math.PI * 0.9),
      hairMat
    );
    backHair.position.set(0, 1.55, -0.01);
    g.add(backHair);
  }

  // Simple crisp eyes & smile on front (+Z)
  const eyeMat = new THREE.MeshBasicMaterial({ color: '#0f172a' });
  for (const ex of [-0.075, 0.075]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8), eyeMat);
    eye.position.set(ex, 1.58, 0.22);
    g.add(eye);
  }

  return g;
}

function createHallHeaderCanvas(): {
  canvas: HTMLCanvasElement;
  tex: THREE.CanvasTexture;
} {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 220;
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return { canvas, tex };
}

function paintHallHeader(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  status: LeaderboardSourceStatus,
  hasEntries: boolean
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = 'rgba(10, 14, 28, 0.92)';
  ctx.fillRect(10, 10, w - 20, h - 20);

  const borderGrad = ctx.createLinearGradient(0, 0, w, 0);
  borderGrad.addColorStop(0, '#94a3b8');
  borderGrad.addColorStop(0.5, '#fbbf24');
  borderGrad.addColorStop(1, '#d97706');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 54px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GLOBAL TOP 3 – HALL OF FAME', w / 2, 88);

  const sub =
    status === 'loading'
      ? 'SYNCING GLOBAL LEADERBOARD...'
      : status === 'offline'
        ? hasEntries
          ? 'OFFLINE MODE — SHOWING LOCAL BEST RECORDS'
          : 'GLOBAL LEADERBOARD TEMPORARILY UNAVAILABLE'
        : hasEntries
          ? 'VERIFIED FASTEST TOWER COMPLETIONS'
          : 'NO GLOBAL CHAMPIONS YET — CONQUER THE TOWER TO CLAIM #1!';

  ctx.fillStyle = status === 'offline' ? '#fda4af' : '#93c5fd';
  ctx.font = '700 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(sub, w / 2, 158);
  tex.needsUpdate = true;
}

function paintPodiumPlate(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  rank: 1 | 2 | 3,
  entry: LeaderboardEntry | null
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  const accent = rank === 1 ? '#fbbf24' : rank === 2 ? '#e2e8f0' : '#f59e0b';
  const badge = rank === 1 ? '#1 GOLD' : rank === 2 ? '#2 SILVER' : '#3 BRONZE';

  ctx.fillStyle = '#0b1022';
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = accent;
  ctx.font = '900 44px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, w / 2, 68);

  if (entry) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 46px "Space Grotesk", system-ui, sans-serif';
    const safeName = entry.nickname.slice(0, 14);
    ctx.fillText(safeName, w / 2, 142);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 42px "Space Grotesk", monospace';
    ctx.fillText(formatTimeMs(entry.timeMs), w / 2, 206);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 34px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('AWAITING', w / 2, 140);
    ctx.fillText('CHAMPION', w / 2, 188);
  }

  tex.needsUpdate = true;
}

export interface HallOfFameHandle {
  group: THREE.Group;
  updateEntries: (entries: LeaderboardEntry[], status: LeaderboardSourceStatus) => void;
  updateAnimation: (simTime: number) => void;
  dispose: () => void;
}

/**
 * Builds the 3D Lobby "GLOBAL TOP 3 – HALL OF FAME" tiered Gold/Silver/Bronze podium
 * inside the expanded R=20 lobby courtyard. Connected directly to real leaderboard data.
 */
export function buildHallOfFame(mats: MaterialLibrary): HallOfFameHandle {
  const group = new THREE.Group();
  // Placed cleanly in South Lobby courtyard (+Z = 12.2) facing inward toward spawn (-Z)
  group.position.set(0, 0, 12.2);
  group.rotation.y = Math.PI;

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  // Stepped architectural dark-marble dais base
  const dais1Geom = new THREE.CylinderGeometry(6.1, 6.5, 0.28, 32);
  const dais2Geom = new THREE.CylinderGeometry(5.2, 5.5, 0.22, 32);
  disposableGeoms.push(dais1Geom, dais2Geom);
  const daisMat = mats.getMetalMaterial('#1e293b', 0.32, 0.55);
  const dais1 = new THREE.Mesh(dais1Geom, daisMat);
  dais1.position.y = 0.14;
  dais1.receiveShadow = true;
  const dais2 = new THREE.Mesh(dais2Geom, daisMat);
  dais2.position.y = 0.39;
  dais2.receiveShadow = true;
  group.add(dais1, dais2);

  // Subtle metallic edge ring around dais
  const trimGeom = new THREE.TorusGeometry(6.1, 0.08, 10, 48);
  trimGeom.rotateX(Math.PI / 2);
  disposableGeoms.push(trimGeom);
  const trimMat = mats.getMetalMaterial('#f59e0b', 0.24, 0.85, '#b45309', 0.3);
  const trimRing = new THREE.Mesh(trimGeom, trimMat);
  trimRing.position.y = 0.28;
  group.add(trimRing);

  // 3 Tiered Podiums: #1 Gold (Center, tallest), #2 Silver (Left), #3 Bronze (Right)
  const slotDefs: {
    rank: 1 | 2 | 3;
    x: number;
    height: number;
    color: string;
    emissive: string;
  }[] = [
    { rank: 1, x: 0, height: 2.0, color: '#fbbf24', emissive: '#b45309' },
    { rank: 2, x: -2.75, height: 1.45, color: '#cbd5e1', emissive: '#475569' },
    { rank: 3, x: 2.75, height: 1.05, color: '#d97706', emissive: '#78350f' },
  ];

  const slots: PodiumSlot[] = [];

  for (const def of slotDefs) {
    const podGeom = new THREE.BoxGeometry(2.25, def.height, 2.25);
    const capGeom = new THREE.BoxGeometry(2.42, 0.16, 2.42);
    disposableGeoms.push(podGeom, capGeom);

    const podMat = mats.getMetalMaterial(def.color, 0.24, 0.84, def.emissive, 0.22);
    const baseY = 0.5;
    const shell = summit(def.rank === 1 ? 'Champion' : def.rank === 2 ? 'Silver' : 'Bronze');
    const pod = shell ?? new THREE.Mesh(podGeom, podMat);
    if (shell) pod.scale.y = def.height;
    pod.position.set(def.x, baseY + def.height / 2, 0);
    pod.castShadow = true;
    pod.receiveShadow = true;
    group.add(pod);

    const cap = new THREE.Mesh(capGeom, podMat);
    cap.position.set(def.x, baseY + def.height + 0.08, 0);
    cap.castShadow = true;
    group.add(cap);

    // Front Nameplate Canvas (Rank, Nickname, Best Time)
    const plateCanvas = document.createElement('canvas');
    plateCanvas.width = 512;
    plateCanvas.height = 256;
    const plateTex = new THREE.CanvasTexture(plateCanvas);
    plateTex.colorSpace = THREE.SRGBColorSpace;
    disposableTextures.push(plateTex);

    const plateGeom = new THREE.PlaneGeometry(2.05, Math.min(1.02, def.height - 0.12));
    disposableGeoms.push(plateGeom);
    const plateMat = new THREE.MeshBasicMaterial({ map: plateTex });
    disposableMats.push(plateMat);
    const plateMesh = new THREE.Mesh(plateGeom, plateMat);
    plateMesh.position.set(def.x, baseY + def.height * 0.52, 1.14);
    group.add(plateMesh);

    // Live 3D Avatar container atop the podium
    const topY = baseY + def.height + 0.16;
    const avatarGroup = new THREE.Group();
    avatarGroup.position.set(def.x, topY, 0);

    const boyAvatar = createPodiumAvatar('boy');
    const girlAvatar = createPodiumAvatar('girl');
    const ghostAvatar = createPodiumAvatar('ghost');
    boyAvatar.visible = false;
    girlAvatar.visible = false;
    ghostAvatar.visible = true;

    avatarGroup.add(boyAvatar, girlAvatar, ghostAvatar);
    group.add(avatarGroup);

    paintPodiumPlate(plateCanvas, plateTex, def.rank, null);

    slots.push({
      rank: def.rank,
      topY,
      x: def.x,
      avatarGroup,
      boyAvatar,
      girlAvatar,
      ghostAvatar,
      plateCanvas,
      plateTex,
    });
  }

  // Floating 3D Golden Crown proudly crowning the #1 Gold Podium!
  const crownGroup = new THREE.Group();
  crownGroup.position.set(0, 0.5 + 2.0 + 0.16 + 2.35, 0);
  const goldCrownMat = mats.getMetalMaterial('#fde047', 0.18, 0.9, '#d97706', 0.45);
  const crownRingGeom = new THREE.CylinderGeometry(0.36, 0.30, 0.22, 12, 1, true);
  const crownTipGeom = new THREE.ConeGeometry(0.11, 0.32, 4);
  disposableGeoms.push(crownRingGeom, crownTipGeom);
  crownGroup.add(new THREE.Mesh(crownRingGeom, goldCrownMat));
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const tip = new THREE.Mesh(crownTipGeom, goldCrownMat);
    tip.position.set(Math.cos(a) * 0.32, 0.24, Math.sin(a) * 0.32);
    crownGroup.add(tip);
  }
  group.add(crownGroup);

  // Overhead "GLOBAL TOP 3 – HALL OF FAME" Architectural Sign Arch
  const { canvas: headerCanvas, tex: headerTex } = createHallHeaderCanvas();
  disposableTextures.push(headerTex);
  paintHallHeader(headerCanvas, headerTex, 'loading', false);

  const headerGeom = new THREE.PlaneGeometry(8.2, 1.76);
  const postGeom = new THREE.CylinderGeometry(0.14, 0.16, 6.2, 12);
  disposableGeoms.push(headerGeom, postGeom);
  const headerMat = new THREE.MeshBasicMaterial({ map: headerTex, side: THREE.DoubleSide });
  disposableMats.push(headerMat);

  const headerMesh = new THREE.Mesh(headerGeom, headerMat);
  headerMesh.position.set(0, 6.4, -0.6);
  group.add(headerMesh);

  for (const px of [-4.25, 4.25]) {
    const post = new THREE.Mesh(postGeom, daisMat);
    post.position.set(px, 3.35, -0.6);
    group.add(post);
  }

  const updateEntries = (
    entries: LeaderboardEntry[],
    status: LeaderboardSourceStatus
  ): void => {
    const top3 = [...entries].sort((a, b) => a.timeMs - b.timeMs).slice(0, 3);
    paintHallHeader(headerCanvas, headerTex, status, top3.length > 0);

    for (const slot of slots) {
      const entry = top3[slot.rank - 1] ?? null;
      paintPodiumPlate(slot.plateCanvas, slot.plateTex, slot.rank, entry);
      if (entry) {
        const isGirl = entry.characterId === 'girl';
        slot.boyAvatar.visible = !isGirl;
        slot.girlAvatar.visible = isGirl;
        slot.ghostAvatar.visible = false;
      } else {
        slot.boyAvatar.visible = false;
        slot.girlAvatar.visible = false;
        slot.ghostAvatar.visible = true;
      }
    }
  };

  const updateAnimation = (simTime: number): void => {
    crownGroup.rotation.y = simTime * 1.1;
    crownGroup.position.y = 5.02 + Math.sin(simTime * 2.4) * 0.12;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.avatarGroup.rotation.y = Math.sin(simTime * 0.8 + i * 1.4) * 0.16;
    }
  };

  const dispose = (): void => {
    group.traverse((obj) => {
      if (obj instanceof THREE.Mesh && !obj.userData.libraryGeometry) {
        obj.geometry.dispose();
      }
    });
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
  };

  return { group, updateEntries, updateAnimation, dispose };
}
