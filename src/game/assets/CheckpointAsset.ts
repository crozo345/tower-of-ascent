import * as THREE from 'three';
import { summit } from './Summit';

export interface CheckpointPadHandle {
  group: THREE.Group;
  floorIndex: number;
  activated: boolean;
  setActivated: (active: boolean, triggerPulse?: boolean) => void;
  update: (dt: number, simTime: number) => void;
  dispose: () => void;
}

/**
 * Shared geometries for all 3D Checkpoint Pads (zero redundant geometry allocation!).
 */
export class CheckpointAssetKit {
  private readonly topPlateGeom: THREE.BufferGeometry;
  private readonly lowerChassisGeom: THREE.BufferGeometry;
  private readonly cornerBumperGeom: THREE.BufferGeometry;
  private readonly sideSlotGeom: THREE.BufferGeometry;
  private readonly centerWellGeom: THREE.BufferGeometry;
  private readonly arcRingGeom: THREE.BufferGeometry;
  private readonly arcCapGeom: THREE.BufferGeometry;
  private readonly pulseWaveGeom: THREE.BufferGeometry;

  private readonly whiteTopMat: THREE.MeshStandardMaterial;
  private readonly dishMat: THREE.MeshStandardMaterial;
  private readonly blueBumperMat: THREE.MeshStandardMaterial;
  private readonly blueBaseMat: THREE.MeshStandardMaterial;
  private readonly darkSlotMat: THREE.MeshStandardMaterial;

  constructor() {
    // 1. Chamfered octagonal/square white top plate (matching Image 2 silhouette!)
    const s = 1.05;
    const ch = 0.26;
    const shape = new THREE.Shape();
    shape.moveTo(-s + ch, -s);
    shape.lineTo(s - ch, -s);
    shape.lineTo(s, -s + ch);
    shape.lineTo(s, s - ch);
    shape.lineTo(s - ch, s);
    shape.lineTo(-s + ch, s);
    shape.lineTo(-s, s - ch);
    shape.lineTo(-s, -s + ch);
    shape.closePath();

    const plate = new THREE.ExtrudeGeometry(shape, {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.035,
      bevelSize: 0.035,
      bevelSegments: 2,
    });
    plate.rotateX(-Math.PI / 2);
    this.topPlateGeom = plate;

    // 2. Lower cobalt-blue chassis trim base
    this.lowerChassisGeom = new THREE.BoxGeometry(2.04, 0.16, 2.04);

    // 3. Four beveled cobalt-blue corner bumpers
    this.cornerBumperGeom = new THREE.BoxGeometry(0.46, 0.29, 0.46);

    // 4. Clean recessed side vent slot detail
    this.sideSlotGeom = new THREE.BoxGeometry(0.66, 0.055, 0.06);

    // 5. Recessed circular center well
    this.centerWellGeom = new THREE.CylinderGeometry(0.76, 0.80, 0.05, 32);

    // 6. Signature Split/Open C-Shaped Glowing Cyan Energy Arc Ring!
    this.arcRingGeom = new THREE.TorusGeometry(0.67, 0.088, 14, 38, Math.PI * 1.56);
    this.arcRingGeom.rotateX(Math.PI / 2);
    this.arcRingGeom.rotateY(Math.PI * 0.72); // Opening faces front cleanly!

    this.arcCapGeom = new THREE.SphereGeometry(0.088, 12, 10);

    // 7. Subtle expanding circular activation wave ring
    this.pulseWaveGeom = new THREE.RingGeometry(0.62, 0.82, 32);
    this.pulseWaveGeom.rotateX(-Math.PI / 2);

    // Commercial PBR materials matching Image 2 palette
    this.whiteTopMat = new THREE.MeshStandardMaterial({
      color: '#e5ebf5',
      roughness: 0.34,
      metalness: 0.14,
    });
    this.dishMat = new THREE.MeshStandardMaterial({
      color: '#cfd8eb',
      roughness: 0.38,
      metalness: 0.18,
    });
    this.blueBumperMat = new THREE.MeshStandardMaterial({
      color: '#1982ec',
      roughness: 0.28,
      metalness: 0.22,
    });
    this.blueBaseMat = new THREE.MeshStandardMaterial({
      color: '#0d5cc2',
      roughness: 0.36,
      metalness: 0.26,
    });
    this.darkSlotMat = new THREE.MeshStandardMaterial({
      color: '#072f6b',
      roughness: 0.6,
      metalness: 0.3,
    });
  }

