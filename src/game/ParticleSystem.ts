import * as THREE from 'three';

interface Particle {
  active: boolean;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  color: THREE.Color;
  life: number;
  maxLife: number;
  size: number;
  gravity: number;
}

/**
 * Pooled GPU-instanced particle system (zero runtime allocations during gameplay).
 */
export class ParticleSystem {
  private readonly maxParticles = 320;
  private readonly particles: Particle[] = [];
  private readonly mesh: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();
  private readonly tempColor = new THREE.Color();
  private overwriteCursor = 0;
  private activeCount = 0;
  private densityScale = 1;

  constructor(scene: THREE.Scene) {
    const geom = new THREE.OctahedronGeometry(0.14, 0);
    const mat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.92,
    });

    this.mesh = new THREE.InstancedMesh(geom, mat, this.maxParticles);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.frustumCulled = false;

    const zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
    const defaultColor = new THREE.Color(0xffffff);

    for (let i = 0; i < this.maxParticles; i++) {
      this.particles.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        color: new THREE.Color(0xffffff),
        life: 0,
        maxLife: 1,
        size: 1,
        gravity: 9.8,
      });
      this.mesh.setMatrixAt(i, zeroMatrix);
      this.mesh.setColorAt(i, defaultColor);
    }
    this.mesh.count = 0;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = false;

    scene.add(this.mesh);
  }

  public setDensityScale(scale: number): void {
    this.densityScale = scale;
  }

  public emitBurst(
    origin: THREE.Vector3,
    colorHex: string,
    count: number,
    speed = 4.5,
    upwardBias = 2.5,
    life = 0.55,
    size = 1.0,
    gravity = 12.0
  ): void {
    if (this.densityScale <= 0) return;
    const actualCount = Math.max(1, Math.round(count * this.densityScale));
    this.tempColor.set(colorHex);

    for (let i = 0; i < actualCount; i++) {
      let idx: number;
      if (this.activeCount < this.maxParticles) {
        idx = this.activeCount++;
      } else {
        idx = this.overwriteCursor;
        this.overwriteCursor = (this.overwriteCursor + 1) % this.maxParticles;
      }

      const p = this.particles[idx];
      const angle = Math.random() * Math.PI * 2;
      const radial = (0.35 + Math.random() * 0.65) * speed;

      p.active = true;
      p.pos.copy(origin);
      p.pos.x += (Math.random() - 0.5) * 0.25;
      p.pos.z += (Math.random() - 0.5) * 0.25;
      p.vel.set(
        Math.cos(angle) * radial,
        upwardBias + Math.random() * speed * 0.8,
        Math.sin(angle) * radial
      );
      p.color.copy(this.tempColor);
      p.life = 0;
      p.maxLife = life * (0.75 + Math.random() * 0.5);
      p.size = size * (0.7 + Math.random() * 0.6);
      p.gravity = gravity;
      this.mesh.setColorAt(idx, p.color);
    }
    this.mesh.count = this.activeCount;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.mesh.visible = this.activeCount > 0;
  }

  public emitJump(feetPos: THREE.Vector3, colorHex = '#e0f2fe'): void {
    this.emitBurst(feetPos, colorHex, 10, 3.2, 1.4, 0.35, 0.85, 6.0);
  }

  public emitLand(feetPos: THREE.Vector3, colorHex = '#cbd5e1'): void {
    this.emitBurst(feetPos, colorHex, 8, 3.6, 0.9, 0.3, 0.75, 8.0);
  }

  public emitFall(pos: THREE.Vector3): void {
    this.emitBurst(pos, '#fb7185', 22, 6.0, 3.5, 0.65, 1.25, 14.0);
  }

  public emitCheckpoint(pos: THREE.Vector3, colorHex: string): void {
    this.emitBurst(pos, colorHex, 28, 5.5, 6.5, 0.9, 1.25, 9.0);
  }

  public emitVictory(pos: THREE.Vector3): void {
    const colors = ['#fde047', '#38bdf8', '#f472b6', '#34d399', '#c084fc'];
    for (const c of colors) {
      this.emitBurst(pos, c, 14, 7.5, 8.5, 1.4, 1.4, 8.0);
    }
  }

  public update(dt: number): void {
    if (this.activeCount <= 0) return;

    let colorSwapped = false;
    let i = 0;
    while (i < this.activeCount) {
      const p = this.particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        const lastIdx = this.activeCount - 1;
        p.active = false;
        if (i !== lastIdx) {
          const last = this.particles[lastIdx];
          this.particles[i] = last;
          this.particles[lastIdx] = p;
          this.mesh.setColorAt(i, last.color);
          colorSwapped = true;
        }
        this.activeCount = lastIdx;
        continue;
      }

      p.vel.y -= p.gravity * dt;
      p.pos.addScaledVector(p.vel, dt);

      const t = 1 - p.life / p.maxLife;
      const s = p.size * t;
      this.dummy.position.copy(p.pos);
      this.dummy.rotation.set(p.life * 5, p.life * 7, 0);
      this.dummy.scale.set(s, s, s);
      this.dummy.updateMatrix();
      this.mesh.setMatrixAt(i, this.dummy.matrix);
      i++;
    }

    this.mesh.count = this.activeCount;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (colorSwapped && this.mesh.instanceColor) {
      this.mesh.instanceColor.needsUpdate = true;
    }
    this.mesh.visible = this.activeCount > 0;
  }

  public dispose(): void {
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}
