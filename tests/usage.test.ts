// Sổ đếm token AI và phần AI đọc ghi chú: chỉ là tính toán, không cần mạng hay trình duyệt.

import { describe, expect, it } from "vitest";
import { fixtureItems } from "./fixtures/brain";
import type { Brain } from "../src/core/types";
import { dueFromText } from "../src/core/dates";
import { addUsage, guessTokens, inMillions, readUsage } from "../src/core/usage";
import { busyDays, planByKeywords, planPrompt, readPlan } from "../src/modules/map/notesAi";
import { hintsToKeep, readNotes } from "../src/modules/map/notes";

const TODAY = "2026-12-25";

function brain(): Brain {
  const out: Brain = { branches: [], groups: [], nodes: [], news: [] };
  for (const it of fixtureItems()) {
    if (it.kind === "branch") out.branches.push(it);
    else if (it.kind === "group") out.groups.push(it);
    else if (it.kind === "node") out.nodes.push(it);
  }
  return out;
}

describe("sổ đếm token", () => {
  it("AI có báo thì ghi số thật, không báo thì ước chừng và nhớ phần ước chừng", () => {
    let book = addUsage({}, "claude_code", 1200, 300);
    book = addUsage(book, "claude_code", undefined, 300);
    book = addUsage(book, "m1", 0, 90);
    expect(book.claude_code).toEqual({ tokens: 1500, calls: 2, guessed: 300 });
    expect(book.m1).toEqual({ tokens: 90, calls: 1, guessed: 90 });
    expect(guessTokens("abc", "defghi")).toBe(3);
    // Sổ nhớ model đã trả lời câu gần nhất, để trang AI ghi rõ đang dùng model nào. Câu sau không báo tên thì giữ tên cũ.
    book = addUsage(book, "claude_code", 10, 0, "claude-haiku-5-5");
    expect(book.claude_code.model).toBe("claude-haiku-5-5");
    expect(addUsage(book, "claude_code", 10, 0).claude_code.model).toBe("claude-haiku-5-5");
    expect(readUsage(JSON.stringify(book)).claude_code.model).toBe("claude-haiku-5-5");
    expect("model" in book.m1).toBe(false);
  });

  it("viết theo triệu token", () => {
    expect(inMillions(0)).toBe("0,00 M");
    expect(inMillions(4200)).toBe("0,004 M");
    expect(inMillions(420000)).toBe("0,42 M");
    expect(inMillions(12_340_000)).toBe("12,3 M");
    expect(inMillions(250_000_000)).toBe("250 M");
  });

  it("sổ lưu hỏng thì đếm lại, dòng hỏng thì bỏ", () => {
    expect(readUsage("{hỏng")).toEqual({});
    expect(readUsage(JSON.stringify({ a: { tokens: 5, calls: 1, guessed: 9 }, b: { tokens: -1, calls: 1 }, c: "x" }))).toEqual({ a: { tokens: 5, calls: 1, guessed: 5 } });
  });
});

