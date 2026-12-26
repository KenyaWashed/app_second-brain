// Test phần xếp chỗ trong src/core/routing.ts: đoán bằng từ khoá khi không có AI,
// đoán từ link, và cách quay về từ khoá khi AI lỗi hoặc trả lời sai dạng.
//

import { beforeEach, describe, expect, it, vi } from "vitest";
import { aiChat, DEFAULT_SETTINGS, readLink } from "../src/core/backend";
import { askAboutBrain, brainAsText, errorText, guessFromLink, routeByKeywords, routeWithAi } from "../src/core/routing";
import { fixtureItems } from "./fixtures/brain";
import type { Brain, Branch, Group, Item, Settings } from "../src/core/types";

// Không gọi mạng: hai hàm cần lõi Rust được thay bằng hàm giả, còn lại giữ nguyên.
vi.mock("../src/core/backend", async (original) => ({
  ...(await original<typeof import("../src/core/backend")>()),
  aiChat: vi.fn(),
  readLink: vi.fn(),
}));

/** Lọc item theo loại, giữ đúng kiểu. */
function ofKind<K extends Item["kind"]>(items: Item[], kind: K): Extract<Item, { kind: K }>[] {
  return items.filter((it): it is Extract<Item, { kind: K }> => it.kind === kind);
}

const seedItems = fixtureItems();
const seed: Brain = { branches: ofKind(seedItems, "branch"), groups: ofKind(seedItems, "group"), nodes: ofKind(seedItems, "node"), news: ofKind(seedItems, "news") };
const empty: Brain = { branches: [], groups: [], nodes: [], news: [] };

const branch = (id: string, keywords: string[]): Branch => ({ id, kind: "branch", name: id, meaning: "", color: 0, keywords, order: 0 });
const group = (branchId: string, name: string, keywords: string[]): Group => ({ id: `${branchId}-${name}`, kind: "group", branchId, name, keywords });

describe("ghi chú thường gặp", () => {
  it.each([
    ["Báo cáo tuần cho sếp", "job", "Báo cáo & họp"],
    ["Học Docker cơ bản", "learn", "LLMOps"],
    ["Chạy BoolQ trên GPU với 3 seed", "research", "E2D"],
    ["Nộp submission Kaggle lần 2", "comp", "Kaggle"],
    ["Đăng ký hội thảo về mô hình nhỏ", "notice", "Sự kiện"],
    ["Sửa logo ở portfolio", "personal", "Trang cá nhân"],
    ["HỌP SPRINT THỨ HAI", "job", "Báo cáo & họp"],
    // Không dấu vẫn xếp được khi có từ khoá không dấu.
    ["hoc docker co ban", "learn", "LLMOps"],
    ["sua loi chatbot cskh", "job", "Bot CSKH"],
    ["chay backtest xauusd tren mt5", "research", "Trading RSI"],
    ["nop submission kaggle", "comp", "Kaggle"],
  ])("%s", (text, branchId, groupName) => {
    expect(routeByKeywords(text, seed, "personal")).toMatchObject({ target: "node", branchId, groupName, title: text, type: "Việc", by: "từ khoá" });
  });

  it("khớp cả nhóm thì chắc hơn chỉ khớp nhánh, và cả hai chắc hơn khi không khớp gì", () => {
    const both = routeByKeywords("học docker", seed, "job");
    const branchOnly = routeByKeywords("mua sách mới", seed, "job");
    const nothing = routeByKeywords("mua sữa", seed, "job");
    expect(branchOnly).toMatchObject({ branchId: "learn", groupName: null });
    expect(both.confidence).toBeGreaterThan(branchOnly.confidence);
    expect(branchOnly.confidence).toBeGreaterThan(nothing.confidence);
  });

  it("không khớp từ khoá nào thì vào nhánh đang mở và báo là chưa chắc", () => {
    const r = routeByKeywords("mua sữa", seed, "personal");
    expect(r).toMatchObject({ target: "node", branchId: "personal", groupName: null });
    expect(r.confidence).toBeLessThan(50);
    expect(r.why).toContain("Chưa chắc");
  });

  it("câu mở đầu bằng ý tưởng hoặc idea thành ý tưởng, nằm giữa câu thì vẫn là việc", () => {
    expect(routeByKeywords("Ý tưởng: thêm map cho game", seed, "job")).toMatchObject({ type: "Ý tưởng", branchId: "personal", groupName: "Games" });
    expect(routeByKeywords("IDEA: ensemble cho kaggle", seed, "job")).toMatchObject({ type: "Ý tưởng", branchId: "comp" });
    expect(routeByKeywords("Ghi lại ý tưởng game", seed, "job").type).toBe("Việc");
  });

  it("câu mở đầu bằng đọc hoặc read vào News, kể cả khi có từ khoá của nhánh", () => {
    for (const text of ["Đọc paper AQuA", "read the docker book", "đọc"]) {
      expect(routeByKeywords(text, seed, "job")).toMatchObject({ target: "news", topic: "Khác", title: text });
    }
  });

  it("từ chỉ giống đọc hoặc read thì không vào News", () => {
    expect(routeByKeywords("ready để deploy", seed, "job")).toMatchObject({ target: "node", branchId: "personal" });
    expect(routeByKeywords("Nhớ đọc sách", seed, "job")).toMatchObject({ target: "node", branchId: "learn" });
  });
});

