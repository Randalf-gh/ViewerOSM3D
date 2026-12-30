import { parseColor } from './buildings.js';

const MATERIAL_COLORS = {
  wood: 0x8d6e63,
  metal: 0x78909c,
  concrete: 0xb0bec5,
  reinforced_concrete: 0xb0bec5,
};

const FENCE_TYPE_COLORS = {
  chain_link: 0x90a4ae,
  wire: 0x90a4ae,
  panel: 0x8d6e63,
  slatted: 0x8d6e63,
  concrete: 0xb0bec5,
};

function positiveTag(tags, key, fallback, maximum = 1000) {
  const value = Number.parseFloat(tags[key]);
  return Number.isFinite(value) && value > 0 ? Math.min(value, maximum) : fallback;
}

export function fenceSpec(tags) {
  const type = String(tags.fence_type || 'default').trim().toLowerCase() || 'default';
  const material = String(tags.material || '').trim().toLowerCase();
  const fallback = MATERIAL_COLORS[material] ?? FENCE_TYPE_COLORS[type] ?? 0x795548;
  return {
    type,
    material,
    color: parseColor(tags.colour || tags.color, fallback),
    height: positiveTag(tags, 'height', 1.2),
  };
}

export function hedgeSpec(tags) {
  return {
    color: parseColor(tags.colour || tags.color, 0x2e7d32),
    height: positiveTag(tags, 'height', 1.5),
    width: positiveTag(tags, 'width', 0.8, 100),
  };
}
