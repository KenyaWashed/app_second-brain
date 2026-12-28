// Ghi chú ra lệnh và nghĩ cùng: nhận ra lệnh, chọn mục gửi AI, đọc câu trả lời, sửa bộ não, và hoàn tác đúng phần đã sửa.

import { describe, expect, it } from "vitest";
import { splitItems } from "../src/core/store";
import type { BrainNode, Item } from "../src/core/types";
import { applyOps, describeChange, readPlanSaved, revertChanges, whyAsk, type Op, type Plan } from "../src/modules/map/noteEdits";
import { editPrompt, pickItems, readEdit, readThink, thinkPrompt } from "../src/modules/map/noteJobs";
import { planPrompt, readPlan } from "../src/modules/map/notesAi";
import { readNotes } from "../src/modules/map/notes";

const TODAY = "2026-12-27";
const LINE = "Các task có deadline hôm nay hoặc hôm qua thì toàn bộ dời thêm 1 ngày là ngày mai";

const task = (id: string, text: string, patch: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId: "job", groupId: null, text, type: "Việc", status: 0, ...patch });
const items = (): Item[] => [
  { id: "job", kind: "branch", name: "Job", meaning: "việc ở công ty", color: 0, keywords: [], order: 0 },
  { id: "lab", kind: "branch", name: "Research", meaning: "", color: 1, keywords: [], order: 1 },
  { id: "g1", kind: "group", branchId: "lab", name: "E2D", keywords: [] },
  task("a", "Nộp báo cáo", { due: "2026-12-26" }),
  task("b", "Gửi thumbnail", { due: "2026-12-27", summary: "bản đầu", sample: true }),
  task("c", "Đặt lịch họp", { due: "2026-12-30" }),
  task("d", "Đã nộp phiếu", { due: "2026-12-26", status: 2 }),
  task("e", "Chạy lại thí nghiệm", { branchId: "lab", groupId: "g1" }),
  task("f", "Viết phần kết quả", { branchId: "lab", groupId: "g1" }),
];
const brain = () => splitItems(items());
const get = (list: Item[], id: string) => list.find((it) => it.id === id) as BrainNode | undefined;
const plan = (ops: Op[], patch: Partial<Plan> = {}): Plan => ({ say: "Đổi", ops, sure: true, left: 0, by: "AI", ...patch });

describe("nhận ra loại của dòng", () => {
  it("lệnh và ý nghĩ dở không thành task", () => {
    const lines = [LINE, "nên viết paper hay làm demo trước?", "Mua sữa"];
    const reply = '[{"n":1,"do":"edit","from":"2026-12-26","to":"2026-12-27","state":"open"},{"n":2,"do":"think"},{"n":3,"pid":"job","title":"Mua sữa"}]';
    const { hints, jobs } = readPlan(reply, lines, brain(), "AI", "job", TODAY);
    expect([...hints.keys()]).toEqual(["Mua sữa"]);
    expect(jobs.get(LINE)).toMatchObject({ do: "edit", finds: [{ from: "2026-12-26", to: "2026-12-27", state: "open" }] });
    expect(jobs.get(lines[1])).toEqual({ do: "think" });
    expect(planPrompt(lines, brain(), TODAY)).not.toContain("Nộp báo cáo"); // câu đầu vẫn không gửi nội dung task
  });
});

describe("chọn mục gửi cho AI", () => {
  it("đúng khoảng deadline và trạng thái, không gửi mục khác", () => {
    const { items: picked, left } = pickItems(LINE, [{ from: "2026-12-26", to: "2026-12-27", state: "open" }], brain(), TODAY);
    expect(picked.map((it) => it.id)).toEqual(["a", "b"]);
    expect(left).toBe(0);
    const prompt = editPrompt(LINE, picked, brain(), TODAY);
    expect(prompt).toContain("1. Nộp báo cáo | Job | task | todo | due 2026-12-26");
    expect(prompt).not.toContain("Đặt lịch họp");
  });

  it("AI tách một lệnh thành hai điều kiện thì mục của cả hai đều được xét", () => {
    // Claude Code trả lời đúng như vậy cho câu của chủ app, trước đây điều kiện sau bị bỏ nên sót task hôm qua.
    const reply = '[{"n":1,"do":"edit","from":"2026-12-27","to":"2026-12-27"},{"n":1,"do":"edit","from":"2026-12-26","to":"2026-12-26"}]';
    const job = readPlan(reply, [LINE], brain(), "AI", "job", TODAY).jobs.get(LINE);
    expect(job?.do === "edit" && pickItems(LINE, job.finds, brain(), TODAY).items.map((it) => it.id).sort()).toEqual(["a", "b"]);
  });

  it("lệnh nói ngày mà kèm chữ thì chữ chỉ xếp thứ tự, không làm sót task đúng ngày", () => {
    expect(pickItems(LINE, [{ to: "2026-12-27", state: "open", about: "thumbnail" }], brain(), TODAY).items.map((it) => it.id)).toEqual(["b", "a"]);
  });

  it("nói tên project thì lấy các mục trong đó và chính project", () => {
    const ids = pickItems("đổi tên E2D", [{ state: "open", about: "E2D" }], brain(), TODAY).items.map((it) => it.id);
    expect(ids.sort()).toEqual(["e", "f", "g1"]);
  });

  it("quá nhiều mục thì báo còn bao nhiêu, và lệnh đó phải hỏi trước", () => {
    const many = splitItems([...items(), ...Array.from({ length: 60 }, (_, i) => task("m" + i, "Việc " + i, { due: TODAY }))]);
    const { items: picked, left } = pickItems(LINE, [{ from: TODAY, to: TODAY, state: "open" }], many, TODAY);
    expect([picked.length, left]).toEqual([40, 21]);
    expect(whyAsk(plan([], { left }), [])).not.toBe("");
  });
});

