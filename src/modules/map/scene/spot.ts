// Khung đang xem nổi lên: thứ của khung khác, hình ở giữa, núi và bụi mờ đi một phần để bản đồ đỡ rối.
// File này chỉ giữ các con số và phép tính, không đụng WebGL, nên test được trong Node (tests/map-spot.test.ts).
// Phần vẽ nằm ở hàm `aside` và `cellHot` trong shaders.ts, phần chữ ở labels.ts, phần bấm ở pick.ts.

import { damp } from "./math";

/** Thứ ngoài khung đang xem mất bao nhiêu phần độ sáng. Lúc mở một nhóm thì hàm `calm` trong shaders.ts lo, mờ hơn nhiều. */
export const ASIDE = 0.62; // nét, khối nhiều sợi, dấu, quầng, bụi
export const ASIDE_LAND = 0.6; // lưới núi, bằng lúc mở nhóm
export const ASIDE_FAR = 0.15; // thứ đang mờ mà ở xa nhất còn sáng bao nhiêu phần (thứ không mờ thì là FAR_FLOOR trong shaders.ts)
export const ASIDE_NAME = 0.5; // tên khung khác và chữ ở lõi

/** Shader giữ độ sáng riêng cho chừng này khung. Nhiều hơn thì các khung thừa dùng chung ô cuối. */
export const CELLS = 64;

const DIM = 5; // tốc độ mờ đi mỗi giây, bằng lúc mở nhóm
const LIFT = 9; // tốc độ sáng lên, cũng là tốc độ của mức sáng thêm khi rê chuột vào

/**
 * Độ sáng của từng khung. Mỗi khung tự trượt dần tới đích của nó, nên đổi khung nhanh tới đâu cũng không khung nào đổi độ sáng đột ngột.
 * BrainScene gọi step() mỗi khung hình. Mảng `cells` được chép thẳng sang shader (`uCell`).
 */
export class Lights {
  amount = 0; // 0 là toàn cảnh, 1 là thứ không thuộc khung nào (hình ở giữa, vòng đất, bụi, núi) đã mờ hết mức
  private state = new WeakMap<object, { light: number; hot: number }>();

  /** `cells`: mỗi khung hai số liền nhau, độ sáng còn lại (1 là sáng nguyên) và mức sáng thêm vì đang được chỉ (0 tới 1). */
  constructor(readonly cells = new Float32Array(CELLS * 2)) {}

  /**
   * `focus` là khung đang xem, null là toàn cảnh. `lit` là khung đang được làm sáng: khung rê chuột vào, không có thì là khung
   * đang xem, đang mở một nhóm thì không khung nào. dt vô cực thì nhảy thẳng tới đích.
   */
  step(frames: readonly { cell: number }[], focus: object | null, lit: object | null, dt: number): void {
    this.amount = damp(this.amount, focus ? 1 : 0, DIM, dt);
    for (const f of frames) {
      let s = this.state.get(f);
      if (!s) this.state.set(f, (s = { light: 1 - ASIDE * this.amount, hot: 0 })); // khung vừa có thì sáng như thứ chung quanh
      const goal = !focus || f === focus || f === lit ? 1 : 1 - ASIDE;
      s.light = damp(s.light, goal, goal > s.light ? LIFT : DIM, dt);
      s.hot = damp(s.hot, f === lit ? 1 : 0, LIFT, dt);
      if (f.cell >= 0 && f.cell < CELLS) {
        this.cells[f.cell * 2] = s.light;
        this.cells[f.cell * 2 + 1] = s.hot;
      }
    }
  }
}

/** Tên của khung khác, hoặc chữ ở lõi, lúc đang xem một khung: có ẩn hẳn không. `hot`: khung đó đang được rê chuột vào. */
export const nameHidden = (hot: boolean, group: boolean, covered: boolean): boolean => covered || (group && !hot);

/** Tên đó, khi còn hiện, giữ bao nhiêu phần độ đậm. */
export const nameDim = (hot: boolean): number => (hot ? 1 : 1 - ASIDE_NAME);

/** Ô chữ (x, y, rộng, cao) có đè lên hộp `box` = [trái, trên, phải, dưới] không. Chỉ chạm mép `edge` điểm ảnh thì chưa tính. */
export const overlaps = (box: ArrayLike<number>, x: number, y: number, w: number, h: number, edge = 6): boolean =>
  x < box[2] - edge && x + w > box[0] + edge && y < box[3] - edge && y + h > box[1] + edge;
