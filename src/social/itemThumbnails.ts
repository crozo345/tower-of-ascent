import * as THREE from 'three';
import { isCarpetItem, items, type Item } from './protocol';
import { release, toolModel } from './models';

const cache = new Map<Item, string>();
let generating = false;

/**
 * Generates crisp 2D PNG thumbnails directly from the ACTUAL in-game 3D `toolModel(item)` meshes.
 * Runs lazily ONCE on demand inside a single temporary offscreen WebGLRenderer, caches data URLs
 * in memory, and immediately disposes the temporary WebGL context so zero GPU overhead remains.
 */
export function getItemThumbnails(): Record<string, string> {
  if (cache.size === items.length || generating) {
    return Object.fromEntries(cache.entries());
  }
  generating = true;
  let renderer: THREE.WebGLRenderer | null = null;
  try {
    const size = 160;
    renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, preserveDrawingBuffer: true });
    renderer.setSize(size, size, false);
    renderer.setPixelRatio(1);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, 1, 0.1, 20);
    camera.position.set(0.3, 0.35, 3.0);
    camera.lookAt(0, 0, 0);

    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2.8, 3.6, 3.4);
    const fill = new THREE.DirectionalLight(0x93c5fd, 1.0);
    fill.position.set(-2.5, -1.2, 2.0);
    const amb = new THREE.HemisphereLight(0xf8fafc, 0x1e293b, 1.25);
    scene.add(amb, key, fill);

    const box = new THREE.Box3();
    const center = new THREE.Vector3();
    const dims = new THREE.Vector3();

    for (const item of items) {
      if (cache.has(item)) continue;
      const model = toolModel(item);
      if (isCarpetItem(item)) {
        model.rotation.set(0.36, -0.58, 0.08);
      } else if (item === 'hook' || item === 'taser') {
        model.rotation.set(0.18, -0.62, -0.25);
      } else {
        model.rotation.set(0.14, 0.42, -0.22);
      }
      scene.add(model);
      model.updateMatrixWorld(true);
      box.setFromObject(model);
      box.getCenter(center);
      box.getSize(dims);
      const maxDim = Math.max(dims.x, dims.y, dims.z, 0.1);
      const scale = 1.25 / maxDim;
      model.scale.multiplyScalar(scale);
      model.position.sub(center.multiplyScalar(scale));

      renderer.render(scene, camera);
      cache.set(item, renderer.domElement.toDataURL('image/png'));

      scene.remove(model);
      release(model);
    }
  } catch {
    // Graceful fallback if WebGL context limit is hit in headless environments
  } finally {
    if (renderer) {
      renderer.dispose();
      renderer.forceContextLoss?.();
    }
    generating = false;
  }
  return Object.fromEntries(cache.entries());
}
