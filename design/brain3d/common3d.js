// Helpers for the perspective graph mockups (E, F, G): boxed labels, screen-size glyphs,
// a small 3D force layout, the graph data with an optional dense preview, and the brain shape.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { buildBrain } from "./data.js";

export { THREE };

const DENSE = new URLSearchParams(location.search).get("dense") === "1";
export const isDense = DENSE;

/** Pixel-to-sprite factor for sizeAttenuation:false sprites (set by setupPersp). */
let PXU = 0.001;

export function seeded(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h >>>= 0) % 10000) / 10000;
  };
}

export function setupPersp({ fov = 38, pos = [0, 120, 520], target = [0, 0, 0], autoRotate = 0.35 } = {}) {
  const canvas = document.getElementById("cv");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const camera = new THREE.PerspectiveCamera(fov, w / h, 1, 6000);
  camera.position.set(...pos);
  camera.lookAt(...target);
  PXU = (2 * Math.tan(THREE.MathUtils.degToRad(fov / 2))) / h;
  const controls = new OrbitControls(camera, canvas);
  controls.target.set(...target);
  controls.enableDamping = true;
  controls.autoRotate = autoRotate > 0;
  controls.autoRotateSpeed = autoRotate;
  controls.update();
  const scene = new THREE.Scene();
  const fades = [];
  return {
    renderer, scene, camera, controls, fades,
    run(update) {
      const clock = new THREE.Clock();
      const tmp = new THREE.Vector3();
      const loop = () => {
        requestAnimationFrame(loop);
        const t = clock.getElapsedTime();
        update?.(t);
        controls.update();
        // Depth fade: labels and glyphs further back get dimmer, as in the reference.
        if (fades.length) {
          const d0 = camera.position.distanceTo(controls.target);
          for (const f of fades) {
            f.obj.getWorldPosition(tmp);
            const d = camera.position.distanceTo(tmp) - d0;
            const k = THREE.MathUtils.clamp(1 - (d + f.range * 0.35) / (f.range * 1.6), 0.18, 1);
            f.obj.material.opacity = f.base * k;
          }
        }
        renderer.render(scene, camera);
      };
      loop();
    },
  };
}

/** The reference's label: mono bold text in a thin box of the cluster colour. */
export function boxLabel(text, color, { px = 13, weight = 700, fill = "rgba(9,9,14,0.86)", textColor = null } = {}) {
  const R = 3;
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const font = `${weight} ${px * R}px "JetBrains Mono", ui-monospace, "IBM Plex Mono", Consolas, monospace`;
  ctx.font = font;
  const tw = ctx.measureText(text).width;
  const padX = 8 * R, padY = 4.5 * R;
  c.width = Math.ceil(tw + padX * 2 + 2 * R);
  c.height = Math.ceil(px * R + padY * 2 + 2 * R);
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.fillRect(R, R, c.width - 2 * R, c.height - 2 * R);
  ctx.strokeStyle = color;
  ctx.lineWidth = 1.3 * R;
  ctx.strokeRect(R, R, c.width - 2 * R, c.height - 2 * R);
  ctx.fillStyle = textColor || color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, R + padX, c.height / 2 + R * 0.5);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false, sizeAttenuation: false }));
  s.scale.set((c.width / R) * PXU, (c.height / R) * PXU, 1);
  s.renderOrder = 30;
  return s;
}

const glyphCache = new Map();
function glyphTex(kind) {
  if (glyphCache.has(kind)) return glyphCache.get(kind);
  const S = 64, m = S / 2;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(m, m, 0, m, m, m);
  g.addColorStop(0, "rgba(255,255,255,0.55)");
  g.addColorStop(0.35, "rgba(255,255,255,0.12)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  ctx.fillStyle = "#fff";
  ctx.strokeStyle = "#fff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  if (kind === "diamond") { ctx.moveTo(m, m - 11); ctx.lineTo(m + 11, m); ctx.lineTo(m, m + 11); ctx.lineTo(m - 11, m); ctx.closePath(); ctx.fill(); }
  if (kind === "hollow") { ctx.moveTo(m, m - 9); ctx.lineTo(m + 9, m); ctx.lineTo(m, m + 9); ctx.lineTo(m - 9, m); ctx.closePath(); ctx.stroke(); }
  if (kind === "dot") { ctx.arc(m, m, 5.5, 0, Math.PI * 2); ctx.fill(); }
  if (kind === "star") { ctx.arc(m, m, 6, 0, Math.PI * 2); ctx.fill(); }
  const t = new THREE.CanvasTexture(c);
  glyphCache.set(kind, t);
  return t;
}

/** A node glyph that keeps its pixel size at any zoom. */
export function glyph(kind, color, px = 10, opacity = 1) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glyphTex(kind), color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: false }));
  s.scale.set(px * 2.4 * PXU, px * 2.4 * PXU, 1);
  return s;
}

