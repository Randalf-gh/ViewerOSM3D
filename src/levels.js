export const LAYER_HEIGHT = 4;

export function parseLayer(value) {
  const layer = typeof value === 'number' ? value : Number.parseFloat(value);
  return Number.isFinite(layer) ? layer : 0;
}

function structureTag(value) {
  return value !== undefined && value !== null && String(value).trim().toLowerCase() !== 'no';
}

export function elevationOf(way = {}) {
  return Number.isFinite(way.elevation) ? way.elevation : parseLayer(way.layer) * LAYER_HEIGHT;
}

export function pointElevation(point = {}, way = {}) {
  return Number.isFinite(point.elevation) ? point.elevation : elevationOf(way);
}

export function wayLevel(tags = {}) {
  const layer = parseLayer(tags.layer);
  const tunnel = structureTag(tags.tunnel);
  const bridge = structureTag(tags.bridge);
  return {
    layer,
    elevation: layer * LAYER_HEIGHT,
    tunnel,
    bridge,
    structure: tunnel ? 'tunnel' : bridge ? 'bridge' : null,
  };
}
