export const DEFAULT_TREE_HEIGHT = 6.5;

export function isEvergreenTree(tags = {}) {
  return String(tags.leaf_cycle || '').trim().toLowerCase() === 'evergreen';
}

export function treeHeight(tags = {}) {
  for (const key of ['height', 'est_height']) {
    const value = Number.parseFloat(tags[key]);
    if (Number.isFinite(value) && value > 0) return value;
  }
  return DEFAULT_TREE_HEIGHT;
}
