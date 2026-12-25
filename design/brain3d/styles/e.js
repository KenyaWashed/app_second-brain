// Option E: Constellation. A 3D force-directed graph in the reference's style:
// near-black field, clusters by branch colour, diamond hubs, dot leaves, boxed mono labels, depth fade.

import { THREE, setupPersp, boxLabel, glyph, halo, graphBackground, buildGraph, forceLayout, PALETTE, caption, seeded, isDense } from "../common3d.js";

const { scene, camera, run, fades } = setupPersp({ fov: 36, pos: [40, 70, isDense ? 980 : 860], autoRotate: 0.3 });
graphBackground();
caption("Option E", "Constellation", "đồ thị lực 3D · mỗi nhánh một cụm màu · nhãn đóng khung");
document.getElementById("legend").innerHTML = "◆ nhánh / nhóm &nbsp; ● việc &nbsp; ◇ ý tưởng &nbsp; sáng = đang làm &nbsp; mờ = xong";

const graph = buildGraph();
const colorOf = (n) => new THREE.Color(PALETTE[n.cluster] || "#ffffff");

// Cluster anchors spread mostly across the screen plane, a little in depth.
const anchors = { core: new THREE.Vector3(), ai: new THREE.Vector3(0, -150, 40) };
graph.clusters.forEach((cl, i) => {
  const a = (i / graph.clusters.length) * Math.PI * 2 + 0.4;
  const rr = seeded("anc" + i);
  anchors[cl.id] = new THREE.Vector3(Math.cos(a) * 215, Math.sin(a) * 160, (rr() - 0.5) * 200);
});
forceLayout(graph, anchors);

const root = new THREE.Group();
scene.add(root);

// Edges, coloured by cluster; spokes from the core fade from white to the branch colour.
{
  const pos = [], col = [], cpos = [], ccol = [];
  for (const [a, b, cross] of graph.edges) {
    const ca = a.level === 0 ? new THREE.Color(PALETTE.core) : colorOf(a);
    const cb = colorOf(b);
    (cross ? cpos : pos).push(a.p.x, a.p.y, a.p.z, b.p.x, b.p.y, b.p.z);
    (cross ? ccol : col).push(ca.r, ca.g, ca.b, cb.r, cb.g, cb.b);
  }
  const mk = (p, c, op) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(c, 3));
    return new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false }));
  };
  root.add(mk(pos, col, 0.42));
  if (cpos.length) root.add(mk(cpos, ccol, 0.14));
}

// Nodes.
const pulsing = [];
for (const n of graph.nodes) {
  const c = n.level === 0 ? PALETTE.core : PALETTE[n.cluster];
  let g;
  if (n.level === 0) g = glyph("diamond", c, 14);
  else if (n.level === 1) g = glyph("diamond", c, 11);
  else if (n.level === 2) g = glyph("diamond", c, 7.5, 0.9);
  else if (n.type === "Ý tưởng") g = glyph("hollow", c, 5.5, 0.85);
  else g = glyph("dot", c, n.status === 1 ? 5.5 : 4, n.status === 2 ? 0.4 : 0.9);
  g.position.copy(n.p);
  root.add(g);
  fades.push({ obj: g, base: g.material.opacity, range: 420 });
  if (n.level <= 1) {
    const h = halo(n.level === 0 ? 220 : 70, c, n.level === 0 ? 0.35 : 0.22);
    h.position.copy(n.p);
    root.add(h);
  }
  if (n.level === 3 && n.status === 1) {
    const h = halo(isDense ? 14 : 22, c, 0.55);
    h.position.copy(n.p);
    root.add(h);
    pulsing.push(h);
  }
}

// Labels: core, branches, groups. Leaves stay unlabelled (shown on hover in the app).
for (const n of graph.nodes) {
  if (n.level > 2) continue;
  const c = n.level === 0 ? PALETTE.core : PALETTE[n.cluster];
  const l = n.level === 0
    ? boxLabel(n.label, "#ffffff", { px: 14, textColor: "#ffffff" })
    : n.level === 1
      ? boxLabel(n.level === 1 && n.cluster !== "ai" ? n.label : n.label, c, { px: 13.5 })
      : boxLabel(n.label, c + "99", { px: 11, weight: 600, textColor: c });
  l.position.copy(n.p);
  l.center.set(0.5, n.level === 2 ? -0.55 : -0.75);
  root.add(l);
  fades.push({ obj: l, base: 1, range: 420 });
}

// Faint dashed orbits behind everything, like the dotted arcs in the reference.
for (let k = 0; k < 4; k++) {
  const r = 210 + k * 95;
  const pts = [];
  for (let i = 0; i <= 200; i++) { const a = (i / 200) * Math.PI * 2; pts.push(new THREE.Vector3(Math.cos(a) * r, Math.sin(a) * r * 0.78, 0)); }
  const line = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: 3, gapSize: 9, transparent: true, opacity: 0.07 }));
  line.computeLineDistances();
  line.rotation.set(0.25 * k, 0.4 * k, 0);
  scene.add(line);
}

// Dust: faint tiny points around the graph, background only.
{
  const r = seeded("dust"), p = [];
  for (let i = 0; i < 900; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2, rad = 120 + r() * 520, s2 = Math.sqrt(1 - u * u);
    p.push(Math.cos(th) * s2 * rad, u * rad * 0.8, Math.sin(th) * s2 * rad);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8f8aa8, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0.35, depthWrite: false })));
}

// Small travelling sparks on the core spokes.
const sparks = graph.edges.filter(([a]) => a.level === 0).map(([a, b], i) => {
  const s = glyph("dot", PALETTE[b.cluster] || "#fff", 4.5);
  root.add(s);
  return { s, a: a.p, b: b.p, t: i / 7, v: 0.18 + (i % 3) * 0.05 };
});

run((t) => {
  pulsing.forEach((h, k) => (h.material.opacity = 0.3 + 0.4 * (0.5 + 0.5 * Math.sin(t * 2.4 + k))));
  for (const sp of sparks) {
    sp.t = (sp.t + sp.v * 0.016) % 1;
    sp.s.position.lerpVectors(sp.a, sp.b, sp.t);
  }
});
