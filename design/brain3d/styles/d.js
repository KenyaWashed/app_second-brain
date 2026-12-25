// Option D: Monolith city.
// Each branch is a glass tower on a street grid. Every node is one floor (solid = done, glowing = doing,
// frame = to do, inset frame = idea). Groups are separated by thin overhanging plates.
// News is a low pavilion of paper sheets. Kenyawashed is the tall frosted spire in the centre.

import { THREE, setup, label, segs, glassBox, frost, halo, caption, seeded, faceMat } from "../common.js";
import { buildBrain, branchStats, BRANCH_COLORS, TOPICS } from "../data.js";

const brain = buildBrain();
const { scene, camera, run } = setup({ frustum: 860, dir: [1, 0.78, 0.82], target: [0, 120, 0] });
caption("Option D", "Monolith City", "mỗi nhánh một tháp · mỗi nút một tầng · lõi là tháp trung tâm");
document.getElementById("legend").innerHTML = "■ xong &nbsp; ▣ đang làm &nbsp; □ chưa làm &nbsp; ⬚ ý tưởng";
document.body.style.background = "radial-gradient(ellipse at 50% 35%, #131315 0%, #060607 78%)";

// Street grid and a faint surrounding city for context.
const E = 700;
const grid = [];
for (let v = -E; v <= E; v += 150) grid.push([v - 75, 0, -E], [v - 75, 0, E], [-E, 0, v - 75], [E, 0, v - 75]);
scene.add(segs(grid, 0.12));
const fine = [];
for (let v = -E; v <= E; v += 30) fine.push([v, 0, -E], [v, 0, E], [-E, 0, v], [E, 0, v]);
scene.add(segs(fine, 0.03));
{
  const r = seeded("ctx");
  const pts = [];
  for (let k = 0; k < 160; k++) {
    const x = Math.round(((r() - 0.5) * 2 * E) / 30) * 30, z = Math.round(((r() - 0.5) * 2 * E) / 30) * 30;
    if (Math.abs(x) < 290 && Math.abs(z) < 290) continue;
    const w = 30 + Math.floor(r() * 3) * 20, d = 30 + Math.floor(r() * 3) * 20, h = 10 + r() * r() * 120;
    const g = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) pts.push([p.getX(i) + x, p.getY(i) + h / 2, p.getZ(i) + z]);
  }
  scene.add(segs(pts, 0.07));
}

const slots = [[-150, -150], [0, -150], [150, -150], [-150, 0], [150, 0], [-150, 150], [0, 150], [150, 150]];
const FL = 12, GAP = 3, W = 70;
const glows = [];

brain.branches.forEach((b, i) => {
  const [x, z] = slots[i];
  const color = BRANCH_COLORS[b.color % BRANCH_COLORS.length];
  const groups = brain.groups.filter((g) => g.branchId === b.id);
  let y = 0;
  const tower = new THREE.Group();
  tower.position.set(x, 0, z);
  scene.add(tower);
  groups.forEach((g, gi) => {
    const nodes = brain.nodes.filter((n) => n.groupId === g.id);
    nodes.forEach((n) => {
      const isIdea = n.type === "Ý tưởng";
      const w = isIdea ? W - 16 : W;
      const face = n.status === 2 ? 0.6 : n.status === 1 ? 0.28 : 0;
      const edge = n.status === 2 ? 0.35 : 0.85;
      const slab = glassBox(w, FL, w, { face, edge, map: face ? frost("fl" + n.id, { streaks: 60 }) : null });
      slab.position.y = y + FL / 2;
      tower.add(slab);
      if (n.status === 1) {
        const h = halo(110, 0.4);
        h.position.set(W / 2, y + FL / 2, W / 2);
        tower.add(h);
        glows.push(h);
      }
      y += FL + GAP;
    });
    // Group plate with its name on the edge.
    const plate = glassBox(W + 14, 1.5, W + 14, { face: 0.1, edge: 0.6 });
    plate.position.y = y + 2;
    tower.add(plate);
    const gl = label(g.name.toUpperCase(), { px: 7, color: "#9e9ea7" });
    gl.position.set(W / 2 + 10, y - 6, W / 2 + 10);
    tower.add(gl);
    y += 10;
  });
  // Glass shell around the tower.
  const shell = glassBox(W + 8, y + 6, W + 8, { face: 0.035, edge: 0.22 });
  shell.position.y = (y + 6) / 2;
  tower.add(shell);
  const st = branchStats(brain, b.id);
  tower.add(segs([[0, y + 6, 0], [0, y + 46, 0]], 0.5));
  const nm = label(b.name.toUpperCase(), { px: 11, weight: 600, track: 2.4 });
  nm.position.set(4, y + 54, 0);
  tower.add(nm);
  const pc = label(`${st.pct}%`, { px: 8.5, color, track: 1.4 });
  pc.position.set(4, y + 40, 0);
  tower.add(pc);
});

