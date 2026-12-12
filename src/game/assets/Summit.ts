import { Mesh, MeshStandardMaterial, LOD, type Material } from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { ObstacleSpec } from '../../types/game';

const names = ['Mint','MintFar','Beacon','Step','Landing','Shuttle','Rung','Spring','Dais',
  'MayaFace','MayaHair','MayaBack','MayaSleeve','MayaGlove','MayaThigh','MayaBoot','MayaJacket',
  'Bridge','RotorArm','Phase','Sweep','Threshold','Turntable','Pillar','Pipe','Laser','Arena',
  'Orb','Champion','Silver','Bronze','GateFoot','Satellite','Spine',
  'LeoFace','LeoHair','LeoSleeve','LeoGlove','LeoThigh','LeoBoot','LeoJacket'] as const;
type Asset = typeof names[number];
type Part = Mesh<Mesh['geometry'], MeshStandardMaterial>;
// One page-scoped library. Placement in the Blender inspection scene is not a game transform.
let library: Map<Asset, Part> | undefined;

export async function loadSummit() {
  if (library || new URLSearchParams(location.search).has('legacyArt')) return;
  const data = await fetch(`${import.meta.env.BASE_URL}models/summit.glb`, { signal: AbortSignal.timeout(12000) });
  if (!data.ok) throw new Error(`Summit: HTTP ${data.status}`);
  const { scene } = await new GLTFLoader().parseAsync(await data.arrayBuffer(), '');
  const parts = new Map<Asset, Part>();
  for (const name of names) {
    const mesh = scene.getObjectByName(name);
    if (!(mesh instanceof Mesh) || !(mesh.material instanceof MeshStandardMaterial) ||
        !mesh.geometry.attributes.color || !mesh.geometry.attributes.uv) throw new Error(`Invalid asset: ${name}`);
    parts.set(name, mesh);
  }
  library = parts;
}

export function summit(name: Asset) {
  const source = library?.get(name);
  if (!source) return;
  const mesh = new Mesh(source.geometry, source.material);
  mesh.name = name;
  mesh.userData.libraryGeometry = true;
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}

export function summitCoin() {
  if (!library) return;
  const lod = new LOD();
  lod.name = 'Mint';
  lod.addLevel(summit('Mint')!, 0);
  lod.addLevel(summit('MintFar')!, 12, .08);
  return lod;
}

export function summitObstacle(spec: ObstacleSpec, floor: number, materials: Material[]) {
  if (!library) return;
  if (spec.id === 'lobby-center-pad') return summit('Dais');
  if (spec.kind === 'bounce') {
    const mesh = summit('Spring')!;
    mesh.scale.set(spec.radius!, spec.height!, spec.radius!);
    return mesh;
  }
  function painted(name: Asset) {
    const part = summit(name)!;
    const mat = part.material = part.material.clone();
    materials.push(mat);
    mat.color.set(spec.color ?? '#ffffff');
    if (spec.kind === 'hazard' || name === 'Phase') {
      mat.emissive.set(spec.emissive ?? '#ef2345');
      mat.emissiveIntensity = spec.emissiveIntensity ?? .45;
      mat.transparent = name === 'Phase';
      mat.depthWrite = !mat.transparent;
      part.castShadow = false;
    }
    return part;
  }
  if (spec.shape === 'sphere' && spec.radius) {
    const part = painted('Orb');
    part.scale.setScalar(spec.radius);
    return part;
  }
  if (spec.shape === 'cylinder' && floor > 0 && spec.radius && spec.height) {
    const part = painted(spec.kind === 'hazard' ? 'Laser' : floor === 2 ? 'Pipe' :
      floor === 7 ? 'Pillar' : spec.motion ? 'Turntable' : 'Arena');
    part.scale.set(spec.radius,spec.height,spec.radius);
    return part;
  }
  if (!spec.size) return;
  const [x,y,z] = spec.size;
  if (spec.kind === 'ladder') {
    const mesh = summit('Rung')!;
    mesh.scale.set(x / 1.6, y / 2.4, z / .42);
    return mesh;
  }
  if (spec.shape !== 'box' || (floor === 11 && spec.id !== 'victory-pedestal')) return;
  const mesh = spec.kind === 'hazard' ? painted('Sweep') : floor === 11 ? summit('Threshold')! :
    spec.motion?.type === 'linear' ? summit('Shuttle')! : spec.motion?.type === 'blink' ? painted('Phase') :
    spec.motion?.type === 'rotate' ? painted('RotorArm') : floor <= 1 ? summit(x >= 4 ? 'Landing' : 'Step')! : painted('Bridge');
  mesh.scale.set(x / 3, y, z / 3);
  return mesh;
}
