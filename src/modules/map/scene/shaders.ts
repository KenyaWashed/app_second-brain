// Phần dùng chung của mọi shader: các biến đồng bộ với khung hình, màu, và bảng ma trận.
//
// Bảng ma trận: mọi khung, quỹ đạo, nhóm có một ma trận riêng, ghi chung vào một texture.
// Mỗi nét chỉ mang số thứ tự ma trận của nó, nhờ vậy cả bản đồ vẽ xong trong vài lệnh vẽ,
// và khi dữ liệu đổi thì chỉ ghi lại mảng số, không phải tạo lại vật thể.

import * as THREE from "three";
import { ASIDE, ASIDE_FAR, CELLS } from "./spot";

export const BACKGROUND = "#09090a";
export const FLOOR = -150; // cao độ mặt đất
const FAR_FLOOR = 0.26; // thứ ở xa nhất còn sáng chừng này phần

/** Số màu trong shader hình: vàng, trắng, vàng nhạt. */
export const TINT = { gold: 0, white: 1, pale: 2 } as const;
export const GOLD = [1.0, 0.72, 0.24] as const;
export const WHITE = [0.86, 0.85, 0.82] as const;
export const GREY = [0.52, 0.52, 0.54] as const;
export const PALE = [1.0, 0.9, 0.7] as const;
export const SAND = [1.0, 0.86, 0.58] as const; // khối nhỏ của nhóm
export const GLARE = [1.0, 0.96, 0.86] as const; // chỗ sáng nhất của nét, dấu và khối
export const SPARK = [1.0, 0.8, 0.4] as const; // đốm chạy dọc dây nối và đầu bút lúc nét vẽ ra
export const LAND = [0.78, 0.78, 0.82] as const; // lưới núi

/** Viết một màu thành vec3 trong shader. */
export const glsl = (c: readonly number[]): string => `vec3(${c.map((n) => n.toFixed(2)).join(", ")})`;

const TABLE_WIDTH = 256; // 64 ma trận mỗi hàng, mỗi ma trận 4 điểm ảnh

export class MatrixTable {
  private data = new Float32Array(TABLE_WIDTH * 4 * 4);
  readonly uniform = { value: this.makeTexture() };

  constructor() {
    this.set(0, new THREE.Matrix4()); // số 0 là toạ độ cảnh, không đổi gì cả
  }

  private makeTexture(): THREE.DataTexture {
    const texture = new THREE.DataTexture(this.data, TABLE_WIDTH, this.data.length / (TABLE_WIDTH * 4), THREE.RGBAFormat, THREE.FloatType);
    texture.needsUpdate = true;
    return texture;
  }

  /** Bảo đảm đủ chỗ cho `count` ma trận. */
  reserve(count: number): void {
    if (count * 16 <= this.data.length) return;
    const rows = Math.ceil((count * 1.5) / 64), old = this.data;
    this.data = new Float32Array(rows * TABLE_WIDTH * 4);
    this.data.set(old);
    this.uniform.value.dispose();
    this.uniform.value = this.makeTexture();
  }

  set(index: number, matrix: THREE.Matrix4): void {
    this.data.set(matrix.elements, index * 16);
  }

  /** Báo cho GPU là bảng đã đổi, gọi một lần sau khi ghi xong cả khung hình. */
  commit(): void {
    this.uniform.value.needsUpdate = true;
  }

  dispose(): void {
    this.uniform.value.dispose();
  }
}

