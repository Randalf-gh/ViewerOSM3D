import * as THREE from 'three';

const HOVER_RADIUS = 18;
const POPUP_OFFSET = 14;
const POPUP_MARGIN = 8;
const CLICK_TOLERANCE = 5;

export function findClosestPoi(pois, camera, rect, x, y, radius = HOVER_RADIUS) {
  const projected = new THREE.Vector3();
  let closest = null;
  let closestDistance = radius;
  camera.updateMatrixWorld();
  for (const poi of pois) {
    const elevation = Number.isFinite(poi.elevation) ? poi.elevation : 0;
    projected.set(poi.x, 15 + elevation, poi.z).project(camera);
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
  let modelObjects = [];
  let enabled = true;
  let pointerDown = null;
  let dragged = false;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function hide() {
    element.hidden = true;
  }

  function show(poi, event) {
    if (!enabled) return;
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

  function findModelPoi(event) {
    if (modelObjects.length === 0) return null;
    const rect = domElement.getBoundingClientRect();
    pointer.set(
      ((event.clientX - rect.left) / rect.width) * 2 - 1,
      -((event.clientY - rect.top) / rect.height) * 2 + 1,
    );
    camera.updateMatrixWorld();
    for (const object of modelObjects) object.updateMatrixWorld(true);
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(modelObjects, true);
    for (const hit of hits) {
      let object = hit.object;
      while (object) {
        if (object.userData.poi) return object.userData.poi;
        object = object.parent;
      }
    }
    return null;
  }

  function pick(event) {
    const modelPoi = findModelPoi(event);
    if (modelPoi) return modelPoi;
    const rect = domElement.getBoundingClientRect();
    return findClosestPoi(pois, camera, rect, event.clientX - rect.left, event.clientY - rect.top);
  }

  function onPointerMove(event) {
    if (!enabled) {
      hide();
      return;
    }
    if (pointerDown && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) > CLICK_TOLERANCE) dragged = true;
    if (event.buttons !== 0) {
      hide();
      return;
    }
    const closest = pick(event);
    if (closest) show(closest, event);
    else hide();
  }

  function onPointerDown(event) {
    if (!enabled) return;
    pointerDown = { x: event.clientX, y: event.clientY };
    dragged = false;
  }

  function onClick(event) {
    if (!enabled) {
      hide();
      return;
    }
    const isClick = pointerDown && !dragged && Math.hypot(event.clientX - pointerDown.x, event.clientY - pointerDown.y) <= CLICK_TOLERANCE;
    pointerDown = null;
    if (!isClick) {
      hide();
      return;
    }
    const closest = pick(event);
    if (closest) show(closest, event);
    else hide();
  }

  domElement.addEventListener('pointermove', onPointerMove);
  domElement.addEventListener('pointerdown', onPointerDown);
  domElement.addEventListener('click', onClick);
  domElement.addEventListener('pointerleave', hide);
  domElement.addEventListener('wheel', hide);

  return {
    setEnabled(value) {
      enabled = value;
      if (!enabled) hide();
    },
    setPois(value, models = []) {
      pois = value;
      modelObjects = models;
      pointerDown = null;
      dragged = false;
      hide();
    },
    hide,
  };
}
