import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

/**
 * Commercial PBR Material & Procedural Texture Library.
 * Generates clean architectural tile albedo/bump maps, brushed metal maps,
 * and a lightweight RoomEnvironment PMREM reflection map so metallic gold coins,
 * cobalt checkpoint bumpers, and architectural decks exhibit realistic sheen.
 */
export class MaterialLibrary {
  public readonly tileAlbedo: THREE.CanvasTexture;
  public readonly tileBump: THREE.CanvasTexture;
  public readonly brushedMetal: THREE.CanvasTexture;
  public readonly wallPanelTex: THREE.CanvasTexture;
  public readonly envRT: THREE.WebGLRenderTarget | null = null;

  private readonly cache = new Map<string, THREE.MeshStandardMaterial>();
  private readonly extras: THREE.Material[] = [];

  constructor(renderer?: THREE.WebGLRenderer) {
    this.tileAlbedo = this.createArchitecturalTileTexture(false);
    this.tileBump = this.createArchitecturalTileTexture(true);
    this.brushedMetal = this.createBrushedMetalTexture();
    this.wallPanelTex = this.createWallPanelTexture();

    if (renderer) {
      const pmrem = new THREE.PMREMGenerator(renderer);
      pmrem.compileEquirectangularShader();
      const envScene = new RoomEnvironment();
      this.envRT = pmrem.fromScene(envScene, 0.04);
      envScene.dispose();
      pmrem.dispose();
    }
  }

  public applyEnvironment(scene: THREE.Scene): void {
    if (this.envRT) {
      scene.environment = this.envRT.texture;
      scene.environmentIntensity = 0.28;
    }
  }

  public getPlatformMaterial(
    color: string,
    emissive?: string,
    emissiveIntensity = 0,
    roughness = 0.36,
    metalness = 0.16
  ): THREE.MeshStandardMaterial {
    const key = `plat|${color}|${emissive ?? ''}|${emissiveIntensity}|${roughness}|${metalness}`;
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color,
        map: emissive ? null : this.tileAlbedo,
        bumpMap: emissive ? null : this.tileBump,
        bumpScale: emissive ? 0 : 0.018,
        roughness,
        metalness,
        emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
        emissiveIntensity,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public getMetalMaterial(
    color: string,
    roughness = 0.24,
    metalness = 0.84,
    emissive?: string,
    emissiveIntensity = 0
  ): THREE.MeshStandardMaterial {
    const key = `metal|${color}|${roughness}|${metalness}|${emissive ?? ''}|${emissiveIntensity}`;
    let mat = this.cache.get(key);
    if (!mat) {
      mat = new THREE.MeshStandardMaterial({
        color,
        map: this.brushedMetal,
        roughness,
        metalness,
        emissive: emissive ? new THREE.Color(emissive) : new THREE.Color(0x000000),
        emissiveIntensity,
      });
      this.cache.set(key, mat);
    }
    return mat;
  }

  public trackMaterial<T extends THREE.Material>(mat: T): T {
    this.extras.push(mat);
    return mat;
  }

  private createArchitecturalTileTexture(isBump: boolean): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    if (isBump) {
      ctx.fillStyle = '#d8d8d8';
      ctx.fillRect(0, 0, size, size);
      // Recessed bevel groove along outer perimeter
      ctx.strokeStyle = '#555555';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, size - 8, size - 8);
      // Subtle center architectural seam
      ctx.strokeStyle = '#999999';
      ctx.lineWidth = 3;
      ctx.strokeRect(24, 24, size - 48, size - 48);
    } else {
      ctx.fillStyle = '#e6ecf4';
      ctx.fillRect(0, 0, size, size);
      // Subtle warm-cool panel shading (balanced luminance without white glare)
      const grad = ctx.createLinearGradient(0, 0, size, size);
      grad.addColorStop(0, 'rgba(255,255,255,0.14)');
      grad.addColorStop(1, 'rgba(15,23,42,0.10)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, size, size);

      // Refined architectural seam lines
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
      ctx.lineWidth = 5;
      ctx.strokeRect(3, 3, size - 6, size - 6);

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 2;
      ctx.strokeRect(22, 22, size - 44, size - 44);

      // Subtle micro-grain for natural commercial material feel
      ctx.fillStyle = 'rgba(15, 23, 42, 0.025)';
      for (let i = 0; i < 160; i++) {
        const x = (i * 73) % size;
        const y = (i * 41) % size;
        ctx.fillRect(x, y, 2, 2);
      }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    if (!isBump) tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
  }

  private createBrushedMetalTexture(): THREE.CanvasTexture {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#f2f4f7';
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 2) {
      const v = 228 + ((y * 17) % 24);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, y, size, 1);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  private createWallPanelTexture(): THREE.CanvasTexture {
    const w = 512;
    const h = 512;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, w, h);

    // Subtle vertical architectural bay paneling
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, 'rgba(255,255,255,0.16)');
    grad.addColorStop(0.5, 'rgba(255,255,255,0.0)');
    grad.addColorStop(1, 'rgba(0,0,0,0.18)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = 'rgba(0, 0, 0, 0.11)';
    ctx.lineWidth = 4;
    for (let y = 64; y < h; y += 128) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    for (let x = 0; x < w; x += 128) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, h);
      ctx.stroke();
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(3, 2);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  public dispose(): void {
    this.tileAlbedo.dispose();
    this.tileBump.dispose();
    this.brushedMetal.dispose();
    this.wallPanelTex.dispose();
    this.envRT?.dispose();
    this.cache.forEach((m) => m.dispose());
    this.cache.clear();
    this.extras.forEach((m) => m.dispose());
  }
}
