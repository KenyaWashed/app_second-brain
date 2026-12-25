// Option G: Tractography. Like a diffusion MRI fibre render: every item sits on the cortex of its lobe,
// and bundles of fibres run from it through its group and branch into the Kenyawashed core.
// The brain itself is only a faint ghost; the fibres carry the shape.

import { THREE, setupPersp, boxLabel, glyph, halo, graphBackground, buildGraph, brainSurface, PALETTE, caption, seeded, isDense } from "../common3d.js";
import { brainLayout } from "../brainlayout.js";

const { scene, run, fades } = setupPersp({ fov: 30, pos: [-380, 110, 110], target: [0, 0, -4], autoRotate: 0.4 });
graphBackground();
caption("Option G", "Tractography", "bó sợi thần kinh · mỗi nút trên vỏ não · mọi sợi đổ về lõi");
document.getElementById("legend").innerHTML = "màu sợi = nhánh &nbsp; ● việc trên vỏ não &nbsp; ◆ nhóm / nhánh &nbsp; chấm chạy = dòng tín hiệu";

const graph = buildGraph();
const parent = brainLayout(graph, { toCortex: true });

// Ghost brain.
{
  const pts = brainSurface(9000, "ghost");
  const pos = pts.flatMap(({ p }) => [p.x, p.y, p.z]);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  scene.add(new THREE.Points(g, new THREE.PointsMaterial({ color: 0x8a86b0, size: 1.3, sizeAttenuation: false, transparent: true, opacity: 0.32, blending: THREE.AdditiveBlending, depthWrite: false })));
}

// Fibre bundles: leaf -> group -> branch -> core, several jittered copies each.
const fibres = [];
{
  const pos = [], col = [];
  const white = new THREE.Color("#ffffff");
  const chain = (n) => { const out = [n.p]; let p = parent.get(n.id); while (p) { out.push(p.p); p = parent.get(p.id); } return out; };
  const ends = graph.nodes.filter((n) => n.level === 3 || (n.level === 2 && !graph.nodes.some((m) => parent.get(m.id) === n)) || n.cluster === "ai");
  for (const n of ends) {
    const path = chain(n);
    if (path.length < 2) continue;
    const r = seeded("fib" + n.id);
    const copies = isDense ? 4 : 16;
    const base = new THREE.Color(PALETTE[n.cluster] || "#ffffff");
    for (let k = 0; k < copies; k++) {
      const j = (s2) => new THREE.Vector3((r() - 0.5) * s2, (r() - 0.5) * s2, (r() - 0.5) * s2);
      const start = path[0].clone().add(j(6));
      const end = path[path.length - 1].clone();
      const mid1 = (path[1] || end).clone().multiplyScalar(0.9).add(j(10));
      const mid2 = (path[2] || path[1] || end).clone().multiplyScalar(0.45).add(j(8));
      const curve = new THREE.CubicBezierCurve3(start, mid1, mid2, end);
      const N = 36;
      const sp = curve.getPoints(N);
      for (let i = 0; i < N; i++) {
        pos.push(sp[i].x, sp[i].y, sp[i].z, sp[i + 1].x, sp[i + 1].y, sp[i + 1].z);
        const c0 = base.clone().lerp(white, Math.pow(i / N, 2.2) * 0.8), c1 = base.clone().lerp(white, Math.pow((i + 1) / N, 2.2) * 0.8);
        col.push(c0.r, c0.g, c0.b, c1.r, c1.g, c1.b);
      }
      if (k === 0) fibres.push({ curve, color: PALETTE[n.cluster] || "#fff" });
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  scene.add(new THREE.LineSegments(g, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: isDense ? 0.28 : 0.3, blending: THREE.AdditiveBlending, depthWrite: false })));
}

// Nodes.
for (const n of graph.nodes) {
  const c = n.level === 0 ? PALETTE.core : PALETTE[n.cluster];
  let g;
  if (n.level === 0) g = glyph("diamond", c, 13);
  else if (n.level === 1) g = glyph("diamond", c, 9);
  else if (n.level === 2) g = glyph("diamond", c, 6, 0.85);
  else if (n.type === "Ý tưởng") g = glyph("hollow", c, 5, 0.9);
  else g = glyph("dot", c, n.status === 1 ? 5 : 3.8, n.status === 2 ? 0.45 : 1);
  g.position.copy(n.p);
  scene.add(g);
  fades.push({ obj: g, base: g.material.opacity, range: 160 });
}
const coreHalo = halo(150, "#ffffff", 0.5);
scene.add(coreHalo);

// Labels: branches and core only, placed just outside the brain so they never sit on the fibres.
for (const n of graph.nodes) {
  if (n.level > 1) continue;
  const c = n.level === 0 ? "#ffffff" : PALETTE[n.cluster];
  const l = boxLabel(n.label, c, { px: n.level === 0 ? 13.5 : 12.5 });
  const out = n.level === 0 ? new THREE.Vector3(0, 0, 0) : n.p.clone().normalize().multiplyScalar(38);
  l.position.copy(n.p).add(out);
  l.center.set(0.5, n.level === 0 ? -1.2 : 0.5);
  scene.add(l);
  fades.push({ obj: l, base: 1, range: 160 });
}

// Signal flow: sparks travel from the cortex into the core.
const sparks = fibres.filter((_, i) => i % (isDense ? 4 : 1) === 0).map((f, i) => {
  const s = glyph("dot", f.color, 3.6);
  scene.add(s);
  return { s, c: f.curve, t: (i * 0.173) % 1, v: 0.18 + (i % 4) * 0.05 };
});

run((t) => {
  coreHalo.material.opacity = 0.4 + 0.15 * Math.sin(t * 1.4);
  for (const sp of sparks) {
    sp.t = (sp.t + sp.v * 0.016) % 1;
    sp.s.position.copy(sp.c.getPoint(sp.t));
    sp.s.material.opacity = Math.sin(sp.t * Math.PI);
  }
});
