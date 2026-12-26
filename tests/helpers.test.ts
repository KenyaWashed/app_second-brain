// Test các hàm nhỏ dùng chung trong src/core/helpers.ts: hình của nhánh, dấu trạng thái,
// phần trăm đã xong, đường dẫn, tên hiển thị, lọc link và lưu kết quả xếp nhánh.
//

import { afterEach, describe, expect, it, vi } from "vitest";
import { openExternal } from "../src/core/backend";
import { archivedGroupIds, branchPercent, branchProgress, branchShape, findOrCreateGroup, itemPath, itemShape, itemTitle, itemsFromRoute, leafKind, safeUrl } from "../src/core/helpers";
import { AI_SHAPE, BRANCH_SHAPES, CORE_SHAPE, NEWS_SHAPE } from "../src/core/types";
import type { Brain, Branch, BrainNode, Group, NewsItem, NodeStatus, RouteResult } from "../src/core/types";

const branch = (id: string, patch: Partial<Branch> = {}): Branch => ({ id, kind: "branch", name: id.toUpperCase(), meaning: "", color: 0, keywords: [], order: 0, ...patch });
const group = (id: string, branchId: string, name: string): Group => ({ id, kind: "group", branchId, name, keywords: [] });
const task = (id: string, branchId: string, status: NodeStatus, patch: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId, groupId: null, text: "Việc " + id, type: "Việc", status, ...patch });
const article: NewsItem = { id: "t1", kind: "news", title: "Bài về model nhỏ", topic: "Paper", minutes: 5, source: "arXiv", read: false };
const brainOf = (patch: Partial<Brain>): Brain => ({ branches: [], groups: [], nodes: [], news: [], ...patch });

