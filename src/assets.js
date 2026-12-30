import * as THREE from 'three';
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const assetUrl = (path) => new URL(`../assets/${path}`, import.meta.url).href;

async function loadTexture(loader, path, color = false) {
  try {
    const texture = await loader.loadAsync(assetUrl(path));
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    if (color) texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
  } catch {
    return null;
  }
}

async function loadTextureSet(loader, id, diffuse, grayscale = false) {
  const colorMap = grayscale ? `${id}_gray_1k.jpg` : `${id}_${diffuse}_1k.jpg`;
  const [map, normalMap, roughnessMap] = await Promise.all([
    loadTexture(loader, `textures/${id}/${colorMap}`, true),
    loadTexture(loader, `textures/${id}/${id}_nor_gl_1k.jpg`),
    loadTexture(loader, `textures/${id}/${id}_rough_1k.jpg`),
  ]);
  return { map, normalMap, roughnessMap };
}

async function loadHdr() {
  try {
    const texture = await new RGBELoader().loadAsync(assetUrl('hdri/kloofendal_48d_partly_cloudy_puresky_1k.hdr'));
    texture.mapping = THREE.EquirectangularReflectionMapping;
    return texture;
  } catch {
    return null;
  }
}

async function loadBench() {
  try {
    const gltf = await new GLTFLoader().loadAsync(assetUrl('models/painted_wooden_bench/painted_wooden_bench_1k.gltf'));
    return gltf.scene;
  } catch {
    return null;
  }
}

export async function loadAssets() {
  const loader = new THREE.TextureLoader();
  const [facade, roof, grass, leaves, asphalt, hdr, bench] = await Promise.all([
    loadTextureSet(loader, 'brick_wall_001', 'diffuse', true),
    loadTextureSet(loader, 'roof_tiles_14', 'diff', true),
    loadTextureSet(loader, 'grass_ground', 'diff'),
    loadTextureSet(loader, 'forest_leaves_02', 'diffuse'),
    loadTextureSet(loader, 'asphalt_02', 'diff'),
    loadHdr(),
    loadBench(),
  ]);
  return {
    textures: { facade, roof, grass, leaves, asphalt },
    hdr,
    models: { bench },
  };
}
