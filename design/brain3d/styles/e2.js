// Option E2: Constellation in glass. Same graph idea as E, rebuilt with real 3D blocks:
// Kenyawashed is an exploded cluster of glass cubes with an orbit ring, branches are icon cubes,
// tasks are small cubes, ideas are flat tiles, and edges are lit tubes with signal running through them.
// Glass is faked in one opaque shader (ray to the back faces), so there is no transparency sorting
// and no bloom pass: it stays cheap enough for the app.

import { THREE, setupPersp, buildGraph, PALETTE, caption, seeded, halo } from "../common3d.js";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

// ---- Sizes. Raise these two to make every node or every edge bigger.
const NODE_SCALE = 1.2;
const EDGE_SCALE = 1.2;
const SIZE = { core: 25 * NODE_SCALE, 1: 36 * NODE_SCALE, 2: 19 * NODE_SCALE, 3: 11.5 * NODE_SCALE };
const TUBE = { spoke: 2.3 * EDGE_SCALE, group: 1.7 * EDGE_SCALE, leaf: 1.05 * EDGE_SCALE, cross: 0.45 * EDGE_SCALE };
const BG = "#0a0a0f";
const FONT = '"IBM Plex Mono", ui-monospace, Consolas, monospace';

const { renderer, scene, camera, controls, run } = setupPersp({ fov: 30, pos: [0, 500, 900], autoRotate: 0.35 });
document.body.style.background = `radial-gradient(ellipse at 50% 42%, #17152a 0%, ${BG} 62%)`;
caption("Option E2", "Constellation · khối kính", "mỗi nhánh một khối · mỗi việc một khối nhỏ · cạnh là ống sáng");
document.getElementById("legend").innerHTML =
  "khối nhỏ: việc &nbsp;&nbsp; ô phẳng: ý tưởng &nbsp;&nbsp; phát sáng: đang làm &nbsp;&nbsp; kính tối: xong<br>vòng quanh nhánh: % xong &nbsp;&nbsp; rê chuột vào khối để xem tên";

const graph = buildGraph();
const { nodes, edges } = graph;
const parent = new Map();
for (const [a, b, cross] of edges) if (!cross) parent.set(b, a);
const kids = (n) => nodes.filter((m) => parent.get(m) === n);

/** Raw sRGB triple, because the shaders below are written directly in display colour. */
const srgb = (hex) => { const c = new THREE.Color(hex).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// ---------------------------------------------------------------- layout
// Branches stand in a ring on the ground plane so the graph keeps its shape from every angle.
function layout() {
  const slots = [graph.ai, ...graph.clusters.map((c) => nodes.find((n) => n.id === c.id))];
  const RING = nodes.length > 120 ? 330 : 280;
  // Bigger branches get a wider slice of the ring, so neighbouring clusters do not run into each other.
  const weight = (b) => (b.cluster === "ai" ? 0.5 : 0.8 + 0.3 * Math.sqrt(nodes.filter((n) => n.level > 1 && n.cluster === b.cluster).length / 6));
  const total = slots.reduce((sum, b) => sum + weight(b), 0);
  let turn = Math.PI / 2 - (weight(slots[0]) / total) * Math.PI;
  for (const n of nodes) n.r = n.level === 0 ? 62 * NODE_SCALE : (SIZE[n.level] * 1.5) / 2;
  graph.core.p = new THREE.Vector3(0, 0, 0);
  slots.forEach((b, i) => {
    const slice = (weight(b) / total) * Math.PI * 2, a = turn + slice / 2;
    turn += slice;
    b.out = new THREE.Vector3(Math.cos(a), 0, Math.sin(a));
    b.p = b.out.clone().multiplyScalar(b.cluster === "ai" ? RING * 0.78 : RING).setY(i % 2 ? 26 : -22);
    b.home = b.p.clone();
    const gs = kids(b);
    gs.forEach((g, gi) => {
      const spread = gs.length > 1 ? (gi / (gs.length - 1) - 0.5) * Math.min(1.75, 0.68 * gs.length) : 0;
      const d = b.out.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), spread);
      d.y = (gi % 2 ? 0.42 : -0.12) + (seeded("gy" + g.id)() - 0.5) * 0.3;
      g.dir = d.normalize();
      const ls = kids(g);
      g.reach = Math.max(34, 10.5 * Math.sqrt(ls.length) * 1.25) * NODE_SCALE;
      g.p = b.p.clone().addScaledVector(g.dir, (gs.length > 2 && gi % 2 ? 62 : 40) * NODE_SCALE + g.reach);
      g.home = g.p.clone();
      ls.forEach((l, k) => {
        const u = 1 - ((k + 0.5) / ls.length) * 1.75, th = k * 2.39996 + seeded(l.id)() * 0.8, s = Math.sqrt(Math.max(0, 1 - u * u));
        const v = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th)).addScaledVector(g.dir, 0.55).normalize();
        l.p = g.p.clone().addScaledVector(v, g.reach * (0.85 + seeded("r" + l.id)() * 0.35));
      });
    });
  });
  // Relax: push overlapping blocks apart, keep leaves at arm's length from their group.
  const d = new THREE.Vector3();
  for (let it = 0; it < 220; it++) {
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], min = a.r + b.r + (a.level === 3 && b.level === 3 ? 5 : 12);
      d.subVectors(a.p, b.p);
      const L = d.length() || 1;
      if (L >= min) continue;
      const wa = a.level === 0 ? 0 : a.level === 1 ? 0.15 : a.level === 2 ? 0.5 : 1, wb = b.level === 0 ? 0 : b.level === 1 ? 0.15 : b.level === 2 ? 0.5 : 1;
      d.multiplyScalar(((min - L) / L) * 0.5 / (wa + wb));
      a.p.addScaledVector(d, wa);
      b.p.addScaledVector(d, -wb);
    }
    for (const n of nodes) {
      if (n.home) n.p.lerp(n.home, 0.05);
      if (n.level === 3) {
        const g = parent.get(n);
        d.subVectors(n.p, g.p);
        const L = d.length() || 1;
        n.p.addScaledVector(d, ((g.reach - L) / L) * 0.06);
      }
    }
  }
}
layout();

