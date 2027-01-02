import { parseColor } from './buildings.js';

const ROAD_STYLES = {
  motorway: { color: 0xd84315, width: 14 },
  trunk: { color: 0xe64a19, width: 12 },
  primary: { color: 0xf57c00, width: 11 },
  secondary: { color: 0xf9a825, width: 9 },
  tertiary: { color: 0xfdd835, width: 7 },
  residential: { color: 0xb0bec5, width: 6 },
  unclassified: { color: 0xb0bec5, width: 6 },
  pedestrian: { color: 0xb0bec5, width: 4 },
  service: { color: 0x90a4ae, width: 4 },
  track: { color: 0x90a4ae, width: 3 },
  footway: { color: 0x81c784, width: 2 },
  path: { color: 0x81c784, width: 2 },
  steps: { color: 0x81c784, width: 2 },
  cycleway: { color: 0x4db6ac, width: 2 },
  default: { color: 0x90a4ae, width: 5 },
};

export const RAIL_STYLE = { color: 0x546e7a, width: 3 };

const NON_ROAD_HIGHWAY = new Set(['no', 'planned', 'construction', 'proposed']);

function styleWithTags(fallback, tags = {}) {
  const width = Number.parseFloat(tags.width);
  const colour = poiColour(tags);
  return {
    ...fallback,
    color: colour ?? fallback.color,
    width: Number.isFinite(width) && width > 0 ? width : fallback.width,
  };
}

export function roadStyle(highwayOrTags) {
  const tags = typeof highwayOrTags === 'string' ? { highway: highwayOrTags } : highwayOrTags || {};
  return styleWithTags(ROAD_STYLES[tags.highway] || ROAD_STYLES.default, tags);
}

export function railStyle(tags = {}) {
  return styleWithTags(RAIL_STYLE, tags);
}

export function wayCategory(tags) {
  if (tags.barrier === 'fence') return 'fence';
  if (tags.barrier === 'hedge') return 'hedge';
  if (tags.building && tags.building !== 'no') return 'building';
  if (tags.natural === 'water' || tags.waterway === 'riverbank' || tags.landuse === 'reservoir' || tags.leisure === 'swimming_pool') return 'water';
  const greenLanduse = ['grass', 'forest', 'meadow', 'recreation_ground', 'village_green', 'cemetery', 'orchard', 'vineyard', 'allotments'];
  const greenNatural = ['wood', 'scrub', 'heath', 'grassland'];
  if (['park', 'garden', 'nature_reserve'].includes(tags.leisure) || greenLanduse.includes(tags.landuse) || greenNatural.includes(tags.natural)) return 'green';
  if (tags.highway && !NON_ROAD_HIGHWAY.has(tags.highway)) return 'road';
  if (tags.railway && !['no', 'planned', 'construction'].includes(tags.railway)) return 'rail';
  if (tags.amenity === 'parking' || tags.landuse === 'parking') return 'parking';
  if (tags.landuse || tags.natural || tags.leisure || tags.amenity || tags.boundary || tags.place || tags.military || tags.man_made) return 'area';
  return null;
}

const POI_MODEL_DEFINITIONS = [
  { model: 'tree', key: 'natural', value: 'tree', color: 0x2e7d32 },
  { model: 'bench', key: 'amenity', value: 'bench', color: 0x8d6e63 },
  { model: 'informationBoard', key: 'information', value: 'board', color: 0x1565c0 },
  { model: 'postBox', key: 'amenity', value: 'post_box', color: 0x1565c0 },
  { model: 'fireHydrant', key: 'emergency', value: 'fire_hydrant', color: 0xd32f2f },
  { model: 'wasteBasket', key: 'amenity', value: 'waste_basket', color: 0x546e7a },
  { model: 'streetLamp', key: 'highway', value: 'street_lamp', color: 0xffd54f },
  { model: 'bollard', key: 'barrier', value: 'bollard', color: 0xd32f2f },
  { model: 'bollard', key: 'highway', value: 'bollard', color: 0x90a4ae },
];

export function poiModel(tags) {
  return POI_MODEL_DEFINITIONS.find((definition) => tags[definition.key] === definition.value) || null;
}

export function poiColour(tags = {}) {
  for (const key of ['colour', 'color']) {
    const colour = parseColor(tags[key], null);
    if (colour !== null) return colour;
  }
  return null;
}

const POI_GROUPS = [
  ['amenity', 0xff9800],
  ['shop', 0xe91e63],
  ['tourism', 0xf44336],
  ['leisure', 0x66bb6a],
  ['historic', 0xab47bc],
  ['man_made', 0x8d6e63],
  ['office', 0x42a5f5],
  ['emergency', 0xff7043],
  ['craft', 0x78909c],
];

export function poiInfo(tags) {
  const model = poiModel(tags);
  for (const [key, color] of POI_GROUPS) {
    if (tags[key] && tags[key] !== 'no') {
      return { color, type: key, value: tags[key], name: tags.name || '', model: model ? model.model : null };
    }
  }
  if (model) {
    return { color: model.color, type: model.key, value: model.value, name: tags.name || '', model: model.model };
  }
  return null;
}
