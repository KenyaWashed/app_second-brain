// Khối nhiều sợi: một đường viền vẽ lại nhiều lần, sợi sau trễ hơn sợi trước một chút.
// Dùng cho lõi ở giữa, hình của mỗi khung và hình nhỏ của mỗi nhóm.

import * as THREE from "three";
import { QuadBatch } from "./batch";
import { COMMON, GLARE, GLOW, glsl, GOLD, SAND, WHITE, type Uniforms } from "./shaders";

const LINE_SCALE = 1.2;

export interface Figure {
  matrix: number;
  radius: number;
  strands: number;
  segments: number;
  corners: number;
  round: boolean; // cong mềm thay vì cạnh thẳng
  seed: number;
  at: number;
  tint: number; // xem TINT trong shaders.ts
  cell: number;
  width: number;
  lag: number; // sợi sau trễ bao nhiêu giây
  opacity: number;
  own?: number; // thuộc nhóm thứ mấy, để vẫn sáng khi nhóm đó mở
}

const vertexShader = /* glsl */ `
  attribute vec4 iU, iF, iG, iH; // iU: u0, u1, sợi, sợi 0..1; iF: ma trận, bán kính, góc, hạt giống; iG: cong, lúc hiện, trễ, sáng; iH: dày, khung, màu, nhóm
  varying vec3 vL; varying vec2 vS; varying vec4 vC;
  ${COMMON}
  float wob(float a, float t) { return sin(t * (0.55 + 0.5 * h1(a)) + h1(a + 3.0) * 6.283) * 0.6 + sin(t * (0.9 + 0.6 * h1(a + 7.0)) + h1(a + 9.0) * 6.283) * 0.4; }
  vec2 corner(float k, float t) {
    k = mod(k, iF.z);
    float id = iF.w * 17.0 + k, a = (k + 0.22 * wob(id, t)) / iF.z * 6.28318;
    return vec2(cos(a), sin(a)) * (0.80 + 0.22 * wob(id + 50.0, t));
  }
  vec3 outline(float u) {
    float q = iU.w, t = uT * 0.75 - iU.z * iG.z, x = fract(u) * iF.z, k = floor(x), f = x - k, turn = 0.10 * uT + q * 0.16;
    vec2 p1 = corner(k, t), p2 = corner(k + 1.0, t), p = mix(p1, p2, f);
    if (iG.x > 0.5) {
      vec2 p0 = corner(k + iF.z - 1.0, t), p3 = corner(k + 2.0, t);
      p = 0.5 * ((2.0 * p1) + (p2 - p0) * f + (2.0 * p0 - 5.0 * p1 + 4.0 * p2 - p3) * f * f + (3.0 * p1 - p0 - 3.0 * p2 + p3) * f * f * f);
    }
    p = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p;
    float open = 1.0 + 1.6 * (1.0 - smoothstep(0.0, 1.0, clamp((uNow - iG.y - q * 0.6) / 1.1, 0.0, 1.0))); // lúc hiện ra thì từ to thu về
    return vec3(p * iF.y * open * (1.0 + 0.05 * q), (q - 0.5) * iF.y * 0.42 + 0.10 * iF.y * sin(u * 12.566 + t));
  }
  void main() {
    mat4 m = projectionMatrix * viewMatrix * matAt(iF.x);
    vec4 A = m * vec4(outline(iU.x), 1.0), B = m * vec4(outline(iU.y), 1.0);
    clipNear(A, B);
    vec2 dir = normalize((B.xy / B.w - A.xy / A.w) * uRes + 1e-5), nor = vec2(-dir.y, dir.x);
    vec4 P = mix(A, B, position.x);
    float persp = clamp(uBase / P.w, 0.55, 2.4), wide = iH.x * uLine * persp * (1.0 - 0.45 * iU.w) * 0.5, reach = wide + 7.0 * persp;
    P.xy += (nor * position.y * reach + dir * (position.x - 0.5) * 0.6) * uPx * 2.0 / uRes * P.w;
    gl_Position = P;
    vL = vec3(position.y * reach, wide, persp);
    vS = vec2(mix(iU.x, iU.y, position.x), clamp((uNow - iG.y - iU.w * 0.6) / 1.2, 0.0, 1.0));
    vC = vec4(iH.z < 0.5 ? ${glsl(GOLD)} : iH.z < 1.5 ? ${glsl(WHITE)} : ${glsl(SAND)}, iG.w * mix(1.0, 0.16, pow(iU.w, 0.7)) * depthFade(P.w) * (1.0 + 0.5 * cellHot(iH.y)) * quiet(iH.w, iH.y, P.w));
  }`;

const fragmentShader = /* glsl */ `
  varying vec3 vL; varying vec2 vS; varying vec4 vC;
  void main() {
    if (vS.x > vS.y * 1.001 || vS.y <= 0.0) discard;
    float d = abs(vL.x), line = 1.0 - smoothstep(vL.y - 0.45, vL.y + 0.75, d);
    float halo = exp(-d * d / (7.0 * vL.z * vL.z)) * 0.16 * (1.0 - smoothstep(0.75, 1.0, d / (vL.y + 7.0 * vL.z)));
    vec3 c = mix(vC.rgb, ${glsl(GLARE)}, line * vC.a * 0.35);
    gl_FragColor = vec4(c * vC.a * (line + halo), 1.0);
  }`;

export class FigureBatch extends QuadBatch<"iU" | "iF" | "iG" | "iH"> {
  private signature = "";

  constructor(uniforms: Uniforms) {
    super({ iU: 4, iF: 4, iG: 4, iH: 4 }, new THREE.ShaderMaterial({ ...GLOW, uniforms, vertexShader, fragmentShader }), 4);
  }

  /** Thay danh sách hình. Đa số lần sửa dữ liệu không đổi hình nào, khi đó bỏ qua. */
  set(figures: Figure[]): void {
    const signature = JSON.stringify(figures);
    if (signature === this.signature) return;
    this.signature = signature;
    this.resize(figures.reduce((n, f) => n + f.strands * f.segments, 0));
    const U = this.array("iU"), F = this.array("iF"), G = this.array("iG"), H = this.array("iH");
    let o = 0;
    for (const f of figures) {
      for (let s = 0; s < f.strands; s++) {
        for (let k = 0; k < f.segments; k++, o += 4) {
          U[o] = k / f.segments; U[o + 1] = (k + 1) / f.segments; U[o + 2] = s; U[o + 3] = f.strands > 1 ? s / (f.strands - 1) : 0;
          F[o] = f.matrix; F[o + 1] = f.radius; F[o + 2] = f.corners; F[o + 3] = f.seed;
          G[o] = f.round ? 1 : 0; G[o + 1] = f.at; G[o + 2] = f.lag; G[o + 3] = f.opacity;
          H[o] = f.width * LINE_SCALE; H[o + 1] = f.cell; H[o + 2] = f.tint; H[o + 3] = f.own ?? -1;
        }
      }
    }
    this.commit("iU", "iF", "iG", "iH");
  }
}