export function makeUniforms(table: MatrixTable) {
  return {
    uT: { value: 0 }, // đồng hồ chuyển động (đứng yên khi giảm chuyển động)
    uNow: { value: 0 }, // đồng hồ xuất hiện: thứ có `at` nhỏ hơn thì đã hiện
    uRes: { value: new THREE.Vector2(1, 1) }, // cỡ ảnh vẽ, tính bằng điểm ảnh
    uPx: { value: 1 }, // điểm ảnh vẽ trên một điểm ảnh CSS
    uBase: { value: 1100 }, // khoảng cách mà nét có đúng bề dày đã ghi
    uW: { value: 1 }, // đơn vị cảnh sang điểm ảnh CSS, ở khoảng cách 1
    uMark: { value: 1 }, // cỡ dấu theo màn hình
    uLine: { value: 1 }, // bề dày nét theo màn hình
    uFade: { value: new THREE.Vector2(800, 1400) }, // xa hơn thì mờ dần
    uCell: { value: new Float32Array(CELLS * 2) }, // mỗi khung hai số: độ sáng còn lại, và mức sáng thêm vì đang được chỉ hoặc đang chọn (xem spot.ts)
    uPick: { value: -9 }, // việc đang được chỉ
    uPickAmt: { value: 0 },
    uOpen: { value: -9 }, // số thứ tự của nhóm đang mở
    uDim: { value: 0 }, // 1 là mọi thứ ngoài nhóm đang mở đã mờ hẳn
    uAside: { value: 0 }, // 1 là thứ không thuộc khung nào (hình ở giữa, vòng đất, bụi, núi) đã mờ hết mức vì đang xem một khung
    uMat: table.uniform,
  };
}
export type Uniforms = ReturnType<typeof makeUniforms>;

export const COMMON = /* glsl */ `
  uniform float uT, uNow, uPx, uBase, uW, uMark, uLine, uPick, uPickAmt, uOpen, uDim, uAside;
  uniform vec2 uRes, uFade, uCell[${CELLS}];
  uniform highp sampler2D uMat;
  mat4 matAt(float index) {
    int i = int(index + 0.5), x = (i % ${TABLE_WIDTH / 4}) * 4, y = i / ${TABLE_WIDTH / 4};
    return mat4(texelFetch(uMat, ivec2(x, y), 0), texelFetch(uMat, ivec2(x + 1, y), 0), texelFetch(uMat, ivec2(x + 2, y), 0), texelFetch(uMat, ivec2(x + 3, y), 0));
  }
  float h1(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  vec2 cellAt(float cell) { return uCell[int(min(cell, ${(CELLS - 1).toFixed(1)}) + 0.5)]; } // cell: số của khung, từ 0
  float cellHot(float cell) { return cell < -0.5 ? 0.0 : cellAt(cell).y; }
  float calm(float own) { return mix(1.0, step(abs(own - uOpen), 0.5), 0.91 * uDim); } // own: thuộc nhóm thứ mấy, -1 là không nhóm nào
  // Đang xem một khung thì thứ của khung khác mờ đi một phần, khung đang rê chuột vào thì sáng lại: spot.ts tính sẵn cho từng khung.
  // cell: thuộc khung nào. Số âm là không thuộc khung nào (hình ở giữa, vòng đất, bụi).
  float aside(float cell) { return cell < -0.5 ? 1.0 - ${ASIDE.toFixed(2)} * uAside : cellAt(cell).x; }
  // Thứ đang mờ mà lại ở xa thì mờ thêm, vì nó nằm ngay sau khung đang xem. Khung đang giữ sáng thì không đổi, lúc mở nhóm cũng không đổi.
  float farther(float d, float cell) { return mix(1.0, ${(ASIDE_FAR / FAR_FLOOR).toFixed(3)}, smoothstep(uFade.x, uFade.y, d) * (1.0 - aside(cell)) * ${(1 / ASIDE).toFixed(3)} * (1.0 - uDim)); }
  // Mở nhóm thì mờ hẳn, chỉ xem khung thì mờ một phần. d: khoảng cách tới máy quay.
  float quiet(float own, float cell, float d) { return min(calm(own), aside(cell)) * farther(d, cell); }
  float depthFade(float d) { return mix(1.0, ${FAR_FLOOR.toFixed(2)}, smoothstep(uFade.x, uFade.y, d)); }
  // Đoạn thẳng có một đầu ở sau máy quay thì cắt bớt, nếu không nó vắt ngang màn hình.
  void clipNear(inout vec4 a, inout vec4 b) {
    const float n = 4.0;
    if (a.w < n && b.w > n) a = mix(a, b, (n - a.w) / (b.w - a.w));
    else if (b.w < n && a.w > n) b = mix(b, a, (n - b.w) / (a.w - b.w));
  }`;

/** Mọi nét đều cộng sáng lên nền tối. Vẫn so chiều sâu để núi che được nét ở sau. */
export const GLOW = { transparent: true, depthTest: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
