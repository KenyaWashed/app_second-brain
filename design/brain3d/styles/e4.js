// Option E4: the brain as a hologram sphere. Every branch owns one Voronoi cell of the surface and one
// bright apex outside it; lines fan from the apex down to its groups, and tasks sit around each group.
// The share of lit triangles in a cell is the share of finished work.
// All light is additive with the glow drawn into each line and dot, so there is no bloom pass and no sorting.
// URL options: tint=1 (branch colours), t=<freeze at second>, dense=1.

import { THREE, setupPersp, buildGraph, seeded, PALETTE } from "../common3d.js";

const Q = new URLSearchParams(location.search);
const TINT = Q.get("tint") === "1";
const STILL = matchMedia("(prefers-reduced-motion: reduce)").matches;
const LINE_SCALE = 1.2, NODE_SCALE = 1.2; // raise these for thicker lines and bigger nodes
const R = 200, T_END = 6.2, BG = "#0b0d10";
const MONO = '"IBM Plex Mono", ui-monospace, Consolas, monospace';
const V = (...a) => new THREE.Vector3(...a);
const rgb = (hex) => { const c = new THREE.Color(hex).convertLinearToSRGB(); return [c.r, c.g, c.b]; };
const ICE = [0.50, 0.74, 0.92], PALE = [0.86, 0.95, 1.0];
const mix3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

const { renderer, scene, camera, controls } = setupPersp({ fov: 28, pos: [0, 100, 1100], autoRotate: 0 });
renderer.setClearColor(new THREE.Color(BG), 1);
document.body.style.background = BG;

const graph = buildGraph();
const { nodes, edges, core, ai } = graph;
const parent = new Map();
for (const [a, b, cross] of edges) if (!cross) parent.set(b, a);
const kids = (n) => nodes.filter((m) => parent.get(m) === n);
const branches = [ai, ...graph.clusters.map((c) => nodes.find((n) => n.id === c.id))];
const colorOf = (n) => (TINT && n.cluster !== "ai" && n.level ? mix3(rgb(PALETTE[n.cluster]), ICE, 0.12) : ICE);
branches.forEach((b, i) => {
  b.cell = i;
  const l = nodes.filter((n) => n.level === 3 && n.cluster === b.cluster);
  b.pct = l.length ? l.filter((n) => n.status === 2).length / l.length : 0;
});
for (const n of nodes) if (n.level) n.cell = branches.find((b) => b.cluster === n.cluster).cell;

// ---------------------------------------------------------------- cells: evenly spread seeds, then each cell's outline
const seeds = branches.map((b) => { const r = seeded("cell-3" + b.id); return V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); });
for (let it = 0; it < 90; it++) for (let i = 0; i < seeds.length; i++) {
  const f = V();
  seeds.forEach((s, j) => { if (j !== i) { const d = seeds[i].clone().sub(s); f.addScaledVector(d, 1 / Math.max(0.05, d.lengthSq() ** 1.5)); } });
  seeds[i].addScaledVector(f, 0.03).normalize(); // stops early on purpose: slightly uneven cells look less mechanical
}
const frames = seeds.map((s) => { const a = V().crossVectors(Math.abs(s.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), s).normalize(); return [a, V().crossVectors(s, a)]; });
/** Angular distance from a cell's seed to its border in tangent direction th; round > 0 softens the corners. */
function reach(i, th, round = 0) {
  const d = frames[i][0].clone().multiplyScalar(Math.cos(th)).addScaledVector(frames[i][1], Math.sin(th));
  const rs = [];
  seeds.forEach((s, j) => { const k = d.dot(s); if (j !== i && k > 1e-3) rs.push(Math.atan2(1 - seeds[i].dot(s), k)); });
  const m = Math.min(...rs, 1.5);
  if (!round) return m;
  return -Math.log(rs.reduce((sum, r) => sum + Math.exp(-(r - m) * round), 0)) / round + m;
}
const onCell = (i, th, rho, rad = R) => {
  const d = frames[i][0].clone().multiplyScalar(Math.cos(th)).addScaledVector(frames[i][1], Math.sin(th));
  return seeds[i].clone().multiplyScalar(Math.cos(rho)).addScaledVector(d, Math.sin(rho)).multiplyScalar(rad);
};
const cellOf = (p) => { let best = 0, m = -9; seeds.forEach((s, i) => { const k = s.dot(p); if (k > m) { m = k; best = i; } }); return best; };

