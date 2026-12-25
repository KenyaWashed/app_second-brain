// Option E6: chapters in a wireframe landscape. Kenyawashed is a bundle of gold strands in the middle; every branch
// is a numbered glass frame on a ring around it, holding its own gold figure; groups circle that figure and tasks
// circle their group. The ruler at the bottom travels from branch to branch.
// Gold means active: the figures, tasks in progress, and the finished share along the bottom of each frame.
// URL options: t=<freeze at second>, dense=1, tour=1 (scripted camera for the video), focus=<branch id>.

import { THREE, setupPersp, buildGraph, seeded } from "../common3d.js";

const Q = new URLSearchParams(location.search);
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LINE_SCALE = 1.2, NODE_SCALE = 1.2; // raise these for thicker lines and bigger task dots
const RING = 345, MOON = 64, FW = 98, FH = 80, FLOOR = -150; // ring of frames, group orbit, half frame size, ground height
const T_END = 6, BG = "#09090a";
const GOLD = [1.0, 0.72, 0.24], WHITE = [0.86, 0.85, 0.82], GREY = [0.52, 0.52, 0.54];
const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
const V = (...a) => new THREE.Vector3(...a);
const clamp = THREE.MathUtils.clamp, smooth = THREE.MathUtils.smoothstep, lerp = THREE.MathUtils.lerp;
const ease = (t, at, dur) => 1 - (1 - clamp((t - at) / dur, 0, 1)) ** 4;

const { renderer, scene, camera, controls } = setupPersp({ fov: 32, pos: [0, 100, 1100], autoRotate: 0 });
renderer.setClearColor(new THREE.Color(BG), 1);
document.body.style.background = BG;

const graph = buildGraph();
const { nodes, edges, core, ai } = graph;
const parent = new Map();
for (const [a, b, cross] of edges) if (!cross) parent.set(b, a);
const kids = (n) => nodes.filter((m) => parent.get(m) === n);
const byId = (id) => nodes.find((n) => n.id === id);
const branches = [...graph.clusters.map((c) => byId(c.id)), ai];
const groups = nodes.filter((n) => n.level === 2), leaves = nodes.filter((n) => n.level === 3);
branches.forEach((b, i) => { b.cell = i; b.no = String(i + 1).padStart(2, "0"); const l = leaves.filter((n) => n.cluster === b.cluster); b.pct = l.length ? l.filter((n) => n.status === 2).length / l.length : 0; });
for (const n of nodes) { n.p = V(); if (n.level) n.cell = branches.find((b) => b.cluster === n.cluster).cell; }

// ---------------------------------------------------------------- hierarchy as nested frames
core.p.set(0, 48, 0); core.obj = new THREE.Group(); core.obj.position.copy(core.p); scene.add(core.obj);
branches.forEach((b, i) => {
  b.a = Math.PI / 2 - (i / branches.length) * Math.PI * 2; b.at = 1.9 + i * 0.16; b.lift = i % 2 ? -22 : -42;
  b.obj = new THREE.Group(); scene.add(b.obj);
  const r = seeded("moon" + b.id), gs = kids(b);
  b.plane = new THREE.Group(); b.plane.rotation.set(0.42 + r() * 0.3, 0, (r() - 0.5) * 0.6); b.spin = new THREE.Group(); b.obj.add(b.plane); b.plane.add(b.spin);
  gs.forEach((g, k) => {
    const c = (k / gs.length) * Math.PI * 2, q = seeded("leaf" + g.id), ls = kids(g);
    g.dir = V(Math.cos(c), 0, Math.sin(c)); g.at = b.at + 0.9 + k * 0.1;
    g.obj = new THREE.Group(); b.spin.add(g.obj);
    g.plane = new THREE.Group(); g.plane.rotation.set(q() * 1.4 - 0.7, 0, q() * 1.4 - 0.7); g.spin = new THREE.Group(); g.obj.add(g.plane); g.plane.add(g.spin);
    g.reach = ls.length <= 6 ? 21 : 19 + 3 * Math.sqrt(ls.length);
    ls.forEach((l, m) => { const flat = ls.length <= 6, a2 = flat ? (m / ls.length) * Math.PI * 2 : m * 2.39996, y = flat ? 0 : 1 - ((m + 0.5) / ls.length) * 2, s = Math.sqrt(1 - y * y); l.dir = V(Math.cos(a2) * s, y, Math.sin(a2) * s); l.at = g.at + 0.6 + m * 0.04; });
  });
});
const q4 = new THREE.Quaternion();
const ringAngle = (b, t) => b.a + t * 0.035;
/** Puts every node where it belongs at time t. Frames turn half towards the viewer, so they fan out like open pages. */
function place(t) {
  const az = Math.atan2(camera.position.x, camera.position.z);
  for (const b of branches) {
    const a = ringAngle(b, t), e = ease(t, b.at, 1.4);
    b.obj.position.set(Math.cos(a) * RING * lerp(0.2, 1, e), b.lift + 1.5 * Math.sin(t * 0.6 + b.cell), Math.sin(a) * RING * lerp(0.2, 1, e));
    const rel = Math.PI / 2 - a - az;
    b.obj.rotation.y = Math.atan2(camera.position.x - b.obj.position.x, camera.position.z - b.obj.position.z) + 0.62 * Math.sin(rel);
    b.obj.scale.setScalar(Math.max(0.001, e));
    b.spin.rotation.y = -t * 0.15 - b.cell;
  }
  for (const g of groups) { g.obj.position.copy(g.dir).multiplyScalar(MOON * ease(t, g.at, 1)); g.spin.rotation.y = -t * 0.25; }
  for (const b of branches) { b.obj.updateMatrixWorld(true); b.p.setFromMatrixPosition(b.obj.matrixWorld); }
  for (const g of groups) g.p.setFromMatrixPosition(g.obj.matrixWorld);
  for (const g of groups) g.face.quaternion.copy(g.obj.getWorldQuaternion(q4)).invert().multiply(camera.quaternion); // small figures always show their face
  for (const l of leaves) { const g = parent.get(l); l.p.copy(l.dir).multiplyScalar(g.reach * ease(t, l.at, 0.8)).applyMatrix4(g.spin.matrixWorld); }
}

