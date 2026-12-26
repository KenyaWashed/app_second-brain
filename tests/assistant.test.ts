// Trợ lý ở Dashboard: xếp task theo ngày, nhận ra chuyến đi, và nhớ lời nhắc đã ẩn.

import { describe, expect, it } from "vitest";
import { assistantPrefs } from "../src/core/helpers";
import type { BrainNode } from "../src/core/types";
import { buildAgenda } from "../src/modules/assistant/agenda";
import { isHidden, readMemory } from "../src/modules/assistant/memory";
import { isMorningDue, morningText } from "../src/modules/assistant/morning";
import { findTrips, tripSearchUrl } from "../src/modules/assistant/trips";

const TODAY = "2026-12-26";
const ALL = { days: true, late: true, trips: true, toast: false };

const task = (text: string, due?: string, more: Partial<BrainNode> = {}): BrainNode => ({ id: text, kind: "node", branchId: "b", groupId: null, text, type: "Việc", status: 0, due, ...more });
const names = (nodes: BrainNode[]) => nodes.map((n) => n.text);

describe("buildAgenda", () => {
  const nodes = [
    task("trễ hôm qua", "2026-12-25"), task("trễ lâu", "2026-12-01"), task("xong rồi", "2026-12-25", { status: 2 }),
    task("hôm nay", TODAY), task("hôm nay đang làm", TODAY, { status: 1 }), task("mai", "2026-12-27"),
    task("hai ngày nữa", "2026-12-28"), task("bảy ngày nữa", "2027-01-02"), task("tám ngày nữa", "2027-01-03"),
    task("không hạn"), task("hạn hỏng", "2026-02-30"),
  ];

  it("chia task theo ngày, trễ lâu nhất và đang làm đứng trước", () => {
    const agenda = buildAgenda(nodes, TODAY, ALL);
    expect(names(agenda.late)).toEqual(["trễ lâu", "trễ hôm qua"]);
    expect(names(agenda.today)).toEqual(["hôm nay đang làm", "hôm nay"]);
    expect(names(agenda.tomorrow)).toEqual(["mai"]);
    expect(names(agenda.soon)).toEqual(["hai ngày nữa", "bảy ngày nữa"]);
    expect(agenda.first?.text).toBe("trễ lâu");
  });

  it("công tắc tắt phần nào thì phần đó trống, và không được gợi ý làm trước", () => {
    const noLate = buildAgenda(nodes, TODAY, { ...ALL, late: false });
    expect(noLate.late).toEqual([]);
    expect(noLate.first?.text).toBe("hôm nay đang làm");
    const onlyLate = buildAgenda(nodes, TODAY, { ...ALL, days: false });
    expect([...onlyLate.today, ...onlyLate.tomorrow, ...onlyLate.soon]).toEqual([]);
    expect(onlyLate.late).toHaveLength(2);
  });

  it("không có gì thì không gợi ý", () => {
    expect(buildAgenda([], TODAY, ALL).first).toBeNull();
  });
});