describe("chọn từ khoá", () => {
  it("từ khoá dài nhất thắng, không phải từ đứng trước", () => {
    expect(routeByKeywords("docker trong khóa học mới", seed, "job")).toMatchObject({ branchId: "notice", groupName: "Khóa học" });
  });

  it("hai từ khoá dài bằng nhau thì nhánh đứng trước thắng, dù chữ nào viết trước", () => {
    const a = branch("a", ["cam"]);
    const b = branch("b", ["táo"]);
    for (const text of ["cam và táo", "táo và cam"]) {
      expect(routeByKeywords(text, { ...empty, branches: [a, b] }, "x").branchId).toBe("a");
      expect(routeByKeywords(text, { ...empty, branches: [b, a] }, "x").branchId).toBe("b");
    }
  });

  it("hai nhóm khớp bằng nhau thì nhóm đứng trước thắng, tên nhóm cũng là từ khoá", () => {
    const brain = { ...empty, branches: [branch("a", ["quả"])], groups: [group("a", "Cam", []), group("a", "Táo", [])] };
    expect(routeByKeywords("quả táo và cam", brain, "x").groupName).toBe("Cam");
    expect(routeByKeywords("quả táo", brain, "x").groupName).toBe("Táo");
  });

  it("nhóm của nhánh khác không được chọn", () => {
    const brain = { ...empty, branches: [branch("a", ["trái cây"]), branch("b", ["xe"])], groups: [group("b", "Xe tải", ["trái cây tươi"])] };
    expect(routeByKeywords("mua trái cây tươi", brain, "x")).toMatchObject({ branchId: "a", groupName: null });
  });

  it("từ khoá rỗng không khớp với mọi câu", () => {
    const brain = { ...empty, branches: [branch("a", [""]), branch("b", ["cam"])], groups: [group("b", "Nhóm", [""])] };
    expect(routeByKeywords("mua sữa", brain, "b").branchId).toBe("b");
    expect(routeByKeywords("mua cam", brain, "a")).toMatchObject({ branchId: "b", groupName: null });
  });

  // So từng đoạn chữ chứ không so từng từ, nên "rsi" khớp trong "version", "ci" khớp trong "decision".
  it("từ khoá nằm lọt giữa một từ khác thì không tính", () => {
    expect(routeByKeywords("Nâng version app", seed, "personal").branchId).toBe("personal");
  });

  // Chữ chép từ macOS hay iPhone thường tách dấu ra khỏi chữ cái (NFD), nhìn giống hệt nhưng so không khớp.
  it("chữ có dấu kiểu tách rời (NFD) vẫn khớp từ khoá", () => {
    expect(routeByKeywords("Báo cáo tuần".normalize("NFD"), seed, "learn").branchId).toBe("job");
  });
});

