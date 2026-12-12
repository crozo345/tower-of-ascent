import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Generates a clean, raised, faceted 5-point 3D star relief geometry
 * (matching the uploaded golden coin reference — NO crown, NO logo, NO text).
 */
function createFacetedStarGeometry(
  outerR: number,
  innerR: number,
  peakZ: number,
  baseZ: number,
  flipBack: boolean
): THREE.BufferGeometry {
  const positions: number[] = [];
  const sign = flipBack ? -1 : 1;
  const ringPts: [number, number][] = [];

  for (let i = 0; i < 10; i++) {
    // Start straight up (+Y)
    const angle = Math.PI / 2 + (i * Math.PI) / 5;
    const r = i % 2 === 0 ? outerR : innerR;
    ringPts.push([Math.cos(angle) * r, Math.sin(angle) * r]);
  }

  // 10 sharp beveled facets meeting at the raised center apex (0, 0, peakZ)
  for (let i = 0; i < 10; i++) {
    const p1 = ringPts[i];
    const p2 = ringPts[(i + 1) % 10];
    const zBase = baseZ * sign;
    const zPeak = peakZ * sign;
    const zEdge = (baseZ + (peakZ - baseZ) * 0.35) * sign;

    // Main sloping facet from apex to raised edge
    if (!flipBack) {
      positions.push(0, 0, zPeak, p1[0], p1[1], zEdge, p2[0], p2[1], zEdge);
      // Side bevel skirt down to recessed dish
      positions.push(
        p1[0], p1[1], zEdge,
        p1[0] * 1.04, p1[1] * 1.04, zBase,
        p2[0], p2[1], zEdge
      );
      positions.push(
        p2[0], p2[1], zEdge,
        p1[0] * 1.04, p1[1] * 1.04, zBase,
        p2[0] * 1.04, p2[1] * 1.04, zBase
      );
    } else {
      positions.push(0, 0, zPeak, p2[0], p2[1], zEdge, p1[0], p1[1], zEdge);
      positions.push(
        p2[0], p2[1], zEdge,
        p1[0] * 1.04, p1[1] * 1.04, zBase,
        p1[0], p1[1], zEdge
      );
      positions.push(
        p2[0], p2[1], zEdge,
        p2[0] * 1.04, p2[1] * 1.04, zBase,
        p1[0] * 1.04, p1[1] * 1.04, zBase
      );
    }
  }

  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * Builds a single merged, high-craft 3D Golden Coin BufferGeometry faithful to the reference:
 * - Thick golden coin body with recessed front/back circular dishes
 * - Raised beveled outer rings on both faces
 * - 24 segmented/notched metallic rim blocks around the perimeter
 * - Clean raised faceted 5-point star centered on both faces (no crown, no logo, no text)
 */
export function createGoldenCoinGeometry(radius = 0.48): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const halfThick = radius * 0.16;

  // 1. Core recessed inner coin disc (oriented facing +Z/-Z)
  const core = new THREE.CylinderGeometry(radius * 0.94, radius * 0.94, halfThick * 1.4, 28);
  core.rotateX(Math.PI / 2);
  parts.push(core);

  // 2. Raised beveled outer rim rings on front (+Z) and back (-Z)
  const rimTorusFront = new THREE.TorusGeometry(radius * 0.87, radius * 0.11, 10, 28);
  rimTorusFront.translate(0, 0, halfThick * 0.65);
  parts.push(rimTorusFront);

  const rimTorusBack = new THREE.TorusGeometry(radius * 0.87, radius * 0.11, 10, 28);
  rimTorusBack.translate(0, 0, -halfThick * 0.65);
  parts.push(rimTorusBack);

  // 3. 24 Segmented / Notched Metallic Outer Edge Ridges (signature thick coin detail!)
  const notchCount = 24;
  const notchW = (Math.PI * 2 * radius * 0.72) / notchCount;
  const notchH = radius * 0.10;
  const notchD = halfThick * 1.75;
  for (let i = 0; i < notchCount; i++) {
    const a = (i / notchCount) * Math.PI * 2;
    const notch = new THREE.BoxGeometry(notchW, notchH, notchD);
    notch.rotateZ(a + Math.PI / 2);
    notch.translate(Math.cos(a) * radius * 0.97, Math.sin(a) * radius * 0.97, 0);
    parts.push(notch);
  }

  // 4. Clean Raised Faceted 5-Point Stars on Front & Back (NO crown, NO logo, NO text)
  const starFront = createFacetedStarGeometry(
    radius * 0.64,
    radius * 0.27,
    halfThick * 1.38,
    halfThick * 0.66,
    false
  );
  const starBack = createFacetedStarGeometry(
    radius * 0.64,
    radius * 0.27,
    halfThick * 1.38,
    halfThick * 0.66,
    true
  );
  parts.push(starFront, starBack);

  // Normalize all attributes (non-indexed position + normal) before merging cleanly
  const normalized = parts.map((p) => {
    const nonIdx = p.index ? p.toNonIndexed() : p;
    nonIdx.deleteAttribute('uv');
    nonIdx.computeVertexNormals();
    return nonIdx;
  });

  const merged = mergeGeometries(normalized, false);
  parts.forEach((p) => p.dispose());
  normalized.forEach((p) => p.dispose());

  if (!merged) {
    // Safe fallback
    const fallback = new THREE.CylinderGeometry(radius, radius, halfThick * 2, 24);
    fallback.rotateX(Math.PI / 2);
    return fallback;
  }

  merged.computeBoundingSphere();
  return merged;
}

export function createGoldenCoinMaterial(): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color: '#ffc61a',
    emissive: '#b45309',
    emissiveIntensity: 0.24,
    roughness: 0.19,
    metalness: 0.88,
  });
}