// ---------------------------------------------------------------- node positions
core.p = V(0, 0, 0);
branches.forEach((b, i) => { b.p = seeds[i].clone().multiplyScalar(R * (1.42 + seeded("apex" + b.id)() * 0.34)); b.at = 2.5 + i * 0.13; });
for (const b of branches) {
  const gs = kids(b), i = b.cell, off = seeded("off" + b.id)() * 6.28;
  gs.forEach((g, k) => {
    const th = off + (k / gs.length) * Math.PI * 2 + (seeded("th" + g.id)() - 0.5) * 0.5;
    g.p = onCell(i, th, reach(i, th) * (gs.length === 1 ? 0.2 : 0.56));
    g.at = b.at + 0.75 + k * 0.12;
    const ls = kids(g);
    ls.forEach((l, m) => {
      const a = m * 2.39996 + seeded(l.id)() * 0.9, n = g.p.clone().normalize();
      const e = V().crossVectors(V(0.3, 1, 0.2), n).normalize(), f = V().crossVectors(n, e);
      const rad = 0.15 + 0.035 * Math.sqrt(m) * (ls.length > 8 ? 1.5 : 1);
      l.p = n.addScaledVector(e, Math.cos(a) * rad).addScaledVector(f, Math.sin(a) * rad).normalize().multiplyScalar(R);
      l.at = g.at + 0.4 + seeded("at" + l.id)() * 0.5;
    });
  });
}
{ // spread points along the surface, but keep each inside its own cell
  const pts = nodes.filter((n) => n.level > 1), d = V(), gap = (a, b) => (a.level === 2 || b.level === 2 ? 25 : 17) * (pts.length > 120 ? 0.72 : 1.1);
  for (let it = 0; it < 160; it++) {
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length; j++) {
      const L = d.subVectors(pts[i].p, pts[j].p).length() || 1, m = gap(pts[i], pts[j]);
      if (L < m) { d.multiplyScalar(((m - L) / L) * 0.3); pts[i].p.add(d); pts[j].p.sub(d); }
    }
    for (const n of pts) {
      n.p.normalize();
      const s = seeds[n.cell], c = n.p.dot(s), th = Math.atan2(n.p.dot(frames[n.cell][1]), n.p.dot(frames[n.cell][0])), lim = reach(n.cell, th) * 0.86;
      if (Math.acos(Math.min(1, c)) > lim) n.p.copy(onCell(n.cell, th, lim, 1));
      n.p.multiplyScalar(R);
    }
  }
}

// ---------------------------------------------------------------- shared shader pieces
const uni = {
  uT: { value: 0 }, uRes: { value: new THREE.Vector2() }, uPx: { value: 1 }, uBase: { value: 1100 },
  uHover: { value: -1 }, uPush: { value: 0 }, uLift: { value: -1 }, uLiftK: { value: 0 }, uFlare: { value: V(0, 0, 1) },
};
const COMMON = /* glsl */ `
  uniform float uT, uPx, uBase, uHover, uPush, uLift, uLiftK; uniform vec2 uRes;
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float h3(vec3 p) { return fract(sin(dot(p, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float n3(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
  float cellOut(float cell) { return step(abs(cell - uLift), 0.5) * uLiftK * 0.05 + step(abs(cell - uHover), 0.5) * uPush * 0.09; }
  float cellHot(float cell) { return step(abs(cell - uHover), 0.5) * uPush; }
  // Things on the far side stay visible through the glass, only much fainter.
  float facing(vec3 p, float far) { float l = length(p); return l < 1.0 ? 1.0 : mix(far, 1.0, smoothstep(-0.15, 0.42, dot(p / l, normalize(cameraPosition)))); }`;
const GLOW = { transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending };
const world = new THREE.Group(), facingCam = new THREE.Group(); // facingCam always turns to the viewer: rim shards, contour lines, flare
scene.add(world, facingCam);

