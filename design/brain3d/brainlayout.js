// Places graph nodes inside the brain shape: each branch owns a lobe, the core sits at the thalamus,
// the AI station in the cerebellum. With toCortex, leaves are pushed out to the surface (for fibre views).

import { THREE, seeded, insideBrain } from "./common3d.js";

export const LOBES = {
  research: { pos: new THREE.Vector3(-28, 26, 50), name: "thùy trán trái" },
  learn: { pos: new THREE.Vector3(28, 26, 50), name: "thùy trán phải" },
  job: { pos: new THREE.Vector3(-30, 42, -18), name: "thùy đỉnh trái" },
  notice: { pos: new THREE.Vector3(30, 42, -18), name: "thùy đỉnh phải" },
  personal: { pos: new THREE.Vector3(-52, -12, 14), name: "thùy thái dương trái" },
  news: { pos: new THREE.Vector3(52, -12, 14), name: "thùy thái dương phải" },
  comp: { pos: new THREE.Vector3(0, 16, -70), name: "thùy chẩm" },
  ai: { pos: new THREE.Vector3(0, -40, -58), name: "tiểu não" },
  core: { pos: new THREE.Vector3(0, 0, 0), name: "đồi thị" },
};

function randDir(r) {
  const u = r() * 2 - 1, th = r() * Math.PI * 2, s = Math.sqrt(1 - u * u);
  return new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
}

/** Pull a point back toward an inside anchor until it is inside the brain. */
function clampInside(p, anchor) {
  const q = p.clone();
  for (let k = 0; k < 30 && !insideBrain(q); k++) q.lerp(anchor, 0.12);
  return q;
}

/** Push a point outward from the centre until it reaches the cortex, then step back a little. */
function toSurface(p) {
  const dir = p.clone().normalize();
  const q = p.clone();
  for (let k = 0; k < 120 && insideBrain(q); k++) q.addScaledVector(dir, 1.5);
  return q.addScaledVector(dir, -4);
}

export function brainLayout(graph, { toCortex = false } = {}) {
  const byId = new Map(graph.nodes.map((n) => [n.id, n]));
  const parent = new Map();
  for (const [a, b, cross] of graph.edges) if (!cross && a.level < b.level) parent.set(b.id, a);
  for (const n of graph.nodes) {
    const r = seeded("bl" + n.id);
    if (n.level === 0) n.p = LOBES.core.pos.clone();
    else if (n.level === 1) n.p = (LOBES[n.cluster] || LOBES.core).pos.clone();
  }
  for (const n of graph.nodes.filter((x) => x.level === 2)) {
    const r = seeded("g" + n.id);
    const hub = parent.get(n.id).p;
    const out = hub.clone().normalize();
    const d = randDir(r).addScaledVector(out, 0.6).normalize();
    n.p = clampInside(hub.clone().addScaledVector(d, 18 + r() * 10), hub);
  }
  for (const n of graph.nodes.filter((x) => x.level === 3)) {
    const r = seeded("l" + n.id);
    const g = parent.get(n.id).p;
    const p = g.clone().addScaledVector(randDir(r), 8 + r() * 12);
    n.p = toCortex ? toSurface(p.clone().addScaledVector(p.clone().normalize(), 6)) : clampInside(p, g);
  }
  void byId;
  return parent;
}

/** A curved path between two nodes that bows toward the centre, like a white-matter tract. */
export function tract(a, b, bow = 0.35) {
  const mid = a.clone().lerp(b, 0.5);
  mid.multiplyScalar(1 - bow);
  return new THREE.QuadraticBezierCurve3(a.clone(), mid, b.clone());
}
