// Option B: Glass lattice (reference 2).
// The whole brain is one isometric cube lattice. Each branch owns a block of cells; each node is a
// frosted glass panel in one cell. Panel brightness = status (doing brightest, to do medium, done faint),
// panel orientation = type (task faces one way, idea the other). Kenyawashed is the bright core column.
// A rounded-hexagon outline wraps the mass, as in the reference.

import { THREE, setup, label, segs, panel, frost, halo, concreteBackground, caption, seeded, lineMat, polyline } from "../common.js";
import { buildBrain, branchStats, BRANCH_COLORS } from "../data.js";

const brain = buildBrain();
const U = 46; // cell size
const { scene, camera, run } = setup({ frustum: 760, dir: [1, 1, 1], target: [U * 3, U * 2.4, U * 3] });
caption("Option B", "Glass Lattice", "một khối lưới · mỗi ô một nút · nhánh là vùng ô");
document.getElementById("legend").innerHTML = "panel sáng: đang làm &nbsp; panel mờ: chưa làm &nbsp; panel nhạt: xong<br>mặt trái: việc &nbsp; mặt phải: ý tưởng";
concreteBackground([20, 20, 21]);

// Branch regions on a 3 x 3 footprint of 2 x 2 cells; the centre column is the Kenyawashed core.
const slots = [[0, 0], [2, 0], [4, 0], [0, 2], [4, 2], [0, 4], [2, 4], [4, 4]];
const regions = [...brain.branches.map((b) => ({ kind: "branch", b })), { kind: "news" }];
const occupied = new Set();
const lattice = new THREE.Group();
scene.add(lattice);
const shimmer = [];
const regionTops = [];

function cellEdges(x, y, z, op) {
  const g = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(U, U, U)), lineMat(op));
  g.position.set(x * U + U / 2, y * U + U / 2, z * U + U / 2);
  lattice.add(g);
}

regions.forEach((rg, ri) => {
  const [sx, sz] = slots[ri];
  const cols = rg.kind === "branch"
    ? brain.groups.filter((g) => g.branchId === rg.b.id).map((g) => brain.nodes.filter((n) => n.groupId === g.id))
    : ["Paper", "Tin tức"].map((t) => brain.news.filter((n) => n.topic === t).map((n) => ({ ...n, status: 0, type: "Việc" })));
  const items = [];
  cols.forEach((col, ci) => col.forEach((n, k) => items.push({ n, cx: sx + (ci % 2), cz: sz + (Math.floor(ci / 2) % 2), cy: k })));
  const r = seeded("region" + ri);
  let maxY = 0;
  items.forEach(({ n, cx, cy, cz }) => {
    maxY = Math.max(maxY, cy);
    occupied.add(`${cx},${cy},${cz}`);
    const axis = n.type === "Ý tưởng" ? "x" : "z";
    const face = n.status === 1 ? 0.95 : n.status === 0 ? 0.5 : 0.16;
    const p = panel(U, U, axis, { face, edge: 0.75, map: frost("p" + n.id, { streaks: 320, from: 0.95, to: 0.2, angle: 0.4 + r() }) });
    const off = U * (0.25 + r() * 0.5);
    p.position.set(cx * U + (axis === "x" ? off : U / 2), cy * U + U / 2, cz * U + (axis === "z" ? off : U / 2));
    lattice.add(p);
    if (n.status === 1) shimmer.push(p.children[0].material);
  });
  // Region outline: the bounding block of this branch, slightly brighter than the inner lattice.
  const h = (maxY + 1) * U;
  const box = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(U * 2, h, U * 2)), lineMat(0.9));
  box.position.set(sx * U + U, h / 2, sz * U + U);
  lattice.add(box);
  regionTops.push({ rg, top: new THREE.Vector3(sx * U + U, h, sz * U + U), ri });
});

// Inner lattice: every occupied cell gets its cube edges, faint.
occupied.forEach((key) => {
  const [x, y, z] = key.split(",").map(Number);
  cellEdges(x, y, z, 0.22);
});

// Faint full lattice across the bounding block, which gives the triangular iso pattern of the reference.
{
  const pts = [], N = 6, H = 6;
  for (let a = 0; a <= N; a++) for (let b = 0; b <= N; b++) pts.push([a * U, 0, b * U], [a * U, H * U, b * U]);
  for (let a = 0; a <= N; a++) for (let y = 0; y <= H; y++) pts.push([a * U, y * U, 0], [a * U, y * U, N * U], [0, y * U, a * U], [N * U, y * U, a * U]);
  lattice.add(segs(pts, 0.05));
}

