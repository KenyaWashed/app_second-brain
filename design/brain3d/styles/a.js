// Option A: Exploded axonometric (reference 1).
// Each branch is a translucent floor plate. The plates are stacked and pulled apart like an exploded building.
// Groups are rooms on a plate; frosted when they have progress, a railing frame when they have none.
// Tasks are blocks (solid = done, frame = to do, glow = doing). Ideas are circular cut-outs.
// Kenyawashed is the spiral column through every floor. The AI station is the base grid.

import { THREE, setup, label, segs, polyline, glassBox, faceMat, frost, halo, cityField, caption, seeded, lineMat } from "../common.js";
import { buildBrain, branchStats, BRANCH_COLORS, TOPICS } from "../data.js";

const brain = buildBrain();
const { scene, camera, run } = setup({ frustum: 1060, dir: [1, 0.8, 0.9], target: [-10, -50, 0] });
caption("Option A", "Exploded Axonometric", "mỗi nhánh một tầng · nhóm là phòng · lõi xoắn xuyên tầng");
document.getElementById("legend").innerHTML = "■ xong &nbsp; □ chưa làm &nbsp; ▣ đang làm &nbsp; ● ý tưởng";
document.body.style.background = "radial-gradient(ellipse at 50% 40%, #121214 0%, #060607 75%)";

cityField(scene, { y: -980, opacity: 0.055, count: 650 });

const right = new THREE.Vector3(1, 0, 0).applyQuaternion(camera.quaternion);
const floors = [...brain.branches.map((b) => ({ kind: "branch", b })), { kind: "news" }];
const S = 122;
const topY = ((floors.length - 1) / 2) * S;
const bobbers = [];
const pulses = [];
const anchors = [];

