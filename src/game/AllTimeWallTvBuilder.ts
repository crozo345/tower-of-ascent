import * as THREE from 'three';
import { CHARACTER_SKINS } from './constants';
import type { LeaderboardEntry, LeaderboardSourceStatus } from '../types/game';
import { formatTimeMs } from '../storage/persistence';
import type { MaterialLibrary } from './assets/MaterialLibrary';

export interface AllTimeWallTvHandle {
  group: THREE.Group;
  updateEntries: (entries: LeaderboardEntry[], status: LeaderboardSourceStatus) => void;
  updateAnimation: (simTime: number) => void;
  dispose: () => void;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

/**
 * Builds a luxury animated 3D Wall-Mounted Smart TV / Digital Stadium Leaderboard
 * ("ALL-TIME LEGENDS") mounted flush onto the North-East Lobby Wall right inside
 * the player's starting view. Features a sleek beveled metallic TV chassis,
 * steel wall brackets, pulsing Sky-Cyan/Gold LED ambilight frame, floating sparkle
 * motes, and a live animated 1024x640 digital screen!
 */
export function buildAllTimeWallTv(mats: MaterialLibrary): AllTimeWallTvHandle {
  const group = new THREE.Group();
  group.name = 'AllTimeWallTvLeaderboard';

  // Mounted flush against the North-East 12-sided Lobby wall panel (angle = -30 deg from -Z)
  // Immediately visible to players spawning at (0, 0.55, 2.5) facing -Z!
  group.position.set(8.62, 5.45, -14.94);
  group.rotation.y = -Math.PI / 6;

  const disposableGeoms: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTextures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    disposableGeoms.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMats.push(m);
    return m;
  };

  // Tilted TV assembly for comfortable floor-level viewing
  const tvRig = new THREE.Group();
  tvRig.rotation.x = 0.065;
  group.add(tvRig);

  const W = 8.4;
  const H = 5.25;

  // 1. Sleek Brushed Navy-Titanium TV Rear Chassis & Outer Bezel
  const chassisMat = mats.getMetalMaterial('#0f274d', 0.28, 0.72, '#0a1c38', 0.16);
  const bezelMat = mats.getMetalMaterial('#1e4b85', 0.22, 0.82, '#0c2954', 0.24);
  const steelMat = mats.getMetalMaterial('#64748b', 0.34, 0.85);
  const goldMat = mats.getMetalMaterial('#ffda57', 0.2, 0.9, '#d97706', 0.42);

