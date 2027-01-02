import { findFreePosition, resolveBuildingCollisions } from './collisions.js';
import { retainingWallSegments } from './road-walls.js';
import { resolveTunnelCollisions } from './tunnel-collisions.js';
import { pointElevation } from './levels.js';

export const EYE_HEIGHT = 1.8;
export const WALK_SPEED = 10;
export const MIN_WALK_SPEED = 1;
export const MAX_WALK_SPEED = 50;
export const PEDESTRIAN_FOV = 70;
export const MIN_FOV = 20;
export const MAX_FOV = 90;

const MAX_PITCH = Math.PI / 2 - 0.05;
const MOVEMENT_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'KeyZ', 'KeyQ', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export function isEditableTarget(target) {
  if (!target) return false;
  return target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(String(target.tagName || '').toUpperCase());
}

export function movementDelta(yaw, forward, strafe, distance) {
  const length = Math.hypot(forward, strafe);
  if (length === 0 || distance === 0) return { x: 0, z: 0 };
  const normalizedForward = forward / length;
  const normalizedStrafe = strafe / length;
  return {
    x: (-Math.sin(yaw) * normalizedForward + Math.cos(yaw) * normalizedStrafe) * distance,
    z: (-Math.cos(yaw) * normalizedForward - Math.sin(yaw) * normalizedStrafe) * distance,
  };
}

export function lookAngles(yaw, pitch, movementX, movementY, sensitivity = 0.002) {
  return {
    yaw: yaw - movementX * sensitivity,
    pitch: Math.max(-MAX_PITCH, Math.min(MAX_PITCH, pitch - movementY * sensitivity)),
  };
}

export function fovAfterWheel(fov, deltaY) {
  if (!deltaY) return fov;
  return Math.max(MIN_FOV, Math.min(MAX_FOV, fov + Math.sign(deltaY) * 2));
}

export function clampWalkSpeed(value) {
  const speed = Number(value);
  if (!Number.isFinite(speed)) return WALK_SPEED;
  return Math.max(MIN_WALK_SPEED, Math.min(MAX_WALK_SPEED, speed));
}

function closestPointOnRoad(position, road) {
  let closest = null;
  let closestDistance = Infinity;
  const consider = (x, z, elevation, ramped = false) => {
    const distance = (position.x - x) ** 2 + (position.z - z) ** 2;
    if (distance < closestDistance) {
      closestDistance = distance;
      closest = { x, z, elevation, ramped };
    }
  };
  const points = road.points || [];
  if (points.length === 1) consider(points[0].x, points[0].z, pointElevation(points[0], road));
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i];
    const b = points[i + 1];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const lengthSquared = dx * dx + dz * dz;
    if (lengthSquared === 0) continue;
    const t = Math.max(0, Math.min(1, ((position.x - a.x) * dx + (position.z - a.z) * dz) / lengthSquared));
    const aElevation = pointElevation(a, road);
    const bElevation = pointElevation(b, road);
    consider(a.x + t * dx, a.z + t * dz, aElevation + (bElevation - aElevation) * t, Math.abs(aElevation - bElevation) > 1e-9);
  }
  return closest ? { ...closest, distance: closestDistance } : null;
}

export function nearestRoadPoint(position = { x: 0, z: 0 }, roads = []) {
  let closest = null;
  let closestDistance = Infinity;
  for (const road of roads) {
    const projection = closestPointOnRoad(position, road);
    if (projection && projection.distance < closestDistance) {
      closestDistance = projection.distance;
      closest = { x: projection.x, z: projection.z };
    }
  }
  return closest || { x: position.x, z: position.z };
}

function roadHalfWidth(road) {
  const width = Number(road.style?.width);
  return (Number.isFinite(width) && width > 0 ? width : 5) / 2;
}