floors.forEach((f, i) => {
  const y = topY - i * S;
  const r = seeded("plate" + i);
  const floor = new THREE.Group();
  floor.position.set((r() - 0.5) * 90, y, (r() - 0.5) * 70);
  scene.add(floor);
  bobbers.push({ obj: floor, base: y, phase: i * 0.7 });

  const groups = f.kind === "branch" ? brain.groups.filter((g) => g.branchId === f.b.id) : TOPICS.map((t) => ({ name: t, topic: true }));
  const W = 160 + groups.length * 86;
  const D = 160;
  const rects = [{ x: 0, z: 0, w: W, d: D }];
  if (r() > 0.35) {
    const ww = 60 + r() * 50, dd = 50 + r() * 40;
    const side = r() > 0.5;
    rects.push(side ? { x: W / 2 - ww / 2, z: -D / 2 - dd / 2 + 2, w: ww, d: dd } : { x: -W / 2 + ww / 2, z: D / 2 + dd / 2 - 2, w: ww, d: dd });
  }
  for (const rc of rects) {
    const slab = glassBox(rc.w, 3, rc.d, { face: 0.06, edge: 0.55 });
    slab.position.set(rc.x, 0, rc.z);
    floor.add(slab);
    const top = new THREE.Mesh(new THREE.PlaneGeometry(rc.w, rc.d), faceMat(0.5, { map: frost("plate" + i + rc.x, { streaks: 120, from: 0.9, to: 0.18 }) }));
    top.rotation.x = -Math.PI / 2;
    top.position.set(rc.x, 1.6, rc.z);
    floor.add(top);
  }

  const cellW = (W - 30) / groups.length;
  groups.forEach((g, gi) => {
    const cx = -W / 2 + 15 + cellW * (gi + 0.5);
    let items, progress;
    if (f.kind === "branch") {
      items = brain.nodes.filter((n) => n.groupId === g.id);
      progress = items.length ? items.filter((n) => n.status === 2).length / items.length : 0;
    } else {
      items = brain.news.filter((n) => n.topic === g.name);
      progress = 0.5;
    }
    if (f.kind === "news") {
      // Unread articles as a pile of paper sheets.
      items.forEach((it, k) => {
        const sheet = new THREE.Mesh(new THREE.PlaneGeometry(cellW * 0.62, 34), faceMat(0.5, { map: frost("sheet" + it.id, { streaks: 40 }) }));
        sheet.rotation.x = -Math.PI / 2;
        sheet.position.set(cx + k * 2, 3 + k * 4.2, -10 - k * 2);
        floor.add(sheet);
        const e = new THREE.LineSegments(new THREE.EdgesGeometry(sheet.geometry), lineMat(0.6));
        e.rotation.copy(sheet.rotation);
        e.position.copy(sheet.position);
        floor.add(e);
      });
      if (items.length) {
        const l = label(g.name.toUpperCase() + " · " + items.length, { px: 8.5, color: "#bdbdc6" });
        l.position.set(cx - cellW * 0.3, 8, 36);
        floor.add(l);
      }
      return;
    }
    const h = 12 + items.length * 6;
    const roomW = cellW - 18, roomD = 66;
    if (progress > 0) {
      const room = glassBox(roomW, h, roomD, { face: 0.1 + progress * 0.25, edge: 0.75, map: frost("room" + g.id, { streaks: 80 }) });
      room.position.set(cx, h / 2 + 1.5, -24);
      floor.add(room);
    } else {
      const frame = glassBox(roomW, h, roomD, { face: 0, edge: 0.7 });
      frame.position.set(cx, h / 2 + 1.5, -24);
      floor.add(frame);
      // Railing slats, as in the reference's balcony frames.
      const pts = [];
      for (let x = -roomW / 2; x <= roomW / 2; x += 5) pts.push([cx + x, 1.5, -24 + roomD / 2], [cx + x, 1.5 + h, -24 + roomD / 2], [cx + x, 1.5, -24 - roomD / 2], [cx + x, 1.5 + h, -24 - roomD / 2]);
      floor.add(segs(pts, 0.38));
    }
    const gl = label(g.name.toUpperCase(), { px: 8.5, color: "#c9c9d1" });
    gl.position.set(cx - roomW / 2, h + 10, -24);
    floor.add(gl);

    items.forEach((n, k) => {
      const nx = cx - roomW / 2 + 8 + (k % 4) * 13;
      const nz = 22 + Math.floor(k / 4) * 14;
      if (n.type === "Ý tưởng") {
        const hole = new THREE.Mesh(new THREE.CircleGeometry(5, 32), new THREE.MeshBasicMaterial({ color: 0x050506, transparent: true, opacity: 0.92, depthWrite: false }));
        hole.rotation.x = -Math.PI / 2;
        hole.position.set(nx, 1.8, nz);
        floor.add(hole);
        const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(new THREE.Path().absarc(0, 0, 5, 0, Math.PI * 2).getPoints(32)), lineMat(0.6));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(nx, 1.9, nz);
        floor.add(ring);
        return;
      }
      const bh = n.status === 2 ? 6 : n.status === 1 ? 14 : 9;
      const block = glassBox(8, bh, 8, { face: n.status === 2 ? 0.85 : n.status === 1 ? 0.35 : 0, edge: n.status === 2 ? 0.2 : 0.85 });
      block.position.set(nx, bh / 2 + 1.5, nz);
      floor.add(block);
      if (n.status === 1) {
        const hl = halo(46, 0.55);
        hl.position.set(nx, bh + 2, nz);
        floor.add(hl);
        pulses.push(hl);
      }
    });
  });

  // Anchor for the annotation column on the left.
  const corner = new THREE.Vector3(-W / 2, 2, D / 2).add(floor.position);
  anchors.push({ corner, f, i });
});

