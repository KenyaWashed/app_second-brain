// Option E3: E2's constellation in a cyber-brutalist language. Everything is built from one voxel unit,
// aligned to one grid: concrete monolith core, pixel-eroded branches, square beams, dashed survey lines.
// All motion runs in the vertex shaders from a single clock, so any moment can be rendered with ?t=<seconds>.
// URL options: theme=dark|light, t=<freeze at second>, dense=1.

import { THREE, setupPersp, buildGraph, seeded } from "../common3d.js";

const Q = new URLSearchParams(location.search);
const LIGHT = Q.get("theme") === "light";
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const U = 10.5; // the voxel unit; every block is a multiple of it
const BEAM = { spoke: 5.6, group: 4.0, leaf: 2.3, cross: 0.8 };
const T_END = 6.4; // intro length in seconds

const C = LIGHT
  ? { bg: "#f3f3f1", ink: "#0d0d10", line: "#0d0d10", violet: "#8455f6", lime: "#d2fb2e", tones: ["#17171a", "#2a2a2e", "#4a4a4f", "#77777c", "#a9a9ac", "#d0d0d0"],
      job: "#2f7dff", learn: "#d94fe6", research: "#7c4dff", personal: "#ffb300", comp: "#2fb457", notice: "#ff4f52", news: "#00b99b", ai: "#8455f6" }
  : { bg: "#0a0a0f", ink: "#f1f1ee", line: "#b9b6d6", violet: "#8c6cff", lime: "#d2fb2e", tones: ["#34343d", "#4b4b55", "#6c6c77", "#96969f", "#c2c2c6", "#ecece9"],
      job: "#4ea4ff", learn: "#e277ff", research: "#a08bff", personal: "#ffc933", comp: "#4fd06f", notice: "#ff6b70", news: "#2fe0bd", ai: "#8c6cff" };
const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
const rgb = (hex) => { const c = new THREE.Color(hex).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const V = (...a) => new THREE.Vector3(...a);

const { renderer, scene, camera, controls } = setupPersp({ fov: 24, pos: [0, 500, 900], autoRotate: 0 });
document.body.style.background = C.bg;

const graph = buildGraph();
const { nodes, edges, core, ai } = graph;
const parent = new Map();
for (const [a, b, cross] of edges) if (!cross) parent.set(b, a);
const kids = (n) => nodes.filter((m) => parent.get(m) === n);
const branches = graph.clusters.map((c) => nodes.find((n) => n.id === c.id));
const leavesOf = (id) => nodes.filter((n) => n.level === 3 && n.cluster === id);
for (const b of branches) { const l = leavesOf(b.id); b.pct = l.length ? l.filter((n) => n.status === 2).length / l.length : 0; }

// ---------------------------------------------------------------- layout: a ring, snapped to the voxel grid
const RAD = { 0: U * 7.6, 1: U * 3.3, 2: U * 1.9, 3: U * 0.95 };
(function layout() {
  const slots = [ai, ...branches], RING = nodes.length > 120 ? 350 : 285;
  const weight = (b) => (b.cluster === "ai" ? 0.55 : 0.8 + 0.3 * Math.sqrt(nodes.filter((n) => n.level > 1 && n.cluster === b.cluster).length / 6));
  const total = slots.reduce((s, b) => s + weight(b), 0);
  let turn = Math.PI * 0.32 - (weight(ai) / total) * Math.PI;
  for (const n of nodes) n.r = RAD[n.level];
  core.p = V(0, 0, 0);
  slots.forEach((b, i) => {
    const slice = (weight(b) / total) * Math.PI * 2, a = turn + slice / 2;
    turn += slice;
    b.out = V(Math.cos(a), 0, Math.sin(a));
    b.p = b.out.clone().multiplyScalar(b === ai ? RING * 0.74 : RING).setY(b === ai ? -34 : i % 2 ? 22 : -26);
    b.home = b.p.clone();
    const gs = kids(b);
    gs.forEach((g, gi) => {
      const spread = gs.length > 1 ? (gi / (gs.length - 1) - 0.5) * Math.min(1.9, 0.75 * gs.length) : 0;
      const d = b.out.clone().applyAxisAngle(V(0, 1, 0), spread);
      d.y = gi % 2 ? 0.46 : -0.16;
      g.dir = d.normalize();
      const ls = kids(g);
      g.reach = Math.max(42, 15.5 * Math.sqrt(ls.length));
      g.p = b.p.clone().addScaledVector(g.dir, (gs.length > 2 && gi % 2 ? 84 : 56) + g.reach);
      g.home = g.p.clone();
      ls.forEach((l, k) => {
        const y = 1 - ((k + 0.5) / ls.length) * 1.7, th = k * 2.39996 + seeded(l.id)() * 0.8, s = Math.sqrt(Math.max(0, 1 - y * y));
        l.p = g.p.clone().addScaledVector(V(s * Math.cos(th), y, s * Math.sin(th)).addScaledVector(g.dir, 0.6).normalize(), g.reach * (0.9 + seeded("r" + l.id)() * 0.3));
      });
    });
  });
  const d = V(), hold = [0, 0.15, 0.5, 1];
  for (let it = 0; it < 240; it++) {
    for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
      const a = nodes[i], b = nodes[j], min = a.r + b.r + (a.level === 3 && b.level === 3 ? 7 : 13);
      d.subVectors(a.p, b.p);
      const L = d.length() || 1;
      if (L >= min) continue;
      d.multiplyScalar((((min - L) / L) * 0.5) / (hold[a.level] + hold[b.level]));
      a.p.addScaledVector(d, hold[a.level]); b.p.addScaledVector(d, -hold[b.level]);
    }
    for (const n of nodes) {
      if (n.home) n.p.lerp(n.home, 0.05);
      if (n.level === 3) { const g = parent.get(n); d.subVectors(n.p, g.p); const L = d.length() || 1; n.p.addScaledVector(d, ((g.reach - L) / L) * 0.06); }
    }
  }
  const snap = U / 2;
  for (const n of nodes) if (n !== core) n.p.set(Math.round(n.p.x / snap) * snap, Math.round(n.p.y / snap) * snap, Math.round(n.p.z / snap) * snap);
})();
const floorY = Math.min(-U * 6.5, ...nodes.map((n) => n.p.y - n.r)) - 26;

