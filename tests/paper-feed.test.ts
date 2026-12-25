// Luồng cập nhật bảng tin paper: hỏi từng nguồn, gộp, lưu, rồi nhờ AI tóm tắt. Mạng, SQLite và AI đều là giả,
// đồng hồ cũng là giả để khoảng nghỉ giữa hai câu hỏi arXiv không làm test chậm.

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildSeedItems } from "../src/core/seed";
import type { Brain, ModelConfig, PaperAsk, Settings } from "../src/core/types";
import type { FeedContext } from "../src/modules/news/feed";
import { MAX_TRIES } from "../src/modules/news/papers";

vi.mock("../src/core/backend", async (original) => ({
  ...(await original<typeof import("../src/core/backend")>()),
  loadPapers: vi.fn(),
  fetchPapers: vi.fn(),
  savePapers: vi.fn(),
  aiChat: vi.fn(),
  aiStop: vi.fn(),
}));

const NOW = Date.UTC(2026, 11, 24, 7, 0); // 14:00 ngày 24/12 giờ Việt Nam, ngày UTC là 2026-12-24
const MINUTE = 60 * 1000, HOUR = 60 * MINUTE;
const PAUSED = 'Việc tự tóm tắt đang tạm nghỉ vì AI chưa tóm tắt được. App tự thử lại sau nửa ngày, hoặc bấm "Tóm tắt tiếp" để thử ngay.';
const M1: ModelConfig = { id: "m1", name: "Máy nhà", baseUrl: "https://example.com/v1", model: "qwen", useAsFallback: true };

const fetched = (id: string, patch: Record<string, unknown> = {}) => ({
  id, title: "Paper " + id, authors: ["A"], authorCount: 1, published: "2026-12-22", day: "2026-12-23", summary: "One line.", abstract: "Abstract.", keywords: ["k1", "k2", "k3"],
  org: "", upvotes: 1, github: "", note: "", ...patch,
});

function brain(): Brain {
  const out: Brain = { branches: [], groups: [], nodes: [], news: [] };
  for (const it of buildSeedItems()) {
    if (it.kind === "branch") out.branches.push(it);
    else if (it.kind === "group") out.groups.push(it);
  }
  return out;
}

/** Mở lại module cho mỗi test, vì kho bảng tin nằm ở cấp module. */
async function open(stored: unknown[] = [], at = 0) {
  vi.resetModules();
  const backend = vi.mocked(await import("../src/core/backend"));
  const feed = await import("../src/modules/news/feed");
  backend.loadPapers.mockResolvedValue({ papers: stored, at });
  backend.savePapers.mockResolvedValue(undefined);
  backend.aiStop.mockResolvedValue(undefined);
  const ctx = (hasKey: Record<string, boolean>, patch: Partial<Settings> = {}): FeedContext => ({ settings: { ...backend.DEFAULT_SETTINGS, ...patch }, hasKey, brain: brain() });
  /** Chạy một việc cho tới khi xong, tua đồng hồ giả qua các khoảng nghỉ. */
  const run = async (job: Promise<void>) => {
    await vi.runAllTimersAsync();
    await job;
  };
  return { backend, feed, ctx, run };
}

/** Câu trả lời của AI cho các paper có trong câu hỏi, bỏ các mã trong `skip`. */
const digestOf = (prompt: string, skip: string[] = []) =>
  JSON.stringify([...prompt.matchAll(/^\[(\d{4}\.\d{5})\]/gm)].map((m) => m[1]).filter((id) => !skip.includes(id)).map((id) => ({ id, vi: `Tóm tắt tiếng Việt của ${id}.`, labels: id.endsWith("1") ? ["mine"] : [], why: "Giúp E2D" })));

