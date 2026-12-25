// Option C: Survey field (blueprint / site survey).
// A measured ground plane with grid, ruler ticks and range rings. Each branch is a dashed site ring on the
// ground; groups and nodes float above it as survey points with drop lines and ground crosses.
// Markers carry status: hollow square = to do, filled square + glow = doing, dot = done, diamond = idea.
// Kenyawashed is the measured vertical axis in the centre.

import { THREE, setup, label, segs, marker, halo, caption, seeded, lineMat } from "../common.js";
import { buildBrain, branchStats, BRANCH_COLORS, TOPICS } from "../data.js";

const brain = buildBrain();
const { scene, camera, run } = setup({ frustum: 700, dir: [1, 0.62, 1.15], target: [0, 95, 0] });
caption("Option C", "Survey Field", "mặt đất đo đạc · mỗi nút một điểm khảo sát · trục đo ở giữa");
document.getElementById("legend").innerHTML = "□ chưa làm &nbsp; ■ đang làm &nbsp; · xong &nbsp; ◇ ý tưởng";
document.body.style.background = "radial-gradient(ellipse at 50% 55%, #111113 0%, #070708 80%)";

function dashed(points, opacity = 0.3, dash = 6, gap = 5, loop = false) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  const m = new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: dash, gapSize: gap, transparent: true, opacity, depthWrite: false });
  const l = loop ? new THREE.LineLoop(g, m) : new THREE.Line(g, m);
  l.computeLineDistances();
  return l;
}
function circle(cx, cz, r, y = 0, n = 96) {
  const pts = [];
  for (let k = 0; k < n; k++) {
    const a = (k / n) * Math.PI * 2;
    pts.push([cx + Math.cos(a) * r, y, cz + Math.sin(a) * r]);
  }
  return pts;
}
function groundCross(x, z, s = 4, op = 0.35) {
  return segs([[x - s, 0, z], [x + s, 0, z], [x, 0, z - s], [x, 0, z + s]], op);
}

// Ground: minor and major grid, ruler ticks along two edges.
const E = 560;
const minor = [], major = [];
for (let v = -E; v <= E; v += 25) {
  (v % 100 === 0 ? major : minor).push([v, 0, -E], [v, 0, E], [-E, 0, v], [E, 0, v]);
}
scene.add(segs(minor, 0.045));
scene.add(segs(major, 0.11));
const ticks = [];
for (let v = -E; v <= E; v += 25) {
  const L = v % 100 === 0 ? 14 : 6;
  ticks.push([v, 0, E], [v, 0, E + L], [E, 0, v], [E + L, 0, v]);
  if (v % 200 === 0) {
    const a = label(String(v + E).padStart(4, "0"), { px: 7.5, color: "#6f6f78", align: "center" });
    a.position.set(v, 0, E + 30);
    scene.add(a);
  }
}
scene.add(segs(ticks, 0.4));

// Range rings around the core.
[140, 300, 460].forEach((r, k) => {
  scene.add(dashed(circle(0, 0, r), 0.16, 3, 6, true));
  const l = label(`R${k + 1}`, { px: 7.5, color: "#6f6f78" });
  l.position.set(r + 6, 0, 0);
  scene.add(l);
});

// Core: a measured vertical axis with ticks.
const H = 300;
const core = [[0, 0, 0], [0, H, 0]];
for (let y = 0; y <= H; y += 15) {
  const L = y % 60 === 0 ? 10 : 4;
  core.push([-L, y, 0], [L, y, 0]);
}
scene.add(segs(core, 0.7));
const coreMark = marker("diamond", 9, { fill: true });
coreMark.position.set(0, H, 0);
scene.add(coreMark);
const coreHalo = halo(160, 0.25);
coreHalo.position.set(0, H, 0);
scene.add(coreHalo);
const cl = label("KENYAWASHED", { px: 12, weight: 600, track: 3.2 });
cl.position.set(14, H + 14, 0);
scene.add(cl);
const cs = label(`${brain.nodes.length} NÚT · ${brain.branches.length} NHÁNH · ${brain.news.length} TIN`, { px: 8, color: "#8e8e98", track: 1.2 });
cs.position.set(14, H - 2, 0);
scene.add(cs);
["CLAUDE", "OPENAI-COMPAT"].forEach((n, k) => {
  const x = -60 + k * 30, z = 60 + k * 26;
  scene.add(groundCross(x, z, 6, 0.6));
  const l = label("AI · " + n, { px: 7.5, color: "#a5a5ae" });
  l.position.set(x + 8, 2, z);
  scene.add(l);
});