// ---------------------------------------------------------------- triangle mosaic
{
  const ico = new THREE.IcosahedronGeometry(1, 23), P = ico.attributes.position, n = P.count / 3;
  const pos = new Float32Array(n * 9), cen = new Float32Array(n * 9), fx = new Float32Array(n * 12), bar = new Float32Array(n * 9), col = new Float32Array(n * 9);
  const r = seeded("mosaic"), byCell = seeds.map(() => []), a = V(), c = V();
  for (let t = 0; t < n; t++) {
    c.set(0, 0, 0);
    for (let k = 0; k < 3; k++) c.add(a.fromBufferAttribute(P, t * 3 + k));
    c.normalize();
    const cell = cellOf(c), ra = r(), rb = r(), tint = colorOf(branches[cell]);
    byCell[cell].push({ t, key: r() });
    for (let k = 0; k < 3; k++) {
      a.fromBufferAttribute(P, t * 3 + k);
      const i = t * 3 + k;
      pos.set([a.x, a.y, a.z], i * 3); cen.set([c.x, c.y, c.z], i * 3); fx.set([ra, 0, cell, rb], i * 4); col.set(tint, i * 3);
      bar[i * 3 + k] = 1;
    }
  }
  byCell.forEach((list, cell) => list.sort((x, y) => x.key - y.key).slice(0, Math.round(list.length * branches[cell].pct)).forEach(({ t }) => { for (let k = 0; k < 3; k++) fx[(t * 3 + k) * 4 + 1] = 1; }));
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3)); g.setAttribute("aC", new THREE.BufferAttribute(cen, 3));
  g.setAttribute("aF", new THREE.BufferAttribute(fx, 4)); g.setAttribute("aB", new THREE.BufferAttribute(bar, 3)); g.setAttribute("aCol", new THREE.BufferAttribute(col, 3));
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: /* glsl */ `
      attribute vec3 aC, aB, aCol; attribute vec4 aF; uniform vec3 uFlare; varying vec3 vB, vCol; varying float vA, vHot, vEdge;
      ${COMMON}
      void main() {
        float k = clamp((uT - 0.7 - aF.x * 1.5) / 1.5, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 4.0);
        float patchy = n3(aC * 3.4 + 7.0), wave = sin(aC.y * 5.0 + aC.x * 3.0 - uT * 0.9) * 0.5 + 0.5;
        // Loose shards hover a little above the surface; the rest lie flat.
        float loose = step(0.93, aF.w) * (0.02 + 0.05 * aF.x) * (0.7 + 0.3 * sin(uT * 0.8 + aF.x * 40.0));
        float rad = ${R.toFixed(1)} * (mix(0.05 + 2.1 * step(0.62, aF.x), 1.0, e) + loose + cellOut(aF.z) * (0.6 + 0.6 * aF.x));
        float size = (0.62 + 0.30 * aF.w) * e;
        vec3 local = (position - aC) * size; float sp = (1.0 - e) * 7.0 * (aF.w - 0.5);
        local = local * cos(sp) + cross(aC, local) * sin(sp);
        vec3 w = (aC + local) * rad, view = normalize(cameraPosition - w);
        float nv = dot(aC, view), rim = pow(1.0 - abs(nv), 3.2), front = smoothstep(-0.1, 0.3, nv);
        float lamp = pow(max(dot(aC, uFlare), 0.0), 3.0); // the side near the flare is lit
        float on = step(0.60 - 0.30 * lamp, aF.x) * smoothstep(0.30, 0.72, patchy);
        vA = mix(0.30, 1.0, front) * (0.035 + on * (0.10 + 0.16 * wave * aF.w) + aF.y * (0.34 + 0.16 * wave));
        vA += rim * (0.10 + 0.95 * lamp + 0.28 * patchy) * step(0.34, aF.w);
        vA += lamp * 0.13 * step(0.3, aF.x);
        vA += step(0.9965, h1(aF.x * 91.0 + floor(uT * 3.0 + aF.w * 9.0))) * 0.5 * front; // single tiles blink
        vHot = cellHot(aF.z); vA *= step(0.001, k) * (1.0 + vHot * 1.3); vA += (1.0 - e) * 0.28 * step(0.001, k);
        vEdge = 0.16 + 0.5 * rim; vB = aB; vCol = mix(aCol, vec3(0.80, 0.93, 1.0), clamp(rim * lamp * 1.6 + aF.y * 0.22, 0.0, 1.0));
        gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      varying vec3 vB, vCol; varying float vA, vHot, vEdge;
      void main() { float d = min(vB.x, min(vB.y, vB.z)); float l = 1.0 - smoothstep(0.0, max(fwidth(d) * 1.3, 0.001), d); gl_FragColor = vec4(vCol * vA * (0.80 + l * vEdge * 2.0), 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 1;
  world.add(m);
}
{ // a dark lens inside the sphere so far lines read softer, plus an airy rim
  const m = new THREE.Mesh(new THREE.SphereGeometry(R * 1.0, 96, 64), new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni,
    vertexShader: "varying vec3 vN, vW; void main(){ vN = normalize(position); vW = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `${COMMON} uniform vec3 uFlare; varying vec3 vN, vW; void main(){ float nv = max(dot(normalize(vN), normalize(cameraPosition - vW)), 0.0), l = pow(max(dot(normalize(vN), uFlare), 0.0), 2.0);
      float a = pow(1.0 - nv, 2.4) * (0.10 + 0.52 * l) + pow(1.0 - nv, 14.0) * (0.10 + 0.9 * l) + 0.022; a *= smoothstep(1.4, 3.2, uT); gl_FragColor = vec4(vec3(0.30, 0.55, 0.76) * a, 1.0); }`,
  }));
  m.renderOrder = 0;
  world.add(m);
}

// ---------------------------------------------------------------- lines: screen-width quads with their own glow
const quad = new THREE.BufferGeometry();
quad.setAttribute("position", new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3));
quad.setIndex([0, 1, 2, 0, 2, 3]);
function lineMesh(list, group) {
  // seg: a, b, w (px), o (opacity), col, u0, u1 (place along the whole stroke), at, dur, dash (world units), sig (moving light), cell, far
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index; g.setAttribute("position", quad.attributes.position);
  const at = (k, size, f) => g.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap(f)), size));
  at("iA", 3, (s) => s.a.toArray()); at("iB", 3, (s) => s.b.toArray());
  at("iC", 4, (s) => [...(s.col || ICE), s.o]);
  at("iU", 4, (s) => [s.u0 ?? 0, s.u1 ?? 1, s.at ?? 0, s.dur ?? 0.7]);
  at("iW", 4, (s) => [s.w * LINE_SCALE, s.dash ?? 0, s.sig ?? -1, s.cell ?? -9]);
  at("iE", 3, (s) => [s.far ?? 0.2, s.len ?? s.a.distanceTo(s.b), s.pinA ? 0 : 1]); // pinA: only the b end follows its cell when it lifts
  g.instanceCount = list.length;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni,
    vertexShader: /* glsl */ `
      attribute vec3 iA, iB; attribute vec4 iC, iU, iW; attribute vec3 iE; varying vec4 vC; varying vec3 vL; varying vec4 vS; varying float vR;
      ${COMMON}
      void main() {
        vec3 a = iA * (1.0 + cellOut(iW.w) * iE.z), b = iB * (1.0 + cellOut(iW.w));
        vec4 A = projectionMatrix * modelViewMatrix * vec4(a, 1.0), B = projectionMatrix * modelViewMatrix * vec4(b, 1.0);
        vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uRes + 1e-5), nor = vec2(-dir.y, dir.x);
        vec4 P = mix(A, B, position.x); float persp = clamp(uBase / P.w, 0.55, 2.2), half_ = iW.x * persp * 0.5 + 6.0 * persp;
        P.xy += nor * position.y * half_ * uPx * 2.0 / uRes * P.w;
        gl_Position = P;
        float hot = cellHot(iW.w); vec3 mid = mix(iA, iB, position.x);
        vC = vec4(iC.rgb, iC.a * (iE.x > 1.5 ? 1.0 : facing((modelMatrix * vec4(mid, 1.0)).xyz, iE.x)) * (1.0 + hot * 0.9));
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
  m.frustumCulled = false; m.renderOrder = 2;
  (group || world).add(m);
}
const L = [];
const stroke = (pts, o) => { let len = 0; const acc = [0]; for (let i = 1; i < pts.length; i++) acc.push((len += pts[i].distanceTo(pts[i - 1]))); for (let i = 1; i < pts.length; i++) L.push({ a: pts[i - 1], b: pts[i], u0: acc[i - 1] / len, u1: acc[i] / len, len, ...o, ...(o.vary ? { w: o.w * o.vary(i / pts.length), o: o.o * (0.45 + 0.55 * o.vary(i / pts.length)) } : {}) }); };
// Cell outlines: a strong rounded one, a hairline on the true border, and thin petals floating above.
seeds.forEach((s, i) => {
  const col = colorOf(branches[i]), r = seeded("petal" + i), start = r() * 6.28, N = 110, ph = r() * 6.28;
  const vary = (u) => 0.62 + 0.38 * Math.sin(u * 12.566 + ph) * Math.sin(u * 18.85 + ph * 2) + 0.12;
  const loop = (f, rad) => Array.from({ length: N + 1 }, (_, k) => { const th = start + (k / N) * Math.PI * 2; return onCell(i, th, f(th), rad); });
  stroke(loop((th) => reach(i, th, 26) - 0.012, R * 1.004), { w: 2.2, o: 0.84, col, at: 1.7 + r() * 0.7, dur: 1.7, cell: i, far: 0.13, vary });
  stroke(loop((th) => reach(i, th), R * 1.02), { w: 0.8, o: 0.34, col, at: 2.1 + r() * 0.6, dur: 1.6, cell: i, far: 0.1 });
  for (let k = 0; k < 2; k++) {
    const lean2 = r() * 6.28, rough = r() * 9; // hand-drawn echoes that drift off the border
    stroke(loop((th) => reach(i, th, 14) * (0.95 + 0.05 * Math.cos(th - lean2) + 0.012 * Math.sin(th * 3 + rough)), R * (1.012 + k * 0.02)), { w: 0.8, o: 0.30, col, at: 2.3 + r() * 0.6, dur: 1.8, cell: i, far: 0.1 });
  }
  const lean = r() * 6.28;
  stroke(loop((th) => reach(i, th, 7) * (1.05 + 0.10 * Math.cos(th - lean)), R * (1.07 + r() * 0.05)), { w: 0.8, o: 0.30, col, at: 2.6 + r() * 0.8, dur: 2, cell: i, far: 0.16 });
});
// Inside a cell, hairlines split the ground between its groups.
for (const b of branches) {
  const gs = kids(b), dirs = gs.map((g) => g.p.clone().normalize());
  for (let i = 0; i < gs.length; i++) for (let j = i + 1; j < gs.length; j++) {
    const n = dirs[i].clone().sub(dirs[j]).normalize(), e = V().crossVectors(Math.abs(n.y) > 0.9 ? V(1, 0, 0) : V(0, 1, 0), n).normalize(), f = V().crossVectors(n, e);
    let run = [];
    const flush = () => { if (run.length > 3) stroke(run, { w: 1.1, o: 0.50, col: colorOf(b), at: 3.2, dur: 1.2, cell: b.cell, far: 0.12 }); run = []; };
    for (let k = 0; k <= 260; k++) {
      const a = (k / 260) * Math.PI * 2, p = e.clone().multiplyScalar(Math.cos(a)).addScaledVector(f, Math.sin(a)), d = p.dot(dirs[i]);
      if (cellOf(p) === b.cell && dirs.every((q, m) => m === i || m === j || q.dot(p) <= d)) run.push(p.multiplyScalar(R * 1.004)); else flush();
    }
    flush();
  }
}
// The graph itself.
edges.forEach(([a, b, cross], i) => {
  const r = seeded("line" + i)();
  if (cross) return void stroke([a.p, b.p], { w: 0.6, o: 0.13, at: 5, dur: 1, far: 0.1 });
  if (a.level === 0) stroke([a.p, b.p], { w: 1.2, o: 0.34, col: colorOf(b), at: b.at - 0.6, dur: 0.7, sig: r, far: 0.35 });
  if (a.level === 1) stroke([a.p, b.p], { w: 1.8, o: 0.62, col: colorOf(b), at: b.at - 0.5, dur: 0.6, sig: r, far: 0.3, cell: b.cell, pinA: true });
  if (a.level === 2) stroke([a.p, b.p], { w: 1.2, o: b.status === 2 ? 0.30 : 0.56, col: colorOf(b), at: b.at - 0.35, dur: 0.4, sig: b.status === 1 ? r : -1, cell: b.cell, far: 0.14 });
});
for (let k = 0; k < 4; k++) { const th = k * 1.57 + 0.4; stroke([ai.p, onCell(ai.cell, th, reach(ai.cell, th) * 0.7)], { w: 1.4, o: 0.5, at: ai.at + 0.3, dur: 0.6, sig: k * 0.25, far: 0.3, cell: ai.cell, pinA: true }); }
// Outer cage: neighbouring apexes, as faint double lines. Structure only, so it stays the weakest layer.
for (let i = 0; i < seeds.length; i++) for (let j = i + 1; j < seeds.length; j++) {
  const mid = seeds[i].clone().add(seeds[j]).normalize();
  if (seeds.some((s, k) => k !== i && k !== j && s.dot(mid) > seeds[i].dot(mid) + 0.02)) continue;
  const at = Math.max(branches[i].at, branches[j].at) + 0.2, d = V(0, 1.6, 0);
  stroke([branches[i].p, branches[j].p], { w: 1.0, o: 0.30, at, dur: 0.9, far: 0.4 });
  stroke([branches[i].p.clone().add(d), branches[j].p.clone().add(d)], { w: 0.6, o: 0.16, at: at + 0.1, dur: 0.9, far: 0.4 });
}
// Survey ticks pointing away from the sphere.
{
  const r = seeded("rays");
  for (let k = 0; k < 18; k++) { const y = 1 - ((k + 0.5) / 18) * 2, a = k * 2.39996, s = Math.sqrt(1 - y * y), n = V(s * Math.cos(a), y, s * Math.sin(a)); stroke([n.clone().multiplyScalar(R * (0.72 + r() * 0.3)), n.clone().multiplyScalar(R * (1.3 + r() * 0.35))], { w: 0.9, o: 0.42, dash: 5.2, at: 3 + r() * 1.5, dur: 1.2, far: 0.35 }); }
}
// Core: a small double icosahedron.
for (const [rad, o, w] of [[26, 0.75, 1.3], [40, 0.28, 0.8]]) {
  const e = new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(rad, 0)).attributes.position;
  for (let i = 0; i < e.count; i += 2) stroke([V().fromBufferAttribute(e, i), V().fromBufferAttribute(e, i + 1)], { w, o, at: 0.1 + (i / e.count) * 0.6, dur: 0.5, far: 2 });
}
lineMesh(L);

