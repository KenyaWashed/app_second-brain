// Khung đang xem nổi lên: kiểm tra phần tính độ sáng, không cần trình duyệt hay WebGL.
// Các số đọc ở đây là đúng mảng được chép sang shader (`uCell`), nên test thấy cái shader thấy.

import { describe, expect, it } from "vitest";
import { ASIDE, ASIDE_FAR, ASIDE_LAND, ASIDE_NAME, CELLS, Lights, nameDim, nameHidden, overlaps } from "../src/modules/map/scene/spot";

type Frame = { cell: number };

const TICK = 1 / 60;
const STEP = 0.1; // một khung hình không được đổi độ sáng quá chừng này, nếu không mắt thấy giật
const HOT_STEP = 0.15; // mức sáng thêm khi rê chuột đổi nhanh hơn một chút
const DIMMED = 1 - ASIDE;

/** Một bản đồ nhỏ: vài khung, và cách BrainScene gọi step() mỗi khung hình. */
function scene(count = 5) {
  const frames: Frame[] = Array.from({ length: count }, (_, cell) => ({ cell }));
  const lights = new Lights();
  lights.step(frames, null, null, TICK); // khung hình đầu: mảng còn trống được điền độ sáng ban đầu
  const light = (f: Frame) => lights.cells[f.cell * 2];
  const hot = (f: Frame) => lights.cells[f.cell * 2 + 1];
  let worst = 0, worstHot = 0;
  /** `over` là khung đang rê chuột vào. Mở nhóm thì không khung nào được làm sáng, như trong BrainScene. */
  const step = (focus: Frame | null, over: Frame | null = null, dt = TICK, opened = false) => {
    const before = frames.map((f) => [light(f), hot(f)]);
    lights.step(frames, focus, opened ? null : over ?? focus, dt);
    frames.forEach((f, i) => {
      worst = Math.max(worst, Math.abs(light(f) - before[i][0]));
      worstHot = Math.max(worstHot, Math.abs(hot(f) - before[i][1]));
    });
  };
  const run = (focus: Frame | null, over: Frame | null, seconds: number, opened = false) => {
    for (let i = 0; i < Math.round(seconds / TICK); i++) step(focus, over, TICK, opened);
  };
  return { frames, lights, light, hot, step, run, rest: () => 1 - ASIDE * lights.amount, jumps: () => ({ light: worst, hot: worstHot }) };
}