// ---------------------------------------------------------------- glass blocks
const uTime = { value: 0 };
const fogU = { uFog: { value: new THREE.Vector2(800, 2000) }, uBg: { value: new THREE.Vector3(...srgb(BG)) } };

const glassVert = /* glsl */ `
  attribute vec3 aColor;
  attribute vec3 aFx; // x: inner light, y: how far it fades into the dark (done), z: random seed
  varying vec3 vL, vCamL, vNW, vVW, vCol, vFx;
  varying float vDepth;
  void main() {
    mat4 m = modelMatrix * instanceMatrix;
    vec4 w = m * vec4(position, 1.0);
    mat3 r = mat3(m);
    float s2 = dot(r[0], r[0]);
    vL = position;
    vCamL = (transpose(r) * (cameraPosition - m[3].xyz)) / s2;
    vNW = normalize(r * normal);
    vVW = cameraPosition - w.xyz;
    vCol = aColor;
    vFx = aFx;
    vec4 mv = viewMatrix * w;
    vDepth = -mv.z;
    gl_Position = projectionMatrix * mv;
  }`;
const glassFrag = /* glsl */ `
  uniform vec3 uHalf, uBg;
  uniform vec2 uFog;
  uniform float uTime;
  varying vec3 vL, vCamL, vNW, vVW, vCol, vFx;
  varying float vDepth;
  float edgeOf(vec3 p, float w) {
    vec3 d = max(uHalf - abs(p), 0.0);
    float lo = min(d.x, min(d.y, d.z)), hi = max(d.x, max(d.y, d.z));
    return 1.0 - smoothstep(0.0, w, d.x + d.y + d.z - lo - hi);
  }
  void main() {
    vec3 white = vec3(1.0);
    vec3 n = normalize(vNW), v = normalize(vVW);
    vec3 rd = normalize(vL - vCamL);
    // Where this ray leaves the block: gives the far edges and a gradient seen through the glass.
    vec3 srd = mix(vec3(1e-4), rd, step(vec3(1e-4), abs(rd)));
    vec3 k = (sign(srd) * uHalf - vL) / srd;
    vec3 ex = vL + rd * max(min(k.x, min(k.y, k.z)), 0.0);

    vec3 sat = pow(vCol, vec3(1.75));
    vec3 mid = mix(sat, vCol, 0.42);
    vec3 deep = sat * 0.40 + vec3(0.01, 0.01, 0.05);
    vec3 pale = mix(vCol, white, 0.78);
    float light = 0.5 + 0.5 * dot(n, normalize(vec3(-0.45, 0.85, 0.35)));
    float diag = clamp(dot(vL / uHalf, vec3(-0.35, 0.55, 0.2)) * 0.55 + 0.5, 0.0, 1.0);

    vec3 back = mix(deep, mid, clamp(ex.y / uHalf.y * 0.5 + 0.5, 0.0, 1.0));
    vec3 face = mix(deep, mid, smoothstep(0.15, 0.95, light));
    face = mix(face, pale, diag * diag * diag * (0.30 + 0.75 * light));
    vec3 c = mix(back, face, 0.62);

    // A soft light floating inside the block; it shifts with the view like real depth.
    float s = vFx.z * 6.2831;
    vec3 spot = vec3(sin(s), cos(s * 1.7), sin(s * 2.3)) * uHalf * 0.38;
    float dist = length(cross(rd, spot - vL)) / uHalf.x;
    float inner = exp(-dist * dist * 3.2);
    c = mix(c, pale, inner * (0.40 + 0.5 * vFx.x));
    c += vCol * vFx.x * (0.28 + 0.12 * sin(uTime * 2.2 + s));

    float fres = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 2.6);
    c += pale * edgeOf(ex, 0.035) * 0.30;
    c = mix(c, mix(pale, white, 0.45), edgeOf(vL, 0.085) * 0.62);
    c += pale * fres * 0.28;

    // Done: dark empty glass, only the edges stay readable.
    vec3 hollow = uBg + vCol * (0.13 + 0.42 * edgeOf(vL, 0.1) + 0.2 * edgeOf(ex, 0.05) + 0.1 * light);
    c = mix(c, hollow, vFx.y);
    c = mix(c, uBg, smoothstep(uFog.x, uFog.y, vDepth) * 0.72);
    gl_FragColor = vec4(c, 1.0);
  }`;

