// Nét mảnh có quầng sáng riêng: cạnh khung, quỹ đạo, dây nối. Bề dày tính theo điểm ảnh màn hình.

import * as THREE from "three";
import { QuadBatch } from "./batch";
import { COMMON, GLARE, GLOW, glsl, SPARK, WHITE, type Uniforms } from "./shaders";

const LINE_SCALE = 1.2; // tăng số này nếu muốn mọi nét dày hơn

/** Kiểu của một nét. Chỗ không ghi thì lấy giá trị thường. */
export interface StrokeStyle {
  w: number; // bề dày
  o: number; // độ sáng
  color?: readonly number[];
  at: number; // lúc bắt đầu vẽ ra
  dur?: number;
  dash?: number; // độ dài một nhịp gạch, 0 là nét liền
  signal?: number; // 0..1: có đốm sáng chạy dọc nét, lệch pha chừng này; -1 là không
  cell?: number; // thuộc khung nào, để sáng lên cùng khung, và mờ đi khi đang xem khung khác
  matrix?: number; // số thứ tự ma trận; 0 là toạ độ cảnh
  own?: number; // thuộc nhóm thứ mấy, để vẫn sáng khi nhóm đó mở
}

type Key = "iA" | "iB" | "iC" | "iU" | "iW" | "iL";

const vertexShader = /* glsl */ `
  attribute vec3 iA, iB; attribute vec4 iC, iU, iW; attribute vec3 iL;
  varying vec4 vC; varying vec3 vL; varying vec4 vS; varying float vR, vM;
  ${COMMON}
  void main() {
    mat4 m = projectionMatrix * viewMatrix * matAt(iL.y);
    vec4 A = m * vec4(iA, 1.0), B = m * vec4(iB, 1.0);
    clipNear(A, B);
    vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uRes + 1e-5), nor = vec2(-dir.y, dir.x);
    vec4 P = mix(A, B, position.x);
    float persp = clamp(uBase / P.w, 0.55, 2.2), core = iW.x * uLine * persp * 0.5, reach = core + 6.0 * persp;
    P.xy += nor * position.y * reach * uPx * 2.0 / uRes * P.w;
    gl_Position = P;
    vC = vec4(iC.rgb, iC.a * depthFade(P.w) * (1.0 + cellHot(iW.w) * 0.9));
    vL = vec3(position.y * reach, core, persp);
    vS = vec4(mix(iU.x, iU.y, position.x), iW.y, iW.z, iL.x);
    vR = clamp((uNow - iU.z) / iU.w, 0.0, 1.0); vR = 1.0 - pow(1.0 - vR, 3.0);
    vM = quiet(iL.z, iW.w, P.w);
  }`;

const fragmentShader = /* glsl */ `
  varying vec4 vC; varying vec3 vL; varying vec4 vS; varying float vR, vM; uniform float uT;
  void main() {
    if (vS.x > vR || vR <= 0.0) discard;
    float d = abs(vL.x), edge = 1.0 - smoothstep(vL.y - 0.45, vL.y + 0.75, d), halo = exp(-d * d / (5.0 * vL.z * vL.z)) * 0.20;
    halo *= 1.0 - smoothstep(0.75, 1.0, d / (vL.y + 6.0 * vL.z));
    float a = vC.a;
    if (vS.y > 0.0) a *= step(fract(vS.x * vS.w / vS.y), 0.42);
    vec3 c = mix(vC.rgb, ${glsl(GLARE)}, clamp(vC.a * 0.75, 0.0, 0.8) * step(0.5, vC.b)) * a * (edge + halo * min(1.0, vC.a * 1.6));
    if (vS.z >= 0.0) { // đốm sáng chạy dọc nét
      float p = fract(vS.x - uT * 60.0 / vS.w + vS.z), k = pow(smoothstep(0.80, 1.0, 1.0 - p), 3.0);
      c += ${glsl(SPARK)} * k * (edge + halo * 2.0) * (0.35 + vC.a) * step(0.999, vR);
    }
    c /= max(1.0, max(c.r, max(c.g, c.b))); // sáng quá mức thì vàng sẽ ngả sang xanh, nên giữ đúng màu
    float tip = smoothstep(0.05, 0.0, vR - vS.x) * step(vR, 0.999); // đầu bút khi nét đang vẽ ra
    c += ${glsl(SPARK)} * tip * (edge + halo * 2.0);
    gl_FragColor = vec4(c * vM, 1.0);
  }`;

export class StrokeBatch extends QuadBatch<Key> {
  private count = 0;
  private pending: { points: number[]; style: StrokeStyle; length: number }[] = [];

  constructor(uniforms: Uniforms, moving: boolean) {
    const material = new THREE.ShaderMaterial({ ...GLOW, uniforms, vertexShader, fragmentShader });
    super({ iA: 3, iB: 3, iC: 4, iU: 4, iW: 4, iL: 3 }, material, 5, moving ? ["iA", "iB"] : []);
  }

  /** Thêm một nét đi qua các điểm [x, y, z, x, y, z, ...]. `length` là độ dài thật, dùng để chia gạch. */
  add(points: number[], style: StrokeStyle, length?: number): void {
    this.pending.push({ points, style, length: length ?? pathLength(points) });
    this.count += points.length / 3 - 1;
  }

  /** Chép mọi nét đã thêm lên GPU, thay cho lô cũ. */
  flush(): void {
    this.resize(this.count);
    const A = this.array("iA"), B = this.array("iB"), C = this.array("iC"), U = this.array("iU"), W = this.array("iW"), L = this.array("iL");
    let i = 0;
    for (const { points, style, length } of this.pending) {
      const total = pathLength(points) || 1, color = style.color ?? WHITE;
      let done = 0;
      for (let k = 3; k < points.length; k += 3, i++) {
        const step = Math.hypot(points[k] - points[k - 3], points[k + 1] - points[k - 2], points[k + 2] - points[k - 1]);
        A.set([points[k - 3], points[k - 2], points[k - 1]], i * 3);
        B.set([points[k], points[k + 1], points[k + 2]], i * 3);
        C.set([color[0], color[1], color[2], style.o], i * 4);
        U.set([done / total, k === points.length - 3 ? 1 : (done + step) / total, style.at, style.dur ?? 0.7], i * 4);
        W.set([style.w * LINE_SCALE, style.dash ?? 0, style.signal ?? -1, style.cell ?? -9], i * 4);
        L.set([length || 1, style.matrix ?? 0, style.own ?? -1], i * 3);
        done += step;
      }
    }
    this.commit("iA", "iB", "iC", "iU", "iW", "iL");
    this.pending = [];
    this.count = 0;
  }
}

function pathLength(points: number[]): number {
  let sum = 0;
  for (let k = 3; k < points.length; k += 3) sum += Math.hypot(points[k] - points[k - 3], points[k + 1] - points[k - 2], points[k + 2] - points[k - 1]);
  return sum;
}

/** Các điểm của một vòng tròn nằm ngang. */
export function circlePoints(radius: number, segments: number): number[] {
  const out: number[] = [];
  for (let k = 0; k <= segments; k++) out.push(Math.cos((k / segments) * Math.PI * 2) * radius, 0, Math.sin((k / segments) * Math.PI * 2) * radius);
  return out;
}