// When each node starts to build. Edges start a little earlier than the node they lead to.
branches.concat(ai).forEach((b, i) => (b.at = 2.7 + i * 0.12));
nodes.filter((n) => n.level === 2).forEach((n) => (n.at = parent.get(n).at + 0.85 + seeded("at" + n.id)() * 0.35));
nodes.filter((n) => n.level === 3).forEach((n) => (n.at = parent.get(n).at + 0.55 + seeded("at" + n.id)() * 0.5));
core.at = 0.35;

// ---------------------------------------------------------------- voxels
const KIND = { concrete: 0, solid: 1, grid: 2, ghost: 3, data: 4 };
const vox = []; // { p, s:[x,y,z], from, color, kind, seed, at, mode, node }  mode: 0 fixed, 1 core layer, 2 breathing pixel
const AXES = [V(1, 0, 0), V(-1, 0, 0), V(0, 1, 0), V(0, 0, 1), V(0, 0, -1)];
const put = (node, p, o) => vox.push({ node, p, s: [U, U, U], from: V(), kind: 0, seed: 0, at: node.at, mode: 0, dir: V(), ...o });

// Core: an eroded concrete tower. Tone runs in horizontal strata, like shuttered concrete.
const CX = 8, CY = 12, CZ = 8;
const coreCells = new Set();
{
  const r = seeded("monolith-7"), strata = [2, 1, 3, 1, 0, 0, 1, 2, 0, 3, 4, 5];
  for (let y = 0; y < CY; y++) for (let x = 0; x < CX; x++) for (let z = 0; z < CZ; z++) {
    const ex = Math.min(x, CX - 1 - x), ez = Math.min(z, CZ - 1 - z), ey = Math.min(y, CY - 1 - y);
    const rim = (ex === 0) + (ez === 0) + (ey === 0), h = r(), h2 = r(), h3 = r();
    if (rim === 3 || (rim === 2 && h < 0.42) || (rim === 1 && h < 0.075)) continue;
    if (y > 8 && x < 3 && z > 4 && h < 0.75) continue; // a big bite out of one corner
    if (ex > 1 && ez > 1 && ey > 1) continue; // hidden inside
    coreCells.add([x, y, z].join());
    let tone = strata[y] + (h2 > 0.82 ? 1 : h2 < 0.14 ? -1 : 0), kind = h3 > 0.84 ? KIND.grid : h3 < 0.09 ? KIND.data : KIND.concrete;
    let color = C.tones[Math.max(0, Math.min(5, tone))];
    if (y < 2 && h2 > 0.5) { color = C.violet; kind = KIND.solid; }
    else if (rim > 0 && h3 > 0.955) { color = C.lime; kind = KIND.solid; }
    else if (rim > 0 && h3 > 0.91) { color = C.violet; kind = KIND.solid; }
    const side = AXES[Math.floor(r() * AXES.length)];
    put(core, V(x - (CX - 1) / 2, y - (CY - 1) / 2, z - (CZ - 1) / 2).multiplyScalar(U), {
      color, kind, seed: h, mode: 1, layer: y, from: side.clone().multiplyScalar(U * (6 + Math.floor(r() * 16))), at: core.at + y * 0.13 + r() * 0.7,
    });
  }
  // Pixels that broke off: they slide out from a wall and back.
  for (let k = 0; k < 46; k++) {
    const side = [0, 1, 3, 4][Math.floor(r() * 4)], n = AXES[side], y = Math.floor(r() * CY), a = Math.floor(r() * CX), gap = r() < 0.6 ? 0 : 1 + Math.floor(r() * 2);
    const p = n.x ? V(n.x * (CX / 2 + 0.5 + gap), y - (CY - 1) / 2, a - (CZ - 1) / 2) : V(a - (CX - 1) / 2, y - (CY - 1) / 2, n.z * (CZ / 2 + 0.5 + gap));
    const h = r(), color = h < 0.42 ? C.violet : h < 0.62 ? C.lime : C.tones[Math.floor(r() * 5)];
    put(core, p.multiplyScalar(U), { color, kind: h < 0.62 ? KIND.solid : h < 0.8 ? KIND.ghost : KIND.concrete, seed: r(), mode: 2, dir: n.clone(), from: n.clone().multiplyScalar(U * 18), at: core.at + 1.5 + r() * 0.8 });
  }
}
// Branches: a 4x4x4 block. The coloured part, filled from the bottom, is the share of finished work.
for (const b of branches) {
  const r = seeded("branch" + b.id), cells = [];
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) {
    const rim = (x % 3 === 0) + (y % 3 === 0) + (z % 3 === 0), h = r();
    if (rim === 0 || (rim === 3 && h < 0.4) || (rim === 2 && h < 0.09)) continue;
    cells.push({ x, y, z, o: y + r() * 0.9 });
  }
  cells.sort((a, c) => a.o - c.o);
  const full = Math.round(cells.length * b.pct);
  cells.forEach((c, i) => {
    const h = r(), on = i < full;
    put(b, b.p.clone().add(V(c.x - 1.5, c.y - 1.5, c.z - 1.5).multiplyScalar(U)), {
      color: on ? C[b.id] : C.tones[Math.min(5, Math.floor(h * 3) + (c.y === 3 ? 2 : LIGHT ? 0 : 1))], kind: on ? KIND.solid : h > 0.8 ? KIND.grid : h < 0.1 ? KIND.data : KIND.concrete,
      seed: h, at: b.at + c.y * 0.09 + r() * 0.35, from: AXES[Math.floor(r() * 5)].clone().multiplyScalar(U * (4 + Math.floor(r() * 8))),
    });
  });
  // Loose pixels carry the branch colour, so a branch with nothing finished still shows who it is.
  for (let k = 0; k < 9; k++) {
    const side = [0, 1, 2, 3, 4][Math.floor(r() * 5)], n = AXES[side], a = Math.floor(r() * 4) - 1.5, c = Math.floor(r() * 4) - 1.5;
    const off = n.x ? V(n.x * 2.5, a, c) : n.y ? V(a, 2.5, c) : V(a, c, n.z * 2.5);
    put(b, b.p.clone().addScaledVector(off, U), { color: C[b.id], kind: KIND.solid, seed: r(), mode: 2, dir: n.clone(), from: n.clone().multiplyScalar(U * 10), at: b.at + 0.5 + r() * 0.4 });
  }
}
// The AI station: three slabs, like a server rack.
for (let k = 0; k < 3; k++) for (let x = 0; x < 5; x++) for (let z = 0; z < 5; z++) {
  const h = seeded("ai" + k + x + z)();
  if ((x % 4 === 0 && z % 4 === 0) || h < 0.05) continue;
  put(ai, ai.p.clone().add(V((x - 2) * U, (k - 1) * U * 1.75, (z - 2) * U)), {
    color: h > 0.9 ? C.lime : k === 1 ? C.violet : C.tones[k === 2 ? 4 : 1], kind: h > 0.9 || k === 1 ? KIND.solid : h > 0.5 ? KIND.data : KIND.grid,
    s: [U, U * 0.8, U], seed: h, at: ai.at + k * 0.16 + h * 0.2, from: V(0, U * 10, 0),
  });
}
// Groups: 2x2x2 with one half in colour. Leaves: one voxel, or a flat tile for an idea.
const focus = [];
for (const n of nodes) {
  if (n.level === 2) {
    const r = seeded("g" + n.id), skip = Math.floor(r() * 8);
    for (let i = 0; i < 8; i++) {
      if (i === skip && i > 3) continue;
      const h = r(), on = (i + (i >> 1) + (i >> 2)) % 2 === 0;
      put(n, n.p.clone().add(V((i & 1) - 0.5, (i >> 2) - 0.5, ((i >> 1) & 1) - 0.5).multiplyScalar(U)), {
        color: on ? C[n.cluster] : C.tones[LIGHT ? Math.floor(h * 3) : 2 + Math.floor(h * 3)], kind: on ? KIND.solid : KIND.concrete, seed: h, at: n.at + h * 0.3, from: AXES[Math.floor(r() * 5)].clone().multiplyScalar(U * 6),
      });
    }
  }
  if (n.level === 3) {
    const idea = n.type === "Ý tưởng", s = U * 1.18;
    put(n, n.p, {
      s: idea ? [s * 1.7, s * 0.32, s * 1.7] : [s, s, s], seed: seeded(n.id)(), from: V(0, U * 5, 0),
      color: n.status === 1 ? C.lime : C[n.cluster], kind: n.status === 2 ? KIND.ghost : idea ? KIND.grid : KIND.solid,
    });
    if (n.status === 1) focus.push(n);
  }
}

