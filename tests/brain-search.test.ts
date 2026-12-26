// Hỏi bộ não: tìm mục hợp với câu hỏi (src/core/search.ts), dựng câu gửi cho AI và đọc số nguồn (src/core/askBrain.ts).

import { describe, expect, it } from "vitest";
import { askPrompt, brainAsText, citedNumbers, splitAnswer } from "../src/core/askBrain";
import { fitHits, freshHits, searchBrain, type Hit, type Scope } from "../src/core/search";
import type { Brain, BrainNode, Paper } from "../src/core/types";

const TODAY = "2026-12-26"; // thứ Bảy

const node = (id: string, text: string, more: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId: "research", groupId: null, text, type: "Việc", status: 0, ...more });

const brain: Brain = {
  branches: [
    { id: "research", kind: "branch", name: "Research", meaning: "", color: 0, keywords: [], order: 0 },
    { id: "job", kind: "branch", name: "Job", meaning: "", color: 1, keywords: [], order: 1 },
  ],
  groups: [{ id: "e2d", kind: "group", branchId: "research", name: "E2D", keywords: [] }],
  nodes: [
    node("related", "Viết phần Related Work", { groupId: "e2d", due: TODAY }),
    node("boolq", "Chạy BoolQ với 3 seed", { groupId: "e2d", status: 1 }),
    node("slides", "Làm slide", { groupId: "e2d", status: 2 }),
    node("report", "Báo cáo tuần", { branchId: "job", due: "2026-12-20" }),
    node("tea", "Mua trà", { branchId: "job", summary: "loại sen Tây Hồ", tags: ["quà"] }),
    node("server", "Kiểm tra máy chủ", { branchId: "job", status: 2 }),
    node("me", "Gọi cho mẹ", { branchId: "job", due: "2026-12-27" }),
  ],
  news: [{ id: "n1", kind: "news", title: "Model merging survey", topic: "Paper", minutes: 10, source: "arXiv", url: "https://arxiv.org/abs/2612.00001", read: false }],
};
const paper = (id: string, title: string): Paper => ({
  id, title, authors: [], authorCount: 0, published: TODAY, day: TODAY, summary: "", abstract: "", keywords: ["routing"], org: "", upvotes: 0, github: "", note: "", sources: [], hot: 0, noted: true, seen: TODAY,
});
const sources = { brain, notes: ["thử merging hai model nhỏ", "mua trà cho sếp"], papers: [paper("2612.00001", "Model merging survey"), paper("2612.00002", "Merging experts")] };

const ids = (question: string, scope: Scope = "all") => searchBrain(question, sources, scope, TODAY).map((h) => h.id);

