// Các dấu tròn: trạng thái của việc, chấm giữa nhóm, bụi trong không khí và quầng sáng sau mỗi hình.
// Hình dấu phải khớp với StatusMark trong core/ui/Marks.tsx, vì chú thích dùng StatusMark.

import * as THREE from "three";
import type { LeafKind } from "../../../core/types";
import { QuadBatch } from "./batch";
import { clamp, seeded, TAU } from "./math";
import { COMMON, FLOOR, GLARE, GLOW, glsl, GOLD, GREY, PALE, WHITE, type Uniforms } from "./shaders";

const NODE_SCALE = 1.2; // tăng số này nếu muốn mọi dấu to hơn

/** Số hình trong shader và cỡ (điểm ảnh) của từng loại dấu. */
const DUST = 0;
export const MARK: Record<LeafKind | "group", { shape: number; size: number; color: readonly number[] }> = {
  group: { shape: 1, size: 18, color: PALE },
  todo: { shape: 2, size: 25, color: WHITE },
  doing: { shape: 3, size: 46, color: GOLD },
  done: { shape: 4, size: 24, color: GREY },
  idea: { shape: 5, size: 25, color: WHITE },
};

/** Cỡ của một dấu trên màn hình, tính bằng điểm ảnh. Phải khớp với gl_PointSize ở dưới. */
export const markPixels = (size: number, depth: number, s: { base: number; mark: number }): number => size * NODE_SCALE * s.mark * clamp(s.base / depth, 0.6, 2.3);

const vertexShader = /* glsl */ `
  attribute vec3 aC; attribute vec4 aF; attribute vec3 aX; // aF: cỡ, hình, lúc hiện, khung; aX: độ sáng, số thứ tự để chỉ chuột, nhóm
  varying vec3 vC; varying vec3 vF; varying float vSz;
  ${COMMON}
  void main() {
    float k = clamp((uNow - aF.z) / 0.5, 0.0, 1.0), e = 1.0 - pow(1.0 - k, 3.0), dust = step(aF.y, 0.5), pick = step(abs(aX.y - uPick), 0.5) * uPickAmt;
    vec3 p = position;
    if (dust > 0.5) { p *= mix(0.1, 1.0, 1.0 - pow(1.0 - clamp((uNow - aF.z) / 2.6, 0.0, 1.0), 4.0)); p += 3.0 * sin(uT * 0.3 + position.yzx); }
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    float persp = clamp(uBase / -mv.z, 0.6, dust > 0.5 ? 3.2 : 2.3);
    vSz = aF.x * persp * uMark * (dust > 0.5 ? 1.0 : ${NODE_SCALE.toFixed(2)} * (1.0 + 0.9 * (1.0 - e)) * (1.0 + 0.2 * cellHot(aF.w) + 0.45 * pick));
    gl_PointSize = vSz * uPx;
    gl_Position = projectionMatrix * mv;
    float twinkle = dust > 0.5 ? 0.6 + 0.4 * sin(uT * (0.6 + aX.x * 2.0) + position.x) : 1.0;
    vC = aC;
    vF = vec3(aX.x * e * twinkle * depthFade(-mv.z) * (1.0 + 0.5 * cellHot(aF.w) + 0.8 * pick) * quiet(aX.z, aF.w, -mv.z), aF.y, fract(uT * 0.7 + aF.z * 0.37 + 0.31));
  }`;

const fragmentShader = /* glsl */ `
  varying vec3 vC; varying vec3 vF; varying float vSz;
  float disc(float d, float r, float aa) { return 1.0 - smoothstep(r - aa, r + aa, d); }
  float ring(float d, float r, float w, float aa) { return 1.0 - smoothstep(w, w + aa * 1.6, abs(d - r)); }
  void main() {
    vec2 q = gl_PointCoord * 2.0 - 1.0;
    float d = length(q), aa = 1.6 / vSz, fall = 1.0 - smoothstep(0.7, 1.0, d), halo = exp(-d * d * 7.0) * fall, a = 0.0;
    vec3 w = ${glsl(GLARE)}, c = vC;
    if (vF.y < 0.5) { a = exp(-d * d * 5.0) * fall; }
    else if (vF.y < 1.5) { a = disc(d, 0.34, aa) + halo * 0.45; c = mix(vC, w, disc(d, 0.34, aa) * 0.75); }
    else if (vF.y < 2.5) { a = ring(d, 0.46, 0.065, aa) + disc(d, 0.17, aa) + halo * 0.28; }
    else if (vF.y < 3.5) { a = disc(d, 0.25, aa) * 1.1 + halo * 0.75 + ring(d, 0.3 + 0.62 * vF.z, 0.022, aa) * (1.0 - vF.z); c = mix(vC, w, disc(d, 0.25, aa)); }
    else if (vF.y < 4.5) { vec2 t = vec2(abs(q.x), q.y); float tri = max(t.x * 0.866 - t.y * 0.5, t.y) - 0.36; a = (1.0 - smoothstep(-aa, aa, tri)) * 0.7 + halo * 0.12; }
    else { float k = abs(q.x) + abs(q.y); a = 1.0 - smoothstep(0.07, 0.07 + aa * 2.0, abs(k - 0.58)); a += halo * 0.3; }
    gl_FragColor = vec4(c * a * vF.x, 1.0);
  }`;