// News pavilion.
{
  const [x, z] = slots[6 === brain.branches.length ? 6 : 7];
  const base = glassBox(110, 6, 90, { face: 0.12, edge: 0.6 });
  base.position.set(x, 3, z);
  scene.add(base);
  TOPICS.forEach((t, k) => {
    const items = brain.news.filter((n) => n.topic === t);
    items.forEach((n, j) => {
      const sh = new THREE.Mesh(new THREE.PlaneGeometry(26, 34), faceMat(0.55, { map: frost("ns" + n.id, { streaks: 30 }) }));
      sh.rotation.x = -Math.PI / 2;
      sh.position.set(x - 34 + k * 34, 7 + j * 3.2, z - j * 1.5);
      scene.add(sh);
      const e = new THREE.LineSegments(new THREE.EdgesGeometry(sh.geometry), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.6 }));
      e.rotation.copy(sh.rotation);
      e.position.copy(sh.position);
      scene.add(e);
    });
  });
  scene.add(segs([[x, 26, z], [x, 66, z]], 0.5));
  const l = label("NEWS", { px: 11, weight: 600, track: 2.4 });
  l.position.set(x + 4, 74, z);
  scene.add(l);
  const s = label(`${brain.news.length} BÀI`, { px: 8.5, color: "#c1b9ff" });
  s.position.set(x + 4, 60, z);
  scene.add(s);
}

// Kenyawashed spire.
const spireH = 360;
const spire = glassBox(40, spireH, 40, { face: 0.32, edge: 0.95, map: frost("spire", { streaks: 400, from: 1, to: 0.3 }) });
spire.position.y = spireH / 2;
scene.add(spire);
for (let y = 30; y < spireH; y += 30) {
  const ring = glassBox(54, 1.2, 54, { face: 0, edge: 0.4 });
  ring.position.y = y;
  scene.add(ring);
}
scene.add(segs([[0, spireH, 0], [0, spireH + 60, 0]], 0.8));
const beacon = halo(70, 0.8);
beacon.position.set(0, spireH + 60, 0);
scene.add(beacon);
const cl = label("KENYAWASHED", { px: 12, weight: 600, track: 3.2 });
cl.position.set(10, spireH + 64, 0);
scene.add(cl);
["CLAUDE", "OPENAI-COMPAT"].forEach((n, k) => {
  const bx = glassBox(18, 8, 18, { face: k ? 0.1 : 0.5, edge: 0.8 });
  bx.position.set(-48 + k * 96, 4, 48);
  scene.add(bx);
  const l = label(n, { px: 7, color: "#a5a5ae" });
  l.position.set(-48 + k * 96 + 12, 16, 48);
  scene.add(l);
});

run((t) => {
  glows.forEach((g, k) => (g.material.opacity = 0.25 + 0.25 * (0.5 + 0.5 * Math.sin(t * 2 + k))));
  beacon.material.opacity = 0.5 + 0.4 * Math.abs(Math.sin(t * 1.5));
});
