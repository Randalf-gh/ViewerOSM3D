import * as THREE from 'three';

const UP = new THREE.Vector3(0, 1, 0);
const SCALE = new THREE.Vector3(1, 1, 1);

function colorGeometry(geometry, color) {
  const count = geometry.getAttribute('position').count;
  const colors = new Float32Array(count * 3);
  const value = new THREE.Color(color);
  for (let i = 0; i < count; i++) {
    colors[i * 3] = value.r;
    colors[i * 3 + 1] = value.g;
    colors[i * 3 + 2] = value.b;
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

function setBoxUv(geometry) {
  const positions = geometry.getAttribute('position');
  const normals = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) {
    const nx = Math.abs(normals.getX(i));
    const ny = Math.abs(normals.getY(i));
    const nz = Math.abs(normals.getZ(i));
    let u;
    let v;
    if (nx >= ny && nx >= nz) {
      u = positions.getZ(i);
      v = positions.getY(i);
    } else if (ny >= nx && ny >= nz) {
      u = positions.getX(i);
      v = positions.getZ(i);
    } else {
      u = positions.getX(i);
      v = positions.getY(i);
    }
    uv.setXY(i, u, v);
  }
  uv.needsUpdate = true;
}

function beam(a, b, thickness, color) {
  const start = new THREE.Vector3(a.x, a.y ?? 0, a.z);
  const end = new THREE.Vector3(b.x, b.y ?? 0, b.z);
  const direction = end.clone().sub(start);
  const length = direction.length();
  if (length < 1e-6) return null;
  const geometry = new THREE.BoxGeometry(thickness, length, thickness);
  setBoxUv(geometry);
  const quaternion = new THREE.Quaternion().setFromUnitVectors(UP, direction.normalize());
  const midpoint = start.clone().add(end).multiplyScalar(0.5);
  geometry.applyMatrix4(new THREE.Matrix4().compose(midpoint, quaternion, SCALE));
  return colorGeometry(geometry, color);
}

function panelBetween(a, b, bottom, height, thickness, color) {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const length = Math.hypot(dx, dz);
  if (length < 1e-6 || height <= 0) return null;
  const geometry = new THREE.BoxGeometry(length, height, thickness);
  setBoxUv(geometry);
  geometry.rotateY(-Math.atan2(dz, dx));
  geometry.translate((a.x + b.x) / 2, bottom + height / 2, (a.z + b.z) / 2);
  return colorGeometry(geometry, color);
}

function addPost(geometries, point, height, color) {
  const geometry = beam({ x: point.x, z: point.z, y: 0 }, { x: point.x, z: point.z, y: height }, 0.12, color);
  if (geometry) geometries.push(geometry);
}

function addFencePosts(geometries, points, spec) {
  if (points.length === 0 || spec.type === 'concrete') return;
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const length = Math.hypot(b.x - a.x, b.z - a.z);
    const count = Math.max(1, Math.ceil(length / 2));
    for (let j = 0; j < count; j++) {
      const t = j / count;
      addPost(geometries, { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }, spec.height, spec.color);
    }
  }
  if (points.length === 1) addPost(geometries, points[0], spec.height, spec.color);
  const first = points[0];
  const last = points[points.length - 1];
  if (points.length > 1 && (first.x !== last.x || first.z !== last.z)) addPost(geometries, last, spec.height, spec.color);
}

function addFenceSegment(geometries, a, b, spec) {
  if (spec.type === 'concrete') {
    const geometry = panelBetween(a, b, 0, spec.height, 0.18, spec.color);
    if (geometry) geometries.push(geometry);
    return;
  }
  if (spec.type === 'panel') {
    const geometry = panelBetween(a, b, 0.05, Math.max(spec.height - 0.1, 0.05), 0.08, spec.color);
    if (geometry) geometries.push(geometry);
    return;
  }
  if (spec.type === 'slatted') {
    const step = spec.height / 4;
    for (let i = 0; i < 4; i++) {
      const geometry = panelBetween(a, b, i * step, step * 0.65, 0.06, spec.color);
      if (geometry) geometries.push(geometry);
    }
    return;
  }

  const wire = spec.type === 'chain_link' || spec.type === 'wire';
  const ratios = wire ? [0.25, 0.5, 0.75, 1] : [0.33, 0.66, 1];
  for (const ratio of ratios) {
    const geometry = beam(
      { x: a.x, z: a.z, y: spec.height * ratio },
      { x: b.x, z: b.z, y: spec.height * ratio },
      wire ? 0.025 : 0.06,
      spec.color,
    );
    if (geometry) geometries.push(geometry);
  }
  if (wire) {
    const first = beam({ x: a.x, z: a.z, y: 0.05 }, { x: b.x, z: b.z, y: spec.height }, 0.025, spec.color);
    const second = beam({ x: a.x, z: a.z, y: spec.height }, { x: b.x, z: b.z, y: 0.05 }, 0.025, spec.color);
    if (first) geometries.push(first);
    if (second) geometries.push(second);
  }
}

export function fenceGeometries(fences) {
  const geometries = [];
  for (const fence of fences) {
    const points = fence.points || [];
    addFencePosts(geometries, points, fence);
    for (let i = 0; i < points.length - 1; i++) addFenceSegment(geometries, points[i], points[i + 1], fence);
  }
  return geometries;
}

export function hedgeGeometries(hedges) {
  const geometries = [];
  for (const hedge of hedges) {
    const points = hedge.points || [];
    for (let i = 0; i < points.length - 1; i++) {
      const geometry = panelBetween(points[i], points[i + 1], 0, hedge.height, hedge.width, hedge.color);
      if (geometry) geometries.push(geometry);
    }
    for (let i = 0; i < points.length; i++) {
      const point = points[i];
      const previous = points[i - 1];
      if (previous && previous.x === point.x && previous.z === point.z) continue;
      const geometry = new THREE.SphereGeometry(hedge.width / 2, 8, 6);
      geometry.scale(1, hedge.height / hedge.width, 1);
      geometry.translate(point.x, hedge.height / 2, point.z);
      geometries.push(colorGeometry(geometry, hedge.color));
    }
  }
  return geometries;
}