const uni = {
  uT: { value: 0 }, uHover: { value: -1 }, uPush: { value: 0 }, uU: { value: U }, uFloor: { value: floorY },
  uBg: { value: V(...rgb(C.bg)) }, uInk: { value: V(...rgb(C.ink)) }, uViolet: { value: V(...rgb(C.violet)) }, uLime: { value: V(...rgb(C.lime)) },
  uFog: { value: new THREE.Vector2(1000, 2400) }, uLight: { value: LIGHT ? 1 : 0 }, uPx: { value: renderer.getPixelRatio() },
};
const NOISE = /* glsl */ `
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h2(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
  float bayer(vec2 p) { p = floor(mod(p, 4.0)); vec2 a = mod(p, 2.0), b = floor(p / 2.0);
    float m1 = a.x * 2.0 + a.y * 3.0 - 4.0 * a.x * a.y, m2 = b.x * 2.0 + b.y * 3.0 - 4.0 * b.x * b.y; return (m1 * 4.0 + m2 + 0.5) / 16.0; }`;

const cube = new THREE.BoxGeometry(1, 1, 1);
function instanced(mat, count, attrs) {
  const g = new THREE.InstancedBufferGeometry();
  g.index = cube.index; for (const k of ["position", "normal", "uv"]) g.setAttribute(k, cube.attributes[k]);
  for (const [k, [size, data]] of Object.entries(attrs)) g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(data), size));
  g.instanceCount = count;
  const m = new THREE.Mesh(g, mat);
  m.frustumCulled = false;
  scene.add(m);
  return m;
}
const nodeIndex = new Map(nodes.map((n, i) => [n, i]));
const voxMat = new THREE.ShaderMaterial({
  uniforms: uni,
  vertexShader: /* glsl */ `
    attribute vec3 iP, iS, iFrom, iC, iDir, iCen; attribute vec4 iFx, iFy; // iFx: kind, seed, start, mode; iFy: node, layer
    uniform float uT, uU, uHover, uPush; uniform vec2 uFog;
    varying vec3 vC, vN, vR; varying vec2 vUv, vSz; varying vec4 vFx; varying float vDepth, vScan, vNew;
    ${NOISE}
    void main() {
      float k = clamp((uT - iFx.z) / 0.62, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 4.0);
      vec3 p = iP + iFrom * (1.0 - e);
      // Core layers slide out like drawers, one axis at a time, hold, then lock back.
      vScan = 0.0;
      if (iFx.w > 0.5 && iFx.w < 1.5) {
        float t = max(uT - 4.2, 0.0) / 4.4 + h1(iFy.y + 3.0), cyc = floor(t), f = fract(t);
        float on = step(0.56, h1(cyc * 7.0 + iFy.y * 13.0)) * step(4.2, uT);
        float a = on * (smoothstep(0.05, 0.16, f) - smoothstep(0.62, 0.73, f));
        float dirn = h1(cyc + iFy.y * 5.0), amt = uU * (1.0 + floor(h1(cyc * 3.0 + iFy.y) * 2.0));
        p += (dirn < 0.25 ? vec3(1, 0, 0) : dirn < 0.5 ? vec3(-1, 0, 0) : dirn < 0.75 ? vec3(0, 0, 1) : vec3(0, 0, -1)) * a * amt;
        float line = mod(max(uT - 2.8, 0.0) * 3.4, 20.0) - 1.0;
        vScan = step(abs(iFy.y - floor(line)), 0.1) * step(2.8, uT);
      }
      if (iFx.w > 1.5) { // loose pixels step in and out
        float f = fract(uT * 0.13 + iFx.y), a = smoothstep(0.1, 0.18, f) + smoothstep(0.34, 0.42, f) - 2.0 * smoothstep(0.78, 0.9, f);
        p += iDir * uU * a * e * step(0.3, iFx.y);
      }
      float hov = step(abs(iFy.x - uHover), 0.5) * uPush;
      p += (p - iCen) * hov * 0.42;
      vNew = 1.0 - smoothstep(0.55, 1.0, (uT - iFx.z) / 0.95);
      float s = step(0.001, k) * (0.25 + 0.75 * smoothstep(0.0, 0.5, k));
      vec3 w = p + position * iS * s * 0.985;
      vN = normal; vC = iC; vFx = iFx; vUv = uv; vR = iP + position * iS;
      vSz = abs(normal.x) > 0.5 ? iS.zy : abs(normal.y) > 0.5 ? iS.xz : iS.xy;
      vec4 mv = viewMatrix * vec4(w, 1.0); vDepth = -mv.z;
      gl_Position = projectionMatrix * mv;
    }`,
  fragmentShader: /* glsl */ `
    uniform float uT, uLight, uFloor, uPx; uniform vec3 uBg, uInk, uViolet, uLime; uniform vec2 uFog;
    varying vec3 vC, vN, vR; varying vec2 vUv, vSz; varying vec4 vFx; varying float vDepth, vScan, vNew;
    ${NOISE}
    float grid(vec2 p, float w) { vec2 g = abs(fract(p - 0.5) - 0.5), a = fwidth(p); vec2 l = 1.0 - smoothstep(a * w, a * (w + 1.0), g); return max(l.x, l.y); }
    void main() {
      vec2 px = vUv * vSz, d = min(px, vSz - px), aa = fwidth(px);
      float edge = 1.0 - min(smoothstep(aa.x * 0.6, aa.x * 1.6, d.x), smoothstep(aa.y * 0.6, aa.y * 1.6, d.y));
      vec2 q = abs(vN.x) > 0.5 ? vR.zy : abs(vN.y) > 0.5 ? vR.xz : vR.xy;
      float sh = abs(vN.y) > 0.5 ? 1.0 : abs(vN.x) > 0.5 ? 0.74 : 0.50;
      float solid = step(0.5, vFx.x) * step(vFx.x, 1.5), ghost = step(2.5, vFx.x) * step(vFx.x, 3.5);
      vec3 c = vC;
      if (solid < 0.5) { // concrete: pour marks, stains and pinholes run across block joints
        float n = vn(q * vec2(0.05, 0.16)) * 0.5 + vn(q * 0.45) * 0.3 + vn(q * 1.9) * 0.2;
        c *= 0.70 + 0.62 * n;
        c *= 1.0 - 0.45 * step(0.985, h2(floor(q * 1.3)));
      } else c *= 0.95 + 0.08 * vn(q * 1.2);
      c *= solid > 0.5 ? mix(sh, 1.0, 0.34) : sh * 1.12;
      // Print grain: the shaded faces break into an ordered dither instead of a smooth gradient.
      float low = clamp((vR.y - uFloor) / 190.0, 0.0, 1.0), dk = (1.0 - sh) * 0.62 + (1.0 - low) * 0.20;
      c *= 1.0 - mix(0.20, 0.30, uLight) * step(bayer(gl_FragCoord.xy / max(1.0, floor(uPx * 1.0))), dk);
      vec3 mark = mix(vec3(1.0), uInk, uLight * step(0.45, dot(vC, vec3(0.333))));
      if (vFx.x > 1.5 && vFx.x < 2.5) c = mix(c, mark, grid(px / vSz * 5.0, 0.2) * 0.34);
      if (vFx.x > 3.5) { // data: rows of bits that rewrite themselves
        vec2 cell = floor(px / vSz * vec2(9.0, 9.0)); float row = mod(cell.y, 2.0);
        float bit = step(0.45, h2(cell + floor(uT * 5.0 + vFx.y * 9.0) * step(0.8, h1(cell.y + vFx.y)) + vFx.y * 40.0));
        c = mix(c, mark, bit * row * 0.75 * step(0.5, cell.x) * step(cell.x, 7.5));
      }
      if (ghost > 0.5) { // finished: hollow, hatched
        float ht = step(0.80, fract((px.x + px.y) / 2.6));
        c = mix(uBg, vC, 0.10 + ht * 0.42 * step(abs(vN.y), 0.5));
      }
      vec3 ec = ghost > 0.5 ? vC : mix(c * 0.42, vec3(1.0), 0.10 + 0.22 * (1.0 - uLight));
      c = mix(c, ec, edge * (ghost > 0.5 ? 1.0 : 0.72));
      float pick = h1(vFx.y * 37.0 + 1.0); // on arrival some blocks flash lime, some violet, the rest land in their own colour
      c = mix(c, (pick < 0.24 ? uLime : uViolet) * (0.6 + 0.4 * sh), vNew * step(pick, 0.40));
      c = mix(c, uViolet * (0.55 + 0.6 * sh), vScan * 0.62);
      c = mix(c, uBg, smoothstep(uFog.x, uFog.y, vDepth) * 0.8);
      gl_FragColor = vec4(c, 1.0);
    }`,
});
instanced(voxMat, vox.length, {
  iP: [3, vox.flatMap((v) => v.p.toArray())], iS: [3, vox.flatMap((v) => v.s)], iFrom: [3, vox.flatMap((v) => v.from.toArray())],
  iC: [3, vox.flatMap((v) => rgb(v.color))], iDir: [3, vox.flatMap((v) => v.dir.toArray())], iCen: [3, vox.flatMap((v) => v.node.p.toArray())],
  iFx: [4, vox.flatMap((v) => [v.kind, v.seed, v.at, v.mode])], iFy: [4, vox.flatMap((v) => [nodeIndex.get(v.node), v.layer ?? -1, 0, 0])],
});