/** Các câu đã hỏi nguồn, viết gọn để so. */
const asks = (backend: { fetchPapers: { mock: { calls: [PaperAsk][] } } }) => backend.fetchPapers.mock.calls.map(([ask]) => (ask.kind === "daily" ? ask.day : ask.kind === "topic" ? ask.topic : ask.kind === "notes" ? `notes:${ask.ids.length}` : ask.kind));

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("cập nhật bảng tin", () => {
  it("lần đầu: lấy hai ngày gần nhất có paper, danh sách hot, hai chủ đề, ghi chú, rồi lưu", async () => {
    const { backend, feed, ctx, run } = await open();
    backend.fetchPapers.mockImplementation(async (ask) => {
      if (ask.kind === "daily") return ask.day === "2026-12-24" ? [] : ask.day === "2026-12-23" ? [fetched("2612.00001", { upvotes: 9 }), fetched("2612.00002")] : ask.day === "2026-12-22" ? [fetched("2612.00003", { day: "2026-12-22" })] : [fetched("2612.09999", { day: ask.day })];
      if (ask.kind === "hot") return [fetched("2607.00007", { day: "2026-07-28" }), fetched("2612.00002")];
      if (ask.kind === "topic") return ask.topic === "slm" ? [fetched("2612.00010", { day: "2026-12-21", keywords: ["cs.CL"], note: "Accepted at ICLR 2027" })] : [];
      return [fetched("2612.00001", { note: "NeurIPS 2026 (Oral)" })];
    });

    await run(feed.refreshFeed(ctx({}))); // chưa nối AI nào
    const state = feed.getFeed();
    expect(asks(backend)).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "hot", "slm", "merge", "notes:4"]);
    expect(state.papers.map((p) => p.id).sort()).toEqual(["2607.00007", "2612.00001", "2612.00002", "2612.00003", "2612.00010"]);
    expect(state).toMatchObject({ busy: "", error: "", notes: [], at: Date.now(), done: 0 });
    const byId = new Map(state.papers.map((p) => [p.id, p]));
    expect(byId.get("2612.00001")).toMatchObject({ note: "NeurIPS 2026 (Oral)", noted: true, sources: ["daily"], hot: 0 });
    expect(byId.get("2612.00002")).toMatchObject({ hot: 2, noted: true });
    expect(byId.get("2607.00007")).toMatchObject({ hot: 1, sources: [], day: "2026-07-28" });
    expect(byId.get("2612.00010")).toMatchObject({ sources: ["slm"], noted: true });

    // Một lần ghi cho cả lượt, kèm mốc thời gian. Chưa nối AI thì không hỏi AI.
    expect(backend.savePapers).toHaveBeenCalledTimes(1);
    const [saved, gone, at] = backend.savePapers.mock.calls[0];
    expect([saved.length, gone, at]).toEqual([5, [], Date.now()]);
    expect(backend.aiChat).not.toHaveBeenCalled();
    expect(feed.isDue(state, Date.now() + 60_000)).toBe(false);
    expect(feed.isDue(state, Date.now() + 3 * 60 * 60 * 1000)).toBe(true);
  });

  it("các lần sau hỏi lại ba ngày gần nhất cùng các ngày gần đây còn trống, và dọn paper quá cũ", async () => {
    const stored = [fetched("2612.00001", { sources: ["daily"], noted: true, vi: "Đã tóm tắt." }), fetched("2611.00002", { day: "2026-11-01", sources: ["daily"], noted: true }), { id: "hỏng" }];
    const { backend, feed, ctx, run } = await open(stored, NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockImplementation(async (ask) => (ask.kind === "daily" && ask.day === "2026-12-24" ? [fetched("2612.00005", { day: "2026-12-24" })] : []));

    await feed.loadFeed();
    expect(feed.getFeed().papers.map((p) => p.id)).toEqual(["2612.00001", "2611.00002"]); // dòng hỏng trong nơi lưu bị bỏ
    expect(feed.isDue(feed.getFeed(), Date.now())).toBe(true);
    await run(feed.refreshFeed(ctx({})));

    // Ngày 22 trở về trước chưa có paper nào (nguồn trả về trống) nên vẫn được hỏi, trong tầm 6 ngày.
    expect(asks(backend)).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19", "hot", "slm", "merge", "notes:1"]);
    expect(feed.getFeed().papers.map((p) => p.id)).toEqual(["2612.00001", "2612.00005"]);
    const [saved, gone] = backend.savePapers.mock.calls[0];
    expect([saved.map((p) => p.id), gone]).toEqual([["2612.00005"], ["2611.00002"]]);
    expect(feed.getFeed().papers[0].vi).toBe("Đã tóm tắt.");
  });

  it("không lấy được ngày nào thì báo lỗi, giữ nguyên danh sách cũ kể cả paper đã quá hạn dọn, và thử lại sau 20 phút", async () => {
    // Mở app lúc mất mạng sau hơn một tháng: paper cũ và tóm tắt của nó không được mất khi chưa lấy được gì mới.
    const stored = [fetched("2612.00001", { sources: ["daily"], noted: true }), fetched("2610.00009", { day: "2026-10-01", sources: ["daily"], noted: true, vi: "Tóm tắt cũ." })];
    const { backend, feed, ctx, run } = await open(stored, NOW - 5 * 60 * 60 * 1000);
    backend.fetchPapers.mockRejectedValue("không lấy được từ huggingface.co: không có mạng hoặc máy chủ không nhận");

    await run(feed.refreshFeed(ctx({ claude: true })));
    const state = feed.getFeed();
    expect(state).toMatchObject({ busy: "", error: "Chưa cập nhật được: không lấy được từ huggingface.co: không có mạng hoặc máy chủ không nhận. Danh sách bên dưới là của lần trước.", at: NOW - 5 * 60 * 60 * 1000 });
    expect(state.papers.map((p) => p.id)).toEqual(["2612.00001", "2610.00009"]);
    expect(asks(backend)).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20", "2026-12-19"]); // nguồn chính hỏng thì không hỏi tiếp các nguồn phụ
    expect(backend.savePapers).not.toHaveBeenCalled();
    expect(backend.aiChat).not.toHaveBeenCalled();
    expect(feed.isDue(state, Date.now() + 19 * 60 * 1000)).toBe(false);
    expect(feed.isDue(state, Date.now() + 21 * 60 * 1000)).toBe(true);
  });

  it("nguồn phụ hỏng thì chỉ ghi chú, danh sách vẫn được cập nhật", async () => {
    const { backend, feed, ctx, run } = await open();
    backend.fetchPapers.mockImplementation(async (ask) => {
      if (ask.kind === "daily") return ask.day === "2026-12-24" ? Promise.reject("huggingface.co trả về mã 500") : [fetched("2612.0000" + ask.day.slice(-1), { day: ask.day })];
      throw "lỗi mạng";
    });
    await run(feed.refreshFeed(ctx({})));
    const state = feed.getFeed();
    expect(asks(backend)).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "hot", "slm"]); // arXiv hỏng một lần là thôi, không hỏi dồn
    expect(state.papers.map((p) => p.id).sort()).toEqual(["2612.00002", "2612.00003"]);
    expect(state.error).toBe("");
    expect(state.notes).toEqual([
      "Có ngày chưa lấy được, lần cập nhật sau sẽ thử lại.",
      "Chưa lấy được danh sách đang hot trên Hugging Face.",
      "arXiv chưa trả lời, nên mục SLM, Model merging và Hội nghị lớn có thể thiếu paper mới.",
    ]);
    expect(state.at).toBe(Date.now());
  });

  it("một ngày ở giữa lấy hỏng thì lần cập nhật sau hỏi lại ngày đó, dù nó đã nằm ngoài ba ngày gần nhất", async () => {
    const { backend, feed, ctx, run } = await open([fetched("2612.00001", { day: "2026-12-20", sources: ["daily"], noted: true })], NOW - 4 * 60 * 60 * 1000);
    let broken = true;
    backend.fetchPapers.mockImplementation(async (ask) => {
      if (ask.kind !== "daily") return [];
      if (ask.day === "2026-12-21" && broken) throw "huggingface.co trả về mã 502";
      return [fetched("2612.0010" + ask.day.slice(-1), { day: ask.day, noted: true })];
    });
    await run(feed.refreshFeed(ctx({})));
    expect(asks(backend).filter((a) => a.startsWith("2026"))).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20"]);
    expect(feed.getFeed().notes).toContain("Có ngày chưa lấy được, lần cập nhật sau sẽ thử lại.");
    expect(feed.getFeed().papers.some((p) => p.day === "2026-12-21")).toBe(false);

    // Ngày 21 được hỏi lại vì nó nằm giữa các ngày đang có mà chưa có paper. Ngày 20 đã có rồi thì thôi.
    broken = false;
    backend.fetchPapers.mockClear();
    await run(feed.refreshFeed(ctx({})));
    expect(asks(backend).filter((a) => a.startsWith("2026"))).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21"]);
    expect(feed.getFeed().papers.some((p) => p.day === "2026-12-21")).toBe(true);
  });

  it("bấm Dừng lúc đang lấy: phần đã lấy vẫn lưu, mốc cập nhật không ghi, các ngày chưa kịp hỏi được hỏi ở lần sau", async () => {
    const { backend, feed, ctx, run } = await open([fetched("2612.00001", { day: "2026-12-19", sources: ["daily"], noted: true })], 0);
    backend.fetchPapers.mockImplementation(async (ask) => {
      if (ask.kind === "daily" && ask.day === "2026-12-24") feed.stopFeed();
      return ask.kind === "daily" ? [fetched("2612.0020" + ask.day.slice(-1), { day: ask.day, noted: true })] : [];
    });
    await run(feed.refreshFeed(ctx({ claude: true })));
    expect(asks(backend)).toEqual(["2026-12-24"]);
    expect(feed.getFeed()).toMatchObject({ busy: "", at: 0, error: "", hold: "stop" });
    const [saved, gone, at] = backend.savePapers.mock.calls[0];
    expect([saved.map((p) => p.id), gone, at]).toEqual([["2612.00204"], [], null]);
    expect(backend.aiChat).not.toHaveBeenCalled(); // dừng rồi thì không tự tóm tắt
    // Một phút sau đồng hồ gọi: vẫn không tự tóm tắt, dù còn paper chưa có tiếng Việt và AI đang nối.
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    for (let minute = 0; minute < 3; minute++) await run(feed.digestMore(ctx({ claude: true })));
    expect(backend.aiChat).not.toHaveBeenCalled();

    backend.fetchPapers.mockClear();
    backend.fetchPapers.mockImplementation(async (ask) => (ask.kind === "daily" ? [fetched("2612.0020" + ask.day.slice(-1), { day: ask.day, noted: true })] : []));
    await run(feed.refreshFeed(ctx({})));
    // Ngày mới nhất đang có là 24, nhưng ngày 21 và 20 lần trước chưa kịp hỏi nên vẫn được hỏi. Ngày 19 đã có sẵn.
    expect(asks(backend).filter((a) => a.startsWith("2026"))).toEqual(["2026-12-24", "2026-12-23", "2026-12-22", "2026-12-21", "2026-12-20"]);
    expect(feed.getFeed().at).toBe(Date.now());
    expect(feed.getFeed().hold).toBe(""); // lần cập nhật mới gỡ lệnh dừng
  });

  it("lưu hỏng thì báo lỗi, và lần cập nhật sau lưu lại phần chưa lưu được", async () => {
    const { backend, feed, ctx, run } = await open([fetched("2612.00001", { sources: ["daily"], noted: true })], NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockImplementation(async (ask) => (ask.kind === "daily" && ask.day === "2026-12-24" ? [fetched("2612.00005", { day: "2026-12-24", noted: true })] : []));
    backend.savePapers.mockRejectedValueOnce("database is locked");
    await run(feed.refreshFeed(ctx({ claude: true })));
    expect(feed.getFeed().error).toBe("Lấy được paper nhưng chưa lưu được, lần cập nhật sau sẽ lưu lại: database is locked");
    expect(backend.aiChat).not.toHaveBeenCalled();

    // Lần sau nguồn trả về y như cũ, nên không có gì "vừa đổi". Paper chưa lưu được vẫn phải được ghi.
    await run(feed.refreshFeed(ctx({})));
    const [saved, , at] = backend.savePapers.mock.calls[1];
    expect(saved.map((p) => p.id)).toEqual(["2612.00005"]);
    expect(at).toBe(Date.now());
    expect(feed.getFeed().error).toBe("");
    // Đã ghi được rồi thì lần sau nữa không ghi lại.
    await run(feed.refreshFeed(ctx({})));
    expect(backend.savePapers.mock.calls[2][0]).toEqual([]);
  });

  it("đồng hồ máy bị chỉnh lùi thì lịch không đứng yên chờ tới mốc cũ", async () => {
    const { backend, feed, ctx, run } = await open([], NOW + 5 * 24 * 60 * 60 * 1000); // mốc đã lưu nằm ở 5 ngày sau
    backend.fetchPapers.mockResolvedValue([]);
    await feed.loadFeed();
    expect(feed.isDue(feed.getFeed(), Date.now())).toBe(true);
    await run(feed.refreshFeed(ctx({})));
    expect(feed.getFeed().at).toBe(Date.now()); // cập nhật xong thì mốc được ghi lại cho đúng
    expect(feed.isDue(feed.getFeed(), Date.now() + 60_000)).toBe(false);
  });

  it("hai câu hỏi arXiv cách nhau ít nhất 3 giây", async () => {
    const { backend, feed, ctx, run } = await open();
    const times: number[] = [];
    backend.fetchPapers.mockImplementation(async (ask) => {
      if (ask.kind === "topic" || ask.kind === "notes") times.push(Date.now());
      return ask.kind === "daily" ? [fetched("2612.0000" + ask.day.slice(-1), { day: ask.day })] : [];
    });
    await run(feed.refreshFeed(ctx({})));
    expect(times).toHaveLength(3);
    expect(times[1] - times[0]).toBeGreaterThanOrEqual(3000);
    expect(times[2] - times[1]).toBeGreaterThanOrEqual(3000);
  });
});

