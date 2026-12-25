// Option E5: the hologram look of E4 on a clear hierarchy that orbits.
// Kenyawashed is the glass sphere in the middle; branches are smaller spheres circling it on two crossed orbits;
// groups circle their branch, and tasks circle their group. Lines always join a parent to its child.
// All light is additive with the glow drawn into each line and dot, so there is no bloom pass.
// URL options: tint=0 (one ice-blue tone), t=<freeze at second>, dense=1, focus=<branch id>.

import { THREE, setupPersp, buildGraph, seeded, PALETTE } from "../common3d.js";

const Q = new URLSearchParams(location.search);
const TINT = Q.get("tint") !== "0";
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LINE_SCALE = 1.2, NODE_SCALE = 1.2; // raise these for thicker lines and bigger task dots
const RC = 92, RB = 33 * NODE_SCALE, RG = 9.5 * NODE_SCALE; // radius of the core, branch and group bodies
const ORBIT = 318, MOON = 82; // branch orbit around the core, group orbit around a branch
const SPEED = { branch: 0.055, group: 0.16, leaf: 0.26, spin: 0.10 }; // radians per second
const T_END = 6.5, BG = "#0b0d10";
const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
const V = (...a) => new THREE.Vector3(...a);
const rgb = (hex) => { const c = new THREE.Color(hex).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const ICE = [0.50, 0.74, 0.92], PALE = [0.86, 0.95, 1.0];
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const ease = (t, at, dur) => 1 - (1 - THREE.MathUtils.clamp((t - at) / dur, 0, 1)) ** 4;

const { renderer, scene, camera, controls } = setupPersp({ fov: 28, pos: [0, 100, 1100], autoRotate: 0 });
renderer.setClearColor(new THREE.Color(BG), 1);
document.body.style.background = BG;

const graph = buildGraph();
const { nodes, edges, core, ai } = graph;
const parent = new Map();
for (const [a, b, cross] of edges) if (!cross) parent.set(b, a);
const kids = (n) => nodes.filter((m) => parent.get(m) === n);
const byId = (id) => nodes.find((n) => n.id === id);
// Heavy branches sit opposite each other, so the picture stays balanced.
const branches = ["ai", "personal", "job", "research", "comp", "learn", "notice", "news"].map(byId);
const colorOf = (n) => (TINT && n.cluster !== "ai" && n.level ? mix3(rgb(PALETTE[n.cluster]), ICE, 0.12) : ICE);
const share = (l) => (l.length ? l.filter((n) => n.status === 2).length / l.length : 0);
branches.forEach((b, i) => { b.cell = i; b.pct = share(nodes.filter((n) => n.level === 3 && n.cluster === b.cluster)); });
core.pct = share(nodes.filter((n) => n.level === 3));
for (const n of nodes) { n.p = V(); if (n.level) n.cell = branches.find((b) => b.cluster === n.cluster).cell; }

// ---------------------------------------------------------------- hierarchy as nested turning frames
// Each parent carries a tilted orbit plane; children ride on it, evenly spaced, so they can never meet.
const orbits = [0.50, -0.50].map((tilt, k) => {
  const plane = new THREE.Group(), spin = new THREE.Group();
  plane.rotation.set(tilt, 0, k ? 0.16 : -0.16); plane.add(spin); scene.add(plane);
  return { plane, spin };
});
branches.forEach((b, i) => {
  const o = orbits[i % 2], a = i * (Math.PI / 4);
  b.dir = V(Math.cos(a), 0, Math.sin(a)); b.at = 1.7 + i * 0.12;
  b.obj = new THREE.Group(); o.spin.add(b.obj);
  b.body = new THREE.Group(); b.obj.add(b.body);
  const r = seeded("moon" + b.id), gs = kids(b);
  b.plane = new THREE.Group(); b.plane.rotation.set(0.5 + r() * 0.5, 0, (r() - 0.5) * 1.1); b.spin = new THREE.Group();
  b.obj.add(b.plane); b.plane.add(b.spin);
  gs.forEach((g, k) => {
    const c = (k / gs.length) * Math.PI * 2 + r() * 0.3, q = seeded("leaf" + g.id), ls = kids(g);
    g.dir = V(Math.cos(c), 0, Math.sin(c)); g.at = b.at + 1.0 + k * 0.1;
    g.obj = new THREE.Group(); b.spin.add(g.obj);
    g.plane = new THREE.Group(); g.plane.rotation.set(q() * 1.4 - 0.7, 0, q() * 1.4 - 0.7); g.spin = new THREE.Group();
    g.obj.add(g.plane); g.plane.add(g.spin);
    // A few tasks share one ring; many tasks spread over a small shell.
    g.reach = ls.length <= 6 ? 27 : 24 + 3.6 * Math.sqrt(ls.length);
    ls.forEach((l, m) => {
      const a2 = ls.length <= 6 ? (m / ls.length) * Math.PI * 2 : m * 2.39996, y = ls.length <= 6 ? 0 : 1 - ((m + 0.5) / ls.length) * 2, s = Math.sqrt(1 - y * y);
      l.dir = V(Math.cos(a2) * s, y, Math.sin(a2) * s); l.at = g.at + 0.7 + m * 0.04;
    });
  });
});
const groups = nodes.filter((n) => n.level === 2), leaves = nodes.filter((n) => n.level === 3);
const coreObj = new THREE.Group(), facingCam = new THREE.Group(); // facingCam always turns to the viewer: rim shards, contour lines, flare
scene.add(coreObj, facingCam);

/** Puts every node where it belongs at time t. During the intro children fly out of their parent. */
function place(t) {
  orbits.forEach((o) => (o.spin.rotation.y = -t * SPEED.branch));
  coreObj.rotation.y = t * SPEED.spin * 0.6;
  for (const b of branches) {
    b.obj.position.copy(b.dir).multiplyScalar(ORBIT * ease(t, b.at, 1.3));
    b.body.scale.setScalar(Math.max(0.001, ease(t, b.at, 1.1))); b.body.rotation.y = -t * SPEED.spin * 2;
    b.spin.rotation.y = -t * SPEED.group - b.cell;
  }
  for (const g of groups) {
    g.obj.position.copy(g.dir).multiplyScalar(MOON * ease(t, g.at, 1.0));
    g.spin.rotation.y = -t * SPEED.leaf;
  }
  orbits.forEach((o) => o.plane.updateMatrixWorld(true));
  for (const b of branches) b.p.setFromMatrixPosition(b.obj.matrixWorld);
  for (const g of groups) g.p.setFromMatrixPosition(g.obj.matrixWorld);
  for (const l of leaves) { const g = parent.get(l); l.p.copy(l.dir).multiplyScalar(g.reach * ease(t, l.at, 0.8)).applyMatrix4(g.spin.matrixWorld); }
}

// ---------------------------------------------------------------- shared shader pieces
const uni = {
  uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uBase: { value: 1100 }, uCam: { value: 1100 }, uW: { value: 1 },
  uHover: { value: -1 }, uPush: { value: 0 }, uFlare: { value: V(0, 0, 1) },
};
const COMMON = /* glsl */ `
  uniform float uT, uPx, uBase, uCam, uW, uHover, uPush; uniform vec2 uRes;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float cellHot(float cell) { return step(abs(cell - uHover), 0.5) * uPush; }
  // Far side of the orbits is dimmer: this is what makes the depth readable.
  float depthFade(float d) { return mix(1.0, 0.30, smoothstep(uCam - 120.0, uCam + 400.0, d)); }`;
const GLOW = { transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending };

// Dark cores under the glass: they hide whatever passes behind a body.
function occluder(radius, group, order) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 40, 28), new THREE.MeshBasicMaterial({ color: BG }));
  m.renderOrder = order; group.add(m);
}
/** A glass body made of loose triangles. The share of lit triangles is the share of finished work. */
function mosaic({ radius, detail, pct, color, cell, at, group, order, over, fly }) {
  const ico = new THREE.IcosahedronGeometry(1, detail), P = ico.attributes.position, n = P.count / 3, r = seeded("mosaic" + cell), a = V(), c = V();
  const pos = new Float32Array(n * 9), cen = new Float32Array(n * 9), fx = new Float32Array(n * 9), bar = new Float32Array(n * 9);
  for (let t = 0; t < n; t++) {
    c.set(0, 0, 0); for (let k = 0; k < 3; k++) c.add(a.fromBufferAttribute(P, t * 3 + k)); c.normalize();
    const ra = r(), rb = r(), on = r() < pct ? 1 : 0;
    for (let k = 0; k < 3; k++) { const i = t * 3 + k; a.fromBufferAttribute(P, i); pos.set([a.x, a.y, a.z], i * 3); cen.set([c.x, c.y, c.z], i * 3); fx.set([ra, on, rb], i * 3); bar[i * 3 + k] = 1; }
  }
  const g = new THREE.BufferGeometry();
  for (const [k, d] of [["position", pos], ["aC", cen], ["aF", fx], ["aB", bar]]) g.setAttribute(k, new THREE.BufferAttribute(d, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, depthTest: !over, side: THREE.DoubleSide,
    uniforms: { ...uni, uRad: { value: radius }, uAt: { value: at }, uCell: { value: cell }, uFly: { value: fly }, uCol: { value: V(...color) } },
    vertexShader: /* glsl */ `
      attribute vec3 aC, aB, aF; uniform vec3 uFlare, uCol; uniform float uRad, uAt, uCell, uFly; varying vec3 vB, vCol; varying float vA, vEdge;
      ${COMMON}
      void main() {
        float k = clamp((uT - uAt - aF.x * 1.3) / 1.3, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 4.0), hot = cellHot(uCell);
        float patchy = n3(aC * 3.4 + 7.0 + uCell), wave = sin(aC.y * 5.0 + aC.x * 3.0 - uT * 0.9) * 0.5 + 0.5;
        float loose = step(0.93, aF.z) * (0.03 + 0.06 * aF.x) * (0.7 + 0.3 * sin(uT * 0.8 + aF.x * 40.0));
        float rad = uRad * (mix(0.05 + uFly * step(0.62, aF.x), 1.0, e) + loose + hot * 0.22 * aF.x);
        vec3 local = (position - aC) * (0.62 + 0.30 * aF.z) * e; float sp = (1.0 - e) * 7.0 * (aF.z - 0.5);
        local = local * cos(sp) + cross(aC, local) * sin(sp);
        vec4 w = modelMatrix * vec4((aC + local) * rad, 1.0); vec3 nn = normalize(mat3(modelMatrix) * aC), view = normalize(cameraPosition - w.xyz);
        float nv = dot(nn, view), rim = pow(1.0 - abs(nv), 2.6), front = smoothstep(-0.1, 0.3, nv), lamp = pow(max(dot(nn, uFlare), 0.0), 2.5);
        float on = step(0.60 - 0.30 * lamp, aF.x) * smoothstep(0.30, 0.72, patchy);
        vA = mix(0.30, 1.0, front) * (0.05 + on * (0.13 + 0.18 * wave * aF.z) + aF.y * (0.40 + 0.16 * wave));
        vA += rim * (0.16 + 0.95 * lamp + 0.30 * patchy) * step(0.30, aF.z) + lamp * 0.16 * step(0.3, aF.x);
        vA += step(0.9965, h1(aF.x * 91.0 + floor(uT * 3.0 + aF.z * 9.0))) * 0.5 * front;
        vec4 mv = viewMatrix * w; vA *= step(0.001, k) * (1.0 + hot * 1.2) * depthFade(-mv.z);
        vEdge = 0.16 + 0.5 * rim; vB = aB; vCol = mix(uCol, vec3(0.80, 0.93, 1.0), clamp(rim * lamp * 1.6 + aF.y * 0.22, 0.0, 1.0));
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: /* glsl */ `varying vec3 vB, vCol; varying float vA, vEdge;
      void main() { float d = min(vB.x, min(vB.y, vB.z)); float l = 1.0 - smoothstep(0.0, max(fwidth(d) * 1.3, 0.001), d); gl_FragColor = vec4(vCol * vA * (0.80 + l * vEdge * 2.0), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = order; group.add(m);
  // Airy rim, so the body reads as a round glass ball.
  const h = new THREE.Mesh(new THREE.SphereGeometry(radius, 48, 32), new THREE.ShaderMaterial({
    ...GLOW, depthTest: !over, uniforms: { ...uni, uCol: { value: V(...color) }, uAt: { value: at } },
    vertexShader: `varying vec3 vN, vW; varying float vD; ${COMMON} void main(){ vec4 w = modelMatrix * vec4(position,1.0); vN = normalize(mat3(modelMatrix) * position); vW = w.xyz; vec4 mv = viewMatrix * w; vD = depthFade(-mv.z); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uT, uAt; uniform vec3 uFlare, uCol; varying vec3 vN, vW; varying float vD; void main(){ float nv = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), l = pow(max(dot(normalize(vN), uFlare), 0.0), 2.0);
      float a = pow(1.0 - nv, 2.2) * (0.20 + 0.52 * l) + pow(1.0 - nv, 9.0) * (0.25 + 0.9 * l) + 0.03; gl_FragColor = vec4(uCol * 0.75 * a * vD * smoothstep(0.6, 2.0, uT - uAt), 1.0); }`,
  }));
  h.renderOrder = order; group.add(h);
}
mosaic({ radius: RC, detail: 15, pct: core.pct, color: ICE, cell: -5, at: 0.2, group: coreObj, order: 0, over: true, fly: 3.2 });
occluder(RC * 0.985, coreObj, 2);
for (const b of branches) { occluder(RB * 0.97, b.body, 3); mosaic({ radius: RB, detail: 7, pct: b.pct, color: colorOf(b), cell: b.cell, at: b.at - 1.5, group: b.body, order: 4, over: false, fly: 1.5 }); }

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
        vec3 c = mix(vC.rgb, vec3(0.92, 0.98, 1.0), clamp(vC.a * 0.75, 0.0, 0.8)) * a * (edge + halo * min(1.0, vC.a * 1.6));
        if (vS.z >= 0.0) { float p = fract(vS.x - uT * 60.0 / vS.w + vS.z), k = pow(smoothstep(0.80, 1.0, 1.0 - p), 3.0); c += vec3(0.85, 0.96, 1.0) * k * (edge + halo * 2.0) * (0.35 + vC.a) * step(0.999, vR); }
        float tip = smoothstep(0.05, 0.0, vR - vS.x) * step(vR, 0.999); c += vec3(0.8, 0.95, 1.0) * tip * (edge + halo * 2.0);
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = over ? 1 : 5;
  (group || scene).add(m);
  return m;
}

const L = [];
const stroke = (pts, o) => { let len = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push((len += pts[i].distanceTo(pts[i - 1]))); for (let i = 1; i < pts.length; i++) L.push({ a: pts[i - 1], b: pts[i], u0: acc[i - 1] / len, u1: acc[i] / len, len, ...o, ...(o.vary ? { w: o.w * o.vary(i / pts.length), o: o.o * (0.45 + 0.55 * o.vary(i / pts.length)) } : {}) }); };
const flush = (group, over) => { const m = lineMesh(L.slice(), group, over); L.length = 0; return m; };
const circle = (rad, n = 160, from = 0, arc = Math.PI * 2) => Array.from({ length: n + 1 }, (_, k) => { const a = from + (k / n) * arc; return V(Math.cos(a) * rad, 0, Math.sin(a) * rad); });

// Core: Voronoi outlines on the glass, one cell for each branch, and a double icosahedron inside.
{
  const seeds = branches.map((b) => { const r = seeded("cell-3" + b.id); return V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); });
  for (let it = 0; it < 90; it++) for (let i = 0; i < seeds.length; i++) {
    const f = V(); seeds.forEach((s, j) => { if (j !== i) { const d = seeds[i].clone().sub(s); f.addScaledVector(d, 1 / Math.max(0.05, d.lengthSq() ** 1.5)); } });
    seeds[i].addScaledVector(f, 0.03).normalize();
  }
  seeds.forEach((s, i) => {
    const e = V().crossVectors(Math.abs(s.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), s).normalize(), f = V().crossVectors(s, e), r = seeded("petal" + i), start = r() * 6.28, ph = r() * 6.28, lean = r() * 6.28;
    const loop = (round, scale, rad) => Array.from({ length: 91 }, (_, k) => {
      const th = start + (k / 90) * Math.PI * 2, d = e.clone().multiplyScalar(Math.cos(th)).addScaledVector(f, Math.sin(th)), rs = [];
      seeds.forEach((q, j) => { const c = d.dot(q); if (j !== i && c > 1e-3) rs.push(Math.atan2(1 - s.dot(q), c)); });
      const m = Math.min(...rs, 1.5), rho = (m - Math.log(rs.reduce((a, x) => a + Math.exp(-(x - m) * round), 0)) / round) * scale(th);
      return s.clone().multiplyScalar(Math.cos(rho)).addScaledVector(d, Math.sin(rho)).multiplyScalar(rad);
    });
    const vary = (u) => 0.74 + 0.38 * Math.sin(u * 12.566 + ph) * Math.sin(u * 18.85 + ph * 2);
    stroke(loop(26, () => 0.975, RC * 1.006), { w: 1.7, o: 0.80, at: 0.9 + r() * 0.5, dur: 1.4, vary });
    stroke(loop(9, (th) => 1.03 + 0.09 * Math.cos(th - lean), RC * (1.05 + r() * 0.05)), { w: 0.7, o: 0.32, at: 1.3 + r() * 0.6, dur: 1.6 });
  });
  flush(coreObj);
  for (const [rad, o, w] of [[17, 0.8, 1.2], [27, 0.3, 0.8]]) {
    const e = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(rad, 0)).attributes.position;
    for (let i = 0; i < e.count; i += 2) stroke([V().fromBufferAttribute(e, i), V().fromBufferAttribute(e, i + 1)], { w, o, at: (i / e.count) * 0.6, dur: 0.5 });
  }
  flush(coreObj, true);
}
// Orbits: a hairline circle, plus a bright trail behind each body riding on it.
orbits.forEach((o, k) => {
  stroke(circle(ORBIT, 220), { w: 0.9, o: 0.26, at: 1.2 + k * 0.2, dur: 1.8 });
  stroke(circle(ORBIT + 7, 220), { w: 0.6, o: 0.20, dash: 5, at: 1.5 + k * 0.2, dur: 1.8 });
  flush(o.plane);
  for (const b of branches.filter((_, i) => i % 2 === k)) { // bodies turn towards growing angle, so the tail trails at smaller angles
    const pts = circle(ORBIT, 40, Math.atan2(b.dir.z, b.dir.x), -0.62);
    pts.slice(1).forEach((p, i) => L.push({ a: pts[i], b: p, w: 2.2 * (1 - i / 40) + 0.5, o: 0.75 * (1 - i / 40) ** 1.6, col: colorOf(b), at: b.at + 1.1, dur: 0.5, u0: i / 40, u1: (i + 1) / 40, len: 200, cell: b.cell }));
  }
  flush(o.spin);
});
for (const b of branches) {
  if (b === ai) { // no groups yet: two plain rings, so it still reads as a station
    stroke(circle(RB * 1.55, 90), { w: 1.2, o: 0.6, at: b.at + 0.8, dur: 1, cell: b.cell }); stroke(circle(RB * 1.8, 90), { w: 0.8, o: 0.35, dash: 4, at: b.at + 1, dur: 1, cell: b.cell });
  } else stroke(circle(MOON, 110), { w: 0.9, o: 0.36, col: colorOf(b), at: b.at + 0.8, dur: 1.1, cell: b.cell });
  flush(b.plane);
}
for (const g of groups) {
  const e = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(RG, 0)).attributes.position;
  for (let i = 0; i < e.count; i += 2) stroke([V().fromBufferAttribute(e, i), V().fromBufferAttribute(e, i + 1)], { w: 1.2, o: 0.62, col: colorOf(g), at: g.at + 0.2, dur: 0.6, cell: g.cell });
  if (kids(g).length <= 6) stroke(circle(g.reach, 48), { w: 0.7, o: 0.30, col: colorOf(g), at: g.at + 0.6, dur: 0.8, cell: g.cell });
  flush(g.spin);
}
// Parent-to-child links follow the moving nodes, so their ends are rewritten every frame.
const links = edges.map(([a, b, cross], i) => {
  const r = seeded("line" + i)(), at = (b.at ?? 0) + 0.1, col = colorOf(b), base = { a: V(), b: V(), na: a, nb: b, col, at, dur: 0.05, cell: b.cell };
  if (cross) return { ...base, w: 0.5, o: 0.10, len: 200, at: 5.5, dur: 1, cell: -9 };
  if (b.level === 1) return { ...base, w: 2.0, o: 0.62, len: ORBIT, sig: r };
  if (b.level === 2) return { ...base, w: 1.7, o: 0.62, len: MOON, sig: r };
  return { ...base, w: 1.1, o: b.status === 2 ? 0.30 : 0.52, len: 30, sig: b.status === 1 ? r : -1 };
});
const linkMesh = lineMesh(links), linkA = linkMesh.geometry.attributes.iA, linkB = linkMesh.geometry.attributes.iB;
linkA.setUsage(THREE.DynamicDrawUsage); linkB.setUsage(THREE.DynamicDrawUsage);