// ---------------------------------------------------------------- shared shader pieces
const uni = {
  uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uBase: { value: 1100 }, uCam: { value: 1100 }, uW: { value: 1 },
  uHover: { value: -1 }, uPush: { value: 0 },
};
const COMMON = /* glsl */ `
  uniform float uT, uPx, uBase, uCam, uW, uHover, uPush; uniform vec2 uRes;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float cellHot(float cell) { return step(abs(cell - uHover), 0.5) * uPush; }
  float depthFade(float d) { return mix(1.0, 0.26, smoothstep(uCam - 60.0, uCam + 480.0, d)); }`;
const GLOW = { transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending };
const ICE = WHITE; // default line colour

// ---------------------------------------------------------------- landscape: ridges around an open valley
{
  const S = 4600, N = 132, step = S / N, r = seeded("ridge"), table = Array.from({ length: 4096 }, () => r());
  const h = (x, y) => table[((x * 73 + y * 179) % 4096 + 4096) % 4096];
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), w = g * g * (3 - 2 * g); return lerp(lerp(h(i, j), h(i + 1, j), u), lerp(h(i, j + 1), h(i + 1, j + 1), u), w); };
  const P = [], idx = [], lines = [];
  for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
    const x = (i - N / 2) * step + (h(i, j) - 0.5) * step * 0.7, z = (j - N / 2) * step + (h(j + 7, i) - 0.5) * step * 0.7, d = Math.hypot(x, z);
    const ridge = (1 - Math.abs(noise(x / 230 + 40, z / 230 + 9) * 2 - 1)) ** 2.4, rise = smooth(d, 880, 1420);
    P.push(x, FLOOR + noise(x / 90 + 5, z / 90) * 14 + rise * (ridge * 400 + h(i + 3, j + 5) * 50), z);
  }
  const at = (i, j) => j * (N + 1) + i;
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1); idx.push(a, c, b, b, c, d); lines.push(a, b, a, c, b, c); }
  const pos = new THREE.Float32BufferAttribute(P, 3);
  const solid = new THREE.BufferGeometry(); solid.setAttribute("position", pos); solid.setIndex(idx);
  const m = new THREE.Mesh(solid, new THREE.MeshBasicMaterial({ color: BG, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 4 })); // hides the lines behind a ridge
  m.renderOrder = -5; scene.add(m);
  const wire = new THREE.BufferGeometry(); wire.setAttribute("position", pos); wire.setIndex(lines);
  const w = new THREE.LineSegments(wire, new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni,
    vertexShader: `varying float vA; ${COMMON} void main(){ vec4 mv = viewMatrix * vec4(position, 1.0); float r = length(position.xz), up = clamp((position.y - ${FLOOR.toFixed(1)}) / 260.0, 0.0, 1.0);
      float sweep = exp(-pow((r - mod(uT * 210.0, 2600.0)) / 60.0, 2.0)); // a slow pulse rolls out over the land
      vA = (0.115 + 0.34 * up + 0.10 * sweep) * (1.0 - smoothstep(uT * 900.0 - 260.0, uT * 900.0, r)) * (1.0 - smoothstep(1400.0, 2200.0, r)); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(vec3(0.78, 0.78, 0.82) * vA, 1.0); }",
  }));
  w.renderOrder = -4; scene.add(w);
}

// ---------------------------------------------------------------- lines: screen-width quads with their own glow
const quad = new THREE.BufferGeometry();
quad.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
quad.setIndex([0, 1, 2, 0, 2, 3]);
function lineMesh(list, group, over = false) { // over: ignore depth, for lines inside the glass core
  // seg: a, b, w (px), o (opacity), col, u0, u1 (place along the whole stroke), at, dur, dash (world units), sig (moving light), cell, far
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute("position", quad.attributes.position);
  const at = (k, size, f) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), size));
  at("iA", 3, (s) => s.a.toArray()); at("iB", 3, (s) => s.b.toArray());
  at("iC", 4, (s) => [...(s.col || ICE), s.o]);
  at("iU", 4, (s) => [s.u0 ?? 0, s.u1 ?? 1, s.at ?? 0, s.dur ?? 0.7]);
  at("iW", 4, (s) => [s.w * LINE_SCALE, s.dash ?? 0, s.sig ?? -1, s.cell ?? -9]);
  at("iE", 2, (s) => [0, s.len ?? s.a.distanceTo(s.b)]);
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, depthTest: !over, uniforms: uni,
    vertexShader: /* glsl */ `
      attribute vec3 iA, iB; attribute vec4 iC, iU, iW; attribute vec2 iE; varying vec4 vC; varying vec3 vL; varying vec4 vS; varying float vR;
      ${COMMON}
      void main() {
        vec3 a = iA, b = iB;
        vec4 A = projectionMatrix * modelViewMatrix * vec4(a, 1.0), B = projectionMatrix * modelViewMatrix * vec4(b, 1.0);
        vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uRes + 1e-5), nor = vec2(-dir.y, dir.x);
        vec4 P = mix(A, B, position.x); float persp = clamp(uBase / P.w, 0.55, 2.2), half_ = iW.x * persp * 0.5 + 6.0 * persp;
        P.xy += nor * position.y * half_ * uPx * 2.0 / uRes * P.w;
        gl_Position = P;
        float hot = cellHot(iW.w); 
        vC = vec4(iC.rgb, iC.a * depthFade(P.w) * (1.0 + hot * 0.9));
        vL = vec3(position.y * half_, iW.x * persp * 0.5, persp);
        vS = vec4(mix(iU.x, iU.y, position.x), iW.y, iW.z, iE.y);
        vR = clamp((uT - iU.z) / iU.w, 0.0, 1.0); vR = 1.0 - pow(1.0 - vR, 3.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec4 vC; varying vec3 vL; varying vec4 vS; varying float vR; uniform float uT;
      void main() {
        if (vS.x > vR || vR <= 0.0) discard;
        float d = abs(vL.x), edge = 1.0 - smoothstep(vL.y - 0.45, vL.y + 0.75, d), halo = exp(-d * d / (5.0 * vL.z * vL.z)) * 0.20;
        halo *= 1.0 - smoothstep(0.75, 1.0, d / (vL.y + 6.0 * vL.z));
        float a = vC.a;
        if (vS.y > 0.0) a *= step(fract(vS.x * vS.w / vS.y), 0.42);
        vec3 c = mix(vC.rgb, vec3(1.0, 0.97, 0.90), clamp(vC.a * 0.75, 0.0, 0.8) * step(0.5, vC.b)) * a * (edge + halo * min(1.0, vC.a * 1.6));
        if (vS.z >= 0.0) { float p = fract(vS.x - uT * 60.0 / vS.w + vS.z), k = pow(smoothstep(0.80, 1.0, 1.0 - p), 3.0); c += vec3(1.0, 0.78, 0.34) * k * (edge + halo * 2.0) * (0.35 + vC.a) * step(0.999, vR); }
        float tip = smoothstep(0.05, 0.0, vR - vS.x) * step(vR, 0.999); c += vec3(1.0, 0.82, 0.45) * tip * (edge + halo * 2.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = over ? 1 : 5;
  (group || scene).add(m);
  return m;
}


const L = [];
const stroke = (pts, o) => { let len = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push((len += pts[i].distanceTo(pts[i - 1]))); for (let i = 1; i < pts.length; i++) L.push({ a: pts[i - 1], b: pts[i], u0: acc[i - 1] / len, u1: acc[i] / len, len, ...o }); };
const flush = (group) => { const m = lineMesh(L.slice(), group); L.length = 0; return m; };
const circle = (rad, n = 160) => Array.from({ length: n + 1 }, (_, k) => { const a = (k / n) * Math.PI * 2; return V(Math.cos(a) * rad, 0, Math.sin(a) * rad); });

// ---------------------------------------------------------------- strand figures: one outline drawn many times, each a moment later
/** corners: how many points the outline has; round: 0 = straight edges, 1 = smooth loop. */
function figure({ group, radius, strands, segs, corners, round, seed, at, color, cell, width, lag, opacity }) {
  const g = new THREE.InstancedBufferGeometry(), A = [];
  g.index = quad.index; g.setAttribute("position", quad.attributes.position);
  for (let s = 0; s < strands; s++) for (let k = 0; k < segs; k++) A.push(k / segs, (k + 1) / segs, s, strands > 1 ? s / (strands - 1) : 0);
  g.setAttribute("iU", new THREE.InstancedBufferAttribute(new Float32Array(A), 4)); g.instanceCount = strands * segs;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, uniforms: { ...uni, uR: { value: radius }, uK: { value: corners }, uRound: { value: round }, uSeed: { value: seed }, uAt: { value: at }, uCol: { value: V(...color) }, uCell: { value: cell }, uWid: { value: width * LINE_SCALE }, uLag: { value: lag }, uO: { value: opacity } },
    vertexShader: /* glsl */ `
      attribute vec4 iU; uniform float uR, uK, uRound, uSeed, uAt, uCell, uWid, uLag; varying vec3 vL; varying vec2 vS; varying float vA;
      ${COMMON}
      float wob(float a, float t) { return sin(t * (0.55 + 0.5 * h1(a)) + h1(a + 3.0) * 6.283) * 0.6 + sin(t * (0.9 + 0.6 * h1(a + 7.0)) + h1(a + 9.0) * 6.283) * 0.4; }
      vec2 corner(float k, float t) { k = mod(k, uK); float id = uSeed * 17.0 + k, a = (k + 0.22 * wob(id, t)) / uK * 6.28318; return vec2(cos(a), sin(a)) * (0.80 + 0.22 * wob(id + 50.0, t)); }
      vec3 outline(float u, float s, float q) {
        float t = uT * 0.75 - s * uLag, x = fract(u) * uK, k = floor(x), f = x - k; vec2 p1 = corner(k, t), p2 = corner(k + 1.0, t);
        vec2 sharp = mix(p1, p2, f), p0 = corner(k + uK - 1.0, t), p3 = corner(k + 2.0, t);
        vec2 soft = 0.5 * ((2.0 * p1) + (p2 - p0) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f * f + (3.0 * p1 - p0 - 3.0 * p2 + p3) * f * f * f);
        float turn = 0.10 * uT + q * 0.16; vec2 p = mix(sharp, soft, uRound); p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
        float open = 1.0 + 1.6 * (1.0 - smoothstep(0.0, 1.0, clamp((uT - uAt - q * 0.6) / 1.1, 0.0, 1.0)));
        return vec3(p * uR * open * (1.0 + 0.05 * q), (q - 0.5) * uR * 0.42 + 0.10 * uR * sin(u * 12.566 + t));
      }
      void main() {
        vec4 A = projectionMatrix * modelViewMatrix * vec4(outline(iU.x, iU.z, iU.w), 1.0), B = projectionMatrix * modelViewMatrix * vec4(outline(iU.y, iU.z, iU.w), 1.0);
        vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uRes + 1e-5), nor = vec2(-dir.y, dir.x); vec4 P = mix(A, B, position.x);
        float persp = clamp(uBase / P.w, 0.55, 2.4), wide = uWid * persp * (1.0 - 0.45 * iU.w) * 0.5, half_ = wide + 7.0 * persp;
        P.xy += (nor * position.y * half_ + dir * (position.x - 0.5) * 0.6) * uPx * 2.0 / uRes * P.w; gl_Position = P;
        vL = vec3(position.y * half_, wide, persp); vS = vec2(mix(iU.x, iU.y, position.x), clamp((uT - uAt - iU.w * 0.6) / 1.2, 0.0, 1.0));
        vA = mix(1.0, 0.16, pow(iU.w, 0.7)) * depthFade(P.w) * (1.0 + 0.5 * cellHot(uCell));
      }`,
    fragmentShader: /* glsl */ `uniform vec3 uCol; uniform float uO; varying vec3 vL; varying vec2 vS; varying float vA;
      void main() { if (vS.x > vS.y * 1.001 || vS.y <= 0.0) discard; float d = abs(vL.x), line = 1.0 - smoothstep(vL.y - 0.45, vL.y + 0.75, d), halo = exp(-d * d / (7.0 * vL.z * vL.z)) * 0.16 * (1.0 - smoothstep(0.75, 1.0, d / (vL.y + 7.0 * vL.z)));
        vec3 c = mix(uCol, vec3(1.0, 0.95, 0.80), line * vA * 0.35); gl_FragColor = vec4(c * uO * vA * (line + halo), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 4; group.add(m);
}
figure({ group: core.obj, radius: 104, strands: 20, segs: 140, corners: 7, round: 1, seed: 3.1, at: 0.3, color: GOLD, cell: -5, width: 1.7, lag: 0.085, opacity: 0.80 });
core.inner = new THREE.Group(); core.obj.add(core.inner);
figure({ group: core.inner, radius: 58, strands: 9, segs: 60, corners: 5, round: 0, seed: 8.4, at: 0.8, color: WHITE, cell: -5, width: 1.1, lag: 0.13, opacity: 0.42 });
const SHAPE = { job: [4, 0], learn: [3, 1], research: [6, 0], personal: [5, 1], comp: [3, 0], notice: [4, 1], news: [5, 0], ai: [8, 0] };
for (const b of branches) figure({ group: b.obj, radius: 40, strands: 13, segs: SHAPE[b.id][1] ? 72 : 48, corners: SHAPE[b.id][0], round: SHAPE[b.id][1], seed: b.cell * 2.7 + 1, at: b.at + 0.3, color: GOLD, cell: b.cell, width: 1.7, lag: 0.10, opacity: 0.85 });
for (const g of groups) figure({ group: (g.obj.add(g.face = new THREE.Group()), g.face), radius: 9.5, strands: 4, segs: 12, corners: 3 + Math.floor(seeded("k" + g.id)() * 3), round: 0, seed: seeded(g.id)() * 60, at: g.at, color: [1, 0.86, 0.58], cell: g.cell, width: 1.5, lag: 0.22, opacity: 0.9 });

// ---------------------------------------------------------------- frames, orbits, links
for (const b of branches) {
  const c = [V(-FW, FH, 0), V(FW, FH, 0), V(FW, -FH, 0), V(-FW, -FH, 0), V(-FW, FH, 0)], z = V(0, 0, -9);
  stroke(c, { w: 1.3, o: 0.62, at: b.at, dur: 1.3, cell: b.cell });
  for (const p of c.slice(0, 4)) stroke([p, p.clone().add(z)], { w: 0.8, o: 0.4, at: b.at + 1, dur: 0.4, cell: b.cell });
  stroke(c.map((p) => p.clone().add(z)), { w: 0.7, o: 0.2, at: b.at + 0.3, dur: 1.3, cell: b.cell });
  if (b.pct) stroke([c[3], c[3].clone().lerp(c[2], b.pct)].map((p) => p.clone().add(V(0, -4, 0))), { w: 4.2, o: 0.62, col: GOLD, at: b.at + 1.3, dur: 0.9, cell: b.cell });
  flush(b.obj);
  if (b !== ai) { stroke(circle(MOON, 90), { w: 0.8, o: 0.30, at: b.at + 0.8, dur: 1.1, cell: b.cell }); flush(b.plane); }
}
for (const g of groups) if (kids(g).length <= 6) { stroke(circle(g.reach, 40), { w: 0.7, o: 0.26, at: g.at + 0.5, dur: 0.8, cell: g.cell }); flush(g.spin); }
stroke(circle(RING, 220).map((p) => p.setY(FLOOR + 18)), { w: 0.9, o: 0.34, dash: 6, at: 1.4, dur: 2 });
stroke(circle(RING * 0.42, 140).map((p) => p.setY(FLOOR + 18)), { w: 0.9, o: 0.30, at: 0.6, dur: 1.6 });
flush(scene);
const links = edges.map(([a, b, cross], i) => {
  const r = seeded("line" + i)(), base = { a: V(), b: V(), na: a, nb: b, at: (b.at ?? 0) + 0.1, dur: 0.05, cell: b.cell };
  if (cross) return { ...base, w: 0.5, o: 0.09, len: 200, at: 5.2, dur: 1, cell: -9 };
  if (b.level === 1) return { ...base, w: 1.3, o: 0.36, len: RING, sig: r };
  if (b.level === 2) return { ...base, w: 1.4, o: 0.55, len: MOON, sig: r };
  return { ...base, w: 1.0, o: b.status === 2 ? 0.28 : 0.5, len: 24, col: b.status === 1 ? GOLD : WHITE, sig: b.status === 1 ? r : -1 };
});
// Each frame also stands on the ground, which ties the ring to the landscape.
const posts = branches.map((b) => ({ a: V(), b: V(), nb: b, post: true, w: 0.8, o: 0.34, len: 90, dash: 4, at: b.at + 0.6, dur: 0.8, cell: b.cell }));
const moving = [...links, ...posts], linkMesh = lineMesh(moving), linkA = linkMesh.geometry.attributes.iA, linkB = linkMesh.geometry.attributes.iB;
linkA.setUsage(THREE.DynamicDrawUsage); linkB.setUsage(THREE.DynamicDrawUsage);

// ---------------------------------------------------------------- dots: tasks and dust in one draw call
let dotPos; const dotNode = [];
{
  const P = [], C = [], F = [], X = []; // F: size px, shape, start, cell. shape: 0 dust, 1 dot, 2 to do, 3 doing, 4 done, 5 idea, 7 soft glow (world units)
  const add = (p, size, shape, at, col, cell = -9, o = 1, node = null) => { P.push(...p.toArray()); C.push(...col); F.push(size, shape, at, cell); X.push(o, 0); dotNode.push(node); };
  const r = seeded("dust");
  for (let i = 0; i < 900; i++) { const a = r() * 6.283, d = 60 + 1000 * r() ** 0.7; add(V(Math.cos(a) * d, FLOOR + 30 + r() ** 1.5 * 520, Math.sin(a) * d), r() > 0.96 ? 7 : 2 + r() * 2, 0, 0.2 + r() * 2, WHITE, -9, 0.25 + 0.5 * r()); }
  add(core.p, 560, 7, 0.4, GOLD, -9, 0.17, core);
  for (const b of branches) add(b.p, 210, 7, b.at, GOLD, b.cell, 0.15, b);
  for (const n of groups) add(n.p, 13, 1, n.at, [1, 0.9, 0.7], n.cell, 1, n);
  for (const n of leaves) add(n.p, n.status === 1 ? 36 : 18, n.status === 1 ? 3 : n.status === 2 ? 4 : n.type === "Ý tưởng" ? 5 : 2, n.at, n.status === 1 ? GOLD : n.status === 2 ? GREY : WHITE, n.cell, 1, n);
  const g = new THREE.BufferGeometry();
  dotPos = new THREE.Float32BufferAttribute(P, 3).setUsage(THREE.DynamicDrawUsage);
  g.setAttribute("position", dotPos); g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 3)); g.setAttribute("aF", new THREE.Float32BufferAttribute(F, 4)); g.setAttribute("aX", new THREE.Float32BufferAttribute(X, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni,
    vertexShader: /* glsl */ `attribute vec3 aC; attribute vec4 aF; attribute vec2 aX; varying vec3 vC; varying vec4 vF; varying float vPct, vSz; ${COMMON}
      void main() { float k = clamp((uT - aF.z) / 0.5, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 3.0), dust = step(aF.y, 0.5), body = step(5.5, aF.y);
        vec3 p = position; if (dust > 0.5) { p *= mix(0.1, 1.0, 1.0 - pow(1.0 - clamp((uT - aF.z) / 2.6, 0.0, 1.0), 4.0)); p += 3.0 * sin(uT * 0.3 + position.yzx); }
        vec4 mv = viewMatrix * vec4(p, 1.0); float persp = clamp(uBase / -mv.z, 0.6, 3.2);
        vSz = body > 0.5 ? aF.x * uW / -mv.z : aF.x * persp * (dust > 0.5 ? 1.0 : ${NODE_SCALE.toFixed(2)} * (1.0 + 0.9 * (1.0 - e)) * (1.0 + 0.2 * cellHot(aF.w)));
        gl_PointSize = vSz * uPx; gl_Position = projectionMatrix * mv;
        float tw = dust > 0.5 ? 0.6 + 0.4 * sin(uT * (0.6 + aX.x * 2.0) + position.x) : 1.0;
        vC = aC; vF = vec4(aX.x * e * tw * depthFade(-mv.z) * (1.0 + 0.5 * cellHot(aF.w)), aF.y, fract(uT * 0.7 + aF.z), 0.0); vPct = aX.y; }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying vec4 vF; varying float vPct, vSz;
      float disc(float d, float r, float aa) { return 1.0 - smoothstep(r - aa, r + aa, d); } float ring(float d, float r, float w, float aa) { return 1.0 - smoothstep(w, w + aa * 1.6, abs(d - r)); }
      void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q), aa = 1.6 / vSz, fall = 1.0 - smoothstep(0.7, 1.0, d), halo = exp(-d * d * 7.0) * fall, a = 0.0; vec3 w = vec3(1.0, 0.95, 0.84), c = vC;
        if (vF.y < 0.5) { a = exp(-d * d * 5.0) * fall; }
        else if (vF.y < 1.5) { a = disc(d, 0.34, aa) + halo * 0.45; c = mix(vC, w, disc(d, 0.34, aa) * 0.75); }
        else if (vF.y < 2.5) { a = ring(d, 0.46, 0.09, aa) + disc(d, 0.16, aa) * 0.8 + halo * 0.15; }
        else if (vF.y < 3.5) { a = disc(d, 0.25, aa) * 1.1 + halo * 0.75 + ring(d, 0.3 + 0.62 * vF.z, 0.022, aa) * (1.0 - vF.z); c = mix(vC, w, disc(d, 0.25, aa)); }
        else if (vF.y < 4.5) { vec2 t = vec2(abs(q.x), q.y); float tri = max(t.x * 0.866 - t.y * 0.5, t.y) - 0.36; a = (1.0 - smoothstep(-aa, aa, tri)) * 0.55 + halo * 0.1; }
        else if (vF.y < 5.5) { float k = abs(q.x) + abs(q.y); a = 1.0 - smoothstep(0.08, 0.08 + aa * 2.0, abs(k - 0.58)); a += halo * 0.2; }
        else if (vF.y < 6.5) { float ang = fract(atan(q.x, -q.y) / 6.28318 + 1.0); a = ring(d, 0.86, 0.008, aa) * 0.40 + ring(d, 0.86, 0.030, aa) * step(ang, vPct) * 1.1; c = mix(vC, w, 0.35); }
        else { a = exp(-d * d * 4.5) * fall * 0.55; }
        gl_FragColor = vec4(c * a * vF.x, 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 7;
  scene.add(m);
}

// ---------------------------------------------------------------- HUD, ruler and labels
document.getElementById("legend").innerHTML = ""; document.getElementById("cap").innerHTML = ""; document.querySelectorAll(".corner").forEach((e) => e.remove());
const css = document.createElement("style");
css.textContent = `
  body::after { content: ""; position: fixed; inset: 0; pointer-events: none; background: radial-gradient(ellipse at 50% 46%, transparent 52%, rgba(0,0,0,.62) 100%); }
  .l, .hud, #tip { z-index: 2; }
  .l { position: fixed; left: 0; top: 0; pointer-events: none; white-space: nowrap; will-change: transform, opacity; opacity: 0; color: #f3f1ec; text-shadow: 0 0 4px ${BG}, 0 0 9px ${BG}; transform-origin: 0 100%; }
  .l0 { font: 500 17px/1 "Inter", sans-serif; letter-spacing: .3em; } .l1 { font: 500 13px/1.1 "Inter", sans-serif; letter-spacing: .16em; text-transform: uppercase; }
  .l1 b { display: block; font: 300 30px/1 "Inter", sans-serif; letter-spacing: .02em; margin-bottom: 5px; } .l1 s { text-decoration: none; color: #ffc65c; margin-left: 8px; letter-spacing: .04em; }
  .l2 { font: 500 11.5px/1 ${MONO}; color: #d2cfc8; }
  .hud { position: fixed; font: 500 11.5px/1 ${MONO}; color: #b9b6af; }
  #brand { left: 36px; top: 32px; font: 500 19px/1 "Inter", sans-serif; letter-spacing: .14em; color: #f6f4ef; display: flex; align-items: center; gap: 10px; } #brand span { font: 600 10px/1 ${MONO}; letter-spacing: .12em; background: #bdbab3; color: #111; padding: 4px 6px; }
  #key { left: 36px; bottom: 32px; display: grid; grid-template-columns: 14px auto; gap: 9px 10px; align-items: center; } #key svg { width: 14px; height: 14px; overflow: visible; }
  #btn { right: 36px; bottom: 32px; } #btn button { all: unset; cursor: pointer; border: 1px solid #55534e; color: #eeeae2; padding: 9px 13px; } #btn button:hover, #btn button:focus-visible { border-color: #ffc65c; color: #ffc65c; }
  #rule { left: 50%; bottom: 30px; width: min(620px, 46vw); height: 62px; transform: translateX(-50%); } #rule .t { position: absolute; left: 0; right: 0; bottom: 6px; height: 7px; background: repeating-linear-gradient(90deg, #77746d 0 1px, transparent 1px calc((100% - 1px) / 64)); }
  #rule .t::after { content: ""; position: absolute; left: -90px; right: -90px; top: 3px; height: 1px; background: #4a4843; }
  #rule button { all: unset; cursor: pointer; position: absolute; top: 0; width: 34px; height: 34px; margin-left: -17px; border-radius: 50%; box-sizing: border-box; text-align: center; font: 500 12px/32px ${MONO}; color: #a5a29b; border: 1px solid transparent; } #rule button:hover, #rule button:focus-visible { color: #ffc65c; } #rule button.on { color: #fff; border-color: #cfccc4; }
  #pin { position: absolute; bottom: 0; width: 2px; height: 19px; margin-left: -1px; background: #ffc65c; }
  #tip { position: fixed; display: none; pointer-events: none; max-width: 320px; padding: 8px 11px; background: rgba(14,13,11,.95); border: 1px solid #ffc65c; color: #fff8e8; font: 500 12.5px/1.45 ${MONO}; transform: translate(16px,16px); }`;
document.head.append(css);
const el = (cls, id, html) => { const e = document.createElement("div"); e.className = cls; if (id) e.id = id; e.innerHTML = html; document.body.append(e); return e; };
const svg = (s) => `<svg viewBox="-7 -7 14 14" fill="none" stroke="#dcd9d2" stroke-width="1.3">${s}</svg>`;
el("hud", "brand", "KENYAWASHED <span>SECOND BRAIN</span>");
el("hud", "key", `${svg('<circle r="3" fill="#ffc65c" stroke="none"/><circle r="6" stroke="#ffc65c" stroke-opacity=".7"/>')}Đang làm${svg('<circle r="4.5"/><circle r="1.4" fill="#dcd9d2" stroke="none"/>')}Chưa làm${svg('<path d="M0-4.5 4.8 4H-4.8Z" fill="#85858a" stroke="none"/>')}Đã xong${svg('<path d="M0-5 5 0 0 5-5 0Z"/>')}Ý tưởng`);
const btn = el("hud", "btn", `<button>Phát lại</button>`), tip = el("", "tip", "");
const stops = [null, ...branches], stopX = (i) => (i / (stops.length - 1)) * 100;
const rule = el("hud", "rule", `<div class="t"></div>${stops.map((b, i) => `<button style="left:${stopX(i)}%" title="${b ? b.label : "Toàn cảnh"}" aria-label="${b ? b.label : "Toàn cảnh"}">${b ? b.no : "00"}</button>`).join("")}<div id="pin"></div>`);
const dots = [...rule.querySelectorAll("button")], pin = rule.querySelector("#pin");
await Promise.all([`300 30px "Inter"`, `600 13px "Inter"`, `500 12px "IBM Plex Mono"`].map((f) => document.fonts.load(f, "KENYAWASHED ẠếộTrạm 01").catch(() => {})));
const labels = nodes.filter((n) => n.level <= 2).map((n) => {
  const e = el(`l l${n.level}`, "", ""); if (n.level === 1) e.insertAdjacentHTML("beforeend", `<b>${n.no}</b>`); e.append(n.label);
  if (n.level === 1 && n !== ai) e.insertAdjacentHTML("beforeend", `<s>${Math.round(n.pct * 100)}%</s>`);
  return { n, e, w: e.offsetWidth, h: e.offsetHeight };
});
const v = V(), w1 = V();
function placeLabels(t) {
  const W = innerWidth, H = innerHeight, taken = [], camD = uni.uCam.value;
  for (const l of labels) l.d = camera.position.distanceTo(l.n.p);
  labels.sort((a, b) => a.n.level - b.n.level || a.d - b.d);
  for (const l of labels) {
    const n = l.n, near = clamp(uni.uBase.value / l.d, 0.8, 1.7), sc = n.level === 1 ? near : 1, w = l.w * sc, h = l.h * sc;
    // Branch names stand on the top-left corner of their frame.
    if (n.level === 1) v.set(-FW, FH, 0).applyMatrix4(n.obj.matrixWorld); else v.copy(n.p);
    v.project(camera);
    let x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H;
    if (n.level === 1) y -= h + 9; else { x -= w / 2; y -= n.level === 0 ? h / 2 : (12 * uni.uW.value) / l.d + 14; }
    const show = v.z < 1 && t > (n.at ?? 0) + (n.level ? 1 : 1.5);
    const hit = !show || taken.some((o) => x < o.x + o.w + 8 && x + w + 8 > o.x && y < o.y + o.h + 5 && y + h + 5 > o.y);
    if (!hit) taken.push({ x, y, w, h });
    l.o = (l.o ?? 0) + ((hit ? 0 : n.level ? 1 - 0.6 * smooth(l.d, camD - 20, camD + 440) : 1) - (l.o ?? 0)) * (Q.has("t") ? 0.35 : 0.15);
    l.e.style.transform = `translate(${x.toFixed(1)}px,${(y + (sc - 1) * l.h).toFixed(1)}px) scale(${sc.toFixed(3)})`;
    l.e.style.opacity = l.o.toFixed(3);
  }
}

// ---------------------------------------------------------------- camera: views, tour, free orbit
let fitDist = 1100, free = false, hover = null, focus = Q.get("focus") ? byId(Q.get("focus")) : null, clock = 0, prev = performance.now(), pace = 1, now3 = null;
function fit() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const half = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  fitDist = Math.max(330 / half, (RING + FW + 40) / (half * camera.aspect)) * 0.98;
  renderer.getDrawingBufferSize(uni.uRes.value); uni.uPx.value = renderer.getPixelRatio(); uni.uBase.value = fitDist * 0.92; uni.uW.value = innerHeight / (2 * half);
  controls.minDistance = 150; controls.maxDistance = 1250; controls.maxPolarAngle = Math.PI * 0.52;
}
fit(); addEventListener("resize", fit);
/** A view is a target, an azimuth, an elevation and a distance. Branch views look inwards past the frame, with its neighbour beside it. */
function viewOf(b, t) {
  if (!b) { const e = smooth(t, 0.3, 5.2); return { x: 0, y: lerp(0, -22, e), z: 0, az: lerp(-0.9, 0.18, e) + t * 0.012, el: lerp(0.05, 0.33 + 0.02 * Math.sin(t * 0.2), e), d: lerp(fitDist * 0.42, fitDist, e) }; }
  const a = ringAngle(b, t), az = Math.PI / 2 - a;
  return { x: Math.cos(a - 0.17) * RING, y: b.lift + 2, z: Math.sin(a - 0.17) * RING, az: az + 0.24, el: 0.07, d: 455 };
}
const near = (a, b) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b)); // same angle, on the turn closest to b
function blend(p, q, k) { const o = {}; for (const c of ["x", "y", "z", "el", "d"]) o[c] = lerp(p[c], q[c], k); o.az = lerp(p.az, near(q.az, p.az), k); return o; }
function apply(c) {
  controls.target.set(c.x, c.y, c.z);
  camera.position.set(c.x + Math.sin(c.az) * Math.cos(c.el) * c.d, c.y + Math.sin(c.el) * c.d, c.z + Math.cos(c.az) * Math.cos(c.el) * c.d);
  camera.lookAt(controls.target);
}
const TOUR = [[0, null], [8.2, byId("research")], [11.6, byId("personal")], [15, null]];
function tour(t) {
  let i = 0; while (i < TOUR.length - 1 && t >= TOUR[i + 1][0]) i++;
  focus = TOUR[i][1];
  const k = i ? clamp((t - TOUR[i][0]) / 1.9, 0, 1) : 1;
  return blend(viewOf(i ? TOUR[i - 1][1] : null, t), viewOf(focus, t), k * k * k * (k * (6 * k - 15) + 10));
}
function goTo(b) {
  const o = w1.subVectors(camera.position, controls.target), d = o.length(); // start from wherever the viewer left the camera
  now3 = { x: controls.target.x, y: controls.target.y, z: controls.target.z, az: Math.atan2(o.x, o.z), el: Math.asin(o.y / d), d };
  focus = b; free = false; hover = null; tip.style.display = "none"; if (clock < T_END) clock = T_END;
}
dots.forEach((e, i) => (e.onclick = () => goTo(stops[i])));
addEventListener("keydown", (e) => { const s = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0; if (s) goTo(stops[(stops.indexOf(focus) + s + stops.length) % stops.length]); if (e.key === "Escape") goTo(null); });
const cv = renderer.domElement; let down = null;
cv.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; });
cv.addEventListener("wheel", () => { if (clock > T_END) free = true; }, { passive: true });
cv.addEventListener("pointerup", (e) => {
  const click = down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 5; down = null;
  if (!click || clock <= T_END) return;
  if (hover && hover.level) { const b = branches[hover.cell]; if (b !== focus || free) goTo(b); } else if (focus || free) goTo(null);
});
cv.addEventListener("pointerleave", () => { hover = null; tip.style.display = "none"; });
cv.addEventListener("pointermove", (e) => {
  if (down && clock > T_END && Math.hypot(e.clientX - down[0], e.clientY - down[1]) >= 5) free = true;
  hover = null;
  if (!e.buttons && clock > T_END) {
    let best = 1e9;
    for (const n of nodes) {
      const px = uni.uW.value / camera.position.distanceTo(n.p); v.copy(n.p).project(camera); if (v.z > 1) continue;
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - v.y * 0.5) * innerHeight - e.clientY) - [70, 44, 10, 0][n.level] * px;
      const rank = Math.max(d, -5) - n.level * 8 - (n.level === 1 ? px * 6 : 0);
      if (d < 10 && rank < best) { best = rank; hover = n; } // small things win over the figure behind them
    }
  }
  cv.style.cursor = hover ? "pointer" : "grab"; tip.style.display = hover ? "block" : "none";
  if (!hover) return;
  tip.textContent = (hover.label || "Nút giả lập") + (hover.level === 3 && hover.cluster !== "news" ? ` · ${hover.type === "Ý tưởng" ? "Ý tưởng, " : ""}${["Chưa làm", "Đang làm", "Đã xong"][hover.status]}` : "");
  tip.style.left = Math.min(e.clientX, innerWidth - 340) + "px"; tip.style.top = Math.min(e.clientY, innerHeight - 90) + "px";
});
btn.querySelector("button").onclick = () => { clock = 0; free = false; focus = null; now3 = null; hover = null; };

