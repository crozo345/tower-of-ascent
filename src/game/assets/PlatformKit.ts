import * as THREE from 'three';
import type { ObstacleSpec } from '../../types/game';
import type { MaterialLibrary } from './MaterialLibrary';

/**
 * Commercial Stylized Platform & Obstacle Mesh Kit.
 * Upgrades raw boxes/cylinders into refined multi-tone beveled architectural platforms
 * with clean structural trims, metallic underside lips, flange rings on balance pipes,
 * and purposeful functional styling (zero repetitive brand logos!).
 */
export class PlatformKit {
  private readonly trimMat: THREE.MeshStandardMaterial;
  private readonly inlayMat: THREE.MeshStandardMaterial;
  private readonly pipeCollarMat: THREE.MeshStandardMaterial;
  private readonly ladderRailMat: THREE.MeshStandardMaterial;
  private readonly disposables: THREE.BufferGeometry[] = [];

  constructor(private readonly mats: MaterialLibrary) {
    this.trimMat = mats.getMetalMaterial('#1e293b', 0.36, 0.62);
    this.inlayMat = mats.trackMaterial(
      new THREE.MeshStandardMaterial({
        color: '#f8fafc',
        emissive: '#e0f2fe',
        emissiveIntensity: 0.42,
        roughness: 0.24,
        metalness: 0.12,
      })
    );
    this.pipeCollarMat = mats.getMetalMaterial('#475569', 0.3, 0.72);
    this.ladderRailMat = mats.getMetalMaterial('#cbd5e1', 0.24, 0.78);
  }

  public createObstacleMesh(
    spec: ObstacleSpec,
    isBlink: boolean
  ): { mesh: THREE.Object3D; blinkMaterial?: THREE.MeshStandardMaterial } {
    const kind = spec.kind ?? 'solid';

    if (kind === 'ladder') {
      const [w, h] = spec.size ?? [1.5, 3.0, 0.4];
      const ladderGroup = new THREE.Group();

      const railGeom = new THREE.CylinderGeometry(0.075, 0.075, h, 10);
      const rungGeom = new THREE.CylinderGeometry(0.055, 0.055, w - 0.18, 10);
      rungGeom.rotateZ(Math.PI / 2);
      this.disposables.push(railGeom, rungGeom);

      const rungMat = this.mats.getPlatformMaterial(
        spec.color ?? '#38bdf8',
        spec.emissive ?? spec.color ?? '#38bdf8',
        spec.emissiveIntensity ?? 0.75,
        0.22,
        0.35
      );

      const leftRail = new THREE.Mesh(railGeom, this.ladderRailMat);
      leftRail.position.x = -(w / 2 - 0.12);
      leftRail.castShadow = true;
      const rightRail = new THREE.Mesh(railGeom, this.ladderRailMat);
      rightRail.position.x = w / 2 - 0.12;
      rightRail.castShadow = true;
      ladderGroup.add(leftRail, rightRail);

      const rungSpacing = 0.54;
      const rungCount = Math.max(3, Math.floor(h / rungSpacing));
      for (let r = 0; r < rungCount; r++) {
        const ry = -h / 2 + 0.28 + r * ((h - 0.52) / Math.max(1, rungCount - 1));
        const rung = new THREE.Mesh(rungGeom, rungMat);
        rung.position.y = ry;
        rung.castShadow = true;
        ladderGroup.add(rung);
      }

      return { mesh: ladderGroup };
    }

    // Select primary geometry & material
    let geom: THREE.BufferGeometry;
    if (spec.shape === 'box') {
      const [sx, sy, sz] = spec.size ?? [2, 0.5, 2];
      geom = new THREE.BoxGeometry(sx, sy, sz);
    } else if (spec.shape === 'sphere') {
      geom = new THREE.SphereGeometry(spec.radius ?? 1.2, 24, 18);
    } else {
      geom = new THREE.CylinderGeometry(
        spec.radius ?? 1.0,
        spec.radius ?? 1.0,
        spec.height ?? 2.0,
        22
      );
    }
    this.disposables.push(geom);

    let mat: THREE.MeshStandardMaterial;
    let blinkMaterial: THREE.MeshStandardMaterial | undefined;

    if (isBlink) {
      mat = this.mats.trackMaterial(
        new THREE.MeshStandardMaterial({
          color: spec.color ?? '#2dd4bf',
          emissive: new THREE.Color(spec.emissive ?? '#14b8a6'),
          emissiveIntensity: spec.emissiveIntensity ?? 0.38,
          roughness: 0.24,
          metalness: 0.2,
          transparent: true,
          opacity: 0.95,
        })
      );
      blinkMaterial = mat;
    } else {
      mat = this.mats.getPlatformMaterial(
        spec.color ?? '#38bdf8',
        spec.emissive,
        spec.emissiveIntensity ?? 0,
        kind === 'hazard' ? 0.12 : spec.shape === 'sphere' ? 0.18 : 0.35,
        spec.shape === 'cylinder' && !spec.emissive ? 0.42 : 0.16
      );
    }

    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = kind === 'solid' || kind === 'bounce';
    mesh.receiveShadow = kind === 'solid' || kind === 'bounce';

    // Architectural polish details (clean beveled underside trim & recessed top deck)
    if (kind === 'solid' && spec.shape === 'box' && spec.size) {
      const [sx, sy, sz] = spec.size;
      if (sy >= 0.45 && sx >= 1.4 && sz >= 1.4 && !isBlink) {
        // Metallic structural underside sub-frame gives every floating platform real weight (zero coplanar Z-fighting!)
        const subH = Math.min(0.16, sy * 0.28);
        const subGeom = new THREE.BoxGeometry(sx * 0.9, subH, sz * 0.9);
        this.disposables.push(subGeom);
        const subMesh = new THREE.Mesh(subGeom, this.trimMat);
        subMesh.position.y = -sy / 2 - subH / 2 + 0.015;
        mesh.add(subMesh);
      }

      if (spec.inlay) {
        const inlayGeom = new THREE.BoxGeometry(sx * 0.64, 0.036, sz * 0.64);
        this.disposables.push(inlayGeom);
        const inlayMesh = new THREE.Mesh(inlayGeom, this.inlayMat);
        inlayMesh.position.y = sy / 2 + 0.02;
        mesh.add(inlayMesh);
      }
    } else if (kind === 'solid' && spec.shape === 'cylinder') {
      const r = spec.radius ?? 1.0;
      const h = spec.height ?? 2.0;
      if (r <= 1.6 && h >= 2.2) {
        // Architectural collar rings at top/ends of columns & balance pipes
        const collarGeom = new THREE.CylinderGeometry(r * 1.07, r * 1.07, 0.18, 20);
        this.disposables.push(collarGeom);
        const topCollar = new THREE.Mesh(collarGeom, this.pipeCollarMat);
        topCollar.position.y = h / 2 - 0.22;
        mesh.add(topCollar);
        const botCollar = new THREE.Mesh(collarGeom, this.pipeCollarMat);
        botCollar.position.y = -h / 2 + 0.22;
        mesh.add(botCollar);
      }
    }

    return { mesh, blinkMaterial };
  }

  public dispose(): void {
    this.disposables.forEach((g) => g.dispose());
  }
}
