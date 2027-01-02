import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { isEvergreenTree, treeHeight } from './trees.js';
import { poiColour } from './catalog.js';
import { CAR_SHAPES } from './cars.js';

const materials = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 1 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x455a64, roughness: 0.7, metalness: 0.25 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.7 }),
  postBox: new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.7 }),
  board: new THREE.MeshStandardMaterial({ color: 0x1565c0, roughness: 0.7 }),
  paper: new THREE.MeshStandardMaterial({ color: 0xf5f5f5, roughness: 0.9 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x90caf9, roughness: 0.2, metalness: 0.1 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.8 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffd54f, emissiveIntensity: 0.6 }),
};

const colourMaterials = new Map();

function materialsWithColour(poi, keys) {
  const colour = poiColour(poi.tags || {});
  if (colour === null) return materials;
  const result = { ...materials };
  for (const key of keys) {
    const base = materials[key];
    const cacheKey = `${base.uuid}:${colour}`;
    if (!colourMaterials.has(cacheKey)) {
      const colored = base.clone();
      colored.color.set(colour);
      colourMaterials.set(cacheKey, colored);
    }
    result[key] = colourMaterials.get(cacheKey);
  }
  return result;
}

const carBodyMaterials = new Map();

function carBodyMaterial(color) {
  const value = color ?? 0x455a64;
  if (!carBodyMaterials.has(value)) {
    carBodyMaterials.set(value, new THREE.MeshStandardMaterial({ color: value, roughness: 0.45, metalness: 0.25 }));
  }
  return carBodyMaterials.get(value);
}

const assetMaterials = new Map();

function materialsWithAssets(poi, keys, assets) {
  const result = materialsWithColour(poi, keys);
  const maps = assets.textures?.leaves;
  if (!maps || !keys.includes('leaves')) return result;
  const textured = { ...result };
  for (const key of keys) {
    const base = result[key];
    const cacheKey = `${base.uuid}:${maps.map?.uuid || 'none'}`;
    if (!assetMaterials.has(cacheKey)) {
      const material = base.clone();
      for (const [property, source] of [['map', maps.map], ['normalMap', maps.normalMap], ['roughnessMap', maps.roughnessMap]]) {
        if (!source) continue;
        const texture = source.clone();
        texture.wrapS = THREE.RepeatWrapping;
        texture.wrapT = THREE.RepeatWrapping;
        texture.needsUpdate = true;
        material[property] = texture;
      }
      material.needsUpdate = true;
      assetMaterials.set(cacheKey, material);
    }
    textured[key] = assetMaterials.get(cacheKey);
  }
  return textured;
}

function addMesh(group, geometry, material, x = 0, y = 0, z = 0, rotationZ = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotationZ;
  group.add(mesh);
  return mesh;
}

function createTree(poi = {}, assets = {}) {
  const group = new THREE.Group();
  const tags = poi.tags || {};
  const mats = materialsWithAssets(poi, ['leaves'], assets);
  addMesh(group, new THREE.CylinderGeometry(0.22, 0.35, 3, 8), mats.trunk, 0, 1.5, 0);
  if (isEvergreenTree(tags)) {
    addMesh(group, new THREE.ConeGeometry(2, 4, 8), mats.leaves, 0, 4.5, 0);
  } else {
    const crown = addMesh(group, new THREE.SphereGeometry(2, 12, 8), mats.leaves, 0, 4, 0);
    crown.scale.y = 1.25;
    addMesh(group, new THREE.SphereGeometry(1.3, 10, 6), mats.leaves, -1.1, 3.8, 0.2);
    addMesh(group, new THREE.SphereGeometry(1.2, 10, 6), mats.leaves, 1.1, 4.1, -0.2);
  }
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const currentHeight = box.max.y - box.min.y;
  if (currentHeight > 0) {
    group.scale.setScalar(treeHeight(tags) / currentHeight);
    group.updateMatrixWorld(true);
  }
  return group;
}

function createAssetBench(poi, source) {
  const group = new THREE.Group();
  const model = source.clone(true);
  const box = new THREE.Box3().setFromObject(model);
  const size = box.getSize(new THREE.Vector3());
  if (size.x > 0) model.scale.multiplyScalar(2 / size.x);
  box.setFromObject(model);
  const center = box.getCenter(new THREE.Vector3());
  model.position.x -= center.x;
  model.position.z -= center.z;
  model.position.y -= box.min.y;
  const colour = poiColour(poi.tags || {});
  if (colour !== null) {
    model.traverse((child) => {
      if (!child.isMesh) return;
      const colored = (material) => {
        const clone = material.clone();
        clone.color.set(colour);
        return clone;
      };
      child.material = Array.isArray(child.material) ? child.material.map(colored) : colored(child.material);
    });
  }
  group.add(model);
  return group;
}