// ---------------------------------------------------------------- beams and the packets that run on them
{
  const it = [];
  edges.forEach(([a, b, cross], i) => {
    const w = cross ? BEAM.cross : a.level === 0 ? BEAM.spoke : a.level === 1 ? BEAM.group : BEAM.leaf, L = a.p.distanceTo(b.p), r = seeded("beam" + i);
    const base = { a: a.p, b: b.p, w, L, ca: a.level === 0 || cross ? C.tones[LIGHT ? 0 : 4] : C[a.cluster], cb: C[b.cluster], at: b.at - 0.55, dim: cross ? 0.35 : b.status === 2 ? 0.45 : 1 };
    it.push({ ...base, mode: 0, seed: r() });
    const many = cross ? 0 : a.level === 0 ? 3 : a.level === 1 ? 1 : b.status === 1 ? 1 : 0;
    for (let k = 0; k < many; k++) it.push({ ...base, mode: 1, seed: (k + r() * 0.5) / Math.max(1, many), cb: b.status === 1 || k === 1 ? C.lime : k === 2 ? C.violet : C[b.cluster], w: w * 1.9 });
  });
  instanced(new THREE.ShaderMaterial({
    uniforms: uni,
    vertexShader: /* glsl */ `
      attribute vec3 iA, iB, iCa, iCb; attribute vec4 iFx, iFy; // iFx: width, length, start, mode; iFy: seed, strength
      uniform float uT; varying vec3 vCa, vCb, vN; varying float vAlong, vDepth, vMode, vL, vK, vW; varying vec2 vUv; varying float vSeed;
      void main() {
        vec3 dir = normalize(iB - iA), up = abs(dir.y) > 0.97 ? vec3(1, 0, 0) : vec3(0, 1, 0), sx = normalize(cross(up, dir)), sy = cross(dir, sx);
        float grow = clamp((uT - iFx.z) / 0.6, 0.0, 1.0); grow = 1.0 - pow(1.0 - grow, 3.0);
        float along = (position.z + 0.5) * grow * iFx.y, size = iFx.x * step(0.001, grow);
        if (iFx.w > 0.5) { // packets advance in ticks: jump, wait, jump
          float p = fract(uT * 34.0 / iFx.y + iFy.x) * floor(iFx.y / 14.0), tick = floor(p) + smoothstep(0.0, 0.45, fract(p));
          along = tick * 14.0 + position.z * size; size *= step(1.0, grow);
        }
        vec3 w = iA + dir * along + (sx * position.x + sy * position.y) * size;
        vAlong = along; vL = iFx.y; vMode = iFx.w; vCa = iCa; vCb = iCb; vK = iFy.y; vSeed = iFy.x; vUv = uv; vW = iFx.x;
        vN = sx * normal.x + sy * normal.y + dir * normal.z;
        vec4 mv = viewMatrix * vec4(w, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uBg; uniform vec2 uFog; uniform float uLight;
      varying vec3 vCa, vCb, vN; varying float vAlong, vDepth, vMode, vL, vK, vW; varying vec2 vUv; varying float vSeed;
      ${NOISE}
      void main() {
        float sh = 0.62 + 0.38 * clamp(vN.y, 0.0, 1.0) + 0.14 * abs(vN.x);
        vec3 c = vCb;
        if (vMode < 0.5) { // the colour of one end eats into the other, pixel by pixel
          float cell = floor(vAlong / (vW * 0.55)), t = smoothstep(0.22, 0.72, vAlong / vL);
          c = mix(vCa, vCb, step(h2(vec2(cell, vSeed * 50.0)), t));
          c *= 0.90 + 0.10 * step(0.12, fract(vAlong / 14.0));
        }
        c = mix(uBg, c * sh, vK);
        c = mix(c, uBg, smoothstep(uFog.x, uFog.y, vDepth) * 0.8);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }), it.length, {
    iA: [3, it.flatMap((e) => e.a.toArray())], iB: [3, it.flatMap((e) => e.b.toArray())], iCa: [3, it.flatMap((e) => rgb(e.ca))], iCb: [3, it.flatMap((e) => rgb(e.cb))],
    iFx: [4, it.flatMap((e) => [e.w, e.L, e.at, e.mode])], iFy: [4, it.flatMap((e) => [e.seed, e.dim, 0, 0])],
  });
}

// ---------------------------------------------------------------- hatched shadows on the floor
{
  const it = nodes.filter((n) => n.level < 3).map((n) => ({ n, s: n.level === 0 ? U * CX : n.level === 1 ? U * (n === ai ? 5 : 4) : U * 2 }));
  const m = instanced(new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: /* glsl */ `attribute vec4 iQ; uniform float uT, uFloor; varying vec2 vP; varying float vK, vTop;
      void main() { vK = smoothstep(0.0, 0.8, uT - iQ.w); vTop = normal.y; vec3 w = vec3(iQ.x, uFloor + 0.4, iQ.y) + vec3(position.x, 0.0, position.z) * iQ.z * 1.25 + vec3(iQ.z, 0.0, -iQ.z) * 0.22; vP = w.xz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); }`,
    fragmentShader: /* glsl */ `uniform vec3 uInk; uniform float uLight; varying vec2 vP; varying float vK, vTop;
      void main() { if (vTop < 0.5) discard; float f = (vP.x + vP.y) / 6.5, a = fwidth(f); float l = 1.0 - smoothstep(0.13, 0.13 + a, abs(fract(f) - 0.5)); gl_FragColor = vec4(uInk, l * vK * mix(0.20, 0.42, uLight)); }`,
  }), it.length, { iQ: [4, it.flatMap(({ n, s }) => [n.p.x, n.p.z, s, n.at])] });
  m.renderOrder = -3;
}

// ---------------------------------------------------------------- floor: survey grid with + marks
{
  const mat = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false,
    vertexShader: "varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: /* glsl */ `
      uniform vec3 uInk, uViolet; uniform float uT, uLight; varying vec2 vP;
      ${NOISE}
      void main() {
        float S = 84.0, r = length(vP); vec2 g = abs(fract(vP / S - 0.5) - 0.5) * S, aa = fwidth(vP);
        vec2 l = 1.0 - smoothstep(aa * 0.4, aa * 1.4, g);
        float dash = max(l.x * step(0.5, fract(vP.y / 7.0)), l.y * step(0.5, fract(vP.x / 7.0)));
        vec2 b = 1.0 - smoothstep(aa * 0.5, aa * 1.5, g);
        float plus = max(b.x * step(g.y, 4.5), b.y * step(g.x, 4.5));
        float reveal = step(r, uT * 620.0), fade = 1.0 - smoothstep(260.0, 760.0, r);
        float h = h2(floor(vP / S * 4.0)), lit = step(0.985, h) * step(0.5, fract(h * 91.0 + uT * 0.15));
        float wave = (1.0 - smoothstep(0.0, 46.0, abs(r - uT * 620.0))) * step(uT, 2.0);
        vec3 c = mix(uInk, uViolet, max(lit, wave));
        float a = max(max(dash * mix(0.12, 0.20, uLight), plus * mix(0.42, 0.62, uLight)), max(lit * 0.32, wave * dash));
        gl_FragColor = vec4(c, a * reveal * fade);
      }`,
  });
  const f = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), mat);
  f.rotation.x = -Math.PI / 2; f.position.y = floorY; f.renderOrder = -5;
  scene.add(f);
}

// ---------------------------------------------------------------- survey lines: core frame and drop lines
{
  const P = [], A = [];
  const seg = (a, b, at) => { const L = a.distanceTo(b); P.push(...a.toArray(), ...b.toArray()); A.push(0, at, L, at); };
  const hx = U * (CX / 2 + 3), hy = U * (CY / 2 + 1.5), top = hy, bot = floorY;
  const cs = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, z]) => [x * hx, z * hx]);
  cs.forEach(([x, z], i) => { const [x2, z2] = cs[(i + 1) % 4]; seg(V(x, bot, z), V(x, top, z), 0.3 + i * 0.12); seg(V(x, top, z), V(x2, top, z2), 0.8 + i * 0.12); seg(V(x, bot, z), V(x2, bot, z2), 0.2 + i * 0.12); });
  for (const n of nodes) if (n.level === 1 || n.level === 2) seg(n.p.clone(), V(n.p.x, floorY, n.p.z), n.at + 0.2);
  const cross = (p, s, at) => { for (const a of [V(s, 0, 0), V(0, s, 0), V(0, 0, s)]) { P.push(...p.clone().sub(a).toArray(), ...p.clone().add(a).toArray()); A.push(-1, at, -1, at); } };
  cs.forEach(([x, z], i) => { cross(V(x, top, z), 6, 1 + i * 0.12); cross(V(x, bot, z), 6, 0.3 + i * 0.12); });
  for (const n of nodes) if (n.level === 1 || n.level === 2) cross(V(n.p.x, floorY, n.p.z), n.level === 1 ? 6 : 4, n.at + 0.3);
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute("aD", new THREE.Float32BufferAttribute(A, 2));
  const m = new THREE.LineSegments(g, new THREE.ShaderMaterial({
    uniforms: { ...uni, uLine: { value: V(...rgb(C.line)) } }, transparent: true, depthWrite: false,
    vertexShader: "attribute vec2 aD; varying vec2 vD; void main(){ vD = aD; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
    fragmentShader: `uniform vec3 uLine; uniform float uT; varying vec2 vD;
      void main(){ float t = uT - vD.y; if (t < 0.0) discard; if (vD.x < 0.0) { gl_FragColor = vec4(uLine, 0.95); return; } if (vD.x > t * 260.0 || fract(vD.x / 6.0) > 0.55) discard; gl_FragColor = vec4(uLine, 0.55); }`,
  }));
  m.frustumCulled = false;
  scene.add(m);
}

await Promise.all([`400 40px "Anton"`, `600 14px "IBM Plex Mono"`, `500 12px "IBM Plex Mono"`].map((f) => document.fonts.load(f, "KENYAWASHED ẠếộTrạm").catch(() => {})));

// ---------------------------------------------------------------- HUD and labels (DOM)
document.getElementById("cap").innerHTML = ""; document.getElementById("legend").innerHTML = "";
document.querySelectorAll(".corner").forEach((e) => e.remove());
const css = document.createElement("style");
css.textContent = `
  .l { position: fixed; left: 0; top: 0; pointer-events: none; font: 600 13px/1 ${MONO}; white-space: nowrap; will-change: transform; transition: opacity .18s steps(3); opacity: 0; }
  .l0 { background: ${C.violet}; color: ${LIGHT ? "#fff" : "#0a0a0f"}; padding: 9px 13px; font-size: 16px; letter-spacing: .04em; }
  .l1 { background: ${C.ink}; color: ${C.bg}; display: flex; align-items: stretch; } .l1 i { width: 9px; background: var(--c); } .l1 b { padding: 7px 9px 7px; font-weight: 600; letter-spacing: .02em; } .l1 s { text-decoration: none; padding: 7px 8px; border-left: 1px solid ${LIGHT ? "#55555a" : "#a5a5a8"}; font-weight: 500; }
  .l2 { font-size: 11.5px; font-weight: 500; color: ${C.ink}; background: ${C.bg}; padding: 4px 6px; border-bottom: 2px solid var(--c); }
  .hud { position: fixed; font: 500 11px/1.7 ${MONO}; color: ${C.ink}; }
  #title { left: 36px; top: 30px; } #title h1 { font: 400 58px/.98 "Anton", Impact, sans-serif; margin: 8px 0 10px; letter-spacing: .005em; text-transform: uppercase; } #title em { font-style: normal; color: ${C.violet}; }
  #xyz { background: ${C.lime}; color: #0d0d10; padding: 10px 14px; right: 36px; top: 30px; font-size: 12px; min-width: 104px; }
  #key { left: 36px; bottom: 30px; display: grid; grid-template-columns: auto auto; gap: 5px 10px; align-items: center; } #key span { width: 11px; height: 11px; display: block; box-sizing: border-box; }
  #btn { right: 36px; bottom: 30px; display: flex; gap: 8px; } #btn button { all: unset; cursor: pointer; background: ${C.ink}; color: ${C.bg}; padding: 9px 13px; font: 600 11px/1 ${MONO}; } #btn button:hover, #btn button:focus-visible { background: ${C.violet}; color: #fff; }
  #tip { position: fixed; display: none; pointer-events: none; max-width: 320px; padding: 8px 11px; background: ${C.lime}; color: #0d0d10; font: 600 12px/1.45 ${MONO}; transform: translate(16px,16px); z-index: 9; }`;
document.head.append(css);
const el = (cls, id, html) => { const e = document.createElement("div"); e.className = cls; if (id) e.id = id; e.innerHTML = html; document.body.append(e); return e; };
el("hud", "title", `<em>/E3</em> OPTION<h1>Cyber<br>brutalism</h1>`);
const xyz = el("hud", "xyz", "");
el("hud", "key", `<span style="background:${C.lime}"></span>Đang làm<span style="background:${C.violet}"></span>Chưa làm (màu theo nhánh)<span style="border:1px solid ${C.violet};background:repeating-linear-gradient(135deg,${C.violet} 0 1px,transparent 1px 4px)"></span>Đã xong<span style="background:${C.violet};height:4px"></span>Ý tưởng`);
const btn = el("hud", "btn", `<button id="re">Phát lại</button><button id="th">Nền ${LIGHT ? "tối" : "sáng"}</button>`);
const tip = el("", "tip", "");

const labels = nodes.filter((n) => n.level <= 2).map((n) => {
  const e = el(`l l${n.level}`, "", n.level === 0 ? "" : n.level === 1 ? `<i></i><b></b>${n === ai ? "" : `<s>${Math.round(n.pct * 100)}%</s>`}` : "");
  e.style.setProperty("--c", C[n.cluster]);
  const t = n.level === 1 ? e.querySelector("b") : e;
  t.textContent = n.label;
  return { n, e, t, w: 0, h: 0, shown: null, lift: n.level === 0 ? U * 8.2 : n.level === 1 ? U * 3.9 : U * 2.3 };
});
const measure = () => labels.forEach((l) => { l.w = l.e.offsetWidth; l.h = l.e.offsetHeight; });
measure();
const GLYPHS = "/\\_+#01<>=X";
const v = V();
function placeLabels(t) {
  const W = innerWidth, H = innerHeight, taken = [];
  for (const l of labels) l.d = camera.position.distanceTo(l.n.p);
  labels.sort((a, b) => a.n.level - b.n.level || a.d - b.d);
  for (const l of labels) {
    v.copy(l.n.p); v.y += l.lift; v.project(camera);
    const x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H - l.h / 2, age = t - l.n.at - (l.n === core ? 2.3 : 0.45);
    const hit = age < 0 || taken.some((o) => Math.abs(o.x - x) < (o.w + l.w) / 2 + 4 && Math.abs(o.y - y) < (o.h + l.h) / 2 + 3);
    if (!hit) taken.push({ x, y, w: l.w, h: l.h });
    l.e.style.transform = `translate(${Math.round(x - l.w / 2)}px,${Math.round(y - l.h / 2)}px)`;
    l.e.style.opacity = hit ? 0 : 1;
    // Names decode from left to right as the block finishes.
    const done = Math.min(l.n.label.length, Math.floor(age * 26)), key = age > 1.4 ? -1 : Math.floor(t * 24);
    if (l.shown !== key) { l.shown = key; l.t.textContent = [...l.n.label].map((ch, i) => (i < done || ch === " " ? ch : GLYPHS[(i * 7 + key) % GLYPHS.length])).join(""); }
  }
}

// Square brackets that lock on to work in progress.
const brackets = focus.slice(0, 24).map((n) => {
  const g = new THREE.BufferGeometry(), P = [], s = 1, k = 0.36;
  for (const x of [-1, 1]) for (const y of [-1, 1]) P.push(x * s, y * s, 0, x * (s - k), y * s, 0, x * s, y * s, 0, x * s, y * (s - k), 0);
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3));
  const m = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: C.ink, depthTest: false, transparent: true }));
  m.position.copy(n.p); m.renderOrder = 20; m.userData.n = n; scene.add(m);
  return m;
});