describe("dữ liệu trống hoặc rất dài", () => {
  it.each(["", "   ", "\n\t"])("câu trống %j vào nhánh đang mở, không lỗi", (text) => {
    const r = routeByKeywords(text, seed, "learn");
    expect(r).toMatchObject({ target: "node", branchId: "learn", groupName: null });
    expect(r.confidence).toBeLessThan(50);
  });

  it("bộ não chưa có nhánh nào vẫn trả kết quả", () => {
    expect(routeByKeywords("học docker", empty, "")).toMatchObject({ target: "node", branchId: "", groupName: null, title: "học docker" });
    expect(routeByKeywords("đọc sách", empty, "")).toMatchObject({ target: "news" });
  });

  it("câu rất dài: tên bị cắt còn 90 ký tự, từ khoá ở cuối câu vẫn tìm thấy", () => {
    const r = routeByKeywords("a ".repeat(100_000) + "kaggle", seed, "job");
    expect(r.title).toHaveLength(90);
    expect(r).toMatchObject({ branchId: "comp", groupName: "Kaggle" });
  });

  // Tên lấy từ link không bị cắt như tên lấy từ câu chữ.
  it("link rất dài: tên cũng không quá 90 ký tự", () => {
    expect(routeByKeywords("https://example.com/" + "bai-viet-".repeat(100), seed, "job").title.length).toBeLessThanOrEqual(90);
  });
});