/** Một mảng điểm vẽ trong một lệnh. */
class PointBatch {
  readonly points: THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial>;
  position = new Float32Array(0);
  color = new Float32Array(0);
  form = new Float32Array(0);
  extra = new Float32Array(0);

  constructor(material: THREE.ShaderMaterial, private usage: THREE.Usage) {
    this.points = new THREE.Points(new THREE.BufferGeometry(), material);
    this.points.frustumCulled = false;
    this.points.renderOrder = 7;
  }

  resize(count: number): void {
    if (count * 3 > this.position.length || !this.position.length) {
      const room = Math.max(16, Math.ceil(count * 1.4)), geometry = new THREE.BufferGeometry();
      this.position = new Float32Array(room * 3);
      this.color = new Float32Array(room * 3);
      this.form = new Float32Array(room * 4);
      this.extra = new Float32Array(room * 3);
      geometry.setAttribute("position", new THREE.BufferAttribute(this.position, 3).setUsage(this.usage));
      geometry.setAttribute("aC", new THREE.BufferAttribute(this.color, 3));
      geometry.setAttribute("aF", new THREE.BufferAttribute(this.form, 4));
      geometry.setAttribute("aX", new THREE.BufferAttribute(this.extra, 3));
      this.points.geometry.dispose();
      this.points.geometry = geometry;
    }
    this.points.geometry.setDrawRange(0, count);
    this.points.visible = count > 0;
  }

  set(i: number, size: number, shape: number, at: number, cell: number, color: readonly number[], opacity: number, own = -1): void {
    this.color.set(color, i * 3);
    this.form.set([size, shape, at, cell], i * 4);
    this.extra.set([opacity, i, own], i * 3);
  }

  /** `moved`: chỉ chỗ đứng đổi. `sized`: cỡ dấu cũng đổi, lúc một nhóm đang mở ra hay khép lại. */
  commit(moved: boolean, sized = false): void {
    const { attributes } = this.points.geometry;
    if (moved) {
      attributes.position.needsUpdate = true;
      if (sized) attributes.aF.needsUpdate = true;
    }
    else for (const key of ["position", "aC", "aF", "aX"]) attributes[key].needsUpdate = true;
  }
}

export class Marks {
  readonly group = new THREE.Group();
  readonly nodes: PointBatch;
  private dust: PointBatch;
  private material: THREE.ShaderMaterial;

  constructor(uniforms: Uniforms) {
    this.material = new THREE.ShaderMaterial({ ...GLOW, uniforms, vertexShader, fragmentShader });
    this.nodes = new PointBatch(this.material, THREE.DynamicDrawUsage);
    this.dust = new PointBatch(this.material, THREE.StaticDrawUsage);
    const count = 900, r = seeded("dust");
    this.dust.resize(count);
    for (let i = 0; i < count; i++) {
      const a = r() * TAU, d = 60 + 1000 * r() ** 0.7;
      this.dust.position.set([Math.cos(a) * d, FLOOR + 30 + r() ** 1.5 * 520, Math.sin(a) * d], i * 3);
      this.dust.set(i, r() > 0.96 ? 7 : 2 + r() * 2, DUST, 0.2 + r() * 2, -9, WHITE, 0.25 + 0.5 * r());
      this.dust.extra[i * 3 + 1] = -5; // bụi không chỉ vào được
    }
    this.dust.commit(false);
    this.group.add(this.dust.points, this.nodes.points);
  }

  dispose(): void {
    this.dust.points.geometry.dispose();
    this.nodes.points.geometry.dispose();
    this.material.dispose();
  }
}

/** Quầng vàng rất nhạt sau mỗi hình. Vẽ bằng chữ nhật vì cỡ lớn hơn giới hạn của điểm trên một số máy. */
export class Halos extends QuadBatch<"iG" | "iO"> {
  constructor(uniforms: Uniforms) {
    super({ iG: 4, iO: 1 }, new THREE.ShaderMaterial({
      ...GLOW, uniforms,
      vertexShader: /* glsl */ `
        attribute vec4 iG; attribute float iO; varying vec2 vQ; varying float vA; // iG: ma trận, cỡ, lúc hiện, khung
        ${COMMON}
        void main() {
          vec4 mv = viewMatrix * vec4(matAt(iG.x)[3].xyz, 1.0);
          float e = 1.0 - pow(1.0 - clamp((uNow - iG.z) / 0.8, 0.0, 1.0), 3.0);
          vQ = vec2(position.x * 2.0 - 1.0, position.y);
          vA = iO * e * depthFade(-mv.z) * (1.0 + 0.5 * cellHot(iG.w)) * quiet(-1.0, iG.w, -mv.z);
          mv.xy += vQ * iG.y * 0.5;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: /* glsl */ `
        varying vec2 vQ; varying float vA;
        void main() { float d = length(vQ); gl_FragColor = vec4(${glsl(GOLD)} * exp(-d * d * 4.5) * (1.0 - smoothstep(0.7, 1.0, d)) * 0.55 * vA, 1.0); }`,
    }), 3);
  }

  set(halos: { matrix: number; size: number; at: number; cell: number; opacity: number }[]): void {
    this.resize(halos.length);
    const G = this.array("iG"), O = this.array("iO");
    halos.forEach((h, i) => { G.set([h.matrix, h.size, h.at, h.cell], i * 4); O[i] = h.opacity; });
    this.commit("iG", "iO");
  }
}
