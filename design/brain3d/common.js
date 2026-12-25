// Shared helpers for the 3D map mockups: camera setup, labels, glass materials, backgrounds.

import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";

export { THREE };

/** World units per CSS pixel at the default zoom. setup() sets it before any label is made. */
export let WPP = 1;

export function seeded(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h >>>= 0) % 10000) / 10000;
  };
}

/** Orthographic (axonometric) camera, which both reference images use. */
export function setup({ frustum = 700, dir = [1, 1, 1], target = [0, 0, 0], zoom = 1 } = {}) {
  const canvas = document.getElementById("cv");
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h, false);
  const aspect = w / h;
  const camera = new THREE.OrthographicCamera((-frustum * aspect) / 2, (frustum * aspect) / 2, frustum / 2, -frustum / 2, -6000, 6000);
  const t = new THREE.Vector3(...target);
  camera.position.copy(new THREE.Vector3(...dir).normalize().multiplyScalar(2000)).add(t);
  camera.zoom = zoom;
  camera.lookAt(t);
  camera.updateProjectionMatrix();
  WPP = frustum / h / zoom;
  const controls = new OrbitControls(camera, canvas);
  controls.target.copy(t);
  controls.enableDamping = true;
  controls.update();
  const scene = new THREE.Scene();
  return {
    renderer, scene, camera, controls,
    run(update) {
      const clock = new THREE.Clock();
      const loop = () => {
        requestAnimationFrame(loop);
        update?.(clock.getElapsedTime());
        controls.update();
        renderer.render(scene, camera);
      };
      loop();
    },
  };
}

/** Text that always faces the camera, drawn in mono caps like an architectural annotation. */
export function label(text, o = {}) {
  const { px = 11, color = "#ececf0", weight = 500, track = 1.6, align = "left", alpha = 1, font = "mono" } = o;
  const R = 3;
  const family = font === "mono" ? 'ui-monospace, "IBM Plex Mono", Consolas, monospace' : '"Inter", "Segoe UI", sans-serif';
  const c = document.createElement("canvas");
  const ctx = c.getContext("2d");
  const f = `${weight} ${px * R}px ${family}`;
  ctx.font = f;
  ctx.letterSpacing = track * R + "px";
  const w = ctx.measureText(text).width + track * R * text.length;
  c.width = Math.ceil(w + 8 * R);
  c.height = Math.ceil(px * R * 1.7);
  ctx.font = f;
  ctx.letterSpacing = track * R + "px";
  ctx.globalAlpha = alpha;
  ctx.fillStyle = color;
  ctx.textBaseline = "middle";
  ctx.fillText(text, 4 * R, c.height / 2);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: false }));
  s.scale.set((c.width / R) * WPP, (c.height / R) * WPP, 1);
  s.center.set(align === "left" ? 0 : align === "right" ? 1 : 0.5, 0.5);
  s.renderOrder = 20;
  return s;
}

export function lineMat(opacity = 0.6, color = 0xffffff) {
  return new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
}

/** Line segments from a flat list of point pairs [[x,y,z],[x,y,z], ...]. */
export function segs(points, opacity = 0.5, color = 0xffffff) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.LineSegments(g, lineMat(opacity, color));
}

export function polyline(points, opacity = 0.5, color = 0xffffff) {
  const g = new THREE.BufferGeometry().setFromPoints(points.map((p) => (p.isVector3 ? p : new THREE.Vector3(...p))));
  return new THREE.Line(g, lineMat(opacity, color));
}

