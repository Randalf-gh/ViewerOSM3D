const PAN_SPAN_DIVISOR = 1000;
const ZOOM_SPAN_DIVISOR = 50;
const KEY_PAN_PIXELS = 7;

export function panSpeedForDistance(distance, viewportHeight, fovDegrees, worldPerPixel) {
  const safeDistance = Math.max(distance, 0.001);
  const safeHeight = Math.max(viewportHeight, 1);
  const targetDistance = safeDistance * Math.tan((fovDegrees / 2) * Math.PI / 180);
  return (worldPerPixel * safeHeight) / (2 * targetDistance);
}

export function zoomSpeedForDistance(distance, deltaY, zoomStep, pixelRatio = 1, minDistance = 0.5, maxDistance = Infinity) {
  const normalizedDelta = Math.abs(deltaY) / (100 * pixelRatio);
  if (!normalizedDelta || !isFinite(normalizedDelta) || zoomStep <= 0) return 0;
  const safeDistance = Math.max(distance, minDistance);
  const direction = deltaY < 0 ? -1 : 1;
  const requestedDistance = safeDistance + direction * zoomStep * normalizedDelta;
  const targetDistance = Math.min(maxDistance, Math.max(minDistance, requestedDistance));
  const ratio = targetDistance / safeDistance;
  const scale = ratio < 1 ? ratio : 1 / ratio;
  if (scale <= 0 || !isFinite(scale)) return 0;
  return Math.log(scale) / (Math.log(0.95) * normalizedDelta);
}

export function createConstantSpeedNavigation(controls, camera, domElement, initialSpan = 100) {
  let span = Math.max(initialSpan, 0.001);
  let enabled = true;
  controls.enableDamping = false;
  controls.minDistance = 0.5;

  function updatePanSpeed() {
    const speed = panSpeedForDistance(
      camera.position.distanceTo(controls.target),
      domElement.clientHeight,
      camera.fov,
      span / PAN_SPAN_DIVISOR,
    );
    controls.panSpeed = speed;
    controls.keyPanSpeed = KEY_PAN_PIXELS * speed;
  }

  function onWheel(event) {
    if (!enabled || !controls.enableZoom || event.deltaY === 0) return;
    controls.zoomSpeed = zoomSpeedForDistance(
      camera.position.distanceTo(controls.target),
      event.deltaY,
      span / ZOOM_SPAN_DIVISOR,
      window.devicePixelRatio | 0,
      controls.minDistance,
      controls.maxDistance,
    );
  }

  function onPointerActivity() {
    if (enabled) updatePanSpeed();
  }

  domElement.addEventListener('wheel', onWheel, { capture: true, passive: true });
  domElement.addEventListener('pointermove', onPointerActivity, true);
  domElement.addEventListener('pointerdown', onPointerActivity, true);
  updatePanSpeed();

  return {
    setSpan(value) {
      span = Math.max(value, 0.001);
      updatePanSpeed();
    },
    setEnabled(value) {
      enabled = value;
      if (enabled) updatePanSpeed();
    },
    update() {
      if (enabled) updatePanSpeed();
    },
    dispose() {
      domElement.removeEventListener('wheel', onWheel, true);
      domElement.removeEventListener('pointermove', onPointerActivity, true);
      domElement.removeEventListener('pointerdown', onPointerActivity, true);
    },
  };
}