describe("findTrips", () => {
  const places = (nodes: BrainNode[], lines: string[] = []) => findTrips(nodes, lines, TODAY).map((trip) => `${trip.place}@${trip.day}`);

  it("nhận ra chuyến đi trong dòng ghi chú có ngày", () => {
    expect(findTrips([], ["10/1 đi Đà Nẵng dự meetup AI"], TODAY)).toEqual([
      { key: "đà nẵng|2027-01-10", title: "10/1 đi Đà Nẵng dự meetup AI", place: "Đà Nẵng", day: "2027-01-10" },
    ]);
    expect(places([], ["Flight to New York 5/1"])).toEqual(["New York@2027-01-05"]);
    expect(places([], ["đặt phòng cho cả nhà 5/1"])).toEqual(["@2027-01-05"]);
  });

  it("dòng chỉ ghi mai hoặc không có ngày thì bỏ, vì ghi chú không lưu ngày viết", () => {
    expect(places([], ["mai bay Hà Nội", "ngày kia đi Huế", "mua vé đi Huế"])).toEqual([]);
  });

  it("đi họp, về, tới không phải chuyến đi", () => {
    expect(places([], ["10/1 đi họp", "10/1 Đọc paper về LLM", "10/1 gửi tới Kolia", "10/1 bayes và véc tơ"])).toEqual([]);
  });

  it("chỉ tính ngày đi từ 1 tới 45 ngày nữa, và task chưa xong", () => {
    const trip = (due: string, more?: Partial<BrainNode>) => task("Bay Hà Nội", due, more);
    expect(places([trip(TODAY)])).toEqual([]);
    expect(places([trip("2026-12-27")])).toHaveLength(1);
    expect(places([trip("2027-02-09")])).toHaveLength(1);
    expect(places([trip("2027-02-10")])).toEqual([]);
    expect(places([trip("2026-12-30", { status: 2 })])).toEqual([]);
  });

  it("đọc cả tóm tắt của task, vì AI có thể đã viết lại tên", () => {
    const [found] = findTrips([task("Dự meetup AI", "2027-01-10", { summary: "10/1 đi Đà Nẵng dự meetup AI" })], [], TODAY);
    expect(found).toMatchObject({ key: "đà nẵng|2027-01-10", nodeId: "Dự meetup AI" });
  });

  it("dòng ghi chú và task của cùng một chuyến chỉ hiện một lần, và nhớ bằng cùng một khoá", () => {
    const line = "5/1 đặt phòng khách sạn cho cả nhà";
    const [fromLine] = findTrips([], [line], TODAY);
    const both = findTrips([task("Đặt phòng", "2027-01-05", { summary: line })], [line], TODAY);
    expect(both).toHaveLength(1);
    expect(both[0].key).toBe(fromLine.key);
  });

  it("dấu chấm hết câu không phải của tên nơi đến", () => {
    expect(places([], ["10/1 đi Đà Nẵng", "10/1 đi Đà Nẵng.", "12/1 bay TP.HCM."])).toEqual(["Đà Nẵng@2027-01-10", "TP.HCM@2027-01-12"]);
  });

  it("chuyến gần nhất đứng trước", () => {
    expect(places([], ["20/1 đi Huế", "3/1 đi Sa Pa"])).toEqual(["Sa Pa@2027-01-03", "Huế@2027-01-20"]);
  });

  it("trang đặt vé là một trang tìm kiếm Google", () => {
    const url = new URL(tripSearchUrl({ key: "", title: "Meetup A&B", place: "", day: "2027-01-10" }));
    expect(url.origin + url.pathname).toBe("https://www.google.com/search");
    expect(url.searchParams.get("q")).toBe("vé đi Meetup A&B 10/1/2027");
    expect(new URL(tripSearchUrl({ key: "", title: "x", place: "Đà Nẵng", day: "2027-01-10" })).searchParams.get("q")).toBe("vé đi Đà Nẵng 10/1/2027");
  });
});

describe("readMemory", () => {
  it("chưa có hoặc hỏng thì trợ lý mở và chưa ẩn gì", () => {
    const fresh = { open: true, booked: {}, later: {}, noticed: "" };
    for (const raw of [null, "", "{", "[]", "3", '{"booked":5,"later":{"a":1}}']) expect(readMemory(raw, TODAY)).toEqual(fresh);
  });

  it("bỏ thứ đã qua ngày", () => {
    const saved = { open: false, booked: { cu: "2026-12-25", nay: TODAY }, later: { het: TODAY, con: "2026-12-27" }, noticed: "2026-12-25" };
    expect(readMemory(JSON.stringify(saved), TODAY)).toEqual({ open: false, booked: { nay: TODAY }, later: { con: "2026-12-27" }, noticed: "2026-12-25" });
  });

  it("Để sau chỉ ẩn tới hôm sau, Đã đặt ẩn luôn", () => {
    const memory = { open: true, booked: { a: "2027-01-10" }, later: { b: "2026-12-27" }, noticed: "" };
    expect([isHidden(memory, "a", TODAY), isHidden(memory, "b", TODAY), isHidden(memory, "c", TODAY)]).toEqual([true, true, false]);
    expect([isHidden(memory, "a", "2026-12-27"), isHidden(memory, "b", "2026-12-27")]).toEqual([true, false]);
  });
});

describe("thông báo mỗi sáng", () => {
  const at = (hour: number, minute = 0) => new Date(2026, 11, 26, hour, minute);

  it("từ 8 giờ, mỗi ngày một lần", () => {
    expect(isMorningDue(at(7, 59), "")).toBe(false);
    expect(isMorningDue(at(8), "2026-12-25")).toBe(true);
    expect(isMorningDue(at(21), "")).toBe(true);
    expect(isMorningDue(at(21), "2026-12-26")).toBe(false);
  });

  it("chỉ nói thứ đang có, không có gì thì trống", () => {
    const one = [task("Báo cáo", TODAY)];
    expect(morningText({ late: one, today: one }, ["Đà Nẵng"])).toBe("1 task đang trễ. Hôm nay có 1 task đến hạn. Cần đặt vé: Đà Nẵng.");
    expect(morningText({ late: [], today: one }, [])).toBe("Hôm nay có 1 task đến hạn.");
    expect(morningText({ late: [], today: [] }, [])).toBe("");
  });
});

it("assistantPrefs: thiếu công tắc nhắc nào thì công tắc đó đang bật, riêng thông báo Windows thì tắt", () => {
  expect(assistantPrefs({})).toEqual(ALL);
  expect(assistantPrefs({ assistant: { late: false } })).toEqual({ ...ALL, late: false });
});