describe("khung đang xem nổi lên", () => {
  it("toàn cảnh thì không thứ gì mờ, rê chuột vào một khung chỉ làm khung đó sáng thêm", () => {
    const s = scene(), [a, b] = s.frames;
    s.run(null, null, 1);
    for (const f of s.frames) expect([s.light(f), s.hot(f)]).toEqual([1, 0]);
    expect(s.rest()).toBe(1);
    s.run(null, a, 1);
    for (const f of s.frames) expect(s.light(f)).toBe(1);
    expect(s.hot(a)).toBeCloseTo(1, 3);
    expect(s.hot(b)).toBe(0);
  });

  it("đứng ở một khung: khung đó sáng nguyên, khung khác và thứ không thuộc khung nào mờ dần tới mức đã định", () => {
    const s = scene(), [a, b, c] = s.frames;
    s.run(null, null, 0.5);
    let last = 1;
    for (let i = 0; i < 120; i++) {
      s.step(a);
      expect(s.light(a)).toBe(1); // khung vừa bấm không bao giờ tối đi
      expect(s.light(b)).toBeLessThanOrEqual(last);
      last = s.light(b);
    }
    for (const f of [b, c]) expect(s.light(f)).toBeCloseTo(DIMMED, 3);
    expect(s.rest()).toBeCloseTo(DIMMED, 3); // hình ở giữa, vòng đất, bụi
    expect(s.hot(a)).toBeCloseTo(1, 3); // khung đang xem vẫn được làm sáng như trước
    expect(s.jumps().light).toBeLessThan(STEP);
  });

  it("các mức mờ nằm trong khoảng còn nhìn ra", () => {
    expect(DIMMED).toBeGreaterThanOrEqual(0.3);
    expect(DIMMED).toBeLessThanOrEqual(0.5);
    expect(ASIDE_LAND).toBeLessThanOrEqual(ASIDE); // núi không mờ hơn các khung
    expect(ASIDE_FAR).toBeGreaterThan(0.08); // thứ ở xa mờ thêm nhưng không mất hẳn
    expect(ASIDE_FAR).toBeLessThan(0.26); // 0.26 là mức của thứ ở xa lúc không mờ (FAR_FLOOR trong shaders.ts)
    expect(ASIDE_NAME).toBeGreaterThan(0);
    expect(ASIDE_NAME).toBeLessThanOrEqual(0.6); // tên khung khác mờ đi nhưng còn đọc và còn bấm được
    expect(CELLS).toBeGreaterThanOrEqual(32);
  });

  it("sang khung khác: khung cũ mờ dần, khung mới sáng dần, không khung nào đổi độ sáng đột ngột", () => {
    const s = scene(), [a, b, c] = s.frames;
    s.run(a, null, 2);
    let lastA = s.light(a), lastB = s.light(b);
    for (let i = 0; i < 120; i++) {
      s.step(b);
      expect(s.light(a)).toBeLessThanOrEqual(lastA);
      expect(s.light(b)).toBeGreaterThanOrEqual(lastB);
      lastA = s.light(a);
      lastB = s.light(b);
    }
    expect(lastA).toBeCloseTo(DIMMED, 3);
    expect(lastB).toBeCloseTo(1, 3);
    expect(s.light(c)).toBeCloseTo(DIMMED, 3); // khung thứ ba vẫn mờ suốt lúc đổi
    expect(s.jumps().light).toBeLessThan(STEP);
  });

  it("đi nhanh qua nhiều khung (bấm mũi tên liên tiếp): không khung nào bị tắt phụt", () => {
    const s = scene(), [a, b, c, d] = s.frames;
    s.run(a, null, 2);
    s.run(b, null, 0.15);
    s.run(c, null, 0.05);
    s.run(d, null, 0.15);
    s.run(b, null, 0.1); // quay lại khung vừa đi qua
    s.run(d, null, 2);
    expect(s.jumps().light).toBeLessThan(STEP);
    expect(s.jumps().hot).toBeLessThan(HOT_STEP);
    expect(s.light(d)).toBeCloseTo(1, 3);
    for (const f of [a, b, c]) expect(s.light(f)).toBeCloseTo(DIMMED, 3);
  });

  it("rê chuột lướt qua nhiều khung ở toàn cảnh: khung đã rời chỉ tắt dần, không sáng lại", () => {
    const s = scene(), [a, b, c] = s.frames;
    s.run(null, a, 1);
    let last = s.hot(a);
    const watch = (over: Frame | null, seconds: number) => {
      for (let i = 0; i < Math.round(seconds / TICK); i++) {
        s.step(null, over);
        expect(s.hot(a)).toBeLessThanOrEqual(last);
        last = s.hot(a);
      }
    };
    watch(null, 0.3); // chuột đi qua chỗ trống
    watch(b, 0.07);
    watch(c, 0.07);
    watch(null, 1);
    expect(s.jumps().hot).toBeLessThan(HOT_STEP);
    for (const f of [a, b, c]) expect(s.hot(f)).toBeCloseTo(0, 3);
    expect(s.jumps().light).toBe(0); // ở toàn cảnh, rê chuột không làm khung nào mờ đi
  });

  it("lùi ra toàn cảnh rồi vào ngay khung khác: khung mới chỉ sáng lên, không tối đi rồi mới sáng", () => {
    const s = scene(), [a, b] = s.frames;
    s.run(a, null, 2);
    s.run(null, null, 0.3);
    let last = s.light(b);
    for (let i = 0; i < 120; i++) {
      s.step(b);
      expect(s.light(b)).toBeGreaterThanOrEqual(last);
      last = s.light(b);
    }
    expect(last).toBeCloseTo(1, 3);
    expect(s.jumps().light).toBeLessThan(STEP);
  });

  it("về toàn cảnh thì mọi thứ sáng lại, khung vừa xem không tối đi lúc lùi ra", () => {
    const s = scene(), [a, b] = s.frames;
    s.run(a, null, 2);
    let last = s.light(b);
    for (let i = 0; i < 180; i++) {
      s.step(null);
      expect(s.light(b)).toBeGreaterThanOrEqual(last);
      expect(s.light(a)).toBe(1);
      last = s.light(b);
    }
    expect(last).toBeCloseTo(1, 3);
    expect(s.rest()).toBeCloseTo(1, 3);
  });

  it("rê chuột vào một khung đang mờ: nó sáng dần lên hết mức, rời ra thì mờ dần lại", () => {
    const s = scene(), [a, b, c] = s.frames;
    s.run(a, null, 2);
    s.run(a, b, 1);
    expect(s.light(b)).toBeCloseTo(1, 3);
    expect(s.hot(b)).toBeCloseTo(1, 3);
    expect(s.light(a)).toBe(1); // khung đang xem vẫn sáng nguyên lúc chuột ở khung bên
    expect(s.light(c)).toBeCloseTo(DIMMED, 3); // khung không được chỉ vẫn mờ
    s.run(a, null, 1.5);
    expect(s.light(b)).toBeCloseTo(DIMMED, 2);
    expect(s.hot(b)).toBeCloseTo(0, 3);
    expect(s.jumps().light).toBeLessThan(STEP);
    expect(s.jumps().hot).toBeLessThan(HOT_STEP);
  });

  it("đang rê chuột vào khung bên thì bấm mở một nhóm của nó: khung đó không tối đi rồi sáng lại", () => {
    const s = scene(), [a, b] = s.frames;
    s.run(a, null, 2);
    s.run(a, b, 1); // rê chuột vào nhóm của khung b
    for (let i = 0; i < 120; i++) {
      s.step(b, null, TICK, true); // bấm: b thành khung đang xem và có nhóm đang mở, lúc đó không khung nào được làm sáng thêm
      expect(s.light(b)).toBeGreaterThan(0.99);
    }
    expect(s.hot(b)).toBeCloseTo(0, 3);
    expect(s.light(a)).toBeCloseTo(DIMMED, 3);
  });

  it("máy đặt giảm chuyển động: đổi ngay, không có đoạn mờ dần", () => {
    const s = scene(), [a, b] = s.frames;
    s.step(a, null, Infinity);
    expect(s.light(a)).toBe(1);
    expect(s.light(b)).toBeCloseTo(DIMMED, 6);
    expect(s.rest()).toBeCloseTo(DIMMED, 6);
    s.step(b, null, Infinity);
    expect(s.light(b)).toBe(1);
    expect(s.light(a)).toBeCloseTo(DIMMED, 6);
    s.step(b, a, Infinity);
    expect(s.light(a)).toBe(1);
    s.step(null, null, Infinity);
    for (const f of s.frames) expect([s.light(f), s.hot(f)]).toEqual([1, 0]);
    expect(s.rest()).toBe(1);
  });

  it("thêm hay xoá nhánh làm khung đổi số: độ sáng đi theo khung, không đi theo số", () => {
    const s = scene(), [a, b, c] = s.frames;
    s.run(b, null, 2);
    // Một nhánh mới chen vào đầu: mọi khung lùi một số, khung mới mang số 0.
    for (const f of s.frames) f.cell++;
    const fresh: Frame = { cell: 0 };
    s.frames.unshift(fresh);
    s.step(b);
    expect(s.light(b)).toBe(1);
    expect(b.cell).toBe(2);
    for (const f of [a, c]) expect(s.light(f)).toBeCloseTo(DIMMED, 3);
    expect(s.light(fresh)).toBeCloseTo(DIMMED, 2); // khung mới hiện ra mờ như các khung khác, không loé sáng
  });

  it("nhiều khung hơn chỗ shader có thì không hỏng gì", () => {
    const s = scene(CELLS + 3);
    s.run(s.frames[CELLS + 1], null, 0.5);
    expect(s.lights.cells).toHaveLength(CELLS * 2);
    expect(s.lights.cells[(CELLS - 1) * 2]).toBeLessThan(1);
    expect([...s.lights.cells].every((v) => Number.isFinite(v))).toBe(true);
  });
});

