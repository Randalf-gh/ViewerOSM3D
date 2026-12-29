import * as THREE from 'three';

const HOVER_RADIUS = 14;
const POPUP_OFFSET = 14;
const POPUP_MARGIN = 8;

export function findClosestPoi(pois, camera, rect, x, y, radius = HOVER_RADIUS) {
  const projected = new THREE.Vector3();
  let closest = null;
  let closestDistance = radius;
  camera.updateMatrixWorld();
  for (const poi of pois) {
    projected.set(poi.x, 15, poi.z).project(camera);
    if (projected.z < -1 || projected.z > 1) continue;
    const screenX = (projected.x * 0.5 + 0.5) * rect.width;
    const screenY = (-projected.y * 0.5 + 0.5) * rect.height;
    const distance = Math.hypot(screenX - x, screenY - y);
    if (distance <= closestDistance) {
      closest = poi;
      closestDistance = distance;
    }
  }
  return closest;
}

export function createPoiPopup(element, camera, domElement) {
  let pois = [];

  function hide() {
    element.hidden = true;
  }

  function show(poi, event) {
    element.replaceChildren();
    const title = document.createElement('strong');
    title.textContent = poi.name || poi.value || 'Point d’intérêt';
    element.append(title);
    const list = document.createElement('dl');
    for (const [key, value] of Object.entries(poi.tags || {})) {
      const term = document.createElement('dt');
      term.textContent = key;
      const description = document.createElement('dd');
      description.textContent = value;
      list.append(term, description);
    }
    element.append(list);
    element.hidden = false;
    const rect = element.getBoundingClientRect();
    let left = event.clientX + POPUP_OFFSET;
    let top = event.clientY + POPUP_OFFSET;
    if (left + rect.width > window.innerWidth - POPUP_MARGIN) left = event.clientX - rect.width - POPUP_OFFSET;
    if (top + rect.height > window.innerHeight - POPUP_MARGIN) top = event.clientY - rect.height - POPUP_OFFSET;
    element.style.left = `${Math.max(POPUP_MARGIN, left)}px`;
    element.style.top = `${Math.max(POPUP_MARGIN, top)}px`;
  }

  function onPointerMove(event) {
    if (event.buttons !== 0) {
      hide();
      return;
    }
    const rect = domElement.getBoundingClientRect();
    const closest = findClosestPoi(pois, camera, rect, event.clientX - rect.left, event.clientY - rect.top);
    if (closest) show(closest, event);
    else hide();
  }

  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerleave', hide);
  domElement.addEventListener('pointerdown', hide);
  domElement.addEventListener('wheel', hide);

  return {
    setPois(value) {
      pois = value;
      hide();
    },
    hide,
  };
}