// Core column in the centre slot.
const coreH = 6;
for (let y = 0; y < coreH; y++) {
  for (const [dx, dz] of [[0, 0], [1, 1]]) {
    const p = panel(U, U, dx ? "x" : "z", { face: 0.9, edge: 0.9, map: frost("core" + y + dx, { streaks: 400, from: 1, to: 0.45 }) });
    p.position.set((2 + dx) * U + U / 2 * (dx ? 1 : 1), y * U + U / 2, (2 + dz) * U + U / 2);
    lattice.add(p);
    shimmer.push(p.children[0].material);
  }
  cellEdges(2, y, 2, 0.5); cellEdges(3, y, 2, 0.5); cellEdges(2, y, 3, 0.5); cellEdges(3, y, 3, 0.5);
}
const coreGlow = halo(380, 0.18);
coreGlow.position.set(3 * U, coreH * U * 0.5, 3 * U);
scene.add(coreGlow);

// Rounded hexagon outline, always facing the camera, like the reference frame.
const hex = new THREE.Group();
{
  const R = 345, rr = 50, pts = [];
  for (let k = 0; k < 6; k++) {
    const a0 = Math.PI / 6 + (k * Math.PI) / 3;
    const a1 = a0 + Math.PI / 3;
    const c0 = new THREE.Vector2(Math.cos(a0), Math.sin(a0)).multiplyScalar(R - rr / Math.cos(Math.PI / 6));
    const c1 = new THREE.Vector2(Math.cos(a1), Math.sin(a1)).multiplyScalar(R - rr / Math.cos(Math.PI / 6));
    for (let t = -Math.PI / 6; t <= Math.PI / 6 + 1e-3; t += Math.PI / 36) {
      const a = a0 + t;
      pts.push(new THREE.Vector3(c0.x + Math.cos(a) * rr, c0.y + Math.sin(a) * rr, 0));
    }
    void c1;
  }
  pts.push(pts[0].clone());
  hex.add(polyline(pts, 0.3));
  // Two thin vertical construction lines, top left, as in the reference.
  hex.add(segs([[-300, 60, 0], [-300, 250, 0], [-272, 10, 0], [-272, 270, 0]], 0.4));
}
hex.position.set(3 * U, U * 2.6, 3 * U);
scene.add(hex);

// Labels sit outside the mass, pushed out radially in screen space, with a leader back to the region.
const camRight = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
const camUp = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
const centre = new THREE.Vector3(3 * U, U * 2, 3 * U);
regionTops.forEach(({ rg, top, ri }) => {
  const rel = top.clone().sub(centre);
  let dx = rel.dot(camRight), dy = rel.dot(camUp);
  const len = Math.hypot(dx, dy) || 1;
  dx /= len; dy /= len;
  const end = centre.clone().addScaledVector(camRight, dx * 330).addScaledVector(camUp, dy * 250 + 40);
  scene.add(segs([[top.x, top.y, top.z], [end.x, end.y, end.z]], 0.35));
  const dot = halo(10, 0.9);
  dot.position.copy(top);
  scene.add(dot);
  const color = rg.kind === "branch" ? BRANCH_COLORS[rg.b.color % BRANCH_COLORS.length] : "#c1b9ff";
  const name = rg.kind === "branch" ? rg.b.name.toUpperCase() : "NEWS";
  const pct = rg.kind === "branch" ? branchStats(brain, rg.b.id).pct + "% XONG" : brain.news.length + " BÀI";
  const align = dx < 0 ? "right" : "left";
  const pad = (dx < 0 ? -6 : 6);
  const l = label(name, { px: 10.5, weight: 600, track: 2.4, align });
  l.position.copy(end).addScaledVector(camRight, pad).addScaledVector(camUp, 7);
  scene.add(l);
  const st = label(pct, { px: 8.5, color, track: 1.6, align });
  st.position.copy(end).addScaledVector(camRight, pad).addScaledVector(camUp, -7);
  scene.add(st);
});
const cl = label("KENYAWASHED", { px: 12, weight: 600, track: 3.2 });
cl.position.set(3 * U, coreH * U + 90, 3 * U);
cl.center.set(0.5, 0.5);
scene.add(cl);
scene.add(segs([[3 * U, coreH * U, 3 * U], [3 * U, coreH * U + 78, 3 * U]], 0.55));

run((t) => {
  hex.quaternion.copy(camera.quaternion);
  shimmer.forEach((m, k) => (m.opacity = 0.75 + 0.2 * Math.sin(t * 1.6 + k)));
});