const sites = [...brain.branches.map((b) => ({ kind: "branch", b })), { kind: "news" }];
const R = 300;
const pulses = [];
sites.forEach((site, i) => {
  const a = (i / sites.length) * Math.PI * 2 - Math.PI / 2;
  const bx = Math.cos(a) * R, bz = Math.sin(a) * R;
  const color = site.kind === "branch" ? BRANCH_COLORS[site.b.color % BRANCH_COLORS.length] : "#c1b9ff";
  const rand = seeded("site" + i);

  // Spoke from the core and the site ring on the ground.
  scene.add(dashed([[0, 0, 0], [bx, 0, bz]], 0.22, 4, 6));
  scene.add(dashed(circle(bx, bz, 78), 0.32, 5, 4, true));
  scene.add(segs(circle(bx, bz, 3).flatMap((p, k, arr) => [p, arr[(k + 1) % arr.length]]), 0.6));

  const by = 34;
  const bm = marker("diamond", 8, { color: "#ffffff" });
  bm.position.set(bx, by, bz);
  scene.add(bm);
  scene.add(segs([[bx, 0, bz], [bx, by, bz]], 0.5));
  const st = site.kind === "branch" ? branchStats(brain, site.b.id) : null;
  const idx = label(String(i + 1).padStart(2, "0"), { px: 9, color, weight: 600 });
  idx.position.set(bx, by + 2, bz);
  idx.center.set(1.25, -0.4);
  scene.add(idx);
  const nm = label(site.kind === "branch" ? site.b.name.toUpperCase() : "NEWS", { px: 11.5, weight: 600, track: 2.4 });
  nm.position.set(bx, by + 2, bz);
  nm.center.set(-0.05, -0.4);
  scene.add(nm);
  const sb = label(site.kind === "branch" ? `${st.pct}% · ${st.total} NÚT` : `${brain.news.length} CHƯA ĐỌC`, { px: 7.5, color: "#8e8e98" });
  sb.position.set(bx, by - 10, bz);
  sb.center.set(-0.05, 0.5);
  scene.add(sb);

  const groups = site.kind === "branch" ? brain.groups.filter((g) => g.branchId === site.b.id) : TOPICS.map((t) => ({ id: t, name: t }));
  groups.forEach((g, gi) => {
    const ga = a + ((gi - (groups.length - 1) / 2) / Math.max(groups.length, 1)) * 1.9;
    const gx = bx + Math.cos(ga) * 52, gz = bz + Math.sin(ga) * 52;
    const gy = 80 + rand() * 30;
    const gm = marker("ring", 6, { alpha: 0.9 });
    gm.position.set(gx, gy, gz);
    scene.add(gm);
    scene.add(segs([[bx, by, bz], [gx, gy, gz]], 0.32));
    scene.add(segs([[gx, 0, gz], [gx, gy, gz]], 0.12));
    scene.add(groundCross(gx, gz, 3, 0.3));
    const gl = label(g.name.toUpperCase(), { px: 7.5, color: "#b4b4bd" });
    gl.position.set(gx + 7, gy, gz);
    scene.add(gl);

    const items = site.kind === "branch" ? brain.nodes.filter((n) => n.groupId === g.id) : brain.news.filter((n) => n.topic === g.name).map((n) => ({ ...n, status: 0, type: "Việc" }));
    items.forEach((n, k) => {
      const na = ga + (k - (items.length - 1) / 2) * 0.55;
      const nx = gx + Math.cos(na) * 22, nz = gz + Math.sin(na) * 22;
      const ny = gy + 34 + k * 20 + rand() * 8;
      let m;
      if (n.type === "Ý tưởng") m = marker("diamond", 5, {});
      else if (n.status === 2) m = marker("dot", 6, { fill: true, alpha: 0.55 });
      else if (n.status === 1) m = marker("square", 5, { fill: true });
      else m = marker("square", 5, {});
      m.position.set(nx, ny, nz);
      scene.add(m);
      if (n.status === 1) {
        const h = halo(34, 0.6);
        h.position.set(nx, ny, nz);
        scene.add(h);
        pulses.push(h);
      }
      scene.add(segs([[gx, gy, gz], [nx, ny, nz]], 0.28));
      scene.add(segs([[nx, 0, nz], [nx, ny, nz]], 0.07));
      scene.add(groundCross(nx, nz, 2, 0.22));
    });
  });
});

run((t) => {
  pulses.forEach((p, k) => (p.material.opacity = 0.35 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2.4 + k))));
  coreHalo.material.opacity = 0.18 + 0.08 * Math.sin(t * 1.2);
});