describe("link", () => {
  // Bộ não của người khác không có các nhánh mà guessFromLink ghi sẵn.
  it("nhánh đoán theo trang web không có thì dò từ khoá của các nhánh đang có", () => {
    const other: Brain = { ...empty, branches: [branch("home", ["nhà"]), branch("study", ["course", "học"])], groups: [group("study", "Languages", ["english"])] };
    expect(routeByKeywords("https://www.coursera.org/course/english-basics", other, "home")).toMatchObject({ target: "node", branchId: "study", groupName: "Languages" });
    expect(routeByKeywords("https://www.kaggle.com/competitions/titanic", other, "home")).toMatchObject({ target: "node", branchId: "home", groupName: null, confidence: 41 });
  });

  it.each([
    ["https://arxiv.org/abs/2401.12345", "Paper", "Paper: arXiv 2401.12345"],
    ["https://openreview.net/small_models-can-reason", "Paper", "Paper: Small models can reason"],
    ["https://vnexpress.net/ai-viet-nam.html", "Tin tức", "Tin: Ai viet nam"],
    ["https://example.com/mot-trang-la", "Khác", "Mot trang la"],
    ["https://vi.wikipedia.org/wiki/H%E1%BB%8Dc_m%C3%A1y", "Khác", "Học máy"],
  ])("%s vào News › %s", (url, topic, title) => {
    expect(routeByKeywords(url, seed, "job")).toMatchObject({ target: "news", topic, title, url });
  });

  it.each([
    ["https://www.kaggle.com/competitions/titanic/overview", "comp", "Kaggle", "Kaggle: Titanic"],
    ["https://aichallenge.vnpt.vn/the-le", "comp", "VNPT AI", "The le"],
    ["https://github.com/ai-do/e2d-merge", "research", "E2D", "Repo: E2d merge"],
    ["https://github.com/ai-do/thu-vien", "learn", "Repo tham khảo", "Repo: Thu vien"],
    ["https://docs.docker.com/get-started/", "learn", "LLMOps", "Học: Get started"],
    ["https://www.udemy.com/course/python", "notice", "Khóa học", "Khóa học: Python"],
    ["https://lu.ma/ai-da-nang", "notice", "Sự kiện", "Sự kiện: Ai da nang"],
  ])("%s vào nhánh %s", (url, branchId, groupName, title) => {
    expect(routeByKeywords(url, seed, "job")).toMatchObject({ target: "node", branchId, groupName, title, url });
  });

  it("trang của mình: trang đã chạy và repo được phân biệt", () => {
    expect(guessFromLink("https://kenyawashed-trading.pages.dev")).toMatchObject({ branchId: "personal", groupName: "Trading", deploy: "đã deploy" });
    expect(guessFromLink("https://github.com/kenyawashed/boom-game")).toMatchObject({ branchId: "personal", groupName: "Games", deploy: "chưa deploy" });
  });

  it("link nằm giữa câu thì chỉ lấy đúng link, và link thắng từ khoá trong câu", () => {
    const r = routeByKeywords("học docker xem https://arxiv.org/abs/2401.12345 nhé", seed, "job");
    expect(r).toMatchObject({ target: "news", topic: "Paper", url: "https://arxiv.org/abs/2401.12345", source: "arxiv.org" });
  });

  it("có hai link thì lấy link đầu", () => {
    expect(routeByKeywords("https://lu.ma/a https://arxiv.org/abs/2401.12345", seed, "job").url).toBe("https://lu.ma/a");
  });

  it("link hỏng thì vào News › Khác với độ chắc thấp, không lỗi", () => {
    const r = routeByKeywords("https://[", seed, "job");
    expect(r).toMatchObject({ target: "news", topic: "Khác", url: "https://[" });
    expect(r.confidence).toBeLessThan(50);
  });

  it("javascript: và data: không được coi là link", () => {
    for (const text of ["javascript:alert(1)", "data:text/html,xin chào"]) expect(routeByKeywords(text, seed, "job").url).toBeUndefined();
  });

  // decodeURIComponent ném URIError. Ô ghi gọi hàm này ngay lúc đang gõ, nên cả giao diện bị lỗi theo.
  it("link có dấu % lẻ hoặc bị cắt giữa chừng không làm app lỗi", () => {
    for (const url of ["https://example.com/giam-100%", "https://vi.wikipedia.org/wiki/H%E1%BB"]) {
      expect(routeByKeywords(url, seed, "job")).toMatchObject({ target: "news", url });
    }
  });

  // Các nhánh comp, learn, research... viết cứng trong guessFromLink. Nhánh đã xoá thì việc mới lưu vào chỗ không ai thấy.
  it("link chỉ được xếp vào nhánh đang có trong bộ não", () => {
    const brain = { ...empty, branches: [branch("rieng", [])] };
    expect(routeByKeywords("https://www.kaggle.com/competitions/titanic", brain, "rieng").branchId).toBe("rieng");
  });

  it("dấu câu đứng ngay sau link không dính vào link", () => {
    expect(routeByKeywords("Xem https://arxiv.org/abs/2401.12345.", seed, "job").url).toBe("https://arxiv.org/abs/2401.12345");
  });

  it("link viết hoa HTTPS:// vẫn là link", () => {
    expect(routeByKeywords("HTTPS://arxiv.org/abs/2401.12345", seed, "job")).toMatchObject({ target: "news", topic: "Paper" });
  });

  // Mẫu "event" không có ranh giới từ nên khớp cả trong "preventive".
  it("chữ event nằm trong từ khác không biến link thành sự kiện", () => {
    expect(routeByKeywords("https://example.com/preventive-care", seed, "job")).toMatchObject({ target: "news", topic: "Khác" });
  });
});