describe("tóm tắt bằng AI", () => {
  const twelve = Array.from({ length: 12 }, (_, i) => fetched(`2612.000${String(i + 10)}`, { day: "2026-12-24", upvotes: 100 - i, sources: ["daily"], noted: true }));
  const forty = Array.from({ length: 40 }, (_, i) => fetched(`2612.00${200 + i}`, { day: "2026-12-24", upvotes: 300 - i, sources: ["daily"], noted: true }));
  const good = async (req: { prompt: string }) => ({ text: digestOf(req.prompt), model: "claude" });

  it("cập nhật xong thì tóm tắt từng lô, lưu sau mỗi lô, paper nhiều upvote đi trước", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));

    await run(feed.refreshFeed(ctx({ claude: true })));
    const state = feed.getFeed();
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    const [first, second] = backend.aiChat.mock.calls.map(([req]) => req);
    expect(first).toMatchObject({ provider: "claude", maxTokens: 2200 });
    expect(first.prompt).toContain("User's research: E2D (boolq, hrm, lfm, merge, ghép, seed); Trading RSI");
    expect([...first.prompt.matchAll(/^\[(\d{4}\.\d{5})\]/gm)].map((m) => m[1])).toEqual(["2612.00010", "2612.00011", "2612.00012", "2612.00013", "2612.00014", "2612.00015", "2612.00016", "2612.00017"]);
    expect([...second.prompt.matchAll(/^\[/gm)]).toHaveLength(4);
    expect(state.papers.every((p) => p.vi === `Tóm tắt tiếng Việt của ${p.id}.` && p.by === "Claude")).toBe(true);
    expect(state.papers.find((p) => p.id === "2612.00011")).toMatchObject({ labels: ["mine"], why: "Giúp E2D" });
    expect(state).toMatchObject({ busy: "", done: 12, total: 12, notes: [] });
    // Lần ghi đầu là của việc cập nhật (chỉ có mốc thời gian), hai lần sau mỗi lần một lô.
    expect(backend.savePapers.mock.calls.map(([saved, , at]) => [saved.length, at === null])).toEqual([[0, false], [8, true], [4, true]]);
  });

  it("tắt tự tóm tắt thì cập nhật không gọi AI, bấm nút mới tóm tắt", async () => {
    const { backend, feed, ctx, run } = await open(twelve.slice(0, 2), NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    const off = ctx({ claude: true }, { papers: { ai: false, focus: "gộp model nhỏ" } });

    await run(feed.refreshFeed(off));
    expect(backend.aiChat).not.toHaveBeenCalled();
    await run(feed.digestFeed(off));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(backend.aiChat.mock.calls[0][0].prompt.split("\n")[0]).toBe("User's research: gộp model nhỏ");
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
  });

  it("AI đầu hỏng thì lô đó hỏi AI kế tiếp, các lô sau hỏi thẳng AI đang chạy được", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockImplementation(async (req) => {
      if (req.provider === "claude") throw new Error("hết lượt");
      return { text: digestOf(req.prompt), model: "qwen" };
    });
    await run(feed.digestFeed(ctx({ claude: true, m1: true }, { models: [M1] })));
    expect(backend.aiChat.mock.calls.map(([req]) => req.provider)).toEqual(["claude", "m1", "m1"]);
    expect(feed.getFeed().papers.every((p) => p.by === "Máy nhà")).toBe(true);
    expect(feed.getFeed().notes).toEqual([]);
  });

  it("không AI nào trả lời được thì dừng và nói lý do, paper vẫn còn bản tiếng Anh", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockRejectedValue(new Error("hết lượt"));
    await run(feed.digestFeed(ctx({ claude: true })));
    expect(backend.aiChat).toHaveBeenCalledTimes(2); // hai lô liền không AI nào trả lời thì dừng, mười hai paper chỉ tốn hai câu hỏi
    expect(feed.getFeed()).toMatchObject({ busy: "", done: 0, notes: ["Claude chưa tóm tắt được: hết lượt"] });
    expect(feed.getFeed().papers.some((p) => p.vi)).toBe(false);
    expect(backend.savePapers).not.toHaveBeenCalled();
  });

  it("một lô làm AI báo lỗi không chặn các lô sau", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockImplementation(async (req) => {
      if (req.prompt.includes("[2612.00010]")) throw new Error("nội dung bị từ chối");
      return { text: digestOf(req.prompt), model: "claude" };
    });
    await run(feed.digestFeed(ctx({ claude: true })));
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.getFeed().papers.filter((p) => p.vi).map((p) => p.id)).toEqual(["2612.00018", "2612.00019", "2612.00020", "2612.00021"]);
    expect(feed.getFeed()).toMatchObject({ busy: "", done: 4, notes: [] });
  });

  it("một lô luôn làm AI báo lỗi không làm việc tự tóm tắt nghỉ: paper mới vẫn được tóm tắt, lô cũ thôi không gửi nữa", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockImplementation(async (req) => {
      if (req.prompt.includes("[2612.00010]")) throw new Error("nội dung bị từ chối");
      return { text: digestOf(req.prompt), model: "claude" };
    });
    const c = ctx({ claude: true });
    await run(feed.refreshFeed(c)); // lượt 1: lô đầu hỏng, lô sau được
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.digestReady()).toBe(0); // lô vừa hỏng phải chờ, nên lượt tự động kế tiếp không có gì để gửi
    for (let minute = 0; minute < 3; minute++) await run(feed.digestMore(c)); // đồng hồ gọi mỗi phút: chưa gửi lại lô vừa hỏng
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 3 * HOUR);
    expect(feed.digestReady()).toBe(8);
    await run(feed.refreshFeed(c)); // lượt 2, ba giờ sau: chỉ còn lô đầu, lại hỏng
    expect(backend.aiChat).toHaveBeenCalledTimes(3);
    expect(feed.getFeed().notes).toEqual(["Claude chưa tóm tắt được: nội dung bị từ chối"]); // không có câu "tạm nghỉ"

    backend.fetchPapers.mockImplementation(async (ask) => (ask.kind === "daily" && ask.day === "2026-12-24" ? [fetched("2612.00099", { day: "2026-12-24", noted: true })] : []));
    backend.aiChat.mockClear();
    await run(feed.refreshFeed(c)); // lượt 3: có paper mới
    const prompts = backend.aiChat.mock.calls.map(([req]) => req.prompt);
    expect(prompts).toHaveLength(1);
    expect(prompts[0]).toContain("[2612.00099]");
    expect(prompts[0]).not.toContain("[2612.00010]"); // lô đã hỏng hai lần thì lượt tự động không gửi nữa
    expect(feed.getFeed().papers.find((p) => p.id === "2612.00099")?.vi).toBe("Tóm tắt tiếng Việt của 2612.00099.");
    // Bấm "Tóm tắt tiếp" thì thử lại cả lô từng hỏng.
    backend.aiChat.mockClear();
    await run(feed.digestFeed(c));
    expect(backend.aiChat.mock.calls[0][0].prompt).toContain("[2612.00010]");
  });

  it("lượt tự động mà không AI nào trả lời thì nghỉ nửa ngày, không gửi lại mỗi 3 giờ. Bấm nút thì thử lại ngay", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockRejectedValue(new Error("hết lượt"));
    const c = ctx({ claude: true });
    await run(feed.refreshFeed(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.getFeed()).toMatchObject({ hold: "pause", notes: ["Claude chưa tóm tắt được: hết lượt", PAUSED] });

    await run(feed.refreshFeed(c));
    await run(feed.refreshFeed(c));
    for (let minute = 0; minute < 5; minute++) await run(feed.digestMore(c)); // đồng hồ gọi mỗi phút
    expect(backend.aiChat).toHaveBeenCalledTimes(2); // các lần sau không hỏi AI nữa
    // Vẫn nhắc sau mỗi lần cập nhật: lý do của lượt hỏng và câu báo đang nghỉ, mỗi câu một dòng dù đồng hồ gọi nhiều lần.
    expect(feed.getFeed()).toMatchObject({ hold: "pause", notes: ["Claude chưa tóm tắt được: hết lượt", PAUSED] });
    expect(feed.getFeed().papers.some((p) => p.tries)).toBe(false); // AI hỏng thì không paper nào bị ghi lần thử

    // Nghỉ có hạn: hơn nửa ngày sau app tự thử lại, để khi AI chạy lại thì không phải chờ người dùng bấm.
    vi.setSystemTime(Date.now() + 13 * 60 * 60 * 1000);
    await run(feed.refreshFeed(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(4);

    // Người dùng bấm "Tóm tắt tiếp" khi AI đã chạy lại: thử cả những paper từng hỏng, rồi lượt tự động chạy lại bình thường.
    backend.aiChat.mockReset().mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    await run(feed.digestFeed(c));
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
    expect(feed.getFeed()).toMatchObject({ hold: "", notes: [] }); // AI chạy lại thì câu báo đang nghỉ và lý do cũ không nằm lại
    backend.fetchPapers.mockImplementation(async (ask) => (ask.kind === "daily" && ask.day === "2026-12-24" ? [fetched("2612.00099", { day: "2026-12-24", noted: true })] : []));
    backend.aiChat.mockClear();
    await run(feed.refreshFeed(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(feed.getFeed().papers.find((p) => p.id === "2612.00099")?.vi).toBe("Tóm tắt tiếng Việt của 2612.00099.");
  });

  it("AI trả lời sai dạng hai lô liền thì dừng, không đốt token cho cả danh sách, và không ghi lần thử cho paper nào", async () => {
    const { backend, feed, ctx, run } = await open([...twelve, ...twelve.map((p) => ({ ...p, id: p.id.replace("2612.000", "2612.001") }))]);
    backend.aiChat.mockResolvedValue({ text: "Xin lỗi, tôi không đọc được danh sách.", model: "claude" });
    await run(feed.digestFeed(ctx({ claude: true })));
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.getFeed().notes).toEqual(["Claude không trả lại tóm tắt nào cho lô vừa hỏi."]);
    // Trả lời sai dạng cho cả lô thì chưa chắc là tại paper: ghi lần thử là mọi paper sẽ bị bỏ hẳn sau ba lượt, đổi AI khác cũng không tóm tắt lại được.
    expect(feed.getFeed().papers.some((p) => p.tries)).toBe(false);
    expect(backend.savePapers).not.toHaveBeenCalled();
  });

  it("paper AI bỏ sót được ghi lại số lần thử, đủ số lần thì không gửi nữa", async () => {
    const { backend, feed, ctx, run } = await open(twelve.slice(0, 3));
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt, ["2612.00012"]), model: "claude" }));
    const c = ctx({ claude: true });
    await run(feed.digestFeed(c));
    expect(feed.getFeed().papers.map((p) => [p.id, !!p.vi, p.tries ?? 0])).toEqual([["2612.00010", true, 0], ["2612.00011", true, 0], ["2612.00012", false, 1]]);
    for (let i = 0; i < MAX_TRIES + 2; i++) await run(feed.digestFeed(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(MAX_TRIES); // sau đó không còn gì để gửi
    expect(feed.getFeed().papers[2]).toMatchObject({ tries: MAX_TRIES });
    expect(feed.getFeed().papers[2].vi).toBeUndefined();
  });

  it("bấm Dừng lúc đang chờ AI: câu trả lời đã về thì vẫn dùng, nhưng không hỏi lô tiếp theo", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockImplementation(async (req) => {
      feed.stopFeed();
      return { text: digestOf(req.prompt), model: "claude" };
    });
    await run(feed.digestFeed(ctx({ claude: true })));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(backend.aiStop).toHaveBeenCalledTimes(1);
    expect(feed.getFeed()).toMatchObject({ busy: "", notes: [], done: 8 });
    expect(feed.getFeed().papers.filter((p) => p.vi)).toHaveLength(8);
  });

  it("bấm Dừng làm chương trình AI tắt giữa chừng: không báo lỗi, không thử AI khác", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockImplementation(async () => {
      feed.stopFeed();
      throw new Error("chương trình đã bị tắt");
    });
    await run(feed.digestFeed(ctx({ claude: true, m1: true }, { models: [M1] })));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(feed.getFeed()).toMatchObject({ busy: "", notes: [], done: 0 });
  });

  it("còn paper chưa có tiếng Việt thì đồng hồ gọi tóm tắt tiếp từng lượt tới khi hết, không chờ lần cập nhật sau", async () => {
    const sixty = Array.from({ length: 60 }, (_, i) => fetched(`2612.00${100 + i}`, { day: "2026-12-24", upvotes: 200 - i, sources: ["daily"], noted: true }));
    const { backend, feed, ctx, run } = await open(sixty, NOW - 4 * 60 * 60 * 1000);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    const c = ctx({ claude: true });
    await run(feed.refreshFeed(c)); // lượt đầu: 48 paper
    expect(feed.getFeed().papers.filter((p) => p.vi)).toHaveLength(48);
    await run(feed.digestMore(c)); // một phút sau đồng hồ gọi: 12 paper còn lại
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
    expect(backend.aiChat).toHaveBeenCalledTimes(8);
    await run(feed.digestMore(c)); // hết rồi thì không hỏi AI nữa
    expect(backend.aiChat).toHaveBeenCalledTimes(8);
    // Câu hỏi gọn: paper đã có tóm tắt một câu của nguồn thì chỉ gửi câu đó, không gửi abstract.
    expect(backend.aiChat.mock.calls[0][0].prompt).toContain("\nOne line.\n");
    expect(backend.aiChat.mock.calls[0][0].prompt).not.toContain("Abstract.");
  });

  it("người dùng bấm Dừng hoặc tắt tự tóm tắt thì đồng hồ không tự chạy tiếp", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 60 * 1000);
    let stopNow = true;
    backend.aiChat.mockImplementation(async (req) => {
      if (stopNow) feed.stopFeed();
      return { text: digestOf(req.prompt), model: "claude" };
    });
    const c = ctx({ claude: true });
    await run(feed.digestFeed(c)); // lô đầu về tới nơi thì người dùng bấm Dừng
    expect(feed.getFeed()).toMatchObject({ busy: "", hold: "stop", done: 8 });
    stopNow = false;
    await run(feed.digestMore(c));
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(1); // đồng hồ không tự làm tiếp
    await run(feed.digestMore(ctx({ claude: true }, { papers: { ai: false } })));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);

    await run(feed.digestFeed(c)); // bấm "Tóm tắt tiếp" thì chạy lại và đồng hồ lại được tự làm
    expect(feed.getFeed()).toMatchObject({ hold: "" });
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
  });

  it("tắt tự tóm tắt trong cài đặt thì đồng hồ không gọi AI", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 60 * 1000);
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    await run(feed.digestMore(ctx({ claude: true }, { papers: { ai: false } })));
    await run(feed.digestMore(ctx({}))); // chưa nối AI nào cũng vậy
    expect(backend.aiChat).not.toHaveBeenCalled();
    await run(feed.digestMore(ctx({ claude: true })));
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
  });

  it("đang chạy thì lần gọi thứ hai không chen vào", async () => {
    const { backend, feed, ctx, run } = await open(twelve.slice(0, 2));
    backend.aiChat.mockImplementation(async (req) => ({ text: digestOf(req.prompt), model: "claude" }));
    const c = ctx({ claude: true });
    const both = Promise.all([feed.digestFeed(c), feed.digestFeed(c)]).then(() => {});
    await run(both);
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
  });

  it("AI trả lời sai dạng thì lượt tự động nghỉ: không gửi lại mỗi phút, không ghi lần thử, AI viết đúng lại thì tóm tắt hết", async () => {
    const { backend, feed, ctx, run } = await open(forty, NOW - MINUTE);
    backend.aiChat.mockResolvedValue({ text: "Xin lỗi, tôi không đọc được danh sách.", model: "claude" });
    const c = ctx({ claude: true });
    for (let minute = 0; minute < 10; minute++) { // đồng hồ gọi mỗi phút
      await run(feed.digestMore(c));
      vi.setSystemTime(Date.now() + MINUTE);
    }
    expect(backend.aiChat).toHaveBeenCalledTimes(2); // hai lô rồi nghỉ, không phải hai lô mỗi phút
    expect(feed.getFeed()).toMatchObject({ busy: "", hold: "pause", notes: ["Claude không trả lại tóm tắt nào cho lô vừa hỏi.", PAUSED] });
    expect(feed.getFeed().papers.some((p) => p.tries)).toBe(false);
    expect(backend.savePapers).not.toHaveBeenCalled();

    // Nửa ngày sau AI đã viết đúng dạng: tự tóm tắt hết, không paper nào bị bỏ lại, các dòng ghi chú cũ biến mất.
    const during: string[][] = [];
    backend.aiChat.mockReset().mockImplementation(async (req) => {
      during.push(feed.getFeed().notes);
      return good(req);
    });
    vi.setSystemTime(Date.now() + 13 * HOUR);
    await run(feed.digestMore(c));
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
    expect(feed.getFeed()).toMatchObject({ hold: "", notes: [] });
    expect(during[0]).toEqual([]); // lượt mới đang chạy thì câu của lượt hỏng trước không còn nằm đó
  });

  it("AI đầu trả lời sai dạng thì lô đó hỏi AI kế tiếp", async () => {
    const { backend, feed, ctx, run } = await open(twelve);
    backend.aiChat.mockImplementation(async (req) => (req.provider === "claude" ? { text: "Đây là tóm tắt các paper bạn gửi, viết thành văn xuôi.", model: "claude" } : { text: digestOf(req.prompt), model: "qwen" }));
    await run(feed.digestFeed(ctx({ claude: true, m1: true }, { models: [M1] })));
    expect(backend.aiChat.mock.calls.map(([req]) => req.provider)).toEqual(["claude", "m1", "m1"]);
    expect(feed.getFeed().papers.every((p) => p.by === "Máy nhà" && !p.tries)).toBe(true);
    expect(feed.getFeed().notes).toEqual([]);
  });

  it("AI hết lượt dùng giữa chừng: không paper nào bị bỏ lại, AI chạy lại thì tóm tắt nốt", async () => {
    const { backend, feed, ctx, run } = await open(forty, NOW - MINUTE);
    let left = 2;
    backend.aiChat.mockImplementation(async (req) => {
      if (left-- <= 0) throw new Error("hết lượt");
      return good(req);
    });
    const c = ctx({ claude: true });
    await run(feed.digestMore(c)); // hai lô được, hai lô kế hỏng thì dừng lượt
    expect(backend.aiChat).toHaveBeenCalledTimes(4);
    expect(feed.getFeed().papers.filter((p) => p.vi)).toHaveLength(16);
    expect(feed.getFeed()).toMatchObject({ hold: "", notes: ["Claude chưa tóm tắt được: hết lượt"] });

    // Phút sau: 16 paper vừa hỏng đang chờ nên lượt này gửi 8 paper còn lại, cũng hỏng. Sau đó không còn gì để gửi.
    for (let minute = 0; minute < 6; minute++) {
      vi.setSystemTime(Date.now() + MINUTE);
      await run(feed.digestMore(c));
    }
    expect(backend.aiChat).toHaveBeenCalledTimes(5);
    expect(feed.digestReady()).toBe(0);

    // Vài giờ sau AI vẫn hết lượt: hai lô hỏng mà không được gì thì nghỉ, và không tính hai lô đó là hỏng thêm lần nữa.
    vi.setSystemTime(Date.now() + 3 * HOUR);
    expect(feed.digestReady()).toBe(24);
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(7);
    expect(feed.getFeed().hold).toBe("pause");

    // Hết nghỉ, AI chạy lại: lượt tự động tóm tắt nốt cả 24 paper, không bỏ sót paper nào từng nằm trong lô hỏng.
    left = Infinity;
    vi.setSystemTime(Date.now() + 13 * HOUR);
    await run(feed.digestMore(c));
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
    expect(feed.getFeed()).toMatchObject({ hold: "", notes: [] });
  });

  it("một lô lẻ mà AI trả lời sai dạng: vài giờ sau mới gửi lại, hai lần thì thôi, và không ghi lần thử", async () => {
    const { backend, feed, ctx, run } = await open(twelve.slice(0, 5), NOW - MINUTE);
    backend.aiChat.mockResolvedValue({ text: "Không có gì.", model: "claude" });
    const c = ctx({ claude: true });
    for (let minute = 0; minute < 5; minute++) {
      await run(feed.digestMore(c));
      vi.setSystemTime(Date.now() + MINUTE);
    }
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(feed.getFeed()).toMatchObject({ hold: "", notes: ["Claude không trả lại tóm tắt nào cho lô vừa hỏi."] });
    expect(feed.digestReady()).toBe(0);
    vi.setSystemTime(Date.now() + 2 * HOUR);
    expect(feed.digestReady()).toBe(5);
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    vi.setSystemTime(Date.now() + 3 * HOUR);
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(2); // đã hỏng hai lần thì lượt tự động thôi gửi, tới khi mở lại app
    expect(feed.digestReady()).toBe(0);
    expect(feed.getFeed().papers.some((p) => p.tries)).toBe(false);

    // Người dùng bấm nút khi AI đã viết đúng dạng thì vẫn tóm tắt được: không paper nào bị bỏ hẳn.
    backend.aiChat.mockReset().mockImplementation(good);
    await run(feed.digestFeed(c));
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
  });

  it("đang nghỉ mà bấm thử vẫn không được gì thì việc tự tóm tắt nghỉ tiếp", async () => {
    const { backend, feed, ctx, run } = await open(forty, NOW - MINUTE);
    backend.aiChat.mockRejectedValue(new Error("hết lượt"));
    const c = ctx({ claude: true });
    await run(feed.digestMore(c));
    expect(feed.getFeed().hold).toBe("pause");
    await run(feed.digestFeed(c)); // người dùng bấm "Tóm tắt tiếp"
    expect(backend.aiChat).toHaveBeenCalledTimes(4);
    expect(feed.getFeed()).toMatchObject({ busy: "", hold: "pause", notes: ["Claude chưa tóm tắt được: hết lượt", PAUSED] });
    for (let minute = 0; minute < 3; minute++) await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(4);
  });

  it("lần cập nhật kế tiếp gỡ lệnh Dừng và tóm tắt nốt", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 4 * HOUR);
    backend.fetchPapers.mockResolvedValue([]);
    let stopNow = true;
    backend.aiChat.mockImplementation(async (req) => {
      if (stopNow) feed.stopFeed();
      return good(req);
    });
    const c = ctx({ claude: true });
    await run(feed.digestFeed(c));
    expect(feed.getFeed()).toMatchObject({ hold: "stop", done: 8 });
    stopNow = false;
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    await run(feed.refreshFeed(c));
    expect(feed.getFeed().hold).toBe("");
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
  });

  it("bấm Dừng đúng lúc lần cập nhật đang ghi xuống máy thì không tự tóm tắt", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - 4 * HOUR);
    backend.fetchPapers.mockResolvedValue([]);
    backend.aiChat.mockImplementation(good);
    backend.savePapers.mockImplementationOnce(async () => {
      feed.stopFeed();
    });
    const c = ctx({ claude: true });
    await run(feed.refreshFeed(c));
    expect(feed.getFeed()).toMatchObject({ busy: "", hold: "stop" });
    await run(feed.digestMore(c));
    expect(backend.aiChat).not.toHaveBeenCalled();
  });

  it("lưu tóm tắt hỏng: phút sau thử lưu lại trước, chưa lưu được thì chưa hỏi AI thêm", async () => {
    const { backend, feed, ctx, run } = await open(twelve, NOW - MINUTE);
    backend.aiChat.mockImplementation(good);
    backend.savePapers.mockRejectedValue("database is locked");
    const c = ctx({ claude: true });
    const unsaved = "Chưa lưu được tóm tắt xuống máy, app sẽ thử lưu lại: database is locked";
    await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(1);
    expect(feed.getFeed().notes).toEqual([unsaved]);
    for (let minute = 0; minute < 3; minute++) await run(feed.digestMore(c));
    expect(backend.aiChat).toHaveBeenCalledTimes(1); // chưa lưu được thì không tốn thêm câu hỏi nào
    expect(backend.savePapers).toHaveBeenCalledTimes(4);
    expect(feed.getFeed()).toMatchObject({ busy: "", notes: [unsaved] });

    backend.savePapers.mockReset().mockResolvedValue(undefined);
    await run(feed.digestMore(c));
    expect(backend.savePapers.mock.calls[0][0]).toHaveLength(8); // tám tóm tắt đang nằm trong bộ nhớ được ghi trước
    expect(backend.aiChat).toHaveBeenCalledTimes(2);
    expect(feed.getFeed().papers.every((p) => !!p.vi)).toBe(true);
    expect(feed.getFeed().notes).toEqual([]);
  });
});