describe("tên của khung khác lúc đang xem một khung", () => {
  it("tên nhóm của khung khác ẩn, tên khung khác còn hiện nhưng nhạt đi", () => {
    expect(nameHidden(false, true, false)).toBe(true);
    expect(nameHidden(false, false, false)).toBe(false);
    expect(nameDim(false)).toBe(1 - ASIDE_NAME);
  });

  it("khung đang rê chuột vào thì tên đậm lại và hiện tên nhóm", () => {
    expect(nameHidden(true, true, false)).toBe(false);
    expect(nameHidden(true, false, false)).toBe(false);
    expect(nameDim(true)).toBe(1);
  });

  it("tên nào đè lên khung đang xem thì ẩn, kể cả khi khung của nó đang được rê chuột vào", () => {
    for (const hot of [false, true]) for (const group of [false, true]) expect(nameHidden(hot, group, true)).toBe(true);
  });

  it("tên nhạt nhất vẫn trên ngưỡng bấm được", () => {
    // labels.ts coi tên là bấm được khi độ đậm lớn hơn 0.3 lần `dim`. Tên khung ở xa nhất có độ đậm 0.5 lần `dim`.
    expect(0.5 * nameDim(false)).toBeGreaterThan(0.3 * nameDim(false));
  });
});

describe("tên nằm đè lên khung đang xem", () => {
  const box = [200, 100, 800, 600]; // trái, trên, phải, dưới

  it("nằm trong hoặc cắt ngang khung thì tính là đè", () => {
    expect(overlaps(box, 400, 300, 120, 20)).toBe(true);
    expect(overlaps(box, 150, 300, 120, 20)).toBe(true); // thò vào từ bên trái
    expect(overlaps(box, 700, 580, 200, 40)).toBe(true); // góc dưới phải
  });

  it("nằm ngoài, hoặc chỉ chạm mép, thì không", () => {
    expect(overlaps(box, 20, 300, 120, 20)).toBe(false);
    expect(overlaps(box, 400, 40, 120, 20)).toBe(false);
    expect(overlaps(box, 400, 76, 120, 28)).toBe(false); // lấn vào 4 điểm ảnh, ít hơn mép cho phép
    expect(overlaps(box, 804, 300, 120, 20)).toBe(false);
    expect(overlaps(box, 400, 610, 120, 20)).toBe(false);
  });
});