// Rim layer of the core: jagged contour lines, a crescent of shards, and the flare that lights everything.
{
  const jag = (th, seed) => { let v = 0; for (const [f, a] of [[9, 1], [23, 0.55], [51, 0.32], [97, 0.2]]) v += Math.sin(th * f + seed * f * 1.7) * a; return v; };
  for (const [mid, span, n] of [[2.95, 0.62, 4], [-0.28, 0.72, 5]]) for (let k = 0; k < n; k++) {
    const pts = [], half = span * (0.6 + 0.4 * seeded("c" + mid + k)());
    for (let i = 0; i <= 60; i++) { const u = i / 60, th = mid + (u - 0.5) * 2 * half, env = Math.sin(u * Math.PI) ** 0.7; pts.push(V(Math.cos(th), Math.sin(th), 0).multiplyScalar(RC * (1.05 + k * 0.022 * env) + jag(th, 3 + k * 0.02) * 2.2 * env)); }
    stroke(pts, { w: 0.8, o: 0.42 - k * 0.05, at: 1.6 + k * 0.12, dur: 1.4 });
  }
  flush(facingCam);
  const N = 420, r = seeded("shards"), P = [], F = [];
  for (let i = 0; i < N; i++) { const u = r(), th = 1.35 + u * 3.75, thin = Math.sin(u * Math.PI) ** 0.6, band = r(); P.push(th, RC * (1.13 + 0.24 * band * thin), (r() - 0.5) * 20, 1.3 + r() ** 3 * 7 * thin); F.push(r(), r(), 0.12 + 0.8 * r() ** 2.2, 1 - Math.abs(band - 0.3)); }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.6, -0.5, 0, 0.75, -0.35, 0, 0.1, 0.7, 0], 3));
  g.setAttribute("iP", new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute("iF", new THREE.InstancedBufferAttribute(new Float32Array(F), 4)); g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: /* glsl */ `attribute vec4 iP, iF; varying float vA; ${COMMON}
      void main() { float k = clamp((uT - 0.9 - iF.x * 1.4) / 1.5, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 4.0);
        float th = iP.x + sin(uT * 0.10) * 0.22 + (1.0 - e) * 2.2, rad = iP.y * mix(2.2, 1.0, e) + 1.2 * sin(uT * 0.7 + iF.y * 30.0);
        vec2 er = vec2(cos(th), sin(th)), et = vec2(-er.y, er.x); float s = iP.w * e, tw = cos(uT * (0.3 + iF.x) + iF.y * 40.0), up = step(0.5, iF.y) * 2.0 - 1.0;
        vec2 q = et * position.x * s * 1.5 + er * position.y * up * s * (0.45 + 0.35 * abs(tw)); vA = iF.z * iF.w * e * (0.65 + 0.35 * tw);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(er * rad + q, iP.z, 1.0); }`,
    fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(mix(vec3(0.27,0.47,0.62), vec3(0.75,0.92,1.0), vA) * vA, 1.0); }",
  }));
  m.frustumCulled = false; m.renderOrder = 4; facingCam.add(m);
}
const FLARE_ANGLE = -0.92;
{
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec2 vP; ${COMMON} void main(){ float d = length(vP), k = smoothstep(2.0, 4.2, uT) * (0.92 + 0.08 * sin(uT * 1.7)); vec2 q = vec2(vP.x * ${Math.cos(-FLARE_ANGLE).toFixed(4)} - vP.y * ${Math.sin(-FLARE_ANGLE).toFixed(4)}, vP.x * ${Math.sin(-FLARE_ANGLE).toFixed(4)} + vP.y * ${Math.cos(-FLARE_ANGLE).toFixed(4)});
      float a = exp(-d * d / 60.0) * 1.0 + exp(-d / 17.0) * 0.55 + exp(-d / 58.0) * 0.20 + exp(-abs(q.x) / 2.4 - abs(q.y) / 46.0) * 0.45; a *= 1.0 - smoothstep(120.0, 210.0, d);
      a += (h1(dot(gl_FragCoord.xy, vec2(0.071, 0.113))) - 0.5) * 0.008 * step(0.004, a); gl_FragColor = vec4(mix(vec3(0.28, 0.56, 0.80), vec3(0.95, 0.99, 1.0), smoothstep(0.25, 0.95, a)) * max(a, 0.0) * k, 1.0); }`,
  }));

  flare.position.set(Math.cos(FLARE_ANGLE) * RC * 1.01, Math.sin(FLARE_ANGLE) * RC * 1.01, 0); flare.scale.setScalar(0.62); flare.renderOrder = 6;
  facingCam.add(flare);
}

// ---------------------------------------------------------------- dots: nodes, glows and dust in one draw call
let dotPos; const dotNode = [];
{
  const P = [], C = [], F = [], X = []; // F: size, shape, start, cell. shape: 0 dust, 1 dot, 2 to do, 3 doing, 4 done, 5 idea, 6 progress ring (size in world units), 7 soft glow (world units)
  const add = (p, size, shape, at, col, cell = -9, o = 1, pct = 0, node = null) => { P.push(...p.toArray()); C.push(...col); F.push(size, shape, at, cell); X.push(o, pct); dotNode.push(node); };
  const r = seeded("dust");
  for (let i = 0; i < 1100; i++) { const v = V(r() - 0.5, (r() - 0.5) * 0.7, r() - 0.5).normalize().multiplyScalar(RC * 1.2 + 420 * r() ** 0.8); add(v, r() > 0.95 ? 7 : 2.2 + r() * 2, 0, 0.2 + r() * 1.6, ICE, -9, 0.35 + 0.5 * r()); }
  for (const n of nodes) {
    const col = mix3(colorOf(n), PALE, TINT ? 0.15 : 0.5), at = n.at ?? 0;
    if (n.level === 0) add(n.p, RC * 5.2, 7, 0.6, mix3(ICE, [0, 0.1, 0.3], 0.45), -9, 0.42, 0, n);
    if (n.level === 1) { add(n.p, RB * 5, 7, at, colorOf(n), n.cell, 0.34, 0, n); add(n.p, RB * 2.9, 6, at + 0.8, col, n.cell, 1, n.pct, n); }
    if (n.level === 2) add(n.p, 20, 1, at, col, n.cell, 1, 0, n);
    if (n.level === 3) add(n.p, n.status === 1 ? 38 : 20, n.status === 1 ? 3 : n.status === 2 ? 4 : n.type === "Ý tưởng" ? 5 : 2, at, col, n.cell, 1, 0, n);
  }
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
      void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q), aa = 1.6 / vSz, fall = 1.0 - smoothstep(0.7, 1.0, d), halo = exp(-d * d * 7.0) * fall, a = 0.0; vec3 w = vec3(0.96, 0.99, 1.0), c = vC;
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

// ---------------------------------------------------------------- HUD and labels
document.getElementById("legend").innerHTML = ""; document.querySelectorAll(".corner").forEach((e) => e.remove());
document.getElementById("cap").innerHTML = "<b>Option E5</b><span>Hologram orbit</span>";
const css = document.createElement("style");
css.textContent = `
  .l { position: fixed; left: 0; top: 0; pointer-events: none; white-space: nowrap; will-change: transform, opacity; transition: opacity .25s; opacity: 0; color: #eaf6ff; text-shadow: 0 0 3px ${BG}, 0 0 6px ${BG}, 0 0 10px ${BG}; }
  .l0 { font: 600 15px/1 "Inter", sans-serif; letter-spacing: .16em; } .l1 { font: 600 15px/1 "Inter", sans-serif; letter-spacing: .02em; } .l1 s { text-decoration: none; font: 500 12px/1 ${MONO}; color: #8fc0de; margin-left: 8px; }
  .l2 { font: 500 12px/1 ${MONO}; color: #b7d9ee; }
  #key, #btn { position: fixed; bottom: 30px; font: 500 11.5px/1 ${MONO}; color: #a9c6d8; } #key { left: 36px; display: grid; grid-template-columns: 14px auto; gap: 9px 10px; align-items: center; } #key svg { width: 14px; height: 14px; overflow: visible; }
  #btn { right: 36px; display: flex; gap: 8px; } #btn button { all: unset; cursor: pointer; border: 1px solid #35566b; color: #d9eefb; padding: 9px 13px; border-radius: 2px; } #btn button:hover, #btn button:focus-visible { border-color: #bfe6ff; background: #12212b; }
  #tip { position: fixed; display: none; pointer-events: none; max-width: 320px; padding: 8px 11px; background: rgba(10,18,24,.94); border: 1px solid #6fa9ca; color: #eef8ff; font: 500 12.5px/1.45 ${MONO}; transform: translate(16px,16px); z-index: 9; }`;
document.head.append(css);
const el = (cls, id, html) => { const e = document.createElement("div"); e.className = cls; if (id) e.id = id; e.innerHTML = html; document.body.append(e); return e; };
const svg = (s) => `<svg viewBox="-7 -7 14 14" fill="none" stroke="#cfeaff" stroke-width="1.3">${s}</svg>`;
el("", "key", `${svg('<circle r="3" fill="#fff" stroke="none"/><circle r="6" stroke-opacity=".6"/>')}Đang làm${svg('<circle r="4.5"/><circle r="1.4" fill="#cfeaff" stroke="none"/>')}Chưa làm${svg('<path d="M0-4.5 4.8 4H-4.8Z" fill="#6f9cb8" stroke="none"/>')}Đã xong${svg('<path d="M0-5 5 0 0 5-5 0Z"/>')}Ý tưởng`);
const btn = el("", "btn", `<button id="re">Phát lại</button><button id="tn">${TINT ? "Một tông xanh" : "Màu theo nhánh"}</button>`), tip = el("", "tip", "");
await Promise.all([`600 15px "Inter"`, `500 12px "IBM Plex Mono"`].map((f) => document.fonts.load(f, "KENYAWASHED ẠếộTrạm").catch(() => {})));

const labels = nodes.filter((n) => n.level <= 2).map((n) => {
  const e = el(`l l${n.level}`, "", ""); e.append(n.label);
  if (n.level === 1 && n !== ai) e.insertAdjacentHTML("beforeend", `<s>${Math.round(n.pct * 100)}%</s>`);
  return { n, e, w: e.offsetWidth, h: e.offsetHeight, o: 0 };
});
const v = V(), cdir = V(), w1 = V();
/** True when the core sits between the camera and this point. */
function behindCore(p, pad = 1) {
  cdir.subVectors(p, camera.position); const len = cdir.length(); cdir.divideScalar(len);
  const s = -camera.position.dot(cdir); // closest approach to the core along the ray
  return s < len && w1.copy(camera.position).addScaledVector(cdir, s).length() < RC * pad;
}
function placeLabels(t) {
  const W = innerWidth, H = innerHeight, taken = [], camD = camera.position.distanceTo(controls.target);
  for (const l of labels) l.d = camera.position.distanceTo(l.n.p);
  labels.sort((a, b) => a.n.level - b.n.level || a.d - b.d);
  for (const l of labels) {
    v.copy(l.n.p).project(camera);
    const px = uni.uW.value / l.d, lift = l.n.level === 0 ? 0 : l.n.level === 1 ? RB * 1.35 * px + 12 : RG * px + 12;
    const x = (v.x * 0.5 + 0.5) * W, y = (0.5 - v.y * 0.5) * H - lift;
    const show = v.z < 1 && t > (l.n.at ?? 0) + (l.n.level ? 0.7 : 1.4) && (l.n.level === 0 || !behindCore(l.n.p, l.n.level === 1 ? 0.9 : 1.02));
    const hit = !show || taken.some((o) => Math.abs(o.x - x) < (o.w + l.w) / 2 + 6 && Math.abs(o.y - y) < (o.h + l.h) / 2 + 4);
    if (!hit) taken.push({ x, y, w: l.w, h: l.h });
    l.e.style.transform = `translate(${(x - l.w / 2).toFixed(1)}px,${(y - l.h / 2).toFixed(1)}px)`;
    l.e.style.opacity = hit ? 0 : l.n.level ? 1 - 0.55 * THREE.MathUtils.smoothstep(l.d, camD - 60, camD + 400) : 1;
  }
}

// ---------------------------------------------------------------- camera, focus, hover, clock
let fitDist = 1100, free = false, hover = null, focus = Q.get("focus") ? byId(Q.get("focus")) : null, clock = 0, prev = performance.now(), pace = 1, moving = false;
const rad = THREE.MathUtils.degToRad, AZ = +(Q.get("az") || 20), EL = 20;
const sph = (az, elv, d) => V(Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)).multiplyScalar(d);
function fit() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const half = Math.tan(rad(camera.fov / 2));
  fitDist = Math.max(385 / half, (ORBIT + MOON + 95) / (half * camera.aspect));
  renderer.getDrawingBufferSize(uni.uRes.value); uni.uPx.value = renderer.getPixelRatio(); uni.uBase.value = fitDist; uni.uW.value = innerHeight / (2 * half);
  controls.minDistance = 160; controls.maxDistance = fitDist * 2;
}
fit(); addEventListener("resize", fit);
function cameraAt(t) {
  const k = THREE.MathUtils.clamp((t - 0.8) / 4.4, 0, 1), e = k * k * (3 - 2 * k);
  camera.position.copy(sph(rad(AZ - 50 * (1 - e) + Math.max(0, t - 3) * 0.8), rad(EL - 12 * (1 - e) + 3 * Math.sin(t * 0.14)), fitDist * (0.44 + 0.56 * e)));
  controls.target.set(0, 0, 0); camera.lookAt(0, 0, 0);
}
/** Flies to a branch and stays with it; with no branch it flies back to the whole graph. */
function follow(k) {
  const goal = focus ? focus.p : v.set(0, 0, 0), dist = focus ? 430 : fitDist, off = w1.subVectors(camera.position, controls.target);
  const shift = goal.clone().sub(controls.target).multiplyScalar(k), len = off.length();
  controls.target.add(shift); camera.position.add(shift);
  camera.position.copy(controls.target).add(off.setLength(len + (dist - len) * k));
  if (!focus && Math.abs(len - dist) < 2 && controls.target.length() < 1) moving = false;
}
const cv = renderer.domElement; let down = null;
cv.addEventListener("pointerdown", (e) => { down = [e.clientX, e.clientY]; if (clock > T_END) free = true; });
cv.addEventListener("wheel", () => { if (clock > T_END) { free = true; moving = false; if (!focus) return; focus = null; } }, { passive: true });
cv.addEventListener("pointerup", (e) => {
  if (!down || clock <= T_END || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 5) return;
  const b = hover && hover.level ? branches[hover.cell] : null;
  if (!b && !focus) return;
  focus = b && b !== focus ? b : null; moving = true; free = true;
  hover = null; tip.style.display = "none"; // the view is about to move away from the pointer
});
cv.addEventListener("pointerleave", () => { hover = null; tip.style.display = "none"; });
cv.addEventListener("pointermove", (e) => {
  hover = null;
  if (!e.buttons && clock > T_END) {
    let best = 1e9;
    for (const n of nodes) {
      if (n.level && behindCore(n.p)) continue;
      const px = uni.uW.value / camera.position.distanceTo(n.p); v.copy(n.p).project(camera);
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - v.y * 0.5) * innerHeight - e.clientY) - [RC, RB, RG, 0][n.level] * px;
      if (d < 10 && Math.max(d, -5) - n.level * 6 < best) { best = Math.max(d, -5) - n.level * 6; hover = n; } // small things win over the body behind them
    }
  }
  cv.style.cursor = hover ? "pointer" : "grab"; tip.style.display = hover ? "block" : "none";
  if (!hover) return;
  tip.textContent = (hover.label || "Nút giả lập") + (hover.level === 3 && hover.cluster !== "news" ? ` · ${hover.type === "Ý tưởng" ? "Ý tưởng, " : ""}${["Chưa làm", "Đang làm", "Đã xong"][hover.status]}` : "");
  tip.style.left = Math.min(e.clientX, innerWidth - 340) + "px"; tip.style.top = Math.min(e.clientY, innerHeight - 90) + "px";
});
btn.querySelector("#re").onclick = () => { clock = 0; free = false; focus = null; moving = false; hover = null; };
btn.querySelector("#tn").onclick = () => { TINT ? Q.set("tint", "0") : Q.delete("tint"); location.search = Q; };

