// Test phần ngày tháng trong src/core/dates.ts: đọc deadline, đếm ngày, dựng lịch tháng, xếp việc theo deadline.
// Mọi ngày viết dạng "2026-12-24", là ngày theo lịch của máy, không có giờ.

import { describe, expect, it } from "vitest";
import { addDays, byDue, dayKey, dayText, daysBetween, dueNotice, dueOf, dueWord, groupByDue, longDay, monthOf, monthTitle, monthWeeks, moveInMonths, readDay, shiftMonth, untilMidnight } from "../src/core/dates";
import type { BrainNode } from "../src/core/types";

const task = (id: string, due?: string, patch: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId: "a", groupId: null, text: "Việc " + id, type: "Việc", status: 0, due, ...patch });
const TODAY = "2026-12-24"; // thứ Năm

describe("readDay", () => {
  it("nhận ngày có thật", () => {
    for (const day of ["2026-12-24", "2028-02-29", "2026-01-01"]) expect(readDay(day)).toBe(day);
  });

  it("bỏ ngày không có thật và thứ không phải ngày", () => {
    for (const bad of ["2026-02-30", "2026-02-29", "2026-13-01", "2026-00-10", "2026-04-31", "24/12/2026", "2026-12-24T10:00:00Z", "2026-1-5", "0026-12-24", "", "abc", null, undefined, 20261224, {}, ["2026-12-24"]]) {
      expect(readDay(bad), String(bad)).toBeUndefined();
    }
  });
});

describe("dueOf", () => {
  it("deadline hỏng coi như chưa có", () => {
    expect(dueOf(task("a", "2026-12-30"))).toBe("2026-12-30");
    expect(dueOf(task("a", "mai"))).toBeUndefined();
    expect(dueOf(task("a"))).toBeUndefined();
  });
});

describe("dayKey", () => {
  it("lấy ngày theo giờ của máy, không theo giờ quốc tế", () => {
    expect(dayKey(new Date(2026, 11, 24, 0, 0, 1))).toBe("2026-12-24");
    expect(dayKey(new Date(2026, 11, 24, 23, 59, 59))).toBe("2026-12-24");
    expect(dayKey(new Date(2026, 0, 5))).toBe("2026-01-05");
  });

  it("đếm đúng thời gian còn lại tới nửa đêm", () => {
    expect(untilMidnight(new Date(2026, 11, 24, 23, 59, 59))).toBe(1000);
    expect(untilMidnight(new Date(2026, 11, 31, 12))).toBe(12 * 3600 * 1000);
  });
});

describe("addDays, daysBetween", () => {
  it("qua tháng, qua năm, qua ngày nhuận", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
    expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
    expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
    expect(addDays(TODAY, 0)).toBe(TODAY);
  });

  it("đi từng ngày suốt hai năm không lặp, không sót, kể cả tuần đổi giờ mùa hè", () => {
    let day = "2027-01-01";
    for (let i = 1; i <= 731; i++) {
      const next = addDays(day, 1);
      expect(next > day).toBe(true);
      expect(daysBetween(day, next)).toBe(1);
      expect(daysBetween("2027-01-01", next)).toBe(i);
      day = next;
    }
    expect(day).toBe("2029-01-01");
  });

  it("ngày trước thì ra số âm", () => {
    expect(daysBetween("2026-12-24", "2026-12-20")).toBe(-4);
    expect(daysBetween("2026-12-24", "2027-01-03")).toBe(10);
  });
});

describe("lịch tháng", () => {
  it("tuần bắt đầu từ thứ Hai và đủ mọi ngày của tháng", () => {
    const weeks = monthWeeks("2026-12"); // 1/12/2026 là thứ Ba
    expect(weeks[0][0]).toBe("2026-11-30");
    expect(weeks[0][1]).toBe("2026-12-01");
    expect(weeks.at(-1)![6]).toBe("2027-01-03");
    expect(weeks).toHaveLength(5);
  });

  it("tháng bắt đầu Chủ nhật có sáu tuần, tháng Hai bắt đầu thứ Hai có đúng bốn tuần", () => {
    expect(monthWeeks("2026-11")).toHaveLength(6); // 1/11/2026 là Chủ nhật
    expect(monthWeeks("2027-02")).toHaveLength(4); // 1/2/2027 là thứ Hai, 28 ngày
  });

  it("mọi tháng trong bốn năm: đủ ngày, liền nhau, cột đầu luôn là thứ Hai", () => {
    let month = "2026-01";
    for (let i = 0; i < 48; i++) {
      const weeks = monthWeeks(month), days = weeks.flat();
      expect(weeks.every((w) => w.length === 7)).toBe(true);
      for (let k = 1; k < days.length; k++) expect(days[k]).toBe(addDays(days[k - 1], 1));
      for (const w of weeks) expect(new Date(w[0] + "T12:00:00").getDay()).toBe(1);
      const [y, m] = month.split("-").map(Number);
      expect(days.filter((d) => monthOf(d) === month)).toHaveLength(new Date(y, m, 0).getDate());
      expect(weeks.every((w) => w.some((d) => monthOf(d) === month))).toBe(true); // không có tuần thừa
      month = shiftMonth(month, 1);
    }
    expect(month).toBe("2030-01");
  });

  it("sang tháng trước, tháng sau, qua năm", () => {
    expect(shiftMonth("2026-12", 1)).toBe("2027-01");
    expect(shiftMonth("2026-01", -1)).toBe("2025-12");
    expect(shiftMonth("2026-12", -24)).toBe("2024-12");
  });

  it("nhảy tháng thì giữ ngày, tháng ngắn hơn thì lấy ngày cuối tháng", () => {
    expect(moveInMonths("2026-12-24", 1)).toBe("2027-01-24");
    expect(moveInMonths("2027-01-31", 1)).toBe("2027-02-28");
    expect(moveInMonths("2028-03-31", -1)).toBe("2028-02-29");
  });

  it("tên tháng và tên ngày bằng tiếng Việt", () => {
    expect(monthTitle("2026-12")).toBe("Tháng 12, 2026");
    expect(longDay("2026-12-24")).toBe("Thứ Năm, 24 tháng 12, 2026");
    expect(longDay("2026-12-27")).toBe("Chủ nhật, 27 tháng 12, 2026");
    expect(dayText("2026-12-24", TODAY)).toBe("T5, 24/12");
    expect(dayText("2026-12-27", TODAY)).toBe("CN, 27/12");
    expect(dayText("2027-01-04", TODAY)).toBe("T2, 4/1/2027"); // khác năm thì phải ghi năm
  });
});