describe("searchBrain", () => {
  it("bỏ dấu vẫn tìm ra, đúng dấu thì đứng trước", () => {
    expect(ids("bao cao tuan")[0]).toBe("report");
    expect(ids("báo cáo tuần".normalize("NFD"))[0]).toBe("report");
    const two = { ...sources, notes: [], brain: { ...brain, nodes: [node("a", "mua tra"), node("b", "mua trà")] } };
    expect(searchBrain("trà", two, "all", TODAY).map((h) => h.id)).toEqual(["b", "a"]);
  });

  it("tên nặng hơn tóm tắt và thẻ", () => {
    const two = { ...sources, brain: { ...brain, nodes: [node("a", "Khác", { summary: "sen" }), node("b", "Hoa sen")] } };
    expect(searchBrain("sen", two, "task", TODAY).map((h) => h.id)).toEqual(["b", "a"]);
    expect(ids("quà")).toEqual(["tea"]);
  });

  it("khớp tên project thì các task bên trong cũng được tính, kể cả task đã xong", () => {
    expect(ids("E2D còn thiếu gì?")).toEqual(expect.arrayContaining(["e2d", "related", "boolq", "slides"]));
    expect(ids("E2D còn thiếu gì?")).not.toContain("tea");
  });

  it("chữ về thời gian và trạng thái cộng điểm chứ không lọc bỏ", () => {
    const found = ids("E2D đã xong chưa?");
    expect(found).toEqual(expect.arrayContaining(["related", "boolq", "slides"]));
    expect(found.indexOf("slides")).toBeLessThan(found.indexOf("related"));
    expect(found).not.toContain("server"); // đã xong nhưng không thuộc E2D
  });

  it("câu chỉ hỏi về thời gian hay trạng thái thì tìm theo đúng thứ đó", () => {
    expect(ids("hôm nay có gì")).toEqual(["related"]);
    expect(ids("việc nào quá hạn")).toEqual(["report"]);
    expect(ids("mai làm gì")).toEqual(["me"]);
    expect(ids("tuần này còn gì").sort()).toEqual(["me", "related"]);
    expect(ids("what is overdue?")).toEqual(["report"]);
    expect(ids("task nào đang làm")).toEqual(["boolq"]);
    expect(ids("task nào chưa xong")).not.toContain("slides");
  });

  it("hỏi về ngày thì task của ngày đó luôn đứng trước, dù chữ khác trong câu khớp với mục khác", () => {
    const more = { ...sources, brain: { ...brain, nodes: [...brain.nodes, node("dl", "Hỏi thầy về deadline"), node("quan", "Đọc bài về quan sát")] } };
    const found = (question: string) => searchBrain(question, more, "all", TODAY).map((h) => h.id);
    expect(found("Hôm nay có deadline nào?")).toEqual(["related", "dl"]);
    expect(found("Hôm nay có việc gì quan trọng không?")[0]).toBe("related");
    expect(found("deadline nào đang trễ")[0]).toBe("report");
  });

  it("Mai vừa là ngày mai vừa là tên người", () => {
    const more = { ...sources, brain: { ...brain, nodes: [...brain.nodes, node("mai", "Gọi Mai về hợp đồng")] } };
    expect(searchBrain("Mai", more, "all", TODAY).map((h) => h.id).sort()).toEqual(["mai", "me"]);
  });

  it("AI viết hoa là thứ cần tìm, ai viết thường là chữ để hỏi", () => {
    const more = { ...sources, brain: { ...brain, nodes: [...brain.nodes, node("agent", "Học về AI agent")] } };
    expect(searchBrain("task về AI", more, "all", TODAY).map((h) => h.id)).toEqual(["agent"]);
    expect(searchBrain("ai làm", more, "all", TODAY)).toEqual([]);
  });

  it("câu không có chữ nào đáng tìm thì không ra gì", () => {
    expect(ids("tôi nên làm gì")).toEqual([]);
    expect(ids("???")).toEqual([]);
    expect(ids("")).toEqual([]);
  });

  it("phạm vi giới hạn nơi tìm", () => {
    expect(ids("merging", "task")).toEqual([]);
    expect(ids("merging", "note")).toEqual(["thử merging hai model nhỏ"]);
    expect(ids("merging", "paper").sort()).toEqual(["2612.00002", "n1"]); // paper đã lưu vào News thì chỉ hiện bài trong News
    expect(ids("merging").sort()).toEqual(["2612.00002", "n1", "thử merging hai model nhỏ"].sort());
  });
});

describe("freshHits", () => {
  it("nguồn của câu trước theo dữ liệu bây giờ: trạng thái mới, mục đã xoá thì bỏ, paper giữ nguyên", () => {
    const before = searchBrain("báo cáo", sources, "all", TODAY), paperHit = searchBrain("experts", sources, "all", TODAY);
    const now = { brain: { ...brain, nodes: [node("report", "Báo cáo tuần", { branchId: "job", status: 2 })] }, notes: [], papers: [] };
    const tea = searchBrain("mua trà", sources, "all", TODAY);
    const fresh = freshHits([...before, ...tea, ...paperHit], now);
    expect(fresh.map((h) => h.id)).toEqual(["report", "2612.00002"]);
    expect(fresh[0].text).toContain("done");
  });
});