// Contour lines: jagged echoes of the outline, on two sides of the sphere.
{
  L.length = 0;
  const jag = (th, seed) => { let v = 0; for (const [f, a] of [[9, 1], [23, 0.55], [51, 0.32], [97, 0.2]]) v += Math.sin(th * f + seed * f * 1.7) * a; return v; };
  for (const [mid, span, n] of [[2.95, 0.62, 5], [-0.28, 0.72, 7]]) for (let k = 0; k < n; k++) {
    const pts = [], half = span * (0.6 + 0.4 * seeded("c" + mid + k)());
    for (let i = 0; i <= 74; i++) { const u = i / 74, th = mid + (u - 0.5) * 2 * half, env = Math.sin(u * Math.PI) ** 0.7; pts.push(V(Math.cos(th), Math.sin(th), 0).multiplyScalar(R * (1.035 + k * 0.016 * env) + jag(th, 3 + k * 0.02) * 4.2 * env)); }
    stroke(pts, { w: 0.9, o: 0.46 - k * 0.05, at: 3.4 + k * 0.12, dur: 1.4, far: 2 });
  }
  lineMesh(L, facingCam);
}

// ---------------------------------------------------------------- shards: broken crescent around the rim
{
  const N = 620, r = seeded("shards"), P = [], F = [];
  for (let i = 0; i < N; i++) {
    const u = r(), th = 1.35 + u * 3.75, thin = Math.sin(u * Math.PI) ** 0.6, band = r();
    P.push(th, R * (1.10 + 0.17 * band * thin), (r() - 0.5) * 40, 2.2 + r() ** 3 * 13 * thin); F.push(r(), r(), 0.10 + 0.75 * r() ** 2.4, 1 - Math.abs(band - 0.3));
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-0.6, -0.5, 0, 0.75, -0.35, 0, 0.1, 0.7, 0], 3));
  g.setAttribute("iP", new THREE.InstancedBufferAttribute(new Float32Array(P), 4)); g.setAttribute("iF", new THREE.InstancedBufferAttribute(new Float32Array(F), 4));
  g.instanceCount = N;
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({
    ...GLOW, side: THREE.DoubleSide, uniforms: uni,
    vertexShader: /* glsl */ `attribute vec4 iP, iF; varying float vA; ${COMMON}
      void main() { float k = clamp((uT - 2.2 - iF.x * 1.6) / 1.6, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 4.0);
        float th = iP.x + sin(uT * 0.10) * 0.22 + (iF.y - 0.5) * 0.05 * sin(uT * 0.5 + iF.x * 20.0) + (1.0 - e) * 2.2, rad = iP.y * mix(1.9, 1.0, e) + 2.0 * sin(uT * 0.7 + iF.y * 30.0);
        vec2 er = vec2(cos(th), sin(th)), et = vec2(-er.y, er.x); float s = iP.w * e, tw = cos(uT * (0.3 + iF.x) + iF.y * 40.0);
        float up = step(0.5, iF.y) * 2.0 - 1.0; vec2 q = et * position.x * s * 1.5 + er * position.y * up * s * (0.45 + 0.35 * abs(tw));
        vA = iF.z * iF.w * e * (0.65 + 0.35 * tw); gl_Position = projectionMatrix * modelViewMatrix * vec4(er * rad + q, iP.z, 1.0); }`,
    fragmentShader: "varying float vA; void main(){ gl_FragColor = vec4(mix(vec3(0.27,0.47,0.62), vec3(0.75,0.92,1.0), vA) * vA, 1.0); }",
  }));
  m.frustumCulled = false; m.renderOrder = 1;
  facingCam.add(m);
}
// Flare on the rim: where the light comes from.
const FLARE_ANGLE = -0.92;
{
  const flare = new THREE.Mesh(new THREE.PlaneGeometry(420, 420), new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni, vertexShader: "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }",
    fragmentShader: `varying vec2 vP; ${COMMON} void main(){ float d = length(vP), k = smoothstep(2.0, 4.2, uT) * (0.92 + 0.08 * sin(uT * 1.7)); vec2 q = vec2(vP.x * ${Math.cos(-FLARE_ANGLE).toFixed(4)} - vP.y * ${Math.sin(-FLARE_ANGLE).toFixed(4)}, vP.x * ${Math.sin(-FLARE_ANGLE).toFixed(4)} + vP.y * ${Math.cos(-FLARE_ANGLE).toFixed(4)});
      float a = exp(-d * d / 60.0) * 1.0 + exp(-d / 17.0) * 0.55 + exp(-d / 58.0) * 0.20 + exp(-abs(q.x) / 2.4 - abs(q.y) / 46.0) * 0.45; a *= 1.0 - smoothstep(120.0, 210.0, d);
      a += (h1(dot(gl_FragCoord.xy, vec2(0.071, 0.113))) - 0.5) * 0.008 * step(0.004, a); gl_FragColor = vec4(mix(vec3(0.28, 0.56, 0.80), vec3(0.95, 0.99, 1.0), smoothstep(0.25, 0.95, a)) * max(a, 0.0) * k, 1.0); }`,
  }));
  flare.position.set(Math.cos(FLARE_ANGLE) * R * 1.01, Math.sin(FLARE_ANGLE) * R * 1.01, 0); flare.renderOrder = 4;
  facingCam.add(flare);
}