  public createPad(
    floorIndex: number,
    position: THREE.Vector3,
    facingYaw = 0
  ): CheckpointPadHandle {
    const group = new THREE.Group();
    group.position.copy(position);
    group.position.y += 0.008; // Prevent bottom coplanar Z-fighting with host platform
    group.rotation.y = facingYaw;

    const beacon = summit('Beacon');
    if (beacon) group.add(beacon);
    else {
    // Lower cobalt base
    const base = new THREE.Mesh(this.lowerChassisGeom, this.blueBaseMat);
    base.position.y = 0.08;
    base.castShadow = true;
    base.receiveShadow = true;
    group.add(base);

    // White chamfered top deck
    const topPlate = new THREE.Mesh(this.topPlateGeom, this.whiteTopMat);
    topPlate.position.y = 0.14;
    topPlate.castShadow = true;
    topPlate.receiveShadow = true;
    group.add(topPlate);

    // Recessed circular center well
    const well = new THREE.Mesh(this.centerWellGeom, this.dishMat);
    well.position.y = 0.325;
    well.receiveShadow = true;
    group.add(well);

    // 4 sculpted cobalt-blue corner bumpers
    const cOff = 0.86;
    const corners: [number, number][] = [
      [-cOff, -cOff],
      [cOff, -cOff],
      [-cOff, cOff],
      [cOff, cOff],
    ];
    for (const [cx, cz] of corners) {
      const bumper = new THREE.Mesh(this.cornerBumperGeom, this.blueBumperMat);
      bumper.position.set(cx, 0.165, cz);
      bumper.castShadow = true;
      group.add(bumper);
    }

    // Recessed side vent slots on all 4 sides
    const slotPositions: [number, number, number][] = [
      [0, 0.12, 1.03],
      [0, 0.12, -1.03],
      [1.03, 0.12, 0],
      [-1.03, 0.12, 0],
    ];
    slotPositions.forEach(([sx, sy, sz], i) => {
      const slot = new THREE.Mesh(this.sideSlotGeom, this.darkSlotMat);
      slot.position.set(sx, sy, sz);
      if (i >= 2) slot.rotation.y = Math.PI / 2;
      group.add(slot);
    });

    }
    // Dedicated glowing arc material so Inactive <-> Activated states transition independently
    const arcMat = new THREE.MeshStandardMaterial({
      color: '#5ef2ff',
      emissive: new THREE.Color('#06d6f0'),
      emissiveIntensity: 1.05,
      roughness: 0.16,
      metalness: 0.1,
    });

    const arcMesh = new THREE.Mesh(this.arcRingGeom, arcMat);
    arcMesh.position.y = 0.38;
    group.add(arcMesh);

    // Smooth rounded hemispherical caps at the two open tips of the C-ring
    const arcStartAngle = Math.PI * 0.72;
    const arcEndAngle = arcStartAngle + Math.PI * 1.56;
    for (const a of [arcStartAngle, arcEndAngle]) {
      const cap = new THREE.Mesh(this.arcCapGeom, arcMat);
      cap.position.set(Math.cos(a) * 0.67, 0.38, -Math.sin(a) * 0.67);
      group.add(cap);
    }

    // Subtle single-burst expanding pulse wave ring on activation
    const pulseMat = new THREE.MeshBasicMaterial({
      color: '#34d399',
      transparent: true,
      opacity: 0,
      side: THREE.DoubleSide,
      depthWrite: false,
    });
    const pulseWave = new THREE.Mesh(this.pulseWaveGeom, pulseMat);
    pulseWave.position.y = 0.42;
    pulseWave.visible = false;
    group.add(pulseWave);

    let activated = false;
    let pulseProgress = 1; // 1 = idle/hidden

    const handle: CheckpointPadHandle = {
      group,
      floorIndex,
      get activated() {
        return activated;
      },
      setActivated: (nextActive: boolean, triggerPulse = false) => {
        activated = nextActive;
        if (nextActive) {
          arcMat.color.set('#6ee7b7');
          arcMat.emissive.set('#10b981');
          arcMat.emissiveIntensity = 1.9;
          if (triggerPulse) {
            pulseProgress = 0;
            pulseWave.visible = true;
          }
        } else {
          arcMat.color.set('#5ef2ff');
          arcMat.emissive.set('#06d6f0');
          arcMat.emissiveIntensity = 1.05;
          pulseProgress = 1;
          pulseWave.visible = false;
        }
      },
      update: (dt: number, simTime: number) => {
        // Gentle restrained breathing glow
        const breathe = Math.sin(simTime * 2.6 + floorIndex) * 0.14;
        arcMat.emissiveIntensity = (activated ? 1.85 : 1.0) + breathe;

        if (pulseProgress < 1) {
          pulseProgress = Math.min(1, pulseProgress + dt * 1.45);
          const scale = 1.0 + pulseProgress * 2.3;
          pulseWave.scale.set(scale, scale, 1);
          pulseWave.position.y = 0.42 + pulseProgress * 0.9;
          pulseMat.opacity = (1 - pulseProgress) * 0.78;
          if (pulseProgress >= 1) {
            pulseWave.visible = false;
          }
        }
      },
      dispose: () => {
        arcMat.dispose();
        pulseMat.dispose();
      },
    };

    return handle;
  }

  public dispose(): void {
    this.topPlateGeom.dispose();
    this.lowerChassisGeom.dispose();
    this.cornerBumperGeom.dispose();
    this.sideSlotGeom.dispose();
    this.centerWellGeom.dispose();
    this.arcRingGeom.dispose();
    this.arcCapGeom.dispose();
    this.pulseWaveGeom.dispose();
    this.whiteTopMat.dispose();
    this.dishMat.dispose();
    this.blueBumperMat.dispose();
    this.blueBaseMat.dispose();
    this.darkSlotMat.dispose();
  }
}
