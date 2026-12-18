import * as THREE from 'three';
import { summit } from './assets/Summit';
import { CHARACTER_SKINS } from './constants';
import { CharacterMesh } from './CharacterMesh';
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
  character: CharacterMesh;
  ghostAvatar: THREE.Group;
  ringMat: THREE.MeshStandardMaterial;
  hasChampion: boolean;
  plateCanvas: HTMLCanvasElement;
  plateTex: THREE.CanvasTexture;
}

/**
 * Polished translucent crystal silhouette shown ONLY when a Top-3 podium slot
 * has no recorded champion yet (never used when real player character data exists!).
 */
function createAwaitingSilhouette(): THREE.Group {
  const g = new THREE.Group();
  const ghostMat = new THREE.MeshStandardMaterial({
    color: '#64748b',
    emissive: '#38bdf8',
    emissiveIntensity: 0.28,
    transparent: true,
    opacity: 0.32,
    roughness: 0.35,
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
  ctx.fillStyle = 'rgba(10, 16, 36, 0.94)';
  ctx.fillRect(10, 10, w - 20, h - 20);

  const borderGrad = ctx.createLinearGradient(0, 0, w, 0);
  borderGrad.addColorStop(0, '#cbd5e1');
  borderGrad.addColorStop(0.5, '#fbbf24');
  borderGrad.addColorStop(1, '#f59e0b');
  ctx.strokeStyle = borderGrad;
  ctx.lineWidth = 8;
  ctx.strokeRect(14, 14, w - 28, h - 28);

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 52px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('WEEKLY TOP 3 – BEST THIS WEEK', w / 2, 86);

  const sub =
    status === 'loading'
      ? 'SYNCING WEEKLY CHAMPIONS...'
      : status === 'offline'
        ? hasEntries
          ? 'THIS WEEK · FASTEST LOCAL TOWER RUNS'
          : 'FINISH THIS WEEK TO CLAIM WEEKLY #1!'
        : hasEntries
          ? 'VERIFIED FASTEST RUNS · LAST 7 DAYS'
          : 'FINISH THIS WEEK TO CLAIM WEEKLY #1!';

  ctx.fillStyle = status === 'offline' ? '#93c5fd' : '#7dd3fc';
  ctx.font = '700 28px "Space Grotesk", system-ui, sans-serif';
  ctx.fillText(sub, w / 2, 156);
  tex.needsUpdate = true;
}

function paintPodiumPlate(
  canvas: HTMLCanvasElement,
  tex: THREE.CanvasTexture,
  rank: 1 | 2 | 3,
  entry: LeaderboardEntry | null,
  skinColor?: string
): void {
  const ctx = canvas.getContext('2d')!;
  const w = canvas.width;
  const h = canvas.height;

  const accent = rank === 1 ? '#fbbf24' : rank === 2 ? '#e2e8f0' : '#f59e0b';
  const badge = rank === 1 ? '#1 GOLD' : rank === 2 ? '#2 SILVER' : '#3 BRONZE';

  ctx.fillStyle = '#091228';
  ctx.fillRect(0, 0, w, h);

  // Top skin/rank accent ribbon
  ctx.fillStyle = skinColor ?? accent;
  ctx.fillRect(10, 10, w - 20, 14);

  ctx.strokeStyle = accent;
  ctx.lineWidth = 10;
  ctx.strokeRect(8, 8, w - 16, h - 16);

  ctx.fillStyle = accent;
  ctx.font = '900 42px "Space Grotesk", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(badge, w / 2, 72);

  if (entry) {
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 44px "Space Grotesk", system-ui, sans-serif';
    const safeName = entry.nickname.slice(0, 16);
    ctx.fillText(safeName, w / 2, 144, w - 48);

    ctx.fillStyle = '#38bdf8';
    ctx.font = '800 42px "Space Grotesk", monospace';
    ctx.fillText(formatTimeMs(entry.timeMs), w / 2, 208);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.font = '700 34px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('AWAITING', w / 2, 142);
    ctx.fillText('CHAMPION', w / 2, 190);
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
 * Builds the 3D Lobby "GLOBAL TOP 3 – HALL OF FAME" tiered Gold/Silver/Bronze podium.
 * Displays the ACTUAL in-game CharacterMesh models (Leo/Maya + exact player skin & halo),
 * player display names, and verified tower completion times.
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
    const standRingGeom = new THREE.TorusGeometry(0.68, 0.045, 8, 28);
    standRingGeom.rotateX(Math.PI / 2);
    disposableGeoms.push(podGeom, capGeom, standRingGeom);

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

    const ringMat = new THREE.MeshStandardMaterial({
      color: def.color,
      emissive: def.color,
      emissiveIntensity: def.rank === 1 ? 0.95 : 0.45,
      roughness: 0.2,
      metalness: 0.5,
    });
    disposableMats.push(ringMat);
    const topY = baseY + def.height + 0.16;
    const standRing = new THREE.Mesh(standRingGeom, ringMat);
    standRing.position.set(def.x, topY + 0.02, 0);
    group.add(standRing);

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

    // Live 3D REAL Player Character container atop the podium
    const avatarGroup = new THREE.Group();
    avatarGroup.position.set(def.x, topY, 0);
    group.add(avatarGroup);

    const character = new CharacterMesh(avatarGroup, 'boy', CHARACTER_SKINS[0], {
      podiumMode: true,
    });
    character.root.visible = false;
    character.updatePodiumIdle(0, def.rank);

    const ghostAvatar = createAwaitingSilhouette();
    ghostAvatar.visible = true;
    avatarGroup.add(ghostAvatar);

    paintPodiumPlate(plateCanvas, plateTex, def.rank, null);

    slots.push({
      rank: def.rank,
      topY,
      x: def.x,
      avatarGroup,
      character,
      ghostAvatar,
      ringMat,
      hasChampion: false,
      plateCanvas,
      plateTex,
    });
  }

  // Floating 3D Golden Crown proudly crowning the #1 Gold Podium (clear of character & halo!)
  const crownGroup = new THREE.Group();
  const crownBaseY = 0.5 + 2.0 + 0.16 + 2.55;
  crownGroup.position.set(0, crownBaseY, 0);
  const goldCrownMat = mats.getMetalMaterial('#fde047', 0.18, 0.9, '#d97706', 0.48);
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
  const postGeom = new THREE.CylinderGeometry(0.14, 0.16, 6.4, 12);
  disposableGeoms.push(headerGeom, postGeom);
  const headerMat = new THREE.MeshBasicMaterial({ map: headerTex, side: THREE.DoubleSide });
  disposableMats.push(headerMat);

  const headerMesh = new THREE.Mesh(headerGeom, headerMat);
  headerMesh.position.set(0, 6.55, -0.6);
  group.add(headerMesh);

  for (const px of [-4.25, 4.25]) {
    const post = new THREE.Mesh(postGeom, daisMat);
    post.position.set(px, 3.45, -0.6);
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
      if (entry) {
        const charId: CharacterId = entry.characterId === 'girl' ? 'girl' : 'boy';
        const skin =
          CHARACTER_SKINS.find((s) => s.id === entry.skinId) ?? CHARACTER_SKINS[0];
        const showHalo = entry.showHalo !== false;

        slot.character.setCharacter(charId);
        slot.character.applySkin(skin, showHalo);
        slot.character.applyOutfit(entry.outfit ?? null);
        slot.character.root.visible = true;
        slot.ghostAvatar.visible = false;
        slot.hasChampion = true;
        const accentHex =
          entry.outfit?.jacketStyle && entry.outfit.jacketStyle !== 'none'
            ? entry.outfit.jacketColor
            : entry.outfit?.tshirtColor || skin.primary;
        slot.ringMat.color.set(accentHex);
        slot.ringMat.emissive.set(accentHex);
        paintPodiumPlate(slot.plateCanvas, slot.plateTex, slot.rank, entry, accentHex);
      } else {
        slot.character.root.visible = false;
        slot.ghostAvatar.visible = true;
        slot.hasChampion = false;
        paintPodiumPlate(slot.plateCanvas, slot.plateTex, slot.rank, null);
      }
    }
  };

  const updateAnimation = (simTime: number): void => {
    crownGroup.rotation.y = simTime * 1.1;
    crownGroup.position.y = crownBaseY + Math.sin(simTime * 2.4) * 0.1;
    for (let i = 0; i < slots.length; i++) {
      const s = slots[i];
      s.avatarGroup.rotation.y = Math.sin(simTime * 0.75 + i * 1.4) * 0.14;
      if (s.hasChampion) {
        s.character.updatePodiumIdle(simTime, s.rank);
      }
    }
  };

  const dispose = (): void => {
    for (const slot of slots) {
      slot.character.dispose();
    }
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