// ---------------------------------------------------------------- camera
let fitDist = 1500;
const target = V(0, -14, 0), AZ = 33, EL = 35;
const sph = (az, elv, d) => V(Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)).multiplyScalar(d).add(target);
const rad = THREE.MathUtils.degToRad;
function fit() {
  const W = innerWidth, H = innerHeight;
  renderer.setSize(W, H, false);
  camera.aspect = W / H; camera.updateProjectionMatrix();
  let lo = 300, hi = 6000;
  for (let k = 0; k < 26; k++) {
    const mid = (lo + hi) / 2; let ok = true;
    for (const az of [AZ, AZ + 25]) {
      camera.position.copy(sph(rad(az), rad(EL), mid)); camera.lookAt(target); camera.updateMatrixWorld();
      for (const n of nodes) { v.copy(n.p).project(camera); if (Math.abs(v.x) > 0.92 || v.y > 0.84 || v.y < -0.86) ok = false; }
    }
    if (ok) hi = mid; else lo = mid;
  }
  fitDist = hi;
  controls.minDistance = 200; controls.maxDistance = hi * 2; controls.maxPolarAngle = Math.PI * 0.49;
  uni.uFog.value.set(hi * 0.95, hi * 1.9);
}
fit();
controls.target.copy(target);
addEventListener("resize", () => { fit(); measure(); });
/** Starts low and close on the monolith, then rises and pulls back while the graph grows, then drifts. */
function cameraAt(t) {
  const k = THREE.MathUtils.clamp((t - 1.0) / 4.6, 0, 1), e = k * k * k * (k * (6 * k - 15) + 10);
  const az = THREE.MathUtils.lerp(AZ - 58, AZ, e) + Math.min(t, 1.0) * 4 + Math.max(0, t - 4.4) * 1.9 - 4 * e;
  camera.position.copy(sph(rad(az), rad(THREE.MathUtils.lerp(9, EL, e)), THREE.MathUtils.lerp(fitDist * 0.36, fitDist, e)));
  camera.lookAt(target);
}