/** Brushed, frosted gradient like the glass panels in reference 2. */
const frostCache = new Map();
export function frost(seed = "f", { streaks = 260, from = 0.95, to = 0.12, angle = 0.8 } = {}) {
  const key = seed + streaks + from + to + angle;
  if (frostCache.has(key)) return frostCache.get(key);
  const S = 256;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 0, S * Math.cos(angle), S * Math.sin(angle) + S * 0.4);
  g.addColorStop(0, `rgba(255,255,255,${from})`);
  g.addColorStop(1, `rgba(255,255,255,${to})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const r = seeded(seed);
  ctx.globalCompositeOperation = "source-over";
  for (let i = 0; i < streaks; i++) {
    const x = r() * S, y = r() * S, len = 20 + r() * 90, a = 0.04 + r() * 0.1;
    ctx.strokeStyle = r() > 0.5 ? `rgba(255,255,255,${a})` : `rgba(0,0,0,${a * 0.6})`;
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + len * 0.35, y + len);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  frostCache.set(key, tex);
  return tex;
}

export function faceMat(opacity = 0.1, { map = null, color = 0xffffff, additive = false } = {}) {
  return new THREE.MeshBasicMaterial({
    color, map, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}

/** A translucent box with crisp white edges. */
export function glassBox(w, h, d, { face = 0.08, edge = 0.6, map = null, color = 0xffffff, additive = false } = {}) {
  const grp = new THREE.Group();
  const geo = new THREE.BoxGeometry(w, h, d);
  if (face > 0) grp.add(new THREE.Mesh(geo, faceMat(face, { map, color, additive })));
  if (edge > 0) grp.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(edge, color)));
  return grp;
}

/** A flat panel (plane) with outline; axis is the panel normal: "x", "y" or "z". */
export function panel(w, h, axis, { face = 0.5, edge = 0.7, map = null, additive = false } = {}) {
  const grp = new THREE.Group();
  const geo = new THREE.PlaneGeometry(w, h);
  const m = new THREE.Mesh(geo, faceMat(face, { map, additive }));
  const e = new THREE.LineSegments(new THREE.EdgesGeometry(geo), lineMat(edge));
  grp.add(m, e);
  if (axis === "x") grp.rotation.y = Math.PI / 2;
  if (axis === "y") grp.rotation.x = -Math.PI / 2;
  return grp;
}

let haloTex = null;
export function halo(size, opacity = 0.6, color = 0xffffff) {
  if (!haloTex) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.2, "rgba(255,255,255,0.45)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    haloTex = new THREE.CanvasTexture(c);
  }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: haloTex, color, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false }));
  s.scale.set(size, size, 1);
  return s;
}

/** Billboard marker drawn on a canvas (square, diamond, dot...). Size is in CSS px on screen. */
export function marker(kind, px = 10, { color = "#ffffff", fill = false, alpha = 1 } = {}) {
  const R = 4, S = px * R * 2;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.globalAlpha = alpha;
  ctx.lineWidth = 1.2 * R;
  const m = S / 2, r = px * R * 0.5;
  ctx.beginPath();
  if (kind === "square") ctx.rect(m - r, m - r, r * 2, r * 2);
  if (kind === "diamond") { ctx.moveTo(m, m - r * 1.25); ctx.lineTo(m + r * 1.25, m); ctx.lineTo(m, m + r * 1.25); ctx.lineTo(m - r * 1.25, m); ctx.closePath(); }
  if (kind === "dot") ctx.arc(m, m, r * 0.55, 0, Math.PI * 2);
  if (kind === "ring") ctx.arc(m, m, r, 0, Math.PI * 2);
  if (kind === "tri") { ctx.moveTo(m, m - r * 1.2); ctx.lineTo(m + r * 1.1, m + r * 0.8); ctx.lineTo(m - r * 1.1, m + r * 0.8); ctx.closePath(); }
  if (kind === "cross") { ctx.moveTo(m - r, m); ctx.lineTo(m + r, m); ctx.moveTo(m, m - r); ctx.lineTo(m, m + r); }
  fill && kind !== "cross" ? ctx.fill() : ctx.stroke();
  const tex = new THREE.CanvasTexture(c);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
  s.scale.set(px * 2 * WPP, px * 2 * WPP, 1);
  return s;
}

/** Concrete-like noisy background (reference 2), set on the page body. */
export function concreteBackground(base = [16, 16, 17]) {
  const S = 512;
  const c = document.createElement("canvas");
  c.width = c.height = S;
  const ctx = c.getContext("2d");
  const img = ctx.createImageData(S, S);
  const r = seeded("concrete");
  for (let i = 0; i < S * S; i++) {
    const n = (r() - 0.5) * 14;
    img.data[i * 4] = base[0] + n;
    img.data[i * 4 + 1] = base[1] + n;
    img.data[i * 4 + 2] = base[2] + n;
    img.data[i * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  for (let i = 0; i < 90; i++) {
    const x = r() * S, y = r() * S, rad = 2 + r() * 40;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.05 + r() * 0.08;
    g.addColorStop(0, r() > 0.5 ? `rgba(0,0,0,${a})` : `rgba(255,255,255,${a * 0.4})`);
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  document.body.style.background = `radial-gradient(ellipse at 50% 45%, rgba(255,255,255,0.035), rgba(0,0,0,0.55) 80%), url(${c.toDataURL()})`;
}

/** Faint wireframe city far below the model, standing in for the aerial photo in reference 1. */
export function cityField(scene, { y = -620, spread = 2600, count = 520, opacity = 0.06 } = {}) {
  const r = seeded("city");
  const pts = [];
  for (let i = 0; i < count; i++) {
    const w = 20 + r() * 90, d = 20 + r() * 90, h = 8 + r() * r() * 220;
    const x = (r() - 0.5) * spread, z = (r() - 0.5) * spread;
    const geo = new THREE.EdgesGeometry(new THREE.BoxGeometry(w, h, d));
    const pos = geo.attributes.position;
    for (let k = 0; k < pos.count; k++) pts.push([pos.getX(k) + x, pos.getY(k) + y + h / 2, pos.getZ(k) + z]);
  }
  scene.add(segs(pts, opacity));
  const grid = [];
  for (let i = -13; i <= 13; i++) {
    grid.push([i * 100, y, -1300], [i * 100, y, 1300], [-1300, y, i * 100], [1300, y, i * 100]);
  }
  scene.add(segs(grid, opacity * 0.7));
}

export function caption(code, title, sub) {
  const el = document.getElementById("cap");
  el.innerHTML = `<b>${code}</b><span>${title}</span><i>${sub}</i>`;
}
