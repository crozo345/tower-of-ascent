import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { isCarpetItem, type Item } from './protocol';
import { release, toolModel } from './models';

/**
 * Lightweight interactive 3D Inspector Preview displaying the ACTUAL in-game `toolModel(item)`.
 * - Supports pointer drag-to-rotate (desktop mouse + mobile touch).
 * - Renders ONLY while mounted (inventory modal open) and disposes cleanly on unmount.
 */
export const ItemPreview3D = React.memo(function ItemPreview3D({
  item,
  accentColor,
}: {
  item: Item;
  accentColor: string;
}) {
  const hostRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    let disposed = false;
    let raf = 0;
    let renderer: THREE.WebGLRenderer | null = null;
    let model: THREE.Group | null = null;

    const width = Math.max(180, host.clientWidth || 220);
    const height = Math.max(160, host.clientHeight || 190);

    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(width, height, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.18;
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      renderer.domElement.style.display = 'block';
      host.innerHTML = '';
      host.appendChild(renderer.domElement);
    } catch {
      return;
    }

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 20);
    camera.position.set(0, 0.25, 3.25);
    camera.lookAt(0, 0, 0);

    const amb = new THREE.HemisphereLight(0xf8fafc, 0x0f172a, 1.35);
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(2.5, 3.8, 3.2);
    const rim = new THREE.DirectionalLight(accentColor, 1.4);
    rim.position.set(-2.6, 1.0, -1.8);
    scene.add(amb, key, rim);

    const pivot = new THREE.Group();
    scene.add(pivot);

    model = toolModel(item);
    const box = new THREE.Box3().setFromObject(model);
    const center = new THREE.Vector3();
    const dims = new THREE.Vector3();
    box.getCenter(center);
    box.getSize(dims);
    const maxDim = Math.max(dims.x, dims.y, dims.z, 0.1);
    const scale = 1.42 / maxDim;
    model.scale.multiplyScalar(scale);
    model.position.sub(center.multiplyScalar(scale));
    pivot.add(model);

    let yaw = isCarpetItem(item) ? -0.55 : item === 'hook' || item === 'taser' ? -0.6 : 0.35;
    let pitch = isCarpetItem(item) ? 0.38 : 0.14;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;

    const onDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      host.setPointerCapture?.(e.pointerId);
    };
    const onMove = (e: PointerEvent) => {
      if (!dragging) return;
      yaw += (e.clientX - lastX) * 0.012;
      pitch = Math.max(-0.9, Math.min(0.9, pitch + (e.clientY - lastY) * 0.01));
      lastX = e.clientX;
      lastY = e.clientY;
    };
    const onUp = () => {
      dragging = false;
    };
    host.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    const start = performance.now();
    const render = (now: number) => {
      if (disposed || !renderer) return;
      const t = (now - start) * 0.001;
      if (!dragging) {
        yaw += 0.0045; // Gentle calm showcase turn
      }
      pivot.rotation.y = yaw;
      pivot.rotation.x = pitch;
      pivot.position.y = Math.sin(t * 1.9) * 0.055;
      renderer.render(scene, camera);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      host.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (model) release(model);
      renderer?.dispose();
      renderer?.forceContextLoss?.();
    };
  }, [item, accentColor]);

  return (
    <div
      ref={hostRef}
      className="inv-preview-canvas"
      title="Drag to rotate 3D preview"
      aria-label={`3D preview of ${item}`}
    />
  );
});