/** One draw call for many blocks. items: { p, s, color, glow, dim, seed, rot, node } */
function glassMesh(geo, half, items) {
  const g = geo.clone();
  const col = new Float32Array(items.length * 3), fx = new Float32Array(items.length * 3);
  items.forEach((it, i) => { col.set(it.color, i * 3); fx.set([it.glow || 0, it.dim || 0, it.seed ?? 0], i * 3); });
  g.setAttribute("aColor", new THREE.InstancedBufferAttribute(col, 3));
  g.setAttribute("aFx", new THREE.InstancedBufferAttribute(fx, 3));
  const mat = new THREE.ShaderMaterial({ vertexShader: glassVert, fragmentShader: glassFrag, uniforms: { uHalf: { value: half }, uTime, ...fogU } });
  const mesh = new THREE.InstancedMesh(g, mat, items.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3();
  mesh.place = (i, p, s, rot) => mesh.setMatrixAt(i, M.compose(p, Q.setFromEuler(rot || new THREE.Euler()), S.setScalar(s)));
  items.forEach((it, i) => mesh.place(i, it.p, it.s, it.rot));
  mesh.frustumCulled = false;
  mesh.items = items;
  return mesh;
}
const cubeGeo = new RoundedBoxGeometry(1, 1, 1, 3, 0.075), cubeHalf = new THREE.Vector3(0.5, 0.5, 0.5);
const tileGeo = new RoundedBoxGeometry(1, 0.22, 1, 3, 0.07), tileHalf = new THREE.Vector3(0.5, 0.11, 0.5);

const root = new THREE.Group();
scene.add(root);
const cubes = [], tiles = [];
for (const n of nodes) {
  if (n.level === 0 || n.cluster === "ai") continue;
  const r = seeded("rot" + n.id), base = srgb(PALETTE[n.cluster]);
  const turn = n.level === 3 ? 0.9 : 0.35;
  const it = { node: n, p: n.p, s: SIZE[n.level], seed: r(), color: base, rot: new THREE.Euler((r() - 0.5) * turn * 0.5, Math.PI / 4 + (r() - 0.5) * turn, (r() - 0.5) * turn * 0.5) };
  if (n.level === 1) it.glow = 0.25;
  if (n.level === 3) {
    it.color = mix(base, [1, 1, 1], r() * 0.22);
    if (n.status === 1) it.glow = 1;
    if (n.status === 2) it.dim = 0.82;
  }
  if (n.level === 3 && n.type === "Ý tưởng") { it.s *= 1.45; tiles.push(it); } else cubes.push(it);
}
// The AI station: three stacked plates, like a small server.
for (let k = 0; k < 3; k++) {
  tiles.push({ node: graph.ai, p: graph.ai.p.clone().add(new THREE.Vector3(0, (k - 1) * 15, 0)), s: SIZE[1] * 0.98, seed: 0.2 + k * 0.3, glow: k === 2 ? 0.45 : 0.1, color: srgb(k === 1 ? "#8c82e8" : PALETTE.ai), rot: new THREE.Euler(0, Math.PI / 4, 0) });
}
const cubeMesh = glassMesh(cubeGeo, cubeHalf, cubes), tileMesh = glassMesh(tileGeo, tileHalf, tiles);
root.add(cubeMesh, tileMesh);

// ---------------------------------------------------------------- icons on faces
const ICON = {
  job: "M4 8h16v11H4zM9 8V5.5h6V8M4 13h16",
  learn: "M12 6.5C10 5 7 4.6 4 5v13c3-.4 6 0 8 1.5 2-1.5 5-1.9 8-1.5V5c-3-.4-6 0-8 1.5zM12 6.5v13",
  research: "M9.5 3.5h5M10.5 3.5v6L5 19a1 1 0 0 0 .9 1.5h12.2A1 1 0 0 0 19 19l-5.5-9.5v-6M7.8 15h8.4",
  personal: "M12 3l9 5-9 5-9-5 9-5ZM3 12l9 5 9-5M3 16l9 5 9-5",
  comp: "M7.5 4h9v5a4.5 4.5 0 0 1-9 0V4ZM7.5 5.5h-3c0 3 1 4.5 3.2 4.8M16.5 5.5h3c0 3-1 4.5-3.2 4.8M12 13.5V17M8.5 20h7M9.5 20c0-2 1-3 2.5-3s2.5 1 2.5 3",
  notice: "M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15L6 16.5ZM10 20.5h4",
  news: "M4 5.5A1.5 1.5 0 0 1 5.5 4h10A1.5 1.5 0 0 1 17 5.5V18a2 2 0 0 0 2 2H6a2 2 0 0 1-2-2V5.5ZM17 8h1.5A1.5 1.5 0 0 1 20 9.5V18a2 2 0 0 1-2 2M7.5 8h6M7.5 12h6M7.5 16h4",
  ai: "M8 6h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM9.5 9.5h5v5h-5zM9 2.5V5M15 2.5V5M9 19v2.5M15 19v2.5M2.5 9H5M2.5 15H5M19 9h2.5M19 15h2.5",
};
const LOGO = ["93,148 385,148 377,172 101,172", "107,180 371,180 273,340 205,340", "363,198 419,210 409,272 313,310 323,290 391,260 397,228 357,220", "179,348 299,348 313,364 165,364"];
const LOGO_CUT = ["183,188 195,188 233,334 225,334", "241,188 253,188 253,334 245,334", "299,188 311,188 273,334 265,334"];
function iconTexture(key) {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const x = c.getContext("2d");
  x.shadowColor = "rgba(255,255,255,0.55)";
  x.shadowBlur = 10;
  if (key === "logo") {
    const poly = (s) => { x.beginPath(); s.split(" ").forEach((p, i) => { const [a, b] = p.split(",").map(Number); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.closePath(); x.fill(); };
    x.translate(128, 128); x.scale(0.62, 0.62); x.translate(-256, -256);
    x.fillStyle = "#fff"; LOGO.forEach(poly);
    x.shadowBlur = 0; x.globalCompositeOperation = "destination-out"; LOGO_CUT.forEach(poly);
  } else {
    x.translate(128, 128); x.scale(6.4, 6.4); x.translate(-12, -12);
    x.strokeStyle = "#fff"; x.lineWidth = 1.7; x.lineCap = x.lineJoin = "round";
    x.stroke(new Path2D(ICON[key]));
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
const FACES = [[0, 0, 0.5, 0, 0, 0], [0, 0, -0.5, 0, Math.PI, 0], [0.5, 0, 0, 0, Math.PI / 2, 0], [-0.5, 0, 0, 0, -Math.PI / 2, 0], [0, 0.5, 0, -Math.PI / 2, 0, 0]];
const decalGeo = new THREE.PlaneGeometry(1, 1);
function decals(key, at, size, rot, faces = FACES, cover = 0.8, lift = 0.012) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: iconTexture(key), transparent: true, opacity: 0.94, depthWrite: false });
  for (const [x, y, z, rx, ry, rz] of faces) {
    const m = new THREE.Mesh(decalGeo, mat);
    m.position.set(x, y, z).multiplyScalar(1 + lift * 2);
    m.rotation.set(rx, ry, rz);
    m.scale.setScalar(cover);
    g.add(m);
  }
  g.position.copy(at);
  g.scale.setScalar(size);
  if (rot) g.rotation.copy(rot);
  return g;
}
for (const it of cubes) if (it.node.level === 1) root.add(decals(it.node.id, it.p, it.s, it.rot));
root.add(decals("ai", graph.ai.p.clone().add(new THREE.Vector3(0, 15, 0)), SIZE[1] * 0.98, new THREE.Euler(0, Math.PI / 4, 0), [[0, 0.11, 0, -Math.PI / 2, 0, 0]], 0.78));

// ---------------------------------------------------------------- the Kenyawashed core
const coreGroup = new THREE.Group();
coreGroup.rotation.set(0.0, 0.62, 0.0);
root.add(coreGroup);
const u = SIZE.core, step = u * 1.055, coreItems = [];
{
  const r = seeded("core-blocks-3");
  const shades = ["#8c82e8", "#c1b9ff", "#6a5fe0", "#a69cff", "#e4e0ff", "#5a4fd6"].map(srgb);
  const missing = new Set(["1,1,-1", "-1,-1,1", "1,-1,-1"]);
  for (let x = -1; x <= 1; x++) for (let y = -1; y <= 1; y++) for (let z = -1; z <= 1; z++) {
    if (missing.has([x, y, z].join())) continue;
    const corner = Math.abs(x) + Math.abs(y) + Math.abs(z);
    const it = { x, y, z, s: u, seed: r(), color: shades[Math.floor(r() * shades.length)], glow: r() > 0.8 ? 0.5 : 0.12, p: new THREE.Vector3(x, y, z).multiplyScalar(step), node: graph.core };
    // Outer blocks drift out along their own axis and back, so the cluster feels alive but keeps its shape.
    it.drift = corner >= 2 && r() > 0.42 ? 0.16 + r() * 0.5 : 0;
    it.axis = new THREE.Vector3(x, y, z).normalize();
    it.phase = r() * 6.28;
    coreItems.push(it);
  }
}
const coreMesh = glassMesh(cubeGeo, cubeHalf, coreItems);
coreGroup.add(coreMesh);
for (const f of FACES) coreGroup.add(decals("logo", new THREE.Vector3(f[0], f[1], f[2]).multiplyScalar(step * 2), u, null, [f], 1.0, 0.02));
const floatTile = glassMesh(tileGeo, tileHalf, [{ p: new THREE.Vector3(), s: u * 1.1, color: srgb("#c1b9ff"), glow: 0.5, seed: 0.4 }]);
coreGroup.add(floatTile);
const coreHalo = halo(u * 13, "#8c82e8", 0.42);
root.add(coreHalo);

// Orbit rings.
function ring(radius, tube, color, opacity, arc = Math.PI * 2) {
  return new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 8, 160, arc), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
}
const ringA = ring(u * 3.35, 0.95 * EDGE_SCALE, "#d9d4ff", 0.85), ringB = ring(u * 4.0, 0.5 * EDGE_SCALE, "#8c82e8", 0.55);
ringA.rotation.set(Math.PI / 2 - 0.24, 0.16, 0);
ringB.rotation.set(Math.PI / 2 + 0.2, -0.2, 0);
root.add(ringA, ringB);

// Each branch wears a ring whose bright arc is its share of finished work.
for (const c of graph.clusters) {
  const b = nodes.find((n) => n.id === c.id);
  const leaves = nodes.filter((n) => n.level === 3 && n.cluster === c.id);
  const pct = leaves.length ? leaves.filter((n) => n.status === 2).length / leaves.length : 0;
  const g = new THREE.Group();
  g.add(ring(SIZE[1] * 1.0, 0.55 * EDGE_SCALE, PALETTE[c.id], 0.38));
  if (pct > 0) g.add(ring(SIZE[1] * 1.0, 1.5 * EDGE_SCALE, new THREE.Color(PALETTE[c.id]).lerp(new THREE.Color("#fff"), 0.45), 1, Math.PI * 2 * pct));
  g.position.copy(b.p);
  g.rotation.set(Math.PI / 2 - 0.16, 0.1, 0);
  root.add(g);
  const h = halo(SIZE[1] * 4.2, PALETTE[c.id], 0.3);
  h.position.copy(b.p);
  root.add(h);
}
const pulsing = [];
for (const it of [...cubes, ...tiles]) if (it.node.level === 3 && it.node.status === 1) {
  const h = halo(it.s * 4, PALETTE[it.node.cluster], 0.6);
  h.position.copy(it.p);
  root.add(h);
  pulsing.push(h);
}

// ---------------------------------------------------------------- edges: lit tubes with signal
{
  const tubeGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  const vert = /* glsl */ `
    attribute vec3 aA, aB, aFx; // aFx: length, strength, seed
    varying vec3 vA, vB, vFx, vN, vV; varying float vT, vDepth;
    void main() {
      mat4 m = modelMatrix * instanceMatrix;
      vec4 w = m * vec4(position, 1.0);
      vN = normalize(mat3(m) * vec3(normal.x, 0.0, normal.z));
      vV = cameraPosition - w.xyz; vA = aA; vB = aB; vFx = aFx; vT = position.y + 0.5;
      vec4 mv = viewMatrix * w; vDepth = -mv.z; gl_Position = projectionMatrix * mv;
    }`;
  const frag = /* glsl */ `
    uniform float uTime; uniform vec2 uFog; uniform vec3 uBg;
    varying vec3 vA, vB, vFx, vN, vV; varying float vT, vDepth;
    void main() {
      float f = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0);
      vec3 col = mix(vA, vB, smoothstep(0.0, 0.55, vT));
      vec3 c = mix(uBg, col, 0.30 + 0.55 * f) + vec3(1.0) * pow(f, 9.0) * 0.20;
      float p = fract(vT * vFx.x / 150.0 - uTime * 0.22 + vFx.z);
      float packet = smoothstep(0.78, 0.97, p) * (1.0 - smoothstep(0.97, 1.0, p));
      packet *= packet;
      c += mix(col, vec3(1.0), 0.6) * packet * (0.15 + 0.70 * f);
      c = mix(uBg, c, vFx.y);
      c = mix(c, uBg, smoothstep(uFog.x, uFog.y, vDepth) * 0.72);
      gl_FragColor = vec4(c, 1.0);
    }`;
  const list = edges.map(([a, b, cross]) => ({ a, b, cross, r: cross ? TUBE.cross : a.level === 0 ? TUBE.spoke : a.level === 1 ? TUBE.group : TUBE.leaf }));
  const A = [], B = [], F = [];
  const mesh = new THREE.InstancedMesh(tubeGeo, new THREE.ShaderMaterial({ vertexShader: vert, fragmentShader: frag, uniforms: { uTime, ...fogU } }), list.length);
  const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), dir = new THREE.Vector3();
  list.forEach((e, i) => {
    dir.subVectors(e.b.p, e.a.p);
    const L = dir.length();
    Q.setFromUnitVectors(up, dir.normalize());
    mesh.setMatrixAt(i, M.compose(e.a.p.clone().lerp(e.b.p, 0.5), Q, new THREE.Vector3(e.r, L, e.r)));
    A.push(...srgb(e.a.level === 0 ? "#d9d4ff" : PALETTE[e.a.cluster]));
    B.push(...srgb(PALETTE[e.b.cluster]));
    F.push(L, e.cross ? 0.42 : e.b.status === 2 ? 0.5 : 1, seeded("e" + i)());
  });
  tubeGeo.setAttribute("aA", new THREE.InstancedBufferAttribute(new Float32Array(A), 3));
  tubeGeo.setAttribute("aB", new THREE.InstancedBufferAttribute(new Float32Array(B), 3));
  tubeGeo.setAttribute("aFx", new THREE.InstancedBufferAttribute(new Float32Array(F), 3));
  mesh.frustumCulled = false;
  root.add(mesh);
}