let pinAt = 0;
function draw(t, dt = 0) {
  uni.uT.value = t;
  if (free) controls.update();
  else if (Q.get("tour") === "1") apply(tour(t));
  else { const goal = viewOf(focus, t); now3 = now3 && t > T_END ? blend(now3, goal, dt ? 1 - Math.exp(-dt * 2.6) : 1) : goal; apply(now3); }
  camera.updateMatrixWorld();
  place(t);
  core.inner.rotation.y = t * 0.3; core.obj.rotation.y = Math.atan2(camera.position.x, camera.position.z) + 0.3 * Math.sin(t * 0.25);
  uni.uCam.value = Math.min(camera.position.distanceTo(controls.target), 900);
  moving.forEach((l, i) => { const a = l.post ? w1.set(0, -FH, 0).applyMatrix4(l.nb.obj.matrixWorld) : l.na.p; linkA.setXYZ(i, a.x, a.y, a.z); if (l.post) linkB.setXYZ(i, l.nb.p.x, FLOOR + 18, l.nb.p.z); else linkB.setXYZ(i, l.nb.p.x, l.nb.p.y, l.nb.p.z); });
  linkA.needsUpdate = linkB.needsUpdate = true;
  dotNode.forEach((n, i) => { if (n && n.level) dotPos.setXYZ(i, n.p.x, n.p.y, n.p.z); });
  dotPos.needsUpdate = true;
  const lit = hover && hover.level ? hover : focus;
  if (lit) uni.uHover.value = lit.cell;
  uni.uPush.value += ((lit ? 1 : 0) - uni.uPush.value) * (dt ? Math.min(1, dt * 9) : 0.25);
  const s = stops.indexOf(focus); dots.forEach((e, i) => e.classList.toggle("on", i === s));
  pinAt += (stopX(s) - pinAt) * (dt ? Math.min(1, dt * 7) : 0.2); pin.style.left = pinAt.toFixed(2) + "%";
  placeLabels(t);
  renderer.render(scene, camera);
}
window.__draw = draw; // frame-by-frame rendering for video export
window.__info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points });
if (Q.has("t")) draw(+Q.get("t"));
else (function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  // The ring eases to a stop while something is pointed at, so it can be read and clicked.
  pace += ((hover || STILL ? 0 : focus ? 0.5 : 1) - pace) * Math.min(1, dt * 6);
  clock = STILL ? Math.max(clock, 12) : clock + dt * (clock < T_END ? 1 : pace);
  draw(clock, dt);
})();
