import * as THREE from 'three';
import { isEvergreenTree, treeHeight } from './trees.js';

const materials = {
  trunk: new THREE.MeshStandardMaterial({ color: 0x795548, roughness: 1 }),
  leaves: new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 1 }),
  wood: new THREE.MeshStandardMaterial({ color: 0x8d6e63, roughness: 0.9 }),
  metal: new THREE.MeshStandardMaterial({ color: 0x455a64, roughness: 0.7, metalness: 0.25 }),
  red: new THREE.MeshStandardMaterial({ color: 0xd32f2f, roughness: 0.7 }),
  dark: new THREE.MeshStandardMaterial({ color: 0x263238, roughness: 0.8 }),
  lamp: new THREE.MeshStandardMaterial({ color: 0xfff59d, emissive: 0xffd54f, emissiveIntensity: 0.6 }),
};

function addMesh(group, geometry, material, x = 0, y = 0, z = 0, rotationZ = 0) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.rotation.z = rotationZ;
  group.add(mesh);
  return mesh;
}

function createTree(poi = {}) {
  const group = new THREE.Group();
  const tags = poi.tags || {};
  addMesh(group, new THREE.CylinderGeometry(0.22, 0.35, 3, 8), materials.trunk, 0, 1.5, 0);
  if (isEvergreenTree(tags)) {
    addMesh(group, new THREE.ConeGeometry(2, 4, 8), materials.leaves, 0, 4.5, 0);
  } else {
    const crown = addMesh(group, new THREE.SphereGeometry(2, 12, 8), materials.leaves, 0, 4, 0);
    crown.scale.y = 1.25;
    addMesh(group, new THREE.SphereGeometry(1.3, 10, 6), materials.leaves, -1.1, 3.8, 0.2);
    addMesh(group, new THREE.SphereGeometry(1.2, 10, 6), materials.leaves, 1.1, 4.1, -0.2);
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

function createBench() {
  const group = new THREE.Group();
  addMesh(group, new THREE.BoxGeometry(2, 0.15, 0.65), materials.wood, 0, 0.55, 0);
  addMesh(group, new THREE.BoxGeometry(2, 0.65, 0.12), materials.wood, 0, 1, -0.27);
  for (const x of [-0.8, 0.8]) {
    for (const z of [-0.22, 0.22]) {
      addMesh(group, new THREE.BoxGeometry(0.12, 0.55, 0.12), materials.metal, x, 0.275, z);
    }
  }
  return group;
}

function createFireHydrant() {
  const group = new THREE.Group();
  addMesh(group, new THREE.CylinderGeometry(0.34, 0.4, 0.15, 12), materials.red, 0, 0.075, 0);
  addMesh(group, new THREE.CylinderGeometry(0.22, 0.28, 0.75, 12), materials.red, 0, 0.525, 0);
  addMesh(group, new THREE.CylinderGeometry(0.16, 0.2, 0.25, 12), materials.red, 0, 1.025, 0);
  addMesh(group, new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12), materials.dark, 0, 1.19, 0);
  for (const x of [-0.32, 0.32]) {
    addMesh(group, new THREE.CylinderGeometry(0.1, 0.1, 0.35, 8), materials.dark, x, 0.65, 0, Math.PI / 2);
  }
  return group;
}

function createWasteBasket() {
  const group = new THREE.Group();
  addMesh(group, new THREE.CylinderGeometry(0.3, 0.25, 0.75, 12), materials.metal, 0, 0.375, 0);
  addMesh(group, new THREE.CylinderGeometry(0.34, 0.34, 0.1, 12), materials.dark, 0, 0.8, 0);
  return group;
}

function createStreetLamp() {
  const group = new THREE.Group();
  addMesh(group, new THREE.CylinderGeometry(0.07, 0.1, 4, 8), materials.metal, 0, 2, 0);
  addMesh(group, new THREE.BoxGeometry(0.5, 0.08, 0.08), materials.metal, 0.2, 3.9, 0);
  addMesh(group, new THREE.BoxGeometry(0.45, 0.15, 0.3), materials.lamp, 0.45, 3.95, 0);
  return group;
}

function createBollard() {
  const group = new THREE.Group();
  addMesh(group, new THREE.CylinderGeometry(0.12, 0.15, 0.8, 10), materials.metal, 0, 0.4, 0);
  addMesh(group, new THREE.SphereGeometry(0.12, 8, 6), materials.dark, 0, 0.8, 0);
  return group;
}

const factories = {
  tree: createTree,
  bench: createBench,
  fireHydrant: createFireHydrant,
  wasteBasket: createWasteBasket,
  streetLamp: createStreetLamp,
  bollard: createBollard,
};

export function createPoiObject(poi = {}) {
  const factory = factories[poi.model];
  if (!factory) return null;
  const group = factory(poi);
  group.name = poi.model;
  return group;
}