describe("đọc kế hoạch của AI", () => {
  const picked = () => pickItems(LINE, [{ from: "2026-12-26", to: "2026-12-27", state: "open" }], brain(), TODAY).items;
  const read = (reply: string) => readEdit(reply, picked(), 0, brain(), "AI", TODAY)!;

  it("lệnh dời ngày của chủ app: hai task sang mai, làm luôn được", () => {
    const got = read('[{"i":1,"due":"2026-12-28"},{"i":2,"due":"2026-12-28"},{"say":"Dời 2 task sang 28/12","sure":true}]');
    const { next, changes } = applyOps(items(), got.ops);
    expect([get(next, "a")?.due, get(next, "b")?.due, get(next, "c")?.due, get(next, "d")?.due]).toEqual(["2026-12-28", "2026-12-28", "2026-12-30", "2026-12-26"]);
    expect(changes).toHaveLength(2);
    expect(get(next, "b")).not.toHaveProperty("sample"); // đã sửa thì là của người dùng
    expect(whyAsk(got, changes)).toBe("");
    expect(describeChange(changes[0], got.ops, brain(), splitItems(next), TODAY)).toEqual({ title: "Nộp báo cáo", detail: "T7, 26/12 → T2, 28/12" });
  });

  it("câu trả lời bị cắt, số lạ, nhánh lạ, ngày đã qua: không tự làm", () => {
    expect(read('[{"i":1,"due":"2026-12-28"},{"i":2,"due":"2026-1').sure).toBe(false);
    expect(read('[{"i":9,"due":"2026-12-28"},{"say":"x","sure":true}]')).toMatchObject({ sure: false, ops: [] });
    expect(read('[{"i":1,"pid":"khong-co"},{"say":"x","sure":true}]').sure).toBe(false);
    expect(read('[{"i":1,"due":"2026-12-01"},{"say":"x","sure":true}]').sure).toBe(false);
    expect(readEdit("Xin lỗi, tôi không hiểu.", picked(), 0, brain(), "AI", TODAY)).toBeNull();
  });

  it("xoá, gộp, hoặc đổi quá 10 mục thì hỏi trước", () => {
    for (const reply of ['[{"i":1,"del":true},{"say":"x","sure":true}]', '[{"i":1,"into":2},{"say":"x","sure":true}]']) {
      const got = read(reply);
      expect(whyAsk(got, applyOps(items(), got.ops).changes)).not.toBe("");
    }
    const ops = Array.from({ length: 11 }, (_, i): Op => ({ text: "Mục " + i, branchId: "job" }));
    expect(whyAsk(plan(ops), applyOps(items(), ops).changes)).not.toBe("");
    expect(whyAsk(plan(ops.slice(1)), applyOps(items(), ops.slice(1)).changes)).toBe("");
  });
});