describe("branchShape", () => {
  it("lấy đúng hình theo chỉ số", () => {
    BRANCH_SHAPES.forEach((shape, i) => expect(branchShape(branch("a", { color: i }))).toBe(shape));
  });

  it("chỉ số âm hoặc vượt bảng thì quay vòng", () => {
    const n = BRANCH_SHAPES.length;
    expect(branchShape(branch("a", { color: -1 }))).toBe(BRANCH_SHAPES[n - 1]);
    expect(branchShape(branch("a", { color: -n }))).toBe(BRANCH_SHAPES[0]);
    expect(branchShape(branch("a", { color: -n - 2 }))).toBe(BRANCH_SHAPES[n - 2]);
    expect(branchShape(branch("a", { color: n }))).toBe(BRANCH_SHAPES[0]);
    expect(branchShape(branch("a", { color: n * 1_000_000 + 3 }))).toBe(BRANCH_SHAPES[3]);
  });

  it("thiếu nhánh hoặc chỉ số hỏng thì dùng hình đầu tiên", () => {
    expect(branchShape(undefined)).toBe(BRANCH_SHAPES[0]);
    for (const color of [undefined, null, NaN, Infinity, 2.5]) {
      expect(branchShape(branch("a", { color: color as number }))).toBe(BRANCH_SHAPES[0]);
    }
  });

  it("không có hai hình nào giống nhau, vì người dùng nhận ra nhánh bằng hình", () => {
    const all = [...BRANCH_SHAPES, NEWS_SHAPE, AI_SHAPE, CORE_SHAPE].map((s) => `${s.corners}-${s.round}`);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe("itemShape", () => {
  const brain = brainOf({ branches: [branch("a", { color: 1 }), branch("b", { color: 4 })] });

  it("nhóm và việc lấy hình của nhánh chứa nó, tin lấy hình của News", () => {
    expect(itemShape(brain.branches[1], brain)).toBe(BRANCH_SHAPES[4]);
    expect(itemShape(group("g", "b", "Nhóm"), brain)).toBe(BRANCH_SHAPES[4]);
    expect(itemShape(task("n", "a", 0), brain)).toBe(BRANCH_SHAPES[1]);
    expect(itemShape(article, brain)).toBe(NEWS_SHAPE);
  });

  it("việc của nhánh đã xoá vẫn có hình", () => {
    expect(itemShape(task("n", "đã-xoá", 0), brain)).toBe(BRANCH_SHAPES[0]);
  });
});

describe("leafKind", () => {
  it.each([
    [0, "Việc", "todo"],
    [1, "Việc", "doing"],
    [2, "Việc", "done"],
    [0, "Ý tưởng", "idea"],
    [1, "Ý tưởng", "doing"],
    [2, "Ý tưởng", "done"],
  ] as const)("trạng thái %i, loại %s là %s", (status, type, expected) => {
    expect(leafKind({ status, type })).toBe(expected);
  });
});

describe("branchPercent và branchProgress", () => {
  it("nhánh chưa có việc nào là 0, không phải NaN", () => {
    const brain = brainOf({ branches: [branch("a")] });
    expect(branchPercent(brain, "a")).toBe(0);
    expect(branchPercent(brain, "không-có")).toBe(0);
    expect(branchProgress(brain, "a")).toEqual({ done: 0, total: 0 });
  });

  it("ý tưởng không tính là việc, kể cả ý tưởng đã xong", () => {
    const ideas = [task("1", "a", 2, { type: "Ý tưởng" }), task("2", "a", 0, { type: "Ý tưởng" })];
    expect(branchPercent(brainOf({ nodes: ideas }), "a")).toBe(0);
    expect(branchPercent(brainOf({ nodes: [...ideas, task("3", "a", 2)] }), "a")).toBe(100);
  });

  it("chỉ đếm việc đã xong của đúng nhánh, làm tròn thành số nguyên", () => {
    const nodes = [task("1", "a", 2), task("2", "a", 1), task("3", "a", 0), task("4", "b", 2), task("5", "b", 2), task("6", "b", 0)];
    const brain = brainOf({ nodes });
    expect(branchProgress(brain, "a")).toEqual({ done: 1, total: 3 });
    expect(branchPercent(brain, "a")).toBe(33);
    expect(branchPercent(brain, "b")).toBe(67);
  });
});

describe("itemPath và itemTitle", () => {
  const research = branch("r", { name: "Research" });
  const e2d = group("g", "r", "E2D");
  const brain = brainOf({ branches: [research], groups: [e2d] });

  it("mỗi loại item có đường dẫn riêng", () => {
    expect(itemPath(research, brain)).toBe("Research");
    expect(itemPath(e2d, brain)).toBe("Research");
    expect(itemPath(task("n", "r", 0, { groupId: "g" }), brain)).toBe("Research › E2D");
    expect(itemPath(article, brain)).toBe("News › Paper");
  });

  it("việc không có nhóm, hoặc nhóm đã xoá, chỉ hiện tên nhánh", () => {
    expect(itemPath(task("n", "r", 0), brain)).toBe("Research");
    expect(itemPath(task("n", "r", 0, { groupId: "đã-xoá" }), brain)).toBe("Research");
  });

  it("nhánh đã xoá thì hiện dấu hỏi thay vì lỗi", () => {
    expect(itemPath(task("n", "đã-xoá", 0), brain)).toBe("?");
    expect(itemPath(group("x", "đã-xoá", "Nhóm lạc"), brain)).toBe("?");
  });

  it("mỗi loại item có tên hiển thị riêng", () => {
    expect(itemTitle(research)).toBe("Research");
    expect(itemTitle(e2d)).toBe("E2D");
    expect(itemTitle(task("n", "r", 0, { text: "Chạy BoolQ" }))).toBe("Chạy BoolQ");
    expect(itemTitle(article)).toBe("Bài về model nhỏ");
  });
});

describe("safeUrl", () => {
  it.each([
    "http://example.com",
    "https://example.com/a?b=1#c",
    "HTTPS://EXAMPLE.COM",
    "HttP://example.com",
  ])("giữ nguyên %s", (url) => {
    expect(safeUrl(url)).toBe(url);
  });

  it.each([
    ["javascript:", "javascript:alert(1)"],
    ["javascript: viết hoa", "JavaScript:alert(1)"],
    ["javascript: có dấu cách ở đầu", " javascript:alert(1)"],
    ["javascript: giấu link thật phía sau", "javascript:alert(1)//https://example.com"],
    ["javascript: giấu link thật ở dòng sau", "javascript:alert(1)\nhttps://example.com"],
    ["data:", "data:text/html,<script>alert(1)</script>"],
    ["vbscript:", "vbscript:msgbox(1)"],
    ["file:", "file:///C:/Windows"],
    ["ftp:", "ftp://example.com"],
    ["thiếu giao thức", "example.com"],
    ["link bắt đầu bằng //", "//example.com"],
    ["thiếu một dấu gạch chéo", "https:/example.com"],
    ["có dấu cách ở đầu", " https://example.com"],
    ["có chữ dính trước", "xhttps://example.com"],
    ["chuỗi rỗng", ""],
  ])("bỏ link %s", (_name, url) => {
    expect(safeUrl(url)).toBeNull();
  });

  it("không có link thì trả null", () => {
    expect(safeUrl(undefined)).toBeNull();
  });

  describe("mở link", () => {
    afterEach(() => void vi.unstubAllGlobals());

    /** Mở một link bằng openExternal rồi trả về những link mà trình duyệt nhận được. */
    async function opened(url: string): Promise<unknown[]> {
      const open = vi.fn();
      vi.stubGlobal("window", { open });
      await openExternal(url);
      return open.mock.calls.map((call) => call[0]);
    }

    it("mở link thường, không mở javascript:", async () => {
      expect(await opened("https://example.com")).toEqual(["https://example.com"]);
      expect(await opened("javascript:alert(1)")).toEqual([]);
    });

    // openExternal phân biệt chữ hoa còn safeUrl thì không, nên nút mở link hiện ra mà bấm không có gì xảy ra.
    it("link đã qua safeUrl thì luôn mở được", async () => {
      expect(await opened("HTTPS://EXAMPLE.COM")).toEqual(["HTTPS://EXAMPLE.COM"]);
    });
  });
});

describe("findOrCreateGroup", () => {
  const brain = brainOf({ branches: [branch("a"), branch("b")], groups: [group("g1", "a", "Báo cáo")] });

  it("dùng lại nhóm cùng tên, không phân biệt hoa thường và dấu cách thừa", () => {
    expect(findOrCreateGroup(brain, "a", "  bÁO CÁO ")).toEqual({ group: brain.groups[0], created: [] });
  });

  it("nhóm cùng tên ở nhánh khác thì không dùng chung", () => {
    const { group: made, created } = findOrCreateGroup(brain, "b", "Báo cáo", "đã deploy");
    expect(made).toMatchObject({ kind: "group", branchId: "b", name: "Báo cáo", keywords: ["báo cáo"], deploy: "đã deploy" });
    expect(made?.id).not.toBe("g1");
    expect(created).toEqual([made]);
  });

  it.each([null, undefined, "", "   "])("tên nhóm trống (%j) thì không tạo nhóm", (name) => {
    expect(findOrCreateGroup(brain, "a", name)).toEqual({ group: null, created: [] });
  });
});

describe("itemsFromRoute", () => {
  const brain = brainOf({ branches: [branch("a"), branch("b")] });
  const route: RouteResult = { target: "node", branchId: "b", groupName: "Mới", title: "Việc mới", type: "Việc", confidence: 80, why: "", by: "từ khoá" };

  it("nhóm chưa có thì được lưu trước, việc trỏ vào đúng nhóm đó", () => {
    const [made, node, ...rest] = itemsFromRoute(route, brain);
    expect(rest).toEqual([]);
    expect(made).toMatchObject({ kind: "group", branchId: "b", name: "Mới" });
    expect(node).toMatchObject({ kind: "node", branchId: "b", groupId: made.id, text: "Việc mới", status: 0 });
  });

  it("không có nhánh thì vào nhánh đầu tiên", () => {
    expect(itemsFromRoute({ ...route, branchId: undefined, groupName: null }, brain)).toEqual([expect.objectContaining({ kind: "node", branchId: "a", groupId: null })]);
  });

  it("bài đọc thành tin chưa đọc, giữ link và nguồn", () => {
    const [news, ...rest] = itemsFromRoute({ ...route, target: "news", topic: "Paper", url: "https://arxiv.org/abs/1", source: "arxiv.org" }, brain);
    expect(rest).toEqual([]);
    expect(news).toMatchObject({ kind: "news", title: "Việc mới", topic: "Paper", url: "https://arxiv.org/abs/1", source: "arxiv.org", read: false });
  });

  it("deadline đặt trong thẻ nháp theo việc vào bộ não, tin thì không có deadline", () => {
    const due = "2026-12-30";
    expect(itemsFromRoute({ ...route, due }, brain).at(-1)).toMatchObject({ kind: "node", due });
    expect(itemsFromRoute({ ...route, due, target: "news" }, brain)[0]).not.toHaveProperty("due");
  });

  it("bài đọc thiếu chủ đề và nguồn thì có giá trị thay thế", () => {
    expect(itemsFromRoute({ ...route, target: "news" }, brain)[0]).toMatchObject({ topic: "Khác", source: "tự thêm" });
  });
});

describe("archivedGroupIds", () => {
  const b = branch("a");
  const groups = [group("g1", "a", "Xong hết"), group("g2", "a", "Còn dở"), group("g3", "a", "Trống")];

  it("project có nút và mọi nút đã xong thì đóng", () => {
    const nodes = [task("1", "a", 2, { groupId: "g1" }), task("2", "a", 2, { groupId: "g1" }), task("3", "a", 2, { groupId: "g2" }), task("4", "a", 1, { groupId: "g2" })];
    expect([...archivedGroupIds(brainOf({ branches: [b], groups, nodes }))]).toEqual(["g1"]);
  });

  it("project trống không đóng, ý tưởng chưa làm giữ project mở", () => {
    const nodes = [task("1", "a", 2, { groupId: "g1" }), task("2", "a", 0, { groupId: "g1", type: "Ý tưởng" })];
    expect(archivedGroupIds(brainOf({ branches: [b], groups, nodes })).size).toBe(0);
  });

  it("thêm một task chưa xong thì project mở lại", () => {
    const done = [task("1", "a", 2, { groupId: "g1" })];
    expect(archivedGroupIds(brainOf({ groups, nodes: done })).has("g1")).toBe(true);
    expect(archivedGroupIds(brainOf({ groups, nodes: [...done, task("2", "a", 0, { groupId: "g1" })] })).has("g1")).toBe(false);
  });
});