// ---------------------------------------------------------------- dots: nodes and dust in one draw call
{
  const P = [], C = [], F = [], X = []; // F: size px, shape, start, cell. shape: 0 dust, 1 dot, 2 ring (to do), 3 doing, 4 done, 5 idea, 6 apex
  const add = (p, size, shape, at, col, cell = -9, o = 1, pct = 0) => { P.push(...p.toArray()); C.push(...col); F.push(size, shape, at, cell); X.push(o, pct); };
  const r = seeded("dust");
  for (let i = 0; i < 1300; i++) { const v = V(r() - 0.5, r() - 0.5, r() - 0.5).normalize().multiplyScalar(R * (r() < 0.86 ? 0.35 + 0.63 * Math.sqrt(r()) : 1.05 + r() * 0.5)); add(v, r() > 0.95 ? 8 : 2.4 + r() * 2.2, 0, 0.3 + r() * 1.6, ICE, -9, 0.5 + 0.5 * r()); }
  for (const n of nodes) {
    const col = mix3(colorOf(n), PALE, TINT ? 0.15 : 0.5), at = n.at ?? 0;
    if (n.level === 0) add(n.p, 34, 1, 0, PALE);
    if (n.level === 1) add(n.p, 46, 6, at, col, n.cell, 1, n.pct);
    if (n.level === 2) add(n.p, 21, 1, at, col, n.cell);
    if (n.level === 3) add(n.p, n.status === 1 ? 36 : 19, n.status === 1 ? 3 : n.status === 2 ? 4 : n.type === "Ý tưởng" ? 5 : 2, at, col, n.cell);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("aC", new THREE.Float32BufferAttribute(C, 3));
  g.setAttribute("aF", new THREE.Float32BufferAttribute(F, 4)); g.setAttribute("aX", new THREE.Float32BufferAttribute(X, 2));
  const m = new THREE.Points(g, new THREE.ShaderMaterial({
    ...GLOW, uniforms: uni,
    vertexShader: /* glsl */ `attribute vec3 aC; attribute vec4 aF; attribute vec2 aX; varying vec3 vC; varying vec4 vF; varying float vPct, vSz; ${COMMON}
      void main() { float k = clamp((uT - aF.z) / 0.5, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 3.0), dust = step(aF.y, 0.5);
        vec3 p = position * (1.0 + cellOut(aF.w) * step(1.5, aF.y) * step(aF.y, 5.5) + cellOut(aF.w) * step(abs(aF.y - 1.0), 0.1)); if (dust > 0.5) { p *= mix(0.1, 1.0, 1.0 - pow(1.0 - clamp((uT - aF.z) / 2.2, 0.0, 1.0), 4.0)); p += 3.0 * sin(uT * 0.3 + position.yzx); }
        vec4 mv = viewMatrix * vec4(p, 1.0); float persp = clamp(uBase / -mv.z, 0.6, 2.4), pop = 1.0 + 0.9 * (1.0 - e);
        vSz = aF.x * persp * (dust > 0.5 ? 1.0 : ${NODE_SCALE.toFixed(2)} * pop * (1.0 + 0.25 * cellHot(aF.w))); gl_PointSize = vSz * uPx; gl_Position = projectionMatrix * mv;
        float tw = dust > 0.5 ? 0.6 + 0.4 * sin(uT * (0.6 + aX.x * 2.0) + position.x) : 1.0;
        vC = aC; vF = vec4(aX.x * e * tw * facing(p, aF.y > 5.5 ? 0.42 : dust > 0.5 ? 0.35 : 0.16), aF.y, fract(uT * 0.7 + position.x * 0.01), 0.0); vPct = aX.y; }`,
    fragmentShader: /* glsl */ `varying vec3 vC; varying vec4 vF; varying float vPct, vSz;
      float disc(float d, float r, float aa) { return 1.0 - smoothstep(r - aa, r + aa, d); } float ring(float d, float r, float w, float aa) { return 1.0 - smoothstep(w, w + aa * 1.6, abs(d - r)); }
      void main() { vec2 q = gl_PointCoord * 2.0 - 1.0; float d = length(q), aa = 1.6 / vSz, fall = 1.0 - smoothstep(0.7, 1.0, d), halo = exp(-d * d * 7.0) * fall, a = 0.0; vec3 w = vec3(0.96, 0.99, 1.0), c = vC;
        if (vF.y < 0.5) { a = exp(-d * d * 5.0) * fall; }
        else if (vF.y < 1.5) { a = disc(d, 0.34, aa) + halo * 0.45; c = mix(vC, w, disc(d, 0.34, aa) * 0.75); }
        else if (vF.y < 2.5) { a = ring(d, 0.46, 0.09, aa) + disc(d, 0.16, aa) * 0.8 + halo * 0.15; }
        else if (vF.y < 3.5) { a = disc(d, 0.25, aa) * 1.1 + halo * 0.75 + ring(d, 0.3 + 0.62 * vF.z, 0.022, aa) * (1.0 - vF.z); c = mix(vC, w, disc(d, 0.25, aa)); }
        else if (vF.y < 4.5) { vec2 t = vec2(abs(q.x), q.y); float tri = max(t.x * 0.866 - t.y * 0.5, t.y) - 0.36; a = (1.0 - smoothstep(-aa, aa, tri)) * 0.55 + halo * 0.1; }
        else if (vF.y < 5.5) { float k = abs(q.x) + abs(q.y); a = 1.0 - smoothstep(0.08, 0.08 + aa * 2.0, abs(k - 0.58)); a += halo * 0.2; }
        else { float ang = fract(atan(q.x, -q.y) / 6.28318 + 1.0); a = disc(d, 0.22, aa) + halo * 0.5 + ring(d, 0.52, 0.018, aa) * 0.35 + ring(d, 0.52, 0.05, aa) * step(ang, vPct); c = mix(vC, w, disc(d, 0.22, aa) + 0.25); }
        gl_FragColor = vec4(c * a * vF.x, 1.0); }`,
  }));
  m.frustumCulled = false; m.renderOrder = 5;
  world.add(m);
}

// ---------------------------------------------------------------- HUD and labels
document.getElementById("legend").innerHTML = ""; document.querySelectorAll(".corner").forEach((e) => e.remove());
document.getElementById("cap").innerHTML = "<b>Option E4</b><span>Hologram</span>";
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
  const e = el(`l l${n.level}`, "", ""); e.append(n.label.normalize("NFC"));
  if (n.level === 1 && n !== ai) e.insertAdjacentHTML("beforeend", `<s>${Math.round(n.pct * 100)}%</s>`);
  return { n, e, w: e.offsetWidth, h: e.offsetHeight };
});
const v = V(), cdir = V();
function placeLabels(t) {
  const W = innerWidth, H = innerHeight, taken = [];
  cdir.copy(camera.position).normalize();
  for (const l of labels) l.f = l.n.level ? v.copy(l.n.p).normalize().dot(cdir) : 2;
  labels.sort((a, b) => a.n.level - b.n.level || b.f - a.f);
  for (const l of labels) {
    const lift = l.n.level === 0 ? 34 : l.n.level === 1 ? 32 : 17;
    v.copy(l.n.p).project(camera);
    const x = (v.x * 0.5 + 0.5) * W, y0 = (0.5 - v.y * 0.5) * H, up = l.n.level !== 1 || y0 < H * 0.55 ? -1 : 1, y = y0 + up * lift; // lower apexes carry the name underneath
    const show = t > (l.n.at ?? 0) + (l.n.level ? 0.4 : 1.6) && (l.n.level !== 2 || l.f > 0.2);
    const hit = !show || taken.some((o) => Math.abs(o.x - x) < (o.w + l.w) / 2 + 6 && Math.abs(o.y - y) < (o.h + l.h) / 2 + 5);
    if (!hit) taken.push({ x, y, w: l.w, h: l.h });
    l.e.style.transform = `translate(${(x - l.w / 2).toFixed(1)}px,${(y - l.h / 2).toFixed(1)}px)`;
    l.e.style.opacity = hit ? 0 : l.n.level === 1 ? 0.5 + 0.5 * THREE.MathUtils.smoothstep(l.f, -0.5, 0.2) : 1;
  }
}

