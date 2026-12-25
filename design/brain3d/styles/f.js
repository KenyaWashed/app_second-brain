// Option F: Neural Brain. A point-cloud human brain; each branch lives in a lobe, Kenyawashed is the
// thalamus at the centre, the AI station sits in the cerebellum. Edges are curved tracts with firing pulses.

import { THREE, setupPersp, boxLabel, glyph, halo, graphBackground, buildGraph, brainSurface, PALETTE, caption, isDense } from "../common3d.js";
import { brainLayout, tract, LOBES } from "../brainlayout.js";

const { scene, run, fades } = setupPersp({ fov: 30, pos: [-400, 70, 60], target: [0, -8, -4], autoRotate: 0.4 });
graphBackground();
caption("Option F", "Neural Brain", "não người bằng mây điểm · mỗi nhánh một thùy · xung thần kinh chạy dọc cạnh");
document.getElementById("legend").innerHTML = "◆ nhánh / nhóm &nbsp; ● việc &nbsp; ◇ ý tưởng &nbsp; chấm chạy = xung";

const graph = buildGraph();
brainLayout(graph);

// Brain surface tinted by the nearest lobe colour.
{
  const pts = brainSurface(17000);
  const pos = [], col = [];
  const base = new THREE.Color("#5e5a80");
  const lobeKeys = Object.keys(LOBES).filter((k) => k !== "core");
  const tmp = new THREE.Color();
  for (const { p, kind } of pts) {
    pos.push(p.x, p.y, p.z);
    let best = null, bd = Infinity;
    for (const k of lobeKeys) { const d = p.distanceToSquared(LOBES[k].pos); if (d < bd) { bd = d; best = k; } }
    const w = THREE.MathUtils.clamp(1.15 - Math.sqrt(bd) / 80, 0, 1) * (kind === "cortex" ? 0.9 : 0.55);
    tmp.copy(base).lerp(new THREE.Color(PALETTE[best] || "#ffffff"), w);
    col.push(tmp.r, tmp.g, tmp.b);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ vertexColors: true, size: 1.8, sizeAttenuation: false, transparent: true, opacity: 0.62, blending: THREE.AdditiveBlending, depthWrite: false })));
}

// Tracts.
const curves = [];
{
  const pos = [], col = [];
  for (const [a, b, cross] of graph.edges) {
    const c = tract(a.p, b.p, a.level === 0 ? 0.0 : cross ? 0.5 : 0.25);
    curves.push({ c, a, b, cross });
    const N = a.level === 0 ? 28 : 12;
    const pts = c.getPoints(N);
    const ca = new THREE.Color(a.level === 0 ? PALETTE.core : PALETTE[a.cluster]), cb = new THREE.Color(PALETTE[b.cluster]);
    for (let i = 0; i < N; i++) {
      pos.push(pts[i].x, pts[i].y, pts[i].z, pts[i + 1].x, pts[i + 1].y, pts[i + 1].z);
      const c0 = ca.clone().lerp(cb, i / N), c1 = ca.clone().lerp(cb, (i + 1) / N);
      col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: isDense ? 0.32 : 0.55, blending: THREE.AdditiveBlending, depthWrite: false })));
}

// Nodes and lobe glows.
for (const n of graph.nodes) {
  const c = n.level === 0 ? PALETTE.core : PALETTE[n.cluster];
  let g;
  if (n.level === 0) g = glyph("diamond", c, 13);
  else if (n.level === 1) g = glyph("diamond", c, 10);
  else if (n.level === 2) g = glyph("diamond", c, 6.5, 0.9);
  else if (n.type === "Ý tưởng") g = glyph("hollow", c, 5, 0.85);
  else g = glyph("dot", c, n.status === 1 ? 5 : 3.6, n.status === 2 ? 0.45 : 0.95);
  g.position.copy(n.p);
  scene.add(g);
  fades.push({ obj: g, base: g.material.opacity, range: 160 });
  if (n.level <= 1) {
    const h = halo(n.level === 0 ? 120 : 75, c, n.level === 0 ? 0.55 : 0.28);
    h.position.copy(n.p);
    scene.add(h);
  }
}

// Labels.
for (const n of graph.nodes) {
  if (n.level > 1) continue;
  const c = n.level === 0 ? "#ffffff" : PALETTE[n.cluster];
  const l = n.level === 0 ? boxLabel(n.label, "#ffffff", { px: 13.5 })
    : n.level === 1 ? boxLabel(n.label, c, { px: 13 })
      : boxLabel(n.label, c + "99", { px: 10.5, weight: 600, textColor: c });
  l.position.copy(n.p);
  l.center.set(0.5, n.level === 2 ? -0.5 : -0.7);
  scene.add(l);
  fades.push({ obj: l, base: 1, range: 160 });
}

// Firing pulses along tracts.
const pulses = curves.filter((k, i) => k.a.level <= 1 || i % (isDense ? 6 : 2) === 0).map((k, i) => {
  const s = glyph("dot", PALETTE[k.b.cluster] || "#fff", k.a.level === 0 ? 5 : 3.5);
  scene.add(s);
  return { s, c: k.c, t: (i * 0.137) % 1, v: 0.25 + (i % 5) * 0.06 };
});

run(() => {
  for (const p of pulses) {
    p.t = (p.t + p.v * 0.016) % 1;
    p.s.position.copy(p.c.getPoint(p.t));
    p.s.material.opacity = Math.sin(p.t * Math.PI);
  }
});
