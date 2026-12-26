// Ô ghi chú cạnh bản đồ: tách ghi chú thành từng ý, chọn dòng cần đọc, xoá dòng đã xếp vào bộ não.

import { describe, expect, it } from "vitest";
import type { Brain, RouteResult } from "../src/core/types";
import { dropLine, fitSize, lineRange, linesToKeep, linesToScan, MOST_TEXT, noteLines, placeOf, readNotes, SCAN_MOST, SIZE, summaryOf } from "../src/modules/map/notes";
import { planPrompt } from "../src/modules/map/notesAi";

describe("tách ghi chú thành từng ý", () => {
  it("mỗi dòng một ý, bỏ dấu đầu dòng, dòng trống, dòng quá ngắn và dòng trùng", () => {
    const text = "- Thử gộp hai model nhỏ\n\n  * đọc paper về task vector  \n1. Nộp báo cáo tuần\nok\nThử gộp hai model nhỏ\n";
    expect(noteLines(text)).toEqual(["Thử gộp hai model nhỏ", "đọc paper về task vector", "Nộp báo cáo tuần"]);
    expect(noteLines("")).toEqual([]);
    expect(noteLines("Dòng một ở Windows\r\nDòng hai ở Windows\r\n")).toEqual(["Dòng một ở Windows", "Dòng hai ở Windows"]);
  });

  it("dòng rất dài thì AI chỉ đọc phần đầu, còn mục được thêm giữ đủ chữ trước khi dòng bị xoá", () => {
    const long = "y".repeat(299) + "😀😀 phần sau", text = `- ${long}\nÝ khác`;
    const [line] = noteLines(text);
    expect(line).toBe(long);
    const prompt = planPrompt([line], { branches: [], groups: [], nodes: [], news: [] }, "2026-12-26");
    expect(prompt).toContain("«" + "y".repeat(299) + "»"); // không để lại nửa emoji
    expect(summaryOf(line, { target: "node", title: "Tên ngắn", type: "Việc", confidence: 70, why: "", by: "AI" })).toBe(long);
    expect(dropLine(text, line)).toBe("Ý khác");
  });
});

describe("chọn dòng để đọc", () => {
  const text = "Ý một dài đủ\nÝ hai dài đủ\nÝ ba đang gõ dở";

  it("đang gõ thì chừa dòng cuối chưa xuống dòng, ngừng gõ hoặc bấm nút thì đọc cả", () => {
    expect(linesToScan(text, new Set(), true)).toEqual(["Ý một dài đủ", "Ý hai dài đủ"]);
    expect(linesToScan(text + "\n", new Set(), true)).toEqual(["Ý một dài đủ", "Ý hai dài đủ", "Ý ba đang gõ dở"]);
    expect(linesToScan(text, new Set(), false)).toHaveLength(3);
    expect(linesToScan("Chỉ một dòng đang gõ", new Set(), true)).toEqual([]);
  });

  it("dòng đã có gợi ý hoặc đã bị bỏ thì không đọc lại, và mỗi lượt có trần", () => {
    expect(linesToScan(text, new Set(["Ý một dài đủ"]), false)).toEqual(["Ý hai dài đủ", "Ý ba đang gõ dở"]);
    const many = Array.from({ length: 20 }, (_, i) => `Ghi chú số ${i}`).join("\n");
    expect(linesToScan(many, new Set(), false)).toHaveLength(SCAN_MOST);
  });
});

describe("thêm một dòng vào bộ não", () => {
  const route = (patch: Partial<RouteResult>): RouteResult => ({ target: "node", title: "Gộp model", type: "Việc", confidence: 70, why: "", by: "AI", ...patch });

  it("AI rút gọn tên thì chữ đã viết nằm ở tóm tắt, tên giống hệt thì không chép lại", () => {
    expect(summaryOf("thử gộp hai model nhỏ", route({}))).toBe("thử gộp hai model nhỏ");
    expect(summaryOf("Gộp model", route({}))).toBeUndefined();
  });

  it("dòng có link: chữ viết kèm đứng trước tóm tắt của trang, link thì không chép vì đã có ô riêng", () => {
    const page = route({ summary: "Trang nói về gộp model." });
    expect(summaryOf("https://a.com/x", page)).toBe("Trang nói về gộp model.");
    expect(summaryOf("đọc trước thứ Sáu https://a.com/x", page)).toBe("đọc trước thứ Sáu\nTrang nói về gộp model.");
  });

  it("tìm lại chỗ của một dòng trong ô, kể cả khi dòng có dấu đầu dòng", () => {
    const text = "một hai\r\n\n- ba bốn năm\nsáu bảy";
    expect(text.slice(...lineRange(text, "ba bốn năm")!)).toBe("- ba bốn năm");
    expect(lineRange(text, "không có")).toBeNull();
  });
});