// ---------------------------------------------------------------- hover and controls
let free = false, start = performance.now(), hover = null;
const picks = new THREE.InstancedMesh(cube, new THREE.MeshBasicMaterial(), nodes.length);
nodes.forEach((n, i) => { const s = n.level === 0 ? [U * CX, U * CY, U * CZ] : [n.r * 1.35, n.r * 1.35, n.r * 1.35]; picks.setMatrixAt(i, new THREE.Matrix4().makeScale(...s).setPosition(n.p)); });
const ray = new THREE.Raycaster(), ptr = new THREE.Vector2(), cv = renderer.domElement;
cv.addEventListener("pointerdown", () => { if (uni.uT.value > T_END - 1) { free = true; controls.target.copy(target); } });
cv.addEventListener("wheel", () => { free = true; }, { passive: true });
cv.addEventListener("pointermove", (e) => {
  ptr.set((e.clientX / innerWidth) * 2 - 1, 1 - (e.clientY / innerHeight) * 2);
  ray.setFromCamera(ptr, camera);
  const hit = e.buttons || uni.uT.value < T_END ? null : ray.intersectObject(picks, false)[0];
  hover = hit ? nodes[hit.instanceId] : null;
  cv.style.cursor = hover ? "pointer" : "grab";
  tip.style.display = hover ? "block" : "none";
  if (!hover) return;
  const st = ["Chưa làm", "Đang làm", "Đã xong"][hover.status];
  tip.textContent = (hover.label || "Nút giả lập") + (hover.level === 3 && hover.cluster !== "news" ? ` · ${hover.type === "Ý tưởng" ? "Ý tưởng, " : ""}${st}` : "");
  tip.style.left = Math.min(e.clientX, innerWidth - 340) + "px"; tip.style.top = Math.min(e.clientY, innerHeight - 90) + "px";
});
btn.querySelector("#re").onclick = () => { start = performance.now(); free = false; hover = null; };
btn.querySelector("#th").onclick = () => { Q.set("theme", LIGHT ? "dark" : "light"); location.search = Q; };