// ---------------------------------------------------------------- floor: tiled ground with light pools
const floorY = Math.min(...nodes.map((n) => n.p.y - n.r)) - 34;
{
  const pools = [graph.core, graph.ai, ...graph.clusters.map((c) => nodes.find((n) => n.id === c.id))];
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uP: { value: pools.map((n) => { const q = n.p.clone(); if (n.out && n.cluster !== "ai") q.addScaledVector(n.out, 60); return new THREE.Vector2(q.x, q.z); }) }, uC: { value: pools.map((n) => new THREE.Vector3(...srgb(n.level === 0 ? "#8c82e8" : PALETTE[n.cluster]))) } },
    vertexShader: "varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      uniform vec2 uP[9]; uniform vec3 uC[9]; varying vec2 vP;
      float grid(float s, float w) { vec2 g = abs(fract(vP / s - 0.5) - 0.5) * s; vec2 aa = fwidth(vP); vec2 l = 1.0 - smoothstep(vec2(w), vec2(w) + aa * 1.3, g); return max(l.x, l.y); }
      void main() {
        float fade = 1.0 - smoothstep(140.0, 700.0, length(vP));
        vec3 pool = vec3(0.0);
        for (int i = 0; i < 9; i++) { vec2 d = vP - uP[i]; pool += uC[i] * exp(-dot(d, d) / 9500.0); }
        float g = grid(48.0, 0.25);
        // Some tiles sit slightly lit, like panels switched on.
        vec2 id = floor(vP / 48.0); float h = fract(sin(dot(id, vec2(12.98, 78.23))) * 43758.5);
        float tile = step(0.86, h) * 0.05;
        vec3 c = vec3(0.55, 0.52, 0.85) * (g * 0.075 + tile * 0.55) + pool * (0.10 + g * 0.17);
        gl_FragColor = vec4(c, 1.0) * fade;
      }`,
    blending: THREE.AdditiveBlending,
  });
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(1800, 1800), mat);
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = floorY;
  floor.renderOrder = -5;
  scene.add(floor);
}

// ---------------------------------------------------------------- labels
await Promise.all(["600 14px", "500 12px"].map((f) => document.fonts.load(`${f} "IBM Plex Mono"`, "Aạếộ Trạm AI").catch(() => {})));
const DPR = Math.max(2, Math.min(3, Math.ceil(renderer.getPixelRatio())));
let pxu = 1;
function label(text, color, px, weight, big) {
  const c = document.createElement("canvas"), x = c.getContext("2d"), font = `${weight} ${px * DPR}px ${FONT}`;
  x.font = font;
  const w = Math.ceil(x.measureText(text).width / DPR) + (big ? 20 : 15), h = Math.ceil(px * 1.25) + (big ? 11 : 8);
  c.width = w * DPR; c.height = h * DPR;
  x.scale(DPR, DPR);
  x.fillStyle = "rgba(10,10,16,0.88)"; x.strokeStyle = color; x.lineWidth = big ? 1.4 : 1;
  x.beginPath(); x.roundRect(1, 1, w - 2, h - 2, 3); x.fill(); x.stroke();
  x.font = `${weight} ${px}px ${FONT}`; x.fillStyle = color; x.textBaseline = "middle"; x.textAlign = "center";
  x.fillText(text, w / 2, h / 2 + 0.5);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.minFilter = THREE.LinearFilter; t.generateMipmaps = false;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
  s.renderOrder = 40;
  s.userData = { w, h };
  return s;
}
const labels = nodes.filter((n) => n.level <= 2).map((n) => {
  const color = n.level === 0 ? "#ffffff" : PALETTE[n.cluster];
  const s = label(n.label, color, n.level === 0 ? 16 : n.level === 1 ? 14.5 : 12, n.level === 2 ? 500 : 600, n.level < 2);
  s.position.copy(n.p);
  s.material.opacity = n.level < 2 ? 1 : 0;
  root.add(s);
  return { n, s, lift: n.level === 0 ? u * 2.5 : SIZE[n.level] * (n.level === 1 ? 1.05 : 0.95) };
});
const vp = new THREE.Vector3(), top = new THREE.Vector3(), camUp = new THREE.Vector3();
/** Higher levels first, then nearer ones; a label that would overlap one already placed fades out. */
function placeLabels(instant) {
  const W = innerWidth, H = innerHeight, taken = [];
  camUp.set(0, 1, 0).applyQuaternion(camera.quaternion);
  for (const l of labels) l.d = camera.position.distanceTo(l.n.p);
  labels.sort((a, b) => a.n.level - b.n.level || a.d - b.d);
  for (const l of labels) {
    top.copy(l.n.p).addScaledVector(camUp, l.lift);
    l.s.position.copy(top);
    l.s.scale.set(l.s.userData.w * pxu, l.s.userData.h * pxu, 1);
    vp.copy(top).project(camera);
    const x = (vp.x * 0.5 + 0.5) * W, y = (0.5 - vp.y * 0.5) * H, w = l.s.userData.w / 2 + 3, h = l.s.userData.h / 2 + 2;
    const hit = taken.some((t) => Math.abs(t.x - x) < t.w + w && Math.abs(t.y - y) < t.h + h);
    if (!hit) taken.push({ x, y, w, h });
    const far = THREE.MathUtils.smoothstep(l.d, fogU.uFog.value.x, fogU.uFog.value.y);
    const goal = hit ? 0 : 1 - far * 0.55;
    l.s.material.opacity = instant ? goal : l.s.material.opacity + (goal - l.s.material.opacity) * 0.12;
  }
}

// ---------------------------------------------------------------- framing
function frame() {
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H;
  camera.updateProjectionMatrix();
  pxu = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2))) / H;
}
function fit() {
  frame();
  const dir = new THREE.Vector3(0.12, 0.92, 1).normalize().applyAxisAngle(new THREE.Vector3(0, 1, 0), THREE.MathUtils.degToRad(+new URLSearchParams(location.search).get("az") || 0)), target = new THREE.Vector3(0, 0, 0);
  let lo = 300, hi = 5000;
  for (let k = 0; k < 26; k++) {
    const mid = (lo + hi) / 2;
    camera.position.copy(target).addScaledVector(dir, mid);
    camera.lookAt(target);
    camera.updateMatrixWorld();
    let l = 1, r = -1, t = -1, b = 1;
    for (const n of nodes) { vp.copy(n.p).project(camera); l = Math.min(l, vp.x); r = Math.max(r, vp.x); b = Math.min(b, vp.y); t = Math.max(t, vp.y); }
    if (l > -0.9 && r < 0.9 && t < 0.80 && b > -0.8) hi = mid; else lo = mid;
  }
  controls.target.copy(target);
  controls.minDistance = 160;
  controls.maxDistance = hi * 2;
  controls.maxPolarAngle = Math.PI * 0.49;
  fogU.uFog.value.set(hi * 0.92, hi * 1.75);
}
fit();
addEventListener("resize", frame);

// ---------------------------------------------------------------- hover: name of any block
const tip = document.createElement("div");
tip.style.cssText = `position:fixed;pointer-events:none;display:none;padding:5px 9px;font:500 12px ${FONT};background:rgba(10,10,16,.94);border:1px solid;border-radius:3px;transform:translate(14px,14px);max-width:320px`;
document.body.append(tip);
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2();
renderer.domElement.addEventListener("pointermove", (e) => {
  if (e.buttons) return void (tip.style.display = "none");
  ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(ptr, camera);
  const hit = ray.intersectObjects([cubeMesh, tileMesh], false)[0];
  const n = hit && hit.object.items[hit.instanceId].node;
  tip.style.display = n ? "block" : "none";
  controls.autoRotate = !n;
  renderer.domElement.style.cursor = n ? "pointer" : "grab";
  if (!n) return;
  tip.textContent = n.label || "Nút giả lập";
  tip.style.left = e.clientX + "px"; tip.style.top = e.clientY + "px";
  tip.style.color = tip.style.borderColor = PALETTE[n.cluster];
});

// ---------------------------------------------------------------- motion
const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
if (still) controls.autoRotate = false;
const tmp = new THREE.Vector3(), tilt = new THREE.Euler();
let first = true;
run((t) => {
  if (still) t = 1.2;
  uTime.value = t;
  coreItems.forEach((it, i) => {
    if (!it.drift) return;
    coreMesh.place(i, tmp.copy(it.p).addScaledVector(it.axis, u * it.drift * (0.72 + 0.28 * Math.sin(t * 0.8 + it.phase))), it.s);
  });
  coreMesh.instanceMatrix.needsUpdate = true;
  floatTile.place(0, tmp.set(u * 1.5, u * (2.75 + 0.12 * Math.sin(t)), -u * 1.3), u * 1.1, tilt.set(0.12, 0.3, -0.1));
  floatTile.instanceMatrix.needsUpdate = true;
  pulsing.forEach((h, k) => (h.material.opacity = 0.42 + 0.25 * Math.sin(t * 2.2 + k)));
  placeLabels(first);
  first = false;
});