let haloTex = null;
export function halo(size, color = 0xffffff, opacity = 0.5) {
  if (!haloTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.22, "rgba(255,255,255,0.4)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}

/** The reference background: near-black with a faint diagonal grid. */
export function graphBackground() {
  document.body.style.background = [
    "radial-gradient(ellipse at 50% 50%, rgba(40,36,64,0.28), rgba(0,0,0,0) 65%)",
    "repeating-linear-gradient(45deg, rgba(255,255,255,0.022) 0 1px, transparent 1px 64px)",
    "repeating-linear-gradient(-45deg, rgba(255,255,255,0.022) 0 1px, transparent 1px 64px)",
    "#0a0a0f",
  ].join(",");
}

export const PALETTE = {
  job: "#62b8ff", learn: "#e08cff", research: "#a69cff", personal: "#ffd84d",
  comp: "#9ad94f", notice: "#ff7d8a", news: "#3ee6c4", core: "#f2f0ff", ai: "#c9c4ff",
};

/**
 * Graph nodes and edges from the brain. Levels: 0 core, 1 branch, 2 group, 3 leaf.
 * With ?dense=1 every group gets extra synthetic notes and some cross links, to preview a full brain.
 */
export function buildGraph() {
  const brain = buildBrain();
  const nodes = [], edges = [];
  const add = (n) => (nodes.push(n), n);
  const core = add({ id: "core", label: "KENYAWASHED", level: 0, cluster: "core" });
  const ai = add({ id: "ai", label: "TRẠM AI", level: 1, cluster: "ai" });
  edges.push([core, ai]);
  const clusters = [...brain.branches.map((b) => ({ id: b.id, name: b.name })), { id: "news", name: "News" }];
  for (const cl of clusters) {
    const b = add({ id: cl.id, label: cl.name, level: 1, cluster: cl.id });
    edges.push([core, b]);
    const groups = cl.id === "news"
      ? ["Paper", "Tin tức"].map((t) => ({ id: "t-" + t, name: t, items: brain.news.filter((n) => n.topic === t).map((n) => ({ id: n.id, text: n.title, status: 0, type: "Việc" })) }))
      : brain.groups.filter((g) => g.branchId === cl.id).map((g) => ({ id: g.id, name: g.name, items: brain.nodes.filter((n) => n.groupId === g.id) }));
    for (const g of groups) {
      const gn = add({ id: g.id, label: g.name, level: 2, cluster: cl.id });
      edges.push([b, gn]);
      for (const it of g.items) {
        const ln = add({ id: it.id, label: it.text, level: 3, cluster: cl.id, status: it.status, type: it.type });
        edges.push([gn, ln]);
      }
      if (DENSE) {
        const r = seeded("dense" + g.id);
        const extra = 6 + Math.floor(r() * 12);
        for (let k = 0; k < extra; k++) {
          const ln = add({ id: g.id + "-x" + k, label: "", level: 3, cluster: cl.id, status: Math.floor(r() * 3), type: r() > 0.75 ? "Ý tưởng" : "Việc", synthetic: true });
          edges.push([gn, ln]);
        }
      }
    }
  }
  if (DENSE) {
    // Synthetic cross links: mostly inside a branch, a few between branches.
    const leaves = nodes.filter((n) => n.level === 3);
    const r = seeded("cross");
    for (let k = 0; k < leaves.length * 0.5; k++) {
      const a = leaves[Math.floor(r() * leaves.length)];
      const pool = r() < 0.85 ? leaves.filter((n) => n.cluster === a.cluster) : leaves;
      const b = pool[Math.floor(r() * pool.length)];
      if (a !== b) edges.push([a, b, true]);
    }
  }
  return { brain, nodes, edges, clusters, core, ai };
}

/** Simple 3D force layout: repulsion, springs, and a pull toward each cluster's anchor. */
export function forceLayout(graph, anchors, { iterations = 420, seed = "layout" } = {}) {
  const r = seeded(seed);
  const { nodes, edges } = graph;
  for (const n of nodes) {
    const a = anchors[n.cluster] || new THREE.Vector3();
    n.p = a.clone().add(new THREE.Vector3((r() - 0.5) * 80, (r() - 0.5) * 80, (r() - 0.5) * 80));
    n.v = new THREE.Vector3();
  }
  const core = nodes.find((n) => n.level === 0);
  const rest = (a, b) => (a.level === 0 || b.level === 0 ? 150 : a.level + b.level === 3 ? 62 : a.level + b.level === 5 ? 26 : 40);
  const tmp = new THREE.Vector3();
  for (let it = 0; it < iterations; it++) {
    const cool = 1 - it / iterations;
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j];
        tmp.subVectors(a.p, b.p);
        const d2 = Math.max(tmp.lengthSq(), 25);
        if (d2 > 90000) continue;
        const f = (a.level < 3 || b.level < 3 ? 2600 : 900) / d2;
        tmp.normalize().multiplyScalar(f);
        a.v.add(tmp);
        b.v.sub(tmp);
      }
    }
    for (const [a, b, cross] of edges) {
      tmp.subVectors(b.p, a.p);
      const d = tmp.length() || 1;
      const k = (cross ? 0.006 : 0.04) * (d - (cross ? 60 : rest(a, b)));
      tmp.multiplyScalar(k / d);
      a.v.add(tmp);
      b.v.sub(tmp);
    }
    for (const n of nodes) {
      const a = anchors[n.cluster];
      if (a) n.v.add(tmp.subVectors(a, n.p).multiplyScalar(n.level === 1 ? 0.06 : 0.012));
      n.v.multiplyScalar(0.82);
      n.p.addScaledVector(n.v, Math.min(1, 0.4 + cool));
    }
    core.p.set(0, 0, 0);
  }
}