// Annotation column: every label lines up on the same screen x, with a leader line to its plate.
const minX = Math.min(...anchors.map((a) => a.corner.dot(right)));
anchors.forEach(({ corner, f, i }) => {
  const dist = corner.dot(right) - (minX - 70);
  const end = corner.clone().addScaledVector(right, -dist);
  scene.add(segs([[corner.x, corner.y, corner.z], [end.x, end.y, end.z]], 0.35));
  const color = f.kind === "branch" ? BRANCH_COLORS[f.b.color % BRANCH_COLORS.length] : "#c1b9ff";
  const name = f.kind === "branch" ? f.b.name.toUpperCase() : "NEWS";
  const st = f.kind === "branch" ? branchStats(brain, f.b.id) : null;
  const up = new THREE.Vector3(0, 1, 0).applyQuaternion(camera.quaternion);
  const t = label(name, { px: 14, color: "#f2f2f5", weight: 600, track: 2.6 });
  t.center.set(1, 0.5);
  t.position.copy(end).addScaledVector(right, -10).addScaledVector(up, 9);
  scene.add(t);
  const idx = label(String(i + 1).padStart(2, "0"), { px: 10, color, weight: 600 });
  idx.center.set(1, 0.5);
  idx.position.copy(end).addScaledVector(right, -16 - t.scale.x).addScaledVector(up, 9);
  scene.add(idx);
  const sub = f.kind === "branch" ? `${f.b.meaning} · ${st.total} nút · ${st.pct}%` : `${brain.news.length} bài chưa đọc`;
  const s = label(sub.toUpperCase(), { px: 8, color: "#8e8e98", track: 1.2 });
  s.center.set(1, 0.5);
  s.position.copy(end).addScaledVector(right, -10).addScaledVector(up, -8);
  scene.add(s);
});

// Kenyawashed core: a coil of tilted rings running through every floor.
const coreTop = topY + 70;
const coreBottom = topY - (floors.length - 1) * S - 120;
const core = new THREE.Group();
core.position.set(-30, 0, 30);
core.rotation.set(0, 0, 0);
for (let y = coreBottom; y < coreTop; y += 11) {
  const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(new THREE.Path().absarc(0, 0, 15, 0, Math.PI * 2).getPoints(40)), lineMat(0.45));
  ring.rotation.x = -Math.PI / 2 + 0.32;
  ring.rotation.z = (y / 11) * 0.15;
  ring.position.y = y;
  core.add(ring);
}
const shaft = new THREE.Mesh(new THREE.CylinderGeometry(15, 15, coreTop - coreBottom, 40, 1, true), faceMat(0.08, { map: frost("core", { streaks: 200 }) }));
shaft.position.y = (coreTop + coreBottom) / 2;
core.add(shaft);
core.add(segs([[0, coreBottom - 20, 0], [0, coreTop + 30, 0]], 0.5));
scene.add(core);
const coreLabel = label("KENYAWASHED", { px: 12, weight: 600, track: 3 });
coreLabel.position.set(-30 + 22, coreTop + 58, 30);
scene.add(coreLabel);

// Tall hairlines through the stack, like the construction lines in the reference.
const hair = [];
const hr = seeded("hair");
for (let k = 0; k < 14; k++) {
  const x = (hr() - 0.5) * 420, z = (hr() - 0.5) * 300;
  hair.push([x, coreBottom - 40, z], [x, coreTop + 60, z]);
}
scene.add(segs(hair, 0.07));

// AI station: the base grid under the stack.
const baseY = coreBottom;
const grid = [];
const cells = 9, cs = 36, half = (cells * cs) / 2;
for (let k = 0; k <= cells; k++) {
  grid.push([-half + k * cs, baseY, -half * 0.75], [-half + k * cs, baseY, half * 0.75]);
}
for (let k = 0; k <= 7; k++) grid.push([-half, baseY, -half * 0.75 + k * cs * 1.0], [half, baseY, -half * 0.75 + k * cs * 1.0]);
scene.add(segs(grid, 0.5));
["CLAUDE", "OPENAI-COMPAT"].forEach((n, k) => {
  const b = glassBox(30, 10 + k * 8, 30, { face: k === 0 ? 0.55 : 0.12, edge: 0.8, map: frost("ai" + k) });
  b.position.set(-40 + k * 72, baseY + 5 + k * 4, 40);
  scene.add(b);
  const l = label(n, { px: 8.5, color: "#c9c9d1" });
  l.position.set(-40 + k * 72 - 15, baseY + 30 + k * 8, 40);
  scene.add(l);
});
const ai = label("TRẠM AI", { px: 11, weight: 600, track: 3 });
ai.position.set(half * 0.2, baseY - 4, half * 0.85);
scene.add(ai);

run((t) => {
  bobbers.forEach((b) => (b.obj.position.y = b.base + Math.sin(t * 0.6 + b.phase) * 2));
  pulses.forEach((p, k) => (p.material.opacity = 0.35 + 0.3 * (0.5 + 0.5 * Math.sin(t * 2.2 + k))));
  core.rotation.y = t * 0.15;
});