function draw(t) {
  uni.uT.value = t;
  if (free) controls.update(); else cameraAt(t);
  camera.updateMatrixWorld();
  if (hover) uni.uHover.value = nodeIndex.get(hover);
  uni.uPush.value += ((hover ? 1 : 0) - uni.uPush.value) * 0.22;
  for (const b of brackets) {
    const a = t - b.userData.n.at - 0.5, k = THREE.MathUtils.clamp(a / 0.35, 0, 1);
    b.visible = a > 0; b.quaternion.copy(camera.quaternion);
    b.scale.setScalar(U * (1.35 + (1 - k) * 3 + (Math.floor(t * 1.6) % 2 ? 0.18 : 0)));
  }
  placeLabels(t);
  const p = camera.position, f = (n) => (n < 0 ? "-" : "") + Math.abs(n).toFixed(1).padStart(6, "0");
  xyz.innerHTML = t < T_END ? `&gt; BUILD<br>${String(Math.floor((t / T_END) * 100)).padStart(3, "0")}%` : `X_${f(p.x)}<br>Y_${f(p.y)}<br>Z_${f(p.z)}`;
  renderer.render(scene, camera);
}
window.__draw = draw; // frame-by-frame rendering for video export
window.__info = () => ({ voxels: vox.length, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles });
if (Q.has("t")) draw(+Q.get("t"));
else if (STILL) { controls.enableDamping = false; (function loop() { requestAnimationFrame(loop); draw(12); })(); }
else (function loop() { requestAnimationFrame(loop); draw((performance.now() - start) / 1000); })();