// ---------------------------------------------------------------- camera, hover, clock
let fitDist = 1100, free = false, start = performance.now(), hover = null, last = 0;
const rad = THREE.MathUtils.degToRad, AZ = +(Q.get("az") || 310), EL = 13;
const sph = (az, elv, d) => V(Math.sin(az) * Math.cos(elv), Math.sin(elv), Math.cos(az) * Math.cos(elv)).multiplyScalar(d);
function fit() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix();
  const half = Math.tan(rad(camera.fov / 2)), far = Math.max(...branches.map((b) => b.p.length()));
  fitDist = Math.max((far * 1.08) / half, (far * 1.06) / (half * camera.aspect));
  renderer.getDrawingBufferSize(uni.uRes.value); uni.uPx.value = renderer.getPixelRatio(); uni.uBase.value = fitDist;
  controls.minDistance = R * 1.4; controls.maxDistance = fitDist * 2;
}
fit(); addEventListener("resize", fit);
function cameraAt(t) {
  const k = THREE.MathUtils.clamp((t - 0.4) / 4.8, 0, 1), e = 1 - Math.pow(1 - k, 3);
  camera.position.copy(sph(rad(AZ - 75 * (1 - e) + Math.max(0, t - 2) * 2.6), rad(EL + 22 * (1 - e) + 4 * Math.sin(t * 0.16)), fitDist * (0.52 + 0.48 * e)));
  camera.lookAt(0, 0, 0);
}
const cv = renderer.domElement;
cv.addEventListener("pointerdown", () => { if (uni.uT.value > T_END - 1) free = true; });
cv.addEventListener("wheel", () => { free = true; }, { passive: true });
cv.addEventListener("pointerleave", () => { hover = null; tip.style.display = "none"; });
cv.addEventListener("pointermove", (e) => {
  hover = null;
  if (!e.buttons && uni.uT.value > T_END) {
    let best = 1e9;
    for (const n of nodes) {
      if (n.level > 1 && v.copy(n.p).normalize().dot(cdir) < 0.05) continue; // far side
      v.copy(n.p).project(camera);
      const d = Math.hypot((v.x * 0.5 + 0.5) * innerWidth - e.clientX, (0.5 - v.y * 0.5) * innerHeight - e.clientY) - [16, 12, 4, 0][n.level];
      if (d < 13 && d < best) { best = d; hover = n; }
    }
  }
  cv.style.cursor = hover ? "pointer" : "grab"; tip.style.display = hover ? "block" : "none";
  if (!hover) return;
  tip.textContent = (hover.label || "Nút giả lập") + (hover.level === 3 && hover.cluster !== "news" ? ` · ${hover.type === "Ý tưởng" ? "Ý tưởng, " : ""}${["Chưa làm", "Đang làm", "Đã xong"][hover.status]}` : "");
  tip.style.left = Math.min(e.clientX, innerWidth - 340) + "px"; tip.style.top = Math.min(e.clientY, innerHeight - 90) + "px";
});
btn.querySelector("#re").onclick = () => { start = performance.now(); free = false; hover = null; };
btn.querySelector("#tn").onclick = () => { TINT ? Q.delete("tint") : Q.set("tint", "1"); location.search = Q; };