describe("xếp xong thì dòng rời ô ghi chú", () => {
  it("chỉ xoá đúng dòng đó, các dòng khác giữ nguyên từng chữ", () => {
    const text = "- Thử gộp hai model nhỏ\n  * đọc paper về task vector  \nNộp báo cáo tuần";
    expect(dropLine(text, "đọc paper về task vector")).toBe("- Thử gộp hai model nhỏ\nNộp báo cáo tuần");
    expect(dropLine(text, "Thử gộp hai model nhỏ")).toBe("  * đọc paper về task vector  \nNộp báo cáo tuần");
    expect(dropLine(text, "không có dòng này")).toBe(text);
    // Hai dòng viết khác nhau nhưng cùng một ý thì chỉ có một gợi ý, thêm xong cả hai cùng rời ô.
    expect(dropLine("- Cùng một ý thôi\nCùng một ý thôi\nÝ khác hẳn", "Cùng một ý thôi")).toBe("Ý khác hẳn");
  });
});

describe("chữ đã lưu và chỗ của gợi ý", () => {
  it("đọc thứ đã lưu, hỏng thì coi như ô trống đang mở", () => {
    expect(readNotes(JSON.stringify({ text: "abc", open: false, seen: ["abc", 5] }))).toMatchObject({ text: "abc", open: false, seen: ["abc"] });
    expect(readNotes(JSON.stringify({ text: "abc", open: false }))).toMatchObject({ text: "abc", open: false, seen: [] }); // bản lưu cũ chưa có seen
    expect(readNotes(JSON.stringify({ text: "abc", skipped: ["abc", 5] })).skipped).toEqual(["abc"]);
    expect(readNotes(JSON.stringify({ text: "abc" })).skipped).toEqual([]); // bản lưu cũ chưa có
    expect(readNotes(null)).toMatchObject({ text: "", open: true, seen: [] });
    expect(readNotes("{hỏng")).toMatchObject({ text: "", open: true, seen: [] });
    expect(readNotes(JSON.stringify({ text: 5 }))).toMatchObject({ text: "", open: true, seen: [] });
    const long = readNotes(JSON.stringify({ text: "y".repeat(MOST_TEXT - 1) + "😀😀" })).text;
    expect(Array.from(long)).toHaveLength(MOST_TEXT);
    expect(JSON.stringify(long)).not.toMatch(/\\ud[89ab]/i);
  });

  it("chỉ nhớ các dòng đã đọc còn nằm trong ghi chú, để mở lại app không hỏi AI lại", () => {
    const text = "Dòng còn đó\n- Dòng thứ hai\nDòng chưa đọc";
    expect(linesToKeep(text, ["Dòng đã xoá", "Dòng thứ hai", "Dòng còn đó", "Dòng thứ hai"])).toEqual(["Dòng thứ hai", "Dòng còn đó"]);
    expect(linesToScan(text, new Set(linesToKeep(text, ["Dòng thứ hai", "Dòng còn đó"])), false)).toEqual(["Dòng chưa đọc"]);
  });

  it("chiều cao ô chữ người dùng đã kéo được nhớ, số lạ thì về trong khoảng", () => {
    expect(readNotes(JSON.stringify({ text: "a", size: 300 })).size).toBe(300);
    expect(readNotes(JSON.stringify({ text: "a" })).size).toBe(SIZE.usual); // bản lưu cũ chưa có
    expect([fitSize(5), fitSize(99999), fitSize("x"), fitSize(NaN), fitSize(200.6)]).toEqual([SIZE.least, SIZE.most, SIZE.usual, SIZE.usual, 201]);
  });

  it("ghi chỗ sẽ xếp vào cho người đọc", () => {
    const brain: Brain = { branches: [{ id: "research", kind: "branch", name: "Research", meaning: "", color: 0, keywords: [], order: 0 }], groups: [], nodes: [], news: [] };
    const route: RouteResult = { target: "node", branchId: "research", groupName: "E2D", title: "t", type: "Việc", confidence: 80, why: "", by: "từ khoá" };
    expect(placeOf(route, brain)).toBe("Research › E2D");
    expect(placeOf({ ...route, groupName: null }, brain)).toBe("Research");
    expect(placeOf({ ...route, branchId: "đã xoá" }, brain)).toBe("Chưa rõ nhánh › E2D");
    expect(placeOf({ ...route, target: "news", topic: "Paper" }, brain)).toBe("News › Paper");
  });
});