function createBench(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['wood']);
  addMesh(group, new THREE.BoxGeometry(2, 0.15, 0.65), mats.wood, 0, 0.55, 0);
  addMesh(group, new THREE.BoxGeometry(2, 0.65, 0.12), mats.wood, 0, 1, -0.27);
  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.22, 0.22]) {
      addMesh(group, new THREE.BoxGeometry(0.12, 0.55, 0.12), mats.metal, x, 0.275, z);
    }
  }
  return group;
}

function mergeCarMeshes(group) {
  group.updateMatrixWorld(true);
  const parts = new Map();
  for (const child of group.children) {
    if (!child.isMesh) continue;
    const geometry = child.geometry.clone();
    geometry.applyMatrix4(child.matrix);
    if (!parts.has(child.material.uuid)) parts.set(child.material.uuid, { material: child.material, geometries: [] });
    parts.get(child.material.uuid).geometries.push(geometry);
  }
  const mergedParts = [];
  for (const { material, geometries } of parts.values()) {
    const merged = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    if (!merged) {
      mergedParts.forEach((part) => part.geometry.dispose());
      return group;
    }
    mergedParts.push({ geometry: merged, material });
  }
  for (const child of [...group.children]) {
    group.remove(child);
    if (child.geometry) child.geometry.dispose();
  }
  for (const part of mergedParts) group.add(new THREE.Mesh(part.geometry, part.material));
  return group;
}

function createCar(poi = {}) {
  const group = new THREE.Group();
  const shape = CAR_SHAPES[poi.shape] || CAR_SHAPES.sedan;
  const { length, width, height, cabin } = shape;
  const body = carBodyMaterial(poi.color);
  const van = shape === CAR_SHAPES.van;
  addMesh(group, new THREE.BoxGeometry(width * 0.94, 0.14, length * 0.94), materials.dark, 0, 0.25, 0);
  addMesh(group, new THREE.BoxGeometry(width, height * 0.45, length), body, 0, height * 0.42, 0);
  const hoodLength = length * (van ? 0.16 : 0.24);
  const trunkLength = length * (van ? 0.12 : 0.2);
  addMesh(group, new THREE.BoxGeometry(width * 0.94, height * 0.16, hoodLength), body, 0, height * 0.58, length * 0.34);
  addMesh(group, new THREE.BoxGeometry(width * 0.94, height * 0.14, trunkLength), body, 0, height * 0.56, -length * 0.37);
  const cabinHeight = height * cabin;
  const cabinLength = length * (van ? 0.62 : 0.48);
  const cabinZ = -length * 0.04;
  addMesh(group, new THREE.BoxGeometry(width * 0.76, cabinHeight, cabinLength), materials.glass, 0, height * 0.45 + cabinHeight / 2, cabinZ);
  addMesh(group, new THREE.BoxGeometry(width * 0.8, 0.08, cabinLength * 1.04), body, 0, height * 0.45 + cabinHeight + 0.04, cabinZ);
  for (const x of [-width * 0.36, width * 0.36]) {
    for (const z of [cabinZ - cabinLength * 0.42, cabinZ + cabinLength * 0.42]) {
      addMesh(group, new THREE.BoxGeometry(0.08, cabinHeight, 0.08), body, x, height * 0.45 + cabinHeight / 2, z);
    }
  }
  for (const x of [-width / 2, width / 2]) {
    for (const z of [-length * 0.3, length * 0.3]) {
      addMesh(group, new THREE.CylinderGeometry(0.32, 0.32, 0.18, 12), materials.dark, x, 0.32, z, Math.PI / 2);
      addMesh(group, new THREE.CylinderGeometry(0.16, 0.16, 0.19, 10), materials.metal, x + Math.sign(x) * 0.01, 0.32, z, Math.PI / 2);
    }
    addMesh(group, new THREE.BoxGeometry(0.18, 0.1, 0.22), body, x * 1.08, height * 0.72, length * 0.12);
    addMesh(group, new THREE.BoxGeometry(0.28, 0.16, 0.06), materials.lamp, x * 0.6, 0.55, length / 2 + 0.03);
    addMesh(group, new THREE.BoxGeometry(0.24, 0.14, 0.06), materials.red, x * 0.6, 0.55, -length / 2 - 0.03);
  }
  addMesh(group, new THREE.BoxGeometry(width * 0.96, 0.16, 0.12), materials.dark, 0, 0.35, length / 2);
  addMesh(group, new THREE.BoxGeometry(width * 0.96, 0.16, 0.12), materials.dark, 0, 0.35, -length / 2);
  return mergeCarMeshes(group);
}

function createInformationBoard(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['board']);
  for (const x of [-0.6, 0.6]) {
    addMesh(group, new THREE.CylinderGeometry(0.07, 0.09, 1.8, 8), mats.wood, x, 0.9, 0);
  }
  addMesh(group, new THREE.BoxGeometry(1.5, 1, 0.1), mats.board, 0, 1.35, 0);
  addMesh(group, new THREE.BoxGeometry(1.25, 0.72, 0.025), materials.paper, 0, 1.35, 0.065);
  for (let i = 0; i < 3; i++) {
    addMesh(group, new THREE.BoxGeometry(0.9, 0.035, 0.01), materials.dark, 0, 1.5 - i * 0.18, 0.082);
  }
  return group;
}