function draw(t, dt = 0) {
  uni.uT.value = t;
  place(t);
  if (!free) cameraAt(t); else { if (focus || moving) follow(dt ? 1 - Math.exp(-dt * 3.2) : 1); controls.update(); }
  camera.updateMatrixWorld();
  uni.uCam.value = camera.position.distanceTo(controls.target);
  links.forEach((l, i) => { linkA.setXYZ(i, l.na.p.x, l.na.p.y, l.na.p.z); linkB.setXYZ(i, l.nb.p.x, l.nb.p.y, l.nb.p.z); });
  linkA.needsUpdate = linkB.needsUpdate = true;
  dotNode.forEach((n, i) => { if (n && n.level) dotPos.setXYZ(i, n.p.x, n.p.y, n.p.z); });
  dotPos.needsUpdate = true;
  facingCam.quaternion.copy(camera.quaternion);
  // Perspective shows the rim slightly in front of the centre; move the rim layer there so it hugs the outline.
  const D = camera.position.length();
  facingCam.position.copy(camera.position).multiplyScalar((RC * RC) / (D * D)); facingCam.scale.setScalar(Math.sqrt(1 - (RC / D) ** 2));
  uni.uFlare.value.set(Math.cos(FLARE_ANGLE), Math.sin(FLARE_ANGLE), 0.25).normalize().applyQuaternion(camera.quaternion);
  const lit = hover && hover.level ? hover : focus;
  if (lit) uni.uHover.value = lit.cell;
  uni.uPush.value += ((lit ? 1 : 0) - uni.uPush.value) * Math.min(1, dt * 9);
  placeLabels(t);
  renderer.render(scene, camera);
}
window.__draw = draw; // frame-by-frame rendering for video export
window.__info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points });
if (Q.has("t")) { if (focus) { cameraAt(9); free = true; } draw(+Q.get("t")); }
else (function loop() {
  requestAnimationFrame(loop);
  const now = performance.now(), dt = Math.min(0.05, (now - prev) / 1000); prev = now;
  // Orbits ease to a stop while something is pointed at, so it can be read and clicked.
  pace += ((hover || STILL ? 0 : focus ? 0.35 : 1) - pace) * Math.min(1, dt * 6);
  clock = STILL ? 12 : clock + dt * (clock < T_END ? 1 : pace);
  draw(clock, dt);
})();