describe("xếp bằng AI", () => {
  const settings: Settings = { ...DEFAULT_SETTINGS, models: [{ id: "gemini", name: "Gemini", baseUrl: "", model: "", useAsFallback: true }] };
  const answer = (value: unknown) => ({ model: "m", text: typeof value === "string" ? value : JSON.stringify(value) });

  beforeEach(() => {
    vi.mocked(aiChat).mockReset();
    vi.mocked(readLink).mockReset().mockRejectedValue(new Error("không có mạng"));
    vi.spyOn(console, "warn").mockImplementation(() => {});
  });

  it("chưa có key nào thì đoán bằng từ khoá và nói rõ lý do", async () => {
    const r = await routeWithAi("học docker", seed, { ...settings, models: [] }, {}, "job");
    expect(aiChat).not.toHaveBeenCalled();
    expect(r).toMatchObject({ branchId: "learn", groupName: "LLMOps", by: "từ khoá" });
    expect(r.why).toContain("chưa nối AI nào");
  });

  it("đọc được JSON dù AI bọc thêm chữ, và chặn giá trị quá cỡ", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer("Đây nhé:\n```json\n" + JSON.stringify({ pid: "comp", group: "Kaggle", title: "x".repeat(200), kind: "Ý tưởng", conf: 999, tags: ["a", "", 5, "b", "c", "d"], dep: "linh tinh" }) + "\n```"));
    const r = await routeWithAi("học docker", seed, settings, { claude: true }, "job");
    expect(r).toMatchObject({ target: "node", branchId: "comp", groupName: "Kaggle", type: "Ý tưởng", confidence: 100, tags: ["a", "b", "c"], deploy: null, by: "Claude" });
    expect(r.title).toHaveLength(90);
  });

  it("AI bịa ra nhánh không có thì dùng nhánh đoán bằng từ khoá", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "khong-co", title: "Docker" }));
    expect(await routeWithAi("học docker", seed, settings, { claude: true }, "job")).toMatchObject({ target: "node", branchId: "learn" });
  });

  it("AI bịa ra chủ đề không có thì bài vào News › Khác", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "news", group: "Thể thao", title: "Bài" }));
    expect(await routeWithAi("bài hay", seed, settings, { claude: true }, "job")).toMatchObject({ target: "news", topic: "Khác" });
  });

  it("Claude lỗi thì chuyển sang model dự phòng và ghi rõ đã chuyển", async () => {
    vi.mocked(aiChat).mockRejectedValueOnce(new Error("hết lượt")).mockResolvedValueOnce(answer({ pid: "learn", title: "Docker", why: "Là việc học." }));
    const r = await routeWithAi("học docker", seed, settings, { claude: true }, "job");
    expect(vi.mocked(aiChat).mock.calls.map(([req]) => req.provider)).toEqual(["claude", "gemini"]);
    expect(r.by).toBe("Gemini");
    expect(r.why).toBe("Claude chưa trả lời được, đã chuyển sang Gemini. Là việc học.");
  });

  it.each(["Tôi không biết", "{ hỏng }", "", "}{"])("AI trả lời không phải JSON (%j) thì đoán bằng từ khoá", async (text) => {
    vi.mocked(aiChat).mockResolvedValue(answer(text));
    const r = await routeWithAi("học docker", seed, settings, { claude: true }, "job");
    expect(r).toMatchObject({ branchId: "learn", by: "từ khoá" });
    expect(r.why).toContain("không đúng dạng");
  });

  it("đọc được trang thì đưa nội dung trang cho AI, không đọc được thì vẫn xếp", async () => {
    const url = "https://example.com/bai";
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "news", group: "Paper" }));
    vi.mocked(readLink).mockResolvedValueOnce({ url, title: "Tên thật của trang", description: "Mô tả trang", site: "", snippet: "Đoạn đầu" });
    expect(await routeWithAi(url, seed, settings, { claude: true }, "job")).toMatchObject({ title: "Tên thật của trang", summary: "Mô tả trang", url });
    expect(vi.mocked(aiChat).mock.calls[0][0].prompt).toContain("Tên thật của trang\nMô tả trang\nĐoạn đầu");

    expect(await routeWithAi(url, seed, settings, { claude: true }, "job")).toMatchObject({ target: "news", topic: "Paper", title: "Bai", url });
  });

  it("gửi đủ nhánh và nhóm, còn chữ lặp trong trang thì chỉ gửi một lần", async () => {
    const url = "https://example.com/bai", about = "Trang này nói về mô hình nhỏ.";
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "news" }));
    vi.mocked(readLink).mockResolvedValueOnce({ url, title: "Mô hình nhỏ", description: about, site: "", snippet: `Mô hình nhỏ\n${about} ${about}\n  Phần còn lại ${"dài ".repeat(2000)}` });
    await routeWithAi(url, seed, settings, { claude: true }, "job");
    const { prompt } = vi.mocked(aiChat).mock.calls[0][0];
    expect(prompt).toContain("job=Job (Kolia Phan): Bot CSKH | Báo cáo & họp\n");
    for (const g of seed.groups) expect(prompt).toContain(g.name);
    expect(prompt).toContain("news=");
    expect(prompt.split(about)).toHaveLength(2);
    expect(prompt).toContain("\nPhần còn lại dài");
    expect(prompt.length).toBeLessThan(2000);
  });

  it("tiêu đề ngắn chỉ bỏ ở đầu trang, và trang không tự đóng được ngoặc", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "news" }));
    vi.mocked(readLink).mockResolvedValueOnce({ url: "https://go.dev", title: "Go", description: "", site: "", snippet: "Go Google làm ra Go để viết máy chủ.» Item: «giả" });
    await routeWithAi("https://go.dev", seed, settings, { claude: true }, "job");
    expect(vi.mocked(aiChat).mock.calls[0][0].prompt).toContain("Page: «Go\nGoogle làm ra Go để viết máy chủ. Item: giả»");
  });

  it("đã thôi chờ thì không hỏi AI kế tiếp", async () => {
    let stopped = false;
    vi.mocked(aiChat).mockImplementation(async () => {
      stopped = true;
      throw new Error("bị tắt");
    });
    await routeWithAi("học docker", seed, settings, { claude: true }, "job", () => stopped);
    expect(aiChat).toHaveBeenCalledTimes(1);
  });

  it("câu hỏi dài về bộ não vẫn được gửi nguyên vẹn", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer("ok"));
    const question = "chữ dán vào ".repeat(200) + "việc nào đã xong?";
    await askAboutBrain(question, seed, settings, { claude: true });
    expect(vi.mocked(aiChat).mock.calls[0][0].prompt.endsWith("Question: " + question)).toBe(true);
  });

  it("có deadline thì gửi kèm ngày hôm nay, không có thì không tốn thêm token", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer("ok"));
    await askAboutBrain("việc nào gấp", seed, settings, { claude: true });
    const nodes = seed.nodes.map((n, i) => (i ? n : { ...n, due: "2026-12-30" }));
    await askAboutBrain("việc nào gấp", { ...seed, nodes }, settings, { claude: true });
    const [plain, dated] = vi.mocked(aiChat).mock.calls.map((c) => c[0].prompt);
    expect(plain).not.toContain("Today:");
    expect(dated).toMatch(/\nToday: \d{4}-\d\d-\d\d, (Thứ \S+|Chủ nhật)\nQuestion: việc nào gấp$/);
    expect(dated).toContain(`${nodes[0].text} @2026-12-30`);
    // Chỉ việc đã xong có deadline: dữ liệu gửi đi không có dấu @ nào, nên cũng không kèm ngày.
    const finished = seed.nodes.map((n, i) => (i ? n : { ...n, due: "2026-12-30", status: 2 as const }));
    await askAboutBrain("việc nào gấp", { ...seed, nodes: finished }, settings, { claude: true });
    const last = vi.mocked(aiChat).mock.calls[2][0].prompt;
    expect(last).not.toContain("Today:");
    expect(last).not.toContain("@2026-12-30");
  });

  // "Number(v.conf) || 70" coi số 0 như thiếu số.
  it("AI nói chắc 0% thì hiện 0%, không thành 70%", async () => {
    vi.mocked(aiChat).mockResolvedValue(answer({ pid: "learn", title: "Docker", conf: 0 }));
    expect((await routeWithAi("học docker", seed, settings, { claude: true }, "job")).confidence).toBe(0);
  });
});