function createFireHydrant(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['red']);
  addMesh(group, new THREE.CylinderGeometry(0.34, 0.4, 0.15, 12), mats.red, 0, 0.075, 0);
  addMesh(group, new THREE.CylinderGeometry(0.22, 0.28, 0.75, 12), mats.red, 0, 0.525, 0);
  addMesh(group, new THREE.CylinderGeometry(0.16, 0.2, 0.25, 12), mats.red, 0, 1.025, 0);
  addMesh(group, new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), mats.dark, 0, 1.19, 0);
  for (const x of [-0.32, 0.32]) {
    addMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 0.35, 8), mats.dark, x, 0.65, 0, Math.PI / 2);
  }
  return group;
}

function createWasteBasket(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['metal']);
  addMesh(group, new THREE.CylinderGeometry(0.3, 0.25, 0.75, 12), mats.metal, 0, 0.375, 0);
  addMesh(group, new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12), mats.dark, 0, 0.8, 0);
  return group;
}

function createStreetLamp(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['metal']);
  addMesh(group, new THREE.CylinderGeometry(0.07, 0.1, 4, 8), mats.metal, 0, 2, 0);
  addMesh(group, new THREE.BoxGeometry(0.5, 0.08, 0.08), mats.metal, 0.2, 3.9, 0);
  addMesh(group, new THREE.BoxGeometry(0.45, 0.15, 0.3), mats.lamp, 0.45, 3.95, 0);
  return group;
}

function createBollard(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['red']);
  addMesh(group, new THREE.CylinderGeometry(0.24, 0.28, 0.12, 12), mats.metal, 0, 0.06, 0);
  addMesh(group, new THREE.CylinderGeometry(0.15, 0.18, 0.78, 12), mats.red, 0, 0.51, 0);
  addMesh(group, new THREE.CylinderGeometry(0.155, 0.17, 0.14, 12), materials.paper, 0, 0.36, 0);
  addMesh(group, new THREE.CylinderGeometry(0.15, 0.16, 0.14, 12), materials.paper, 0, 0.68, 0);
  addMesh(group, new THREE.CylinderGeometry(0.16, 0.16, 0.08, 12), mats.red, 0, 0.94, 0);
  addMesh(group, new THREE.SphereGeometry(0.16, 10, 6), mats.red, 0, 0.98, 0);
  addMesh(group, new THREE.BoxGeometry(0.12, 0.16, 0.08), mats.dark, 0.17, 0.55, 0);
  addMesh(group, new THREE.TorusGeometry(0.07, 0.018, 6, 12), mats.dark, 0.27, 0.55, 0);
  addMesh(group, new THREE.BoxGeometry(0.12, 0.025, 0.025), mats.dark, 0.34, 0.55, 0);
  return group;
}

function createPostBox(poi = {}) {
  const group = new THREE.Group();
  const mats = materialsWithColour(poi, ['postBox']);
  addMesh(group, new THREE.BoxGeometry(0.75, 1, 0.5), mats.postBox, 0, 0.8, 0);
  addMesh(group, new THREE.BoxGeometry(0.82, 0.12, 0.56), mats.postBox, 0, 1.36, 0);
  addMesh(group, new THREE.BoxGeometry(0.45, 0.08, 0.03), mats.dark, 0, 1.05, 0.265);
  for (const x of [-0.25, 0.25]) {
    addMesh(group, new THREE.BoxGeometry(0.1, 0.3, 0.1), mats.dark, x, 0.15, 0);
  }
  return group;
}

const factories = {
  tree: createTree,
  bench: createBench,
  informationBoard: createInformationBoard,
  fireHydrant: createFireHydrant,
  wasteBasket: createWasteBasket,
  streetLamp: createStreetLamp,
  bollard: createBollard,
  postBox: createPostBox,
  car: createCar,
};

function applyExplicitHeight(group, poi) {
  if (poi.model === 'tree' || poi.model === 'car') return group;
  const height = Number.parseFloat(poi.tags?.height);
  if (!Number.isFinite(height) || height <= 0) return group;
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const currentHeight = box.max.y - box.min.y;
  if (currentHeight <= 0) return group;
  group.scale.y *= height / currentHeight;
  group.updateMatrixWorld(true);
  return group;
}

export function createPoiObject(poi = {}, assets = {}) {
  let group;
  if (poi.model === 'bench' && assets.models?.bench) {
    group = createAssetBench(poi, assets.models.bench);
  } else {
    const factory = factories[poi.model];
    if (!factory) return null;
    group = factory(poi, assets);
  }
  group.name = poi.model;
  return applyExplicitHeight(group, poi);
}