describe("dueWord", () => {
  it("nói còn hay quá bao nhiêu ngày", () => {
    expect(dueWord("2026-12-24", TODAY)).toBe("Hôm nay");
    expect(dueWord("2026-12-25", TODAY)).toBe("Ngày mai");
    expect(dueWord("2026-12-27", TODAY)).toBe("Còn 3 ngày");
    expect(dueWord("2026-12-23", TODAY)).toBe("Quá 1 ngày");
    expect(dueWord("2025-12-24", TODAY)).toBe("Quá 365 ngày");
  });

  it("câu báo khi đặt và khi bỏ deadline", () => {
    expect(dueNotice("Viết bài", "2026-12-27", TODAY)).toBe('Đã đặt deadline của "Viết bài" là CN, 27/12');
    expect(dueNotice("Viết bài", undefined, TODAY)).toBe('Đã bỏ deadline của "Viết bài"');
  });
});

describe("groupByDue", () => {
  const ids = (list: BrainNode[]) => list.map((n) => n.id);

  it("chia đúng mục, mốc 7 ngày tính cả ngày thứ bảy", () => {
    const g = groupByDue([
      task("mai", "2026-12-25"), task("tuan", "2026-12-31"), task("sau", "2027-01-01"), task("nay", TODAY),
      task("tre", "2026-12-23"), task("khong"), task("hong", "không rõ"),
    ], TODAY);
    expect(ids(g.late)).toEqual(["tre"]);
    expect(ids(g.today)).toEqual(["nay"]);
    expect(ids(g.week)).toEqual(["mai", "tuan"]);
    expect(ids(g.later)).toEqual(["sau"]);
    expect(ids(g.none)).toEqual(["khong", "hong"]);
  });

  it("gần nhất trước, cùng ngày thì việc đang làm lên trên, còn lại giữ thứ tự cũ", () => {
    const g = groupByDue([task("c", "2027-02-01"), task("a", "2027-01-05"), task("b", "2027-01-05"), task("d", "2027-01-05", { status: 1 })], TODAY);
    expect(ids(g.later)).toEqual(["d", "a", "b", "c"]);
  });

  it("việc đã xong không bao giờ là quá hạn. Mọi thứ đã xong đều nằm ở mục Đã xong, deadline mới nhất trước, không có deadline thì đứng cuối", () => {
    const g = groupByDue([
      task("khong", undefined, { status: 2 }), task("cu", "2026-11-01", { status: 2 }), task("moi", "2026-12-20", { status: 2 }),
      task("y xong", undefined, { status: 2, type: "Ý tưởng" }), task("hong", "không rõ", { status: 2 }),
    ], TODAY);
    expect(ids(g.late)).toEqual([]);
    expect(ids(g.none)).toEqual([]);
    expect(ids(g.done)).toEqual(["moi", "cu", "khong", "y xong", "hong"]);
  });

  it("ý tưởng chưa có deadline thì không hiện, có deadline thì hiện như việc", () => {
    const g = groupByDue([task("y", undefined, { type: "Ý tưởng" }), task("yy", TODAY, { type: "Ý tưởng" })], TODAY);
    expect(ids(g.none)).toEqual([]);
    expect(ids(g.today)).toEqual(["yy"]);
  });

  it("không sửa danh sách gốc", () => {
    const list = [task("b", "2027-01-05"), task("a", "2027-01-01")];
    groupByDue(list, TODAY);
    expect(ids(list)).toEqual(["b", "a"]);
  });
});

describe("byDue", () => {
  it("gom việc theo ngày, việc đã xong nằm cuối ngày, việc không có deadline thì bỏ", () => {
    const map = byDue([task("x", TODAY, { status: 2 }), task("a", TODAY), task("b", TODAY, { status: 1 }), task("c"), task("d", "2026-12-30")]);
    expect(map.get(TODAY)!.map((n) => n.id)).toEqual(["b", "a", "x"]);
    expect([...map.keys()].sort()).toEqual([TODAY, "2026-12-30"]);
  });
});