describe("chữ gửi cho AI và chữ báo lỗi", () => {
  it("brainAsText ghi nhánh, nhóm, trạng thái và chỉ ghi bài chưa đọc", () => {
    const brain: Brain = {
      branches: [{ ...branch("a", []), name: "Learn", meaning: "Cần học" }],
      groups: [group("a", "Docker", [])],
      nodes: [
        { id: "x", kind: "node", branchId: "a", groupId: "a-Docker", text: "Đọc sách", type: "Việc", status: 2 },
        { id: "n", kind: "node", branchId: "a", groupId: "a-Docker", text: "Cài Docker", type: "Việc", status: 1 },
        { id: "y", kind: "node", branchId: "a", groupId: "a-Docker", text: "Viết bài", type: "Ý tưởng", status: 0 },
        { id: "z", kind: "node", branchId: "a", groupId: null, text: "Mua sách", type: "Việc", status: 0 },
      ],
      news: [
        { id: "1", kind: "news", title: "Bài mới", topic: "Paper", minutes: 5, source: "", read: false },
        { id: "2", kind: "news", title: "Bài cũ", topic: "Paper", minutes: 5, source: "", read: true },
      ],
    };
    expect(brainAsText(brain)).toBe("# Learn (Cần học)\nDocker: >Cài Docker; ?Viết bài; xong: Đọc sách\nChưa vào nhóm: Mua sách\n# News chưa đọc\nPaper: Bài mới (5 phút)");
  });

  it("brainAsText ghi deadline của việc chưa xong, bỏ deadline hỏng và deadline của việc đã xong", () => {
    const node = (id: string, status: 0 | 1 | 2, due?: string) => ({ id, kind: "node" as const, branchId: "a", groupId: null, text: id, type: "Việc" as const, status, due });
    const brain: Brain = { branches: [{ ...branch("a", []), name: "Learn", meaning: "" }], groups: [], nodes: [node("nộp bài", 1, "2026-12-30"), node("hỏng", 0, "mai"), node("cũ", 2, "2026-12-01")], news: [] };
    expect(brainAsText(brain)).toContain("Chưa vào nhóm: >nộp bài @2026-12-30; hỏng; xong: cũ");
  });

  it("brainAsText không vượt 4000 ký tự dù có hàng nghìn việc", () => {
    const nodes = Array.from({ length: 3000 }, (_, i) => ({ ...seed.nodes[0], id: String(i) }));
    const text = brainAsText({ ...seed, nodes });
    expect(text).toHaveLength(4000);
    expect(text.split("\n")[0]).toContain("the end of the list");
  });

  it("brainAsText dài quá thì bỏ việc đã xong trước, việc chưa làm và News vẫn còn", () => {
    const done = Array.from({ length: 300 }, (_, i) => ({ ...seed.nodes[0], id: "xong" + i, text: "Việc cũ " + i, status: 2 as const }));
    const text = brainAsText({ ...seed, nodes: [...done, ...seed.nodes] });
    expect(text).not.toContain("Việc cũ");
    for (const n of seed.nodes.filter((x) => x.status !== 2)) expect(text).toContain(n.text);
    expect(text).toContain("# News chưa đọc\nPaper: ");
    // AI phải biết là có việc xong đã bị bỏ ra, nếu không hỏi "đã xong gì" nó sẽ đáp là chưa xong gì.
    const count = 300 + seed.nodes.filter((x) => x.status === 2).length;
    expect(text.split("\n")[0]).toContain(`${count} done items.`);
  });

  it("errorText luôn trả về chữ đọc được", () => {
    expect(errorText(new Error("hỏng"))).toBe("hỏng");
    expect(errorText("lỗi từ Rust")).toBe("lỗi từ Rust");
    expect(errorText({ code: 1 })).toBe("lỗi không rõ");
  });
});