describe("sửa bộ não", () => {
  it("gộp thì không mất chữ, deadline hay link", () => {
    const { next, changes } = applyOps(items(), [{ id: "a", into: "b" }]);
    expect(get(next, "a")).toBeUndefined();
    expect(get(next, "b")?.summary).toBe("bản đầu\nNộp báo cáo");
    expect(changes).toHaveLength(2);
    // Gộp vòng: mục đã mất thì không nhận thêm, nên không bao giờ mất cả hai.
    const loop = applyOps(items(), [{ id: "a", into: "b" }, { id: "b", into: "a" }]).next;
    expect(get(loop, "b")).toBeDefined();
  });

  it("project mới chỉ tạo một lần, đổi nhánh thì rời project cũ, project dời nhánh thì mục đi theo", () => {
    const { next } = applyOps(items(), [{ id: "a", group: "Cuối năm" }, { id: "b", group: "cuối năm" }, { text: "Tổng kết", branchId: "job", group: "Cuối năm" }]);
    const made = next.filter((it) => it.kind === "group" && it.name === "Cuối năm");
    expect(made).toHaveLength(1);
    expect(next.filter((it) => it.kind === "node" && it.groupId === made[0].id)).toHaveLength(3);
    expect(get(applyOps(items(), [{ id: "e", branchId: "job" }]).next, "e")).toMatchObject({ branchId: "job", groupId: null });
    expect(get(applyOps(items(), [{ id: "g1", branchId: "job", text: "Mới" }]).next, "e")).toMatchObject({ branchId: "job", groupId: "g1" });
  });

  it("thay đổi trùng với cái đang có, hoặc mục đã mất, thì không tính là đổi", () => {
    expect(applyOps(items(), [{ id: "a", due: "2026-12-26", branchId: "job" }, { id: "mat", gone: true }, { id: "c", branchId: "mat" }]).changes).toEqual([]);
  });
});

describe("hoàn tác", () => {
  const ops: Op[] = [{ id: "a", due: "2026-12-28" }, { id: "b", gone: true }, { id: "c", group: "Mới" }, { text: "Thêm", branchId: "job" }];

  it("trả lại đúng như trước, kể cả khi bản lưu xếp trường theo thứ tự khác", () => {
    const { next, changes } = applyOps(items(), ops);
    const reloaded = next.map((it) => Object.fromEntries(Object.entries(it).sort(([a], [b]) => (a < b ? -1 : 1))) as unknown as Item);
    const { next: back, left } = revertChanges(reloaded, changes);
    const byId = (list: Item[]) => [...list].sort((a, b) => (a.id < b.id ? -1 : 1));
    expect(left).toBe(0);
    expect(byId(back)).toEqual(byId(items()));
  });

  it("mục sửa tiếp sau đó thì giữ nguyên, project mới đang có người dùng thì ở lại", () => {
    const { next, changes } = applyOps(items(), ops);
    const group = next.find((it) => it.kind === "group" && it.name === "Mới")!;
    const later = [...next.map((it) => (it.id === "a" ? { ...it, text: "Sửa tay" } as Item : it)), task("z", "Viết sau", { groupId: group.id })];
    const { next: back, left } = revertChanges(later, changes);
    expect(get(back, "a")).toMatchObject({ text: "Sửa tay", due: "2026-12-28" });
    expect(get(back, "z")).toBeDefined();
    expect(back.some((it) => it.id === group.id)).toBe(true);
    expect(left).toBe(2);
  });
});

describe("nghĩ cùng", () => {
  const reply = '[{"say":"Ý tốt, thiếu cách đo."},{"idea":"So hai cách gộp","why":"có số để so","pid":"lab","group":"E2D"},{"idea":"Viết dàn ý","pid":"la","kind":"Việc"},{"ask":"Nộp ở đâu?"}]';

  it("đọc nhận xét, các ý và câu hỏi lại, nhánh lạ thì về nhánh đang mở", () => {
    const turn = readThink(reply, brain(), "AI", "job")!;
    expect(turn).toMatchObject({ say: "Ý tốt, thiếu cách đo.", ask: "Nộp ở đâu?" });
    expect(turn.ideas.map((x) => [x.route.branchId, x.route.groupName, x.route.type])).toEqual([["lab", "E2D", "Ý tưởng"], ["job", null, "Việc"]]);
    expect(readThink("không phải JSON", brain(), "AI", "job")).toBeNull();
    const next = thinkPrompt("viết paper E2D", [turn], "ở workshop", brain(), TODAY);
    expect(next).toContain("You asked: Nộp ở đâu?");
    expect(next).toContain("User answers: «ở workshop»");
    expect(next).toContain("Chạy lại thí nghiệm"); // có mục liên quan
  });

  it("mở lại app vẫn còn thẻ, bản lưu hỏng thì bỏ", () => {
    const talk = { by: "AI", turns: [readThink(reply, brain(), "AI", "job")!] }, wait = plan([{ id: "a", due: null, group: null }], { sure: false });
    const saved = readNotes(JSON.stringify({ text: "x", cards: { a: { kind: "think", talk }, b: { kind: "plan", plan: wait }, c: { kind: "plan", plan: { ops: [{ id: 5, gone: true }], say: "", by: "" } }, d: 1, e: null } })).cards;
    expect(saved).toEqual({ a: { kind: "think", talk }, b: { kind: "plan", plan: wait } });
    expect(readPlanSaved({ say: "", by: "", ops: "x" })).toBeNull();
    expect(readNotes(JSON.stringify({ text: "x" })).cards).toEqual({}); // bản lưu cũ chưa có
  });
});