/** Signed-ish inside test for a stylised human brain (two hemispheres, cerebellum, brainstem). +z is the front. */
export const BRAIN = {
  hemi: [{ c: new THREE.Vector3(-23, 6, 0), r: new THREE.Vector3(54, 56, 86) }, { c: new THREE.Vector3(23, 6, 0), r: new THREE.Vector3(54, 56, 86) }],
  cereb: { c: new THREE.Vector3(0, -40, -58), r: new THREE.Vector3(50, 24, 30) },
  stem: { top: new THREE.Vector3(0, -30, -22), bottom: new THREE.Vector3(0, -98, -34), radius: 11 },
};

function ellipsoidK(p, e) {
  const x = (p.x - e.c.x) / e.r.x, y = (p.y - e.c.y) / e.r.y, z = (p.z - e.c.z) / e.r.z;
  return x * x + y * y + z * z;
}
export function insideBrain(p) {
  if (p.y < -34 && p.z > -20 && Math.abs(p.x) < 70) return false; // flat base under the frontal lobe
  return BRAIN.hemi.some((e) => ellipsoidK(p, e) < 1) || ellipsoidK(p, BRAIN.cereb) < 1;
}

/** Gyri-like ridges: a cheap folded pattern from stacked sines. */
function folds(x, y, z) {
  const n = Math.sin(x * 0.11 + Math.sin(z * 0.05) * 2.4) * Math.sin(y * 0.12 + Math.cos(x * 0.04) * 2.1) * Math.sin(z * 0.1 + Math.sin(y * 0.06) * 2.7)
    + 0.5 * Math.sin(x * 0.23 + z * 0.17) * Math.sin(y * 0.21 - z * 0.13);
  return 1 - Math.abs(n);
}

/** Surface points of the brain, with the interhemispheric fissure and folia on the cerebellum. */
export function brainSurface(count = 14000, seed = "brain") {
  const r = seeded(seed);
  const pts = [];
  const tries = count * 3;
  for (let i = 0; i < tries && pts.length < count; i++) {
    const u = r() * 2 - 1, th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u);
    const dir = new THREE.Vector3(s * Math.cos(th), u, s * Math.sin(th));
    const which = r();
    let p, kind;
    if (which < 0.86) {
      const e = BRAIN.hemi[r() < 0.5 ? 0 : 1];
      const f = folds(e.c.x + dir.x * 60, dir.y * 60, dir.z * 90);
      const k = 0.94 + 0.08 * f;
      p = new THREE.Vector3(e.c.x + dir.x * e.r.x * k, e.c.y + dir.y * e.r.y * k, e.c.z + dir.z * e.r.z * k);
      if (Math.sign(p.x) !== Math.sign(e.c.x) || Math.abs(p.x) < 3) continue; // fissure
      if (BRAIN.hemi.some((o) => o !== e && ellipsoidK(p, o) < 0.97)) continue;
      if (p.y < -34 && p.z > -20) continue;
      kind = "cortex";
    } else {
      const e = BRAIN.cereb;
      const k = 0.96 + 0.05 * Math.abs(Math.sin(dir.y * 26));
      p = new THREE.Vector3(e.c.x + dir.x * e.r.x * k, e.c.y + dir.y * e.r.y * k, e.c.z + dir.z * e.r.z * k);
      if (BRAIN.hemi.some((o) => ellipsoidK(p, o) < 0.98)) continue;
      kind = "cereb";
    }
    pts.push({ p, kind });
  }
  // Brainstem.
  for (let i = 0; i < count * 0.04; i++) {
    const t = r(), a = r() * Math.PI * 2;
    const c = BRAIN.stem.top.clone().lerp(BRAIN.stem.bottom, t);
    const rad = BRAIN.stem.radius * (1 - t * 0.3);
    pts.push({ p: new THREE.Vector3(c.x + Math.cos(a) * rad, c.y, c.z + Math.sin(a) * rad), kind: "stem" });
  }
  return pts;
}

export function caption(code, title, sub) {
  document.getElementById("cap").innerHTML = `<b>${code}${DENSE ? " · dense preview" : ""}</b><span>${title}</span><i>${sub}</i>`;
}