function draw(t) {
  uni.uT.value = t;
  if (free) controls.update(); else cameraAt(t);
  camera.updateMatrixWorld();
  facingCam.quaternion.copy(camera.quaternion);
  // Perspective shows the rim slightly in front of the centre; move the rim layer there so it hugs the outline.
  const D = camera.position.length(), off = (R * R) / D;
  facingCam.position.copy(camera.position).multiplyScalar(off / D); facingCam.scale.setScalar(Math.sqrt(1 - (R / D) ** 2));
  uni.uFlare.value.set(Math.cos(FLARE_ANGLE), Math.sin(FLARE_ANGLE), 0.12).normalize().applyQuaternion(camera.quaternion);
  // At rest, one cell after another lifts off the surface and settles back.
  const c = Math.max(0, t - T_END) / 3.2, f = c % 1;
  uni.uLift.value = t > T_END ? (Math.floor(c) * 3 + 1) % seeds.length : -1;
  uni.uLiftK.value = THREE.MathUtils.smoothstep(f, 0.05, 0.3) - THREE.MathUtils.smoothstep(f, 0.6, 0.95);
  if (hover && hover.level) uni.uHover.value = hover.cell;
  uni.uPush.value += ((hover && hover.level ? 1 : 0) - uni.uPush.value) * Math.min(1, Math.max(0, t - last) * 9); last = t;
  placeLabels(t);
  renderer.render(scene, camera);
}
window.__draw = draw; // frame-by-frame rendering for video export
window.__info = () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, points: renderer.info.render.points });
if (Q.has("t")) draw(+Q.get("t"));
else if (STILL) (function loop() { requestAnimationFrame(loop); draw(12); })();
else (function loop() { requestAnimationFrame(loop); draw((performance.now() - start) / 1000); })();