describe("AI đọc ghi chú và gợi ý deadline", () => {
  const lines = ["Task hôm nay", "Làm thumbnail cho xong", "Thử gộp hai model nhỏ", "Đọc paper về model merging"];

  it("câu hỏi gọn: một câu cho cả loạt, chỉ có tên nhánh và nhóm, không có nội dung việc", () => {
    const b = brain();
    b.nodes[0] = { ...b.nodes[0], due: "2026-12-26", status: 0 };
    b.nodes[1] = { ...b.nodes[1], due: "2026-12-26", status: 2 }; // việc đã xong không tính là bận
    const prompt = planPrompt(lines, b, TODAY);
    expect(prompt).toContain("Today: 2026-12-25 (Fri).");
    expect(prompt).toContain("Busy days (month-day=open tasks due): 12-26=1");
    expect(prompt).toContain("1. «Task hôm nay»\n2. «Làm thumbnail cho xong»");
    expect(prompt).toContain("job=Job");
    expect(prompt).not.toContain(b.nodes[0].text); // không gửi nội dung các việc đang có
    expect(busyDays(brain(), TODAY)).toBe("");
  });

  it("đọc câu trả lời: xếp chỗ, deadline, dòng bỏ qua, và bỏ thứ AI bịa", () => {
    const reply = '```json\n[{"n":1,"skip":true},{"n":2,"pid":"job","group":"Thumbnail","title":"Làm xong thumbnail","due":"2026-12-26","why":"việc gấp"},'
      + '{"n":3,"pid":"research","group":"E2D","title":"Gộp hai model nhỏ","kind":"Ý tưởng","due":"2026-12-27"},{"n":4,"pid":"news","title":"Paper model merging"},{"n":9,"pid":"job","title":"dòng không có"},{"n":2,"pid":"learn","title":"lặp lại"}]\n```';
    const { hints, skipped } = readPlan(reply, lines, brain(), "Claude Code", "job", TODAY);
    expect(skipped).toEqual(["Task hôm nay"]);
    expect([...hints.keys()]).toEqual(lines.slice(1));
    expect(hints.get(lines[1])).toMatchObject({ target: "node", branchId: "job", groupName: "Thumbnail", title: "Làm xong thumbnail", type: "Việc", due: "2026-12-26", by: "Claude Code" });
    expect(hints.get(lines[2])).toMatchObject({ branchId: "research", type: "Ý tưởng", due: undefined }); // ý tưởng thì không đặt hạn
    expect(hints.get(lines[3])).toMatchObject({ target: "news" });
  });

  it("deadline đã qua, sai dạng hoặc nhánh không có thì không dùng", () => {
    const reply = '[{"n":2,"pid":"khong-co","title":"A","due":"2026-12-01"},{"n":3,"pid":"job","title":"B","due":"ngày mai"}]';
    const { hints } = readPlan(reply, lines, brain(), "AI", "learn", TODAY);
    expect(hints.get(lines[1])?.due).toBeUndefined();
    expect(brain().branches.some((b) => b.id === hints.get(lines[1])?.branchId)).toBe(true);
    expect(hints.get(lines[2])?.due).toBeUndefined();
    expect(readPlan("Xin lỗi, tôi không hiểu.", lines, brain(), "AI", "job", TODAY).hints.size).toBe(0);
  });

  it("dòng tự nói ngày thì lấy ngày đó, không cần AI", () => {
    expect(dueFromText("Nộp báo cáo hôm nay", TODAY)).toBe("2026-12-25");
    expect(dueFromText("mai họp sprint", TODAY)).toBe("2026-12-26");
    expect(dueFromText("Gửi bài 28/12", TODAY)).toBe("2026-12-28");
    expect(dueFromText("Gửi bài 3/1", TODAY)).toBe("2027-01-03"); // ngày đã qua trong năm nay là của năm sau
    expect(dueFromText("Gửi bài 31/2", TODAY)).toBeUndefined();
    expect(dueFromText("Làm thumbnail", TODAY)).toBeUndefined();
    expect(dueFromText("https://bao.vn/2026/05/06/bai", TODAY)).toBeUndefined();
    const plan = planByKeywords(["Báo cáo tuần cho sếp ngày mai"], brain(), "job", TODAY);
    expect(plan.get("Báo cáo tuần cho sếp ngày mai")).toMatchObject({ due: "2026-12-26", by: "từ khoá" });
  });

  it("gợi ý được lưu lại và đọc lại, nên mở lại app không hỏi AI lần nữa", () => {
    const { hints } = readPlan('[{"n":2,"pid":"job","title":"Làm xong thumbnail","due":"2026-12-26"}]', lines, brain(), "Claude Code", "job", TODAY);
    const text = lines.join("\n");
    const saved = JSON.stringify({ text, open: true, seen: lines, hints: hintsToKeep(text, hints) });
    expect(readNotes(saved).hints[lines[1]]).toMatchObject({ title: "Làm xong thumbnail", due: "2026-12-26", by: "Claude Code" });
    expect(hintsToKeep("dòng khác hẳn", hints)).toEqual({}); // dòng đã rời ghi chú thì gợi ý của nó không được giữ
    expect(readNotes(JSON.stringify({ text, hints: { a: { title: 5 }, b: "x" } })).hints).toEqual({});
  });
});
