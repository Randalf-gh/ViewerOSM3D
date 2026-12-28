export function parseOSM(text) {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.getElementsByTagName('parsererror').length > 0) {
    throw new Error('XML invalide : le fichier .osm ne peut pas être analysé.');
  }
  const readTags = (el) => {
    const tags = {};
    for (const t of el.getElementsByTagName('tag')) tags[t.getAttribute('k')] = t.getAttribute('v');
    return tags;
  };
  const nodes = new Map();
  for (const n of doc.getElementsByTagName('node')) {
    nodes.set(n.getAttribute('id'), {
      lat: parseFloat(n.getAttribute('lat')),
      lon: parseFloat(n.getAttribute('lon')),
      tags: readTags(n),
    });
  }
  const ways = new Map();
  for (const w of doc.getElementsByTagName('way')) {
    const refs = [];
    for (const nd of w.getElementsByTagName('nd')) refs.push(nd.getAttribute('ref'));
    ways.set(w.getAttribute('id'), { refs, tags: readTags(w) });
  }
  const relations = [];
  for (const r of doc.getElementsByTagName('relation')) {
    const members = [];
    for (const m of r.getElementsByTagName('member')) {
      members.push({ type: m.getAttribute('type'), ref: m.getAttribute('ref'), role: m.getAttribute('role') });
    }
    relations.push({ members, tags: readTags(r) });
  }
  return { nodes, ways, relations };
}

export function isClosedWay(refs) {
  return refs.length >= 4 && refs[0] === refs[refs.length - 1];
}