export function roadSurfaceAt(position = { x: 0, z: 0 }, roads = [], currentElevation = null) {
  const hasReference = Number.isFinite(currentElevation);
  let closest = null;
  for (const road of roads) {
    const projection = closestPointOnRoad(position, road);
    if (!projection || projection.distance > roadHalfWidth(road) ** 2) continue;
    const elevation = projection.elevation;
    const verticalDistance = hasReference ? Math.abs(elevation - currentElevation) : 0;
    const distanceDelta = closest ? projection.distance - closest.distance : 0;
    const useHorizontal = !hasReference || projection.ramped || closest?.ramped;
    if (!closest
      || (useHorizontal && distanceDelta < -1e-6)
      || (!useHorizontal && verticalDistance < closest.verticalDistance - 1e-9)
      || (useHorizontal && hasReference && Math.abs(distanceDelta) <= 1e-6 && verticalDistance < closest.verticalDistance - 1e-9)) {
      closest = { elevation, distance: projection.distance, verticalDistance, ramped: projection.ramped };
    }
  }
  return closest;
}

export function roadElevationAt(position = { x: 0, z: 0 }, roads = [], currentElevation = null) {
  return roadSurfaceAt(position, roads, currentElevation)?.elevation ?? 0;
}

export function objectElevationAt(position = { x: 0, z: 0 }, roads = [], fallback = 0) {
  const reference = Number.isFinite(position.elevation) ? position.elevation : fallback;
  const hasLevelTag = position.tags && Object.prototype.hasOwnProperty.call(position.tags, 'layer');
  const surface = roadSurfaceAt(position, roads, reference !== 0 || hasLevelTag ? reference : null);
  return surface ? surface.elevation : reference;
}

export function constrainToRoads(position, roads = []) {
  let nearest = null;
  let nearestDistance = Infinity;
  let nearestHalfWidth = 0;
  let insideRoad = false;
  for (const road of roads) {
    const projection = closestPointOnRoad(position, road);
    if (!projection) continue;
    const halfWidth = roadHalfWidth(road);
    if (projection.distance <= halfWidth * halfWidth) insideRoad = true;
    if (projection.distance < nearestDistance) {
      nearest = projection;
      nearestDistance = projection.distance;
      nearestHalfWidth = halfWidth;
    }
  }
  if (insideRoad || !nearest || nearestDistance === 0) return { x: position.x, z: position.z };
  const distance = Math.sqrt(nearestDistance);
  const scale = nearestHalfWidth / distance;
  return {
    x: nearest.x + (position.x - nearest.x) * scale,
    z: nearest.z + (position.z - nearest.z) * scale,
  };
}