describe("fitHits", () => {
  const hit = (id: string, size = 10): Hit => ({ id, kind: "item", title: id, detail: "", text: "x".repeat(size), score: 1 });
  const many = (prefix: string, count: number, size?: number) => Array.from({ length: count }, (_, i) => hit(prefix + i, size));

  it("tối đa 12 mục và 3000 ký tự", () => {
    expect(fitHits(many("a", 40))).toHaveLength(12);
    const big = fitHits(many("a", 40, 400));
    expect(big).toHaveLength(7);
  });

  it("giữ tối đa 6 nguồn của câu trước ở đầu, không lặp lại", () => {
    const kept = many("cu", 9), found = [kept[0], ...many("moi", 9)];
    const out = fitHits(found, kept).map((h) => h.id);
    expect(out.slice(0, 7)).toEqual(["cu0", "cu1", "cu2", "cu3", "cu4", "cu5", "moi0"]);
    expect(out).toHaveLength(12);
    expect(new Set(out).size).toBe(12);
  });
});

describe("số nguồn trong câu trả lời", () => {
  it("đọc số có thật, mỗi số một lần, bỏ số bịa", () => {
    expect(citedNumbers("Còn [2] và [1, 3], xem lại [2]. Thêm [99] và [0].", 3)).toEqual([2, 1, 3]);
    expect(citedNumbers("Không thấy gì.", 3)).toEqual([]);
  });

  it("tách chữ và số để vẽ, số bịa mất hẳn", () => {
    expect(splitAnswer("Làm A [1], rồi B [2][9].", 2)).toEqual(["Làm A ", 1, ", rồi B ", 2, "."]);
    expect(splitAnswer("mảng a[i] giữ nguyên", 2)).toEqual(["mảng a[i] giữ nguyên"]);
  });
});

describe("askPrompt", () => {
  const hits = searchBrain("related work", sources, "all", TODAY);

  it("đánh số từng mục, kèm ngày hôm nay và câu hỏi nguyên vẹn", () => {
    const question = "chữ dán vào ".repeat(200) + "việc nào gấp?";
    const prompt = askPrompt({ question, hits, today: TODAY });
    expect(prompt).toContain("Today: 2026-12-26 (");
    expect(prompt).toMatch(/\[1\] .*Viết phần Related Work.*2026-12-26/);
    expect(prompt.endsWith("Question: " + question)).toBe(true);
    expect(prompt).not.toContain("Previous");
  });

  it("hỏi tiếp thì kèm câu trước, tối đa 600 ký tự", () => {
    const prompt = askPrompt({ question: "còn cái thứ hai?", hits, today: TODAY, previous: { question: "q".repeat(100), answer: "a".repeat(2000), hits } });
    const before = prompt.slice(prompt.indexOf("Previous"), prompt.indexOf("\nItems:"));
    expect(before).toContain("q".repeat(100));
    expect(before.length).toBeLessThanOrEqual(600);
  });

  it("hỏi tiếp thì số trong câu trả lời trước đi theo số mới của mục, mục không còn thì mất số", () => {
    const [a, b, c] = ["a", "b", "c"].map((id): Hit => ({ id, kind: "item", title: id, detail: "", text: id, score: 1 }));
    const prompt = askPrompt({ question: "còn nữa không", hits: [{ ...c, text: "vừa đổi" }, a], today: TODAY, previous: { question: "gì", answer: "Có a [1], b [2] và c [3].", hits: [a, b, c] } });
    expect(prompt).toContain("Previous answer: Có a [2], b  và c [1].");
  });

  it("không khớp rõ thì kèm tóm tắt cả bộ não", () => {
    expect(askPrompt({ question: "tôi nên làm gì", hits: [], today: TODAY, whole: brain })).toContain(brainAsText(brain));
  });
});
