export const DEFAULT_BUILDING_COLOR = 0xc9c2b6;

const NAMED_COLORS = {
  black: 0x000000,
  silver: 0xc0c0c0,
  gray: 0x808080,
  grey: 0x808080,
  white: 0xffffff,
  maroon: 0x800000,
  red: 0xff0000,
  purple: 0x800080,
  fuchsia: 0xff00ff,
  magenta: 0xff00ff,
  green: 0x008000,
  lime: 0x00ff00,
  olive: 0x808000,
  yellow: 0xffff00,
  navy: 0x000080,
  blue: 0x0000ff,
  teal: 0x008080,
  aqua: 0x00ffff,
  cyan: 0x00ffff,
  orange: 0xffa500,
  pink: 0xffc0cb,
  brown: 0xa52a2a,
  beige: 0xf5f5dc,
  gold: 0xffd700,
  khaki: 0xf0e68c,
  coral: 0xff7f50,
  salmon: 0xfa8072,
  tan: 0xd2b48c,
  violet: 0xee82ee,
  indigo: 0x4b0082,
  turquoise: 0x40e0d0,
  ivory: 0xfffff0,
};

export function parseHeight(tags) {
  if (tags.height) {
    const h = parseFloat(tags.height);
    if (isFinite(h) && h > 0) return Math.min(h, 1000);
  }
  if (tags['building:levels']) {
    const l = parseFloat(tags['building:levels']);
    if (isFinite(l) && l > 0) return Math.min(l * 3, 1000);
  }
  return 8;
}

export function parseColor(value, fallback) {
  if (!value) return fallback;
  const v = String(value).trim().toLowerCase();
  if (Object.prototype.hasOwnProperty.call(NAMED_COLORS, v)) return NAMED_COLORS[v];
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) {
    const h = m[1];
    return parseInt(h[0] + h[0] + h[1] + h[1] + h[2] + h[2], 16);
  }
  m = /^#([0-9a-f]{6})(?:[0-9a-f]{2})?$/.exec(v);
  if (m) return parseInt(m[1], 16);
  m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*[,)]/.exec(v);
  if (m) {
    const c = [m[1], m[2], m[3]].map((n) => Math.min(255, parseInt(n, 10)));
    return (c[0] << 16) | (c[1] << 8) | c[2];
  }
  return fallback;
}

export function buildingColor(tags) {
  return parseColor(tags['building:color'] || tags['building:colour'], DEFAULT_BUILDING_COLOR);
}

export function roofColor(tags) {
  return parseColor(tags['roof:color'] || tags['roof:colour'], buildingColor(tags));
}

export function roofShape(tags) {
  const raw = (tags['roof:shape'] || 'flat').trim().toLowerCase();
  if (raw === 'flat') return 'flat';
  if (raw === 'gable' || raw === 'mansard' || raw === 'gambrel' || raw === 'prism') return 'gable';
  if (raw === 'pyramidal' || raw === 'pyramid') return 'pyramidal';
  return 'hipped';
}

export function roofHeight(tags, minDim) {
  if (tags['roof:height']) {
    const h = parseFloat(tags['roof:height']);
    if (isFinite(h) && h > 0) return Math.min(h, 500);
  }
  if (tags['roof:levels']) {
    const l = parseFloat(tags['roof:levels']);
    if (isFinite(l) && l > 0) return Math.min(l * 3, 500);
  }
  return Math.max(2, Math.min(6, minDim / 3));
}

function minDimension(points) {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const d = Math.min(maxX - minX, maxZ - minZ);
  return d > 0 ? d : 3;
}

export function buildingSpec(tags, points) {
  const totalHeight = parseHeight(tags);
  const color = buildingColor(tags);
  const roofC = roofColor(tags);
  const shape = roofShape(tags);
  if (shape === 'flat') return { color, roofColor: roofC, shape, wallHeight: totalHeight, roofHeight: 0 };
  const roofH = roofHeight(tags, minDimension(points));
  return { color, roofColor: roofC, shape, wallHeight: Math.max(totalHeight - roofH, 1), roofHeight: roofH };
}