  const chassis = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 0.46, H + 0.44, 0.34)), chassisMat);
  chassis.position.z = -0.18;
  chassis.castShadow = true;
  tvRig.add(chassis);

  // Sculpted 4-sided raised front bezel frame around screen
  const barThick = 0.22;
  const topBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 0.52, barThick, 0.16)), bezelMat);
  topBezel.position.set(0, H / 2 + barThick / 2, 0.02);
  const botBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 0.52, barThick + 0.08, 0.18)), bezelMat);
  botBezel.position.set(0, -(H / 2 + (barThick + 0.08) / 2), 0.03);
  const leftBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barThick, H + 0.06, 0.16)), bezelMat);
  leftBezel.position.set(-(W / 2 + barThick / 2), 0, 0.02);
  const rightBezel = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(barThick, H + 0.06, 0.16)), bezelMat);
  rightBezel.position.set(W / 2 + barThick / 2, 0, 0.02);
  tvRig.add(topBezel, botBezel, leftBezel, rightBezel);

  // Corner gold chamfer accents
  const cornerGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.32, 0.2));
  for (const sx of [-1, 1]) {
    for (const sy of [-1, 1]) {
      const c = new THREE.Mesh(cornerGeo, goldMat);
      c.position.set(sx * (W / 2 + 0.18), sy * (H / 2 + 0.16), 0.03);
      tvRig.add(c);
    }
  }

  // Power / Broadcast Status LED dot on bottom bezel
  const statusLedMat = trackMat(
    new THREE.MeshBasicMaterial({ color: '#34d399' })
  );
  const statusLed = new THREE.Mesh(trackGeo(new THREE.SphereGeometry(0.055, 10, 10)), statusLedMat);
  statusLed.position.set(W / 2 - 0.45, -(H / 2 + 0.15), 0.125);
  tvRig.add(statusLed);

  // 2. Animated LED Ambilight Perimeter Bars (pulses smoothly Sky-Cyan <-> Gold!)
  const ledMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#63ebff',
      emissive: '#38bdf8',
      emissiveIntensity: 1.35,
      roughness: 0.2,
      metalness: 0.2,
    })
  );
  const ledTop = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 0.56, 0.06, 0.07)), ledMat);
  ledTop.position.set(0, H / 2 + 0.25, -0.02);
  const ledBot = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(W + 0.56, 0.06, 0.07)), ledMat);
  ledBot.position.set(0, -(H / 2 + 0.31), -0.02);
  const ledLeft = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, H + 0.5, 0.07)), ledMat);
  ledLeft.position.set(-(W / 2 + 0.25), 0, -0.02);
  const ledRight = new THREE.Mesh(trackGeo(new THREE.BoxGeometry(0.06, H + 0.5, 0.07)), ledMat);
  ledRight.position.set(W / 2 + 0.25, 0, -0.02);
  tvRig.add(ledTop, ledBot, ledLeft, ledRight);

  // 3. Heavy-Duty Steel Wall-Mount Brackets connecting TV solidly to the Lobby Wall
  const armGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.34, 0.85));
  const wallPlateGeo = trackGeo(new THREE.BoxGeometry(0.62, 0.84, 0.12));
  for (const sx of [-2.75, 2.75]) {
    for (const sy of [-1.45, 1.45]) {
      const arm = new THREE.Mesh(armGeo, steelMat);
      arm.position.set(sx, sy, -0.58);
      const plate = new THREE.Mesh(wallPlateGeo, steelMat);
      plate.position.set(sx, sy, -0.96);
      group.add(arm, plate);
    }
  }

  // 4. Live Animated 1024x640 Digital Screen Canvas
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 640;
  const ctx = canvas.getContext('2d')!;
  const screenTex = new THREE.CanvasTexture(canvas);
  screenTex.colorSpace = THREE.SRGBColorSpace;
  screenTex.minFilter = THREE.LinearFilter;
  screenTex.magFilter = THREE.LinearFilter;
  disposableTextures.push(screenTex);

  const screenMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: screenTex,
      toneMapped: false,
    })
  );
  const screenMesh = new THREE.Mesh(trackGeo(new THREE.PlaneGeometry(W, H)), screenMat);
  screenMesh.position.z = 0.015;
  tvRig.add(screenMesh);

  // Subtle floating luminous dust/sparkle motes framing the Wall TV
  const moteCount = 26;
  const motePos = new Float32Array(moteCount * 3);
  const motePhase = new Float32Array(moteCount);
  const moteCol = new Float32Array(moteCount * 3);
  const tmpC = new THREE.Color();
  for (let i = 0; i < moteCount; i++) {
    const onSide = i % 2 === 0;
    motePos[i * 3] = onSide
      ? (i % 4 === 0 ? -1 : 1) * (W / 2 + 0.38 + (i % 3) * 0.14)
      : ((i / moteCount) - 0.5) * (W + 0.4);
    motePos[i * 3 + 1] = ((i * 0.37) % 1 - 0.5) * (H + 0.5);
    motePos[i * 3 + 2] = 0.18 + (i % 3) * 0.08;
    motePhase[i] = i * 0.73;
    tmpC.set(i % 3 === 0 ? '#ffdf57' : '#63ebff');
    moteCol[i * 3] = tmpC.r;
    moteCol[i * 3 + 1] = tmpC.g;
    moteCol[i * 3 + 2] = tmpC.b;
  }
  const moteGeo = trackGeo(new THREE.BufferGeometry());
  moteGeo.setAttribute('position', new THREE.BufferAttribute(motePos, 3));
  moteGeo.setAttribute('color', new THREE.BufferAttribute(moteCol, 3));
  const moteMat = trackMat(
    new THREE.PointsMaterial({
      size: 0.18,
      vertexColors: true,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  const motes = new THREE.Points(moteGeo, moteMat);
  tvRig.add(motes);

  let currentEntries: LeaderboardEntry[] = [];
  let currentStatus: LeaderboardSourceStatus = 'loading';
  let lastPaintTime = -1;

  const paintScreen = (simTime: number): void => {
    const cw = canvas.width;
    const ch = canvas.height;

    // A. Deep Royal-Blue Animated Aurora Glass Background
    const bg = ctx.createLinearGradient(0, 0, cw, ch);
    bg.addColorStop(0, '#091f48');
    bg.addColorStop(0.5, '#0e2f69');
    bg.addColorStop(1, '#07193c');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, cw, ch);

    // Drifting aurora spotlight waves
    const waveX1 = cw * (0.28 + Math.sin(simTime * 0.55) * 0.18);
    const waveY1 = ch * (0.25 + Math.cos(simTime * 0.42) * 0.12);
    const g1 = ctx.createRadialGradient(waveX1, waveY1, 10, waveX1, waveY1, 420);
    g1.addColorStop(0, 'rgba(56, 189, 248, 0.24)');
    g1.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, cw, ch);

    const waveX2 = cw * (0.74 + Math.cos(simTime * 0.48) * 0.16);
    const waveY2 = ch * (0.72 + Math.sin(simTime * 0.36) * 0.14);
    const g2 = ctx.createRadialGradient(waveX2, waveY2, 10, waveX2, waveY2, 380);
    g2.addColorStop(0, 'rgba(255, 218, 87, 0.16)');
    g2.addColorStop(1, 'rgba(255, 218, 87, 0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, cw, ch);

    // Subtle animated digital grid lines
    ctx.strokeStyle = 'rgba(125, 211, 252, 0.065)';
    ctx.lineWidth = 1;
    const gridOff = (simTime * 18) % 48;
    for (let x = gridOff; x < cw; x += 48) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, ch);
      ctx.stroke();
    }
    for (let y = 0; y < ch; y += 48) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(cw, y);
      ctx.stroke();
    }

    // B. Animated Header Banner
    roundRectPath(ctx, 24, 20, cw - 48, 92, 18);
    const hdrGrad = ctx.createLinearGradient(24, 20, cw - 24, 112);
    hdrGrad.addColorStop(0, '#164d94');
    hdrGrad.addColorStop(0.5, '#1d65ba');
    hdrGrad.addColorStop(1, '#123e7d');
    ctx.fillStyle = hdrGrad;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#7dd3fc';
    ctx.stroke();

    // Animated diagonal metallic sheen across header
    const sheenX = ((simTime * 260) % (cw + 380)) - 190;
    ctx.save();
    roundRectPath(ctx, 24, 20, cw - 48, 92, 18);
    ctx.clip();
    const sheenGrad = ctx.createLinearGradient(sheenX - 90, 0, sheenX + 90, 0);
    sheenGrad.addColorStop(0, 'rgba(255,255,255,0)');
    sheenGrad.addColorStop(0.5, 'rgba(255,255,255,0.22)');
    sheenGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheenGrad;
    ctx.fillRect(sheenX - 110, 16, 220, 102);
    ctx.restore();

    // Gold Trophy Emblem on left
    ctx.fillStyle = '#ffda57';
    ctx.font = '900 44px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('★', 48, 66);

    // Title
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 40px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('ALL-TIME LEGENDS', 96, 56);

    ctx.fillStyle = '#a3e4ff';
    ctx.font = '700 18px "Space Grotesk", system-ui, sans-serif';
    ctx.fillText('FASTEST VERIFIED TOWER RECORDS OF ALL TIME', 98, 90);

    // Pulsing LIVE badge on right
    const livePulse = 0.55 + 0.45 * Math.sin(simTime * 4.5);
    roundRectPath(ctx, cw - 236, 42, 190, 48, 24);
    ctx.fillStyle = 'rgba(7, 25, 60, 0.72)';
    ctx.fill();
    ctx.strokeStyle = currentStatus === 'online' ? '#34d399' : '#7dd3fc';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cw - 208, 66, 7.5, 0, Math.PI * 2);
    ctx.fillStyle =
      currentStatus === 'online'
        ? `rgba(52, 211, 153, ${livePulse})`
        : `rgba(99, 235, 255, ${livePulse})`;
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 19px "Space Grotesk", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(currentStatus === 'online' ? 'LIVE GLOBAL' : 'HALL RECORD', cw - 190, 67);

    // C. Ranked All-Time Rows (Top 8 cleanly formatted with animated highlight wave!)
    const topRows = currentEntries.slice(0, 8);
    const listTop = 128;
    const rowH = 52;
    const rowGap = 7;

    if (topRows.length === 0) {
      roundRectPath(ctx, 40, 170, cw - 80, 340, 22);
      ctx.fillStyle = 'rgba(13, 44, 89, 0.74)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(125, 211, 252, 0.45)';
      ctx.lineWidth = 2.5;
      ctx.stroke();

      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffdf57';
      ctx.font = '900 42px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText('CLAIM ALL-TIME IMMORTALITY', cw / 2, 295);

      ctx.fillStyle = '#d6efff';
      ctx.font = '700 24px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText('Complete all 10 floors to appear on the All-Time Wall!', cw / 2, 360);

      ctx.fillStyle = '#63ebff';
      ctx.font = '800 20px "Space Grotesk", system-ui, sans-serif';
      ctx.fillText('★  REAL PLAYERS · REAL CUSTOM OUTFITS · VERIFIED TIMES  ★', cw / 2, 424);
    } else {
      const scanIdx = Math.floor(simTime * 1.15) % topRows.length;

      for (let i = 0; i < topRows.length; i++) {
        const entry = topRows[i];
        const y = listTop + i * (rowH + rowGap);
        const rank = i + 1;
        const isFirst = rank === 1;
        const isTop3 = rank <= 3;
        const isScanned = i === scanIdx;

        roundRectPath(ctx, 28, y, cw - 56, rowH, 13);
        if (isFirst) {
          const gRow = ctx.createLinearGradient(28, y, cw - 28, y);
          gRow.addColorStop(0, 'rgba(217, 119, 6, 0.42)');
          gRow.addColorStop(0.5, 'rgba(255, 218, 87, 0.25)');
          gRow.addColorStop(1, 'rgba(20, 62, 125, 0.65)');
          ctx.fillStyle = gRow;
        } else if (isScanned) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.24)';
        } else {
          ctx.fillStyle = i % 2 === 0 ? 'rgba(16, 53, 104, 0.72)' : 'rgba(11, 39, 82, 0.72)';
        }
        ctx.fill();

        ctx.lineWidth = isFirst ? 2.5 : isScanned ? 2 : 1.2;
        ctx.strokeStyle = isFirst
          ? '#ffdf57'
          : rank === 2
            ? '#e2e8f0'
            : rank === 3
              ? '#fb923c'
              : isScanned
                ? '#63ebff'
                : 'rgba(125, 211, 252, 0.24)';
        ctx.stroke();

        // Rank Medal Pill
        const medalColor =
          rank === 1 ? '#ffda57' : rank === 2 ? '#e2e8f0' : rank === 3 ? '#f59e0b' : '#1d5696';
        roundRectPath(ctx, 40, y + 8, 66, rowH - 16, 9);
        ctx.fillStyle = medalColor;
        ctx.fill();

        ctx.fillStyle = isTop3 ? '#0c2345' : '#e0f2fe';
        ctx.font = '900 22px "Space Grotesk", system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(rank === 1 ? '#1 ★' : `#${rank}`, 73, y + rowH / 2 + 1);

        // Outfit Color Swatch Avatar Emblem (reflects real saved clothing colors!)
        const skin = CHARACTER_SKINS.find((s) => s.id === entry.skinId) ?? CHARACTER_SKINS[0];
        const outfitPrimary = entry.outfit?.jacketStyle && entry.outfit.jacketStyle !== 'none'
          ? entry.outfit.jacketColor
          : entry.outfit?.tshirtColor || skin.primary;
        const outfitSecondary = entry.outfit?.tshirtColor || skin.accent;

        ctx.beginPath();
        ctx.arc(138, y + rowH / 2, 16, 0, Math.PI * 2);
        ctx.fillStyle = outfitPrimary;
        ctx.fill();
        ctx.lineWidth = 3;
        ctx.strokeStyle = outfitSecondary;
        ctx.stroke();

        ctx.fillStyle = '#ffffff';
        ctx.font = '900 15px "Space Grotesk", system-ui, sans-serif';
        ctx.fillText(entry.characterId === 'girl' ? 'M' : 'L', 138, y + rowH / 2 + 1);

        // Player Display Name
        ctx.textAlign = 'left';
        ctx.fillStyle = isFirst ? '#fff7c2' : '#ffffff';
        ctx.font = isFirst
          ? '900 26px "Space Grotesk", system-ui, sans-serif'
          : '800 23px "Space Grotesk", system-ui, sans-serif';
        ctx.fillText(entry.nickname.slice(0, 16), 170, y + rowH / 2 + 1);

        // Date tag (subtle)
        const dateLabel = entry.dateIso ? entry.dateIso.slice(0, 10) : '';
        ctx.fillStyle = '#93c5fd';
        ctx.font = '700 16px "Space Grotesk", monospace';
        ctx.textAlign = 'right';
        ctx.fillText(dateLabel, cw - 330, y + rowH / 2 + 1);

        // Falls badge
        ctx.fillStyle = '#bae6fd';
        ctx.font = '700 18px "Space Grotesk", system-ui, sans-serif';
        ctx.fillText(`${entry.falls} Falls`, cw - 210, y + rowH / 2 + 1);

        // Verified Completion Time
        ctx.fillStyle = isFirst ? '#ffdf57' : '#63ebff';
        ctx.font = '900 26px "Space Grotesk", monospace';
        ctx.fillText(formatTimeMs(entry.timeMs), cw - 46, y + rowH / 2 + 1);
      }
    }

    // D. Live Scrolling Stadium Ticker Ribbon at Bottom
    const tickerY = ch - 42;
    ctx.fillStyle = 'rgba(7, 25, 60, 0.9)';
    ctx.fillRect(0, tickerY, cw, 42);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(0, tickerY, cw, 2.5);

    const tickerText =
      '★ ALL-TIME TOWER LEGENDS   •   WEEKLY TOP 3 CHAMPIONS STAND ON THE SOUTH PODIUM   •   CUSTOM OUTFITS SYNCED LIVE   •   CONQUER ALL 10 FLOORS TO SET A NEW RECORD   •   ';
    ctx.font = '800 17px "Space Grotesk", system-ui, sans-serif';
    ctx.fillStyle = '#ffdf57';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const textW = ctx.measureText(tickerText).width;
    const scrollX = -((simTime * 72) % textW);
    ctx.fillText(tickerText, scrollX, tickerY + 22);
    ctx.fillText(tickerText, scrollX + textW, tickerY + 22);

    // Subtle OLED glass reflection diagonal highlight
    const glassGrad = ctx.createLinearGradient(0, 0, cw * 0.65, ch * 0.55);
    glassGrad.addColorStop(0, 'rgba(255, 255, 255, 0.08)');
    glassGrad.addColorStop(0.45, 'rgba(255, 255, 255, 0.015)');
    glassGrad.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(0, 0, cw, ch);

    screenTex.needsUpdate = true;
  };

  paintScreen(0);

  const updateEntries = (
    entries: LeaderboardEntry[],
    status: LeaderboardSourceStatus
  ): void => {
    currentEntries = [...entries].sort((a, b) => a.timeMs - b.timeMs).slice(0, 10);
    currentStatus = status;
    lastPaintTime = -1;
    paintScreen(0);
  };

  const ledColorA = new THREE.Color('#38bdf8');
  const ledColorB = new THREE.Color('#ffda57');
  const ledBlend = new THREE.Color();

  const updateAnimation = (simTime: number): void => {
    // Smooth Sky-Cyan <-> Gold LED Ambilight perimeter pulse
    const pulse = 0.5 + 0.5 * Math.sin(simTime * 1.45);
    ledBlend.copy(ledColorA).lerp(ledColorB, pulse * 0.65);
    ledMat.color.copy(ledBlend);
    ledMat.emissive.copy(ledBlend);
    ledMat.emissiveIntensity = 1.05 + pulse * 0.55;

    // Gentle floating golden/cyan sparkles around the TV bezel
    const posAttr = moteGeo.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < moteCount; i++) {
      const ph = motePhase[i];
      const baseY = ((ph * 0.51 + simTime * 0.22) % 1) * (H + 0.5) - (H + 0.5) / 2;
      posAttr.setY(i, baseY);
    }
    posAttr.needsUpdate = true;

    // Refresh animated screen smoothly at ~15 FPS (super silky ticker/aurora, negligible CPU!)
    if (lastPaintTime < 0 || simTime - lastPaintTime >= 0.066) {
      lastPaintTime = simTime;
      paintScreen(simTime);
    }
  };

  const dispose = (): void => {
    disposableGeoms.forEach((g) => g.dispose());
    disposableMats.forEach((m) => m.dispose());
    disposableTextures.forEach((t) => t.dispose());
  };

  return { group, updateEntries, updateAnimation, dispose };
}
