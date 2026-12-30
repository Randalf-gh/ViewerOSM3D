import * as THREE from 'three';

export function extractGroup(geometry, group) {
  const result = new THREE.BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes)) {
    const array = new attribute.array.constructor(group.count * attribute.itemSize);
    for (let i = 0; i < group.count; i++) {
      const vertex = geometry.index ? geometry.index.getX(group.start + i) : group.start + i;
      for (let component = 0; component < attribute.itemSize; component++) {
        array[i * attribute.itemSize + component] = attribute.array[vertex * attribute.itemSize + component];
      }
    }
    result.setAttribute(name, new THREE.BufferAttribute(array, attribute.itemSize, attribute.normalized));
  }
  return result;
}

export function splitExtrusion(geometry) {
  if (geometry.groups.length === 0) return { walls: [geometry], roofs: [] };
  const walls = [];
  const roofs = [];
  for (const group of geometry.groups) {
    const part = extractGroup(geometry, group);
    if (group.materialIndex === 0) roofs.push(part);
    else walls.push(part);
  }
  geometry.dispose();
  return { walls, roofs };
}
