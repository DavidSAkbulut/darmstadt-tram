import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Hazır modellerin dokuları ayrı webp dosyalarında durur; insanlarınki glb'nin içindedir.
const FILES = { people: null, waiting: ['waiting'], trees: ['leaves', 'bark'], cars: ['cars'], wreck: ['wreck'], ash: ['ash'], street: ['street'], stop: ['stop'] };

async function texture(loader, name, anisotropy) {
  const t = await loader.loadAsync(`textures/${name}.webp`);
  t.flipY = false; // glTF UV'leri üstten başlar
  t.wrapS = t.wrapT = name === 'bark' ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = anisotropy;
  return t;
}

// {people: {meshes: {person0: Mesh, ...}, maps: {}}, trees: ...}
export async function loadModels(renderer) {
  const [gltf, images] = [new GLTFLoader(), new THREE.TextureLoader()];
  const anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
  const entries = await Promise.all(Object.entries(FILES).map(async ([name, maps]) => {
    const [file, ...textures] = await Promise.all([gltf.loadAsync(`models/${name}.glb`), ...(maps ?? []).map((m) => texture(images, m, anisotropy))]);
    const meshes = {};
    file.scene.updateMatrixWorld(true);
    file.scene.traverse((o) => { if (o.isMesh) meshes[o.name] = o; });
    return [name, { meshes, maps: Object.fromEntries((maps ?? []).map((m, i) => [m, textures[i]])) }];
  }));
  return Object.fromEntries(entries);
}

export function instanced(geometry, material, count, group, shadow = true) {
  const m = new THREE.InstancedMesh(geometry, material, count);
  m.castShadow = shadow; m.frustumCulled = false; m.count = count;
  group.add(m);
  return m;
}