export function createPedestrianController(camera, domElement) {
  let active = false;
  let yaw = 0;
  let pitch = 0;
  let position = { x: 0, z: 0 };
  let groundElevation = 0;
  let roads = [];
  let walls = [];
  let buildings = [];
  let walkSpeed = WALK_SPEED;
  let looking = false;
  let lastPointer = { x: 0, y: 0 };
  const keys = new Set();

  function applyRotation() {
    camera.rotation.order = 'YXZ';
    camera.rotation.x = pitch;
    camera.rotation.y = yaw;
    camera.rotation.z = 0;
  }

  function requestPointerLock() {
    if (typeof domElement.requestPointerLock !== 'function') return;
    try {
      const result = domElement.requestPointerLock();
      if (result && typeof result.catch === 'function') result.catch(() => false);
    } catch {
      return;
    }
  }

  function onKeyDown(event) {
    if (!active || isEditableTarget(event.target)) return;
    if (MOVEMENT_KEYS.has(event.code)) {
      keys.add(event.code);
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    keys.delete(event.code);
  }

  function onBlur() {
    keys.clear();
    looking = false;
  }

  function onPointerMove(event) {
    if (!active) return;
    const locked = typeof document !== 'undefined' && document.pointerLockElement === domElement;
    if (!locked && !looking) return;
    let dx = 0;
    let dy = 0;
    if (locked) {
      dx = event.movementX || 0;
      dy = event.movementY || 0;
    } else {
      dx = event.clientX - lastPointer.x;
      dy = event.clientY - lastPointer.y;
      lastPointer = { x: event.clientX, y: event.clientY };
    }
    const angles = lookAngles(yaw, pitch, dx, dy);
    yaw = angles.yaw;
    pitch = angles.pitch;
    applyRotation();
  }

  function onPointerDown(event) {
    if (!active) return;
    if (typeof document !== 'undefined' && document.pointerLockElement === domElement) return;
    looking = true;
    lastPointer = { x: event.clientX, y: event.clientY };
    requestPointerLock();
  }

  function onPointerUp() {
    looking = false;
  }

  function onWheel(event) {
    if (!active) return;
    event.preventDefault();
    camera.fov = fovAfterWheel(camera.fov, event.deltaY);
    camera.updateProjectionMatrix();
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  window.addEventListener('blur', onBlur);
  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('pointerup', onPointerUp);
  domElement.addEventListener('wheel', onWheel, { passive: false });

  function exit() {
    active = false;
    keys.clear();
    looking = false;
    if (typeof document !== 'undefined' && document.pointerLockElement === domElement && typeof document.exitPointerLock === 'function') {
      document.exitPointerLock();
    }
  }

  return {
    enter({ position: start = { x: 0, z: 0 }, direction = { x: 0, y: 0, z: -1 }, roads: roadData = [], buildings: buildingData = [], elevation: initialElevation = null } = {}) {
      roads = roadData;
      walls = retainingWallSegments(roads, 0.3, 0.05);
      buildings = buildingData;
      position = findFreePosition(start, buildings);
      yaw = Math.hypot(direction.x, direction.z) > 0.001 ? Math.atan2(-direction.x, -direction.z) : 0;
      pitch = 0;
      active = true;
      keys.clear();
      looking = false;
      groundElevation = roadElevationAt(position, roads, initialElevation);
      camera.position.set(position.x, groundElevation + EYE_HEIGHT, position.z);
      camera.fov = PEDESTRIAN_FOV;
      camera.updateProjectionMatrix();
      applyRotation();
      requestPointerLock();
    },
    exit,
    update(deltaSeconds) {
      if (!active) return;
      const delta = Number.isFinite(deltaSeconds) ? Math.max(0, deltaSeconds) : 0;
      const forward = (keys.has('KeyW') || keys.has('KeyZ') || keys.has('ArrowUp') ? 1 : 0) - (keys.has('KeyS') || keys.has('ArrowDown') ? 1 : 0);
      const strafe = (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0) - (keys.has('KeyA') || keys.has('KeyQ') || keys.has('ArrowLeft') ? 1 : 0);
      if (forward !== 0 || strafe !== 0) {
        const distance = walkSpeed * delta;
        const steps = Math.max(1, Math.ceil(distance / 0.25));
        const movement = movementDelta(yaw, forward, strafe, distance / steps);
        for (let index = 0; index < steps; index++) {
          const proposed = resolveBuildingCollisions(position, { x: position.x + movement.x, z: position.z + movement.z }, buildings);
          const currentSurface = roadSurfaceAt(position, roads, groundElevation);
          const proposedSurface = roadSurfaceAt(proposed, roads, groundElevation);
          position = resolveTunnelCollisions(position, proposed, walls, groundElevation, {
            currentOnRoad: Boolean(currentSurface),
            proposedOnRoad: Boolean(proposedSurface),
            proposedElevation: proposedSurface?.elevation ?? 0,
          });
          groundElevation = roadElevationAt(position, roads, groundElevation);
        }
      }
      groundElevation = roadElevationAt(position, roads, groundElevation);
      camera.position.set(position.x, groundElevation + EYE_HEIGHT, position.z);
      applyRotation();
    },
    setSpeed(value) {
      walkSpeed = clampWalkSpeed(value);
    },
    setRoads(value) {
      roads = value;
      walls = retainingWallSegments(roads, 0.3, 0.05);
    },
    setBuildings(value) {
      buildings = value;
    },
    isActive() {
      return active;
    },
    dispose() {
      exit();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      domElement.removeEventListener('pointermove', onPointerMove);
      domElement.removeEventListener('pointerdown', onPointerDown);
      domElement.removeEventListener('pointerup', onPointerUp);
      domElement.removeEventListener('wheel', onWheel);
    },
  };
}
