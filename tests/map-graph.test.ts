// Bố cục của bản đồ: chỉ kiểm tra phần tính toán, không cần trình duyệt hay WebGL.

import { describe, expect, it } from "vitest";
import type { Brain, BrainNode, Branch, Group, NewsItem } from "../src/core/types";
import { AI_ID, buildGraph, FRAME_H, FRAME_W, leafSpots, LOOSE_NAME, MAP_LAYERS, NEWS_ID, OPEN_RADIUS, openOrder, openSpots, orbitPoint, RING, type GraphFrame, type GraphLeaf, type Layers } from "../src/modules/map/scene/graph";

const ALL: Layers = { doing: true, todo: true, done: true, idea: true, news: true };
const AI = ["Claude"];

const branch = (id: string, order = 0): Branch => ({ id, kind: "branch", name: id.toUpperCase(), meaning: "", color: order, keywords: [], order });
const group = (id: string, branchId: string): Group => ({ id, kind: "group", branchId, name: id, keywords: [] });
const node = (id: string, branchId: string, groupId: string | null, patch: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId, groupId, text: id, type: "Việc", status: 0, ...patch });
const news = (id: string, patch: Partial<NewsItem> = {}): NewsItem => ({ id, kind: "news", title: id, topic: "Paper", minutes: 5, source: "arXiv", read: false, ...patch });
const brainOf = (patch: Partial<Brain>): Brain => ({ branches: [], groups: [], nodes: [], news: [], ...patch });
const leafIds = (f: GraphFrame) => f.groups.flatMap((g) => g.leaves.map((l) => l.id));

/** Chỗ xa nhất mà các việc của một khung đi tới, khi mọi quỹ đạo quay hết một vòng. */
function extent(frame: GraphFrame): { x: number; y: number } {
  const p = new Float64Array(3), max = { x: 0, y: 0 };
  for (const g of frame.groups) {
    const plane = frame.planes[g.plane];
    for (let turn = 0; turn < Math.PI * 2; turn += 0.13) {
      orbitPoint(p, g.orbit, g.a + turn, plane.tiltX, plane.tiltZ);
      const gx = p[0], gy = p[1];
      for (const l of g.leaves) {
        orbitPoint(p, l.r, l.a + turn * 1.7, g.tiltX, g.tiltZ);
        max.x = Math.max(max.x, Math.abs(gx + p[0]));
        max.y = Math.max(max.y, Math.abs(gy + p[1]));
      }
    }
  }
  return max;
}

describe("bố cục bản đồ", () => {
  it("bộ não trống vẫn có News và Trạm AI", () => {
    const graph = buildGraph(brainOf({}), ALL, AI);
    expect(graph.frames.map((f) => f.id)).toEqual([NEWS_ID, AI_ID]);
    expect(graph.frames[0].groups).toEqual([]);
    expect(graph.frames.every((f) => f.percent === null)).toBe(true);
    expect(Number.isFinite(graph.ring) && Number.isFinite(graph.scale)).toBe(true);
  });

  it("giữ thứ tự nhánh, rồi tới News và Trạm AI, kèm phần trăm đã xong", () => {
    const nodes = [node("1", "b", null, { status: 2 }), node("2", "b", null), node("3", "b", null), node("4", "b", null, { type: "Ý tưởng", status: 2 }), node("5", "a", null, { status: 2 })];
    const graph = buildGraph(brainOf({ branches: [branch("b"), branch("a", 1), branch("c", 2)], nodes }), ALL, AI);
    expect(graph.frames.map((f) => f.id)).toEqual(["b", "a", "c", NEWS_ID, AI_ID]);
    expect(graph.frames.map((f) => f.percent)).toEqual([33, 100, 0, null, null]);
  });

  it("việc chưa có nhóm, hoặc nhóm đã bị xoá, nằm trong nhóm giả", () => {
    const nodes = [node("in", "b", "g"), node("free", "b", null), node("orphan", "b", "đã-xoá"), node("wrong", "b", "other")];
    const [frame] = buildGraph(brainOf({ branches: [branch("b"), branch("c", 1)], groups: [group("g", "b"), group("other", "c")], nodes }), ALL, AI).frames;
    expect(frame.groups.map((g) => g.name)).toEqual(["g", LOOSE_NAME]);
    expect(frame.groups[0].leaves.map((l) => l.id)).toEqual(["in"]);
    expect(frame.groups[1].itemId).toBeNull();
    expect(frame.groups[1].leaves.map((l) => l.id)).toEqual(["free", "orphan", "wrong"]);
  });

  it("không có việc lẻ thì không có nhóm giả", () => {
    const [frame] = buildGraph(brainOf({ branches: [branch("b")], groups: [group("g", "b")] }), ALL, AI).frames;
    expect(frame.groups.map((g) => g.id)).toEqual(["g"]);
  });

  it("tắt lớp nào thì chỉ loại đó biến mất", () => {
    const nodes = [node("todo", "b", "g"), node("doing", "b", "g", { status: 1 }), node("done", "b", "g", { status: 2 }), node("idea", "b", "g", { type: "Ý tưởng" })];
    const brain = brainOf({ branches: [branch("b")], groups: [group("g", "b")], nodes, news: [news("n")] });
    const seen = (patch: Partial<Layers>) => leafIds(buildGraph(brain, { ...ALL, ...patch }, AI).frames[0]);
    expect(seen({})).toEqual(["todo", "doing", "done", "idea"]);
    expect(seen({ doing: false })).toEqual(["todo", "done", "idea"]);
    expect(seen({ todo: false })).toEqual(["doing", "done", "idea"]);
    expect(seen({ done: false })).toEqual(["todo", "doing", "idea"]);
    expect(seen({ idea: false })).toEqual(["todo", "doing", "done"]);
    const off = buildGraph(brain, { doing: false, todo: false, done: false, idea: false, news: false }, AI);
    expect(off.frames.map((f) => f.id)).toEqual(["b", AI_ID]);
    expect(off.frames[0].groups.map((g) => g.id)).toEqual(["g"]);
    expect(off.frames[0].percent).toBe(33); // phần trăm là của dữ liệu, không phụ thuộc lớp đang hiện
  });

  it("bản đồ lúc mở không có việc đã xong, mỗi nhóm nhớ số việc đang ẩn", () => {
    const nodes = [
      node("todo", "b", "g"), node("xong", "b", "g", { status: 2 }), node("ý xong", "b", "g", { status: 2, type: "Ý tưởng" }),
      node("lẻ", "b", null), node("lẻ xong", "b", null, { status: 2 }), node("hết", "b", "h", { status: 2 }),
    ];
    const brain = brainOf({ branches: [branch("b")], groups: [group("g", "b"), group("h", "b")], nodes, news: [news("n")] });
    const [frame, newsFrame] = buildGraph(brain, MAP_LAYERS, AI).frames;
    expect(leafIds(frame)).toEqual(["todo", "lẻ"]);
    // Project xong hết ("h") đã được lưu trữ: rời bản đồ, task của nó không tính là đang ẩn ở đâu cả.
    expect(frame.groups.map((g) => [g.id, g.done])).toEqual([["g", 2], ["@loose:b", 1]]);
    expect(frame.percent).toBe(60); // 3 trên 5 việc đã xong, việc ẩn vẫn tính
    expect(leafIds(newsFrame)).toEqual(["n"]);
  });

  it("việc lẻ đã xong không tự dựng ra nhóm giả", () => {
    const brain = brainOf({ branches: [branch("b")], nodes: [node("xong", "b", null, { status: 2 })] });
    expect(buildGraph(brain, MAP_LAYERS, AI).frames[0].groups).toEqual([]);
  });

  it("lớp đã xong đang bật thì không có gì bị tính là ẩn", () => {
    const brain = brainOf({ branches: [branch("b")], groups: [group("g", "b")], nodes: [node("xong", "b", "g", { status: 2 }), node("mở", "b", "g"), node("lẻ xong", "b", null, { status: 2 })] });
    expect(buildGraph(brain, ALL, AI).frames[0].groups.map((g) => [g.leaves.length, g.done])).toEqual([[2, 0], [1, 0]]);
  });

  it("project đã xong hết rời bản đồ, kể cả khi lớp đã xong đang bật", () => {
    const nodes = [node("a", "b", "xong", { status: 2 }), node("b", "b", "xong", { status: 2 }), node("c", "b", "dở", { status: 2 }), node("d", "b", "dở"), node("lẻ", "b", null)];
    const brain = brainOf({ branches: [branch("b")], groups: [group("xong", "b"), group("dở", "b"), group("trống", "b")], nodes });
    for (const layers of [ALL, MAP_LAYERS]) {
      const [frame] = buildGraph(brain, layers, AI).frames;
      expect(frame.groups.map((g) => g.id)).toEqual(["dở", "trống", "@loose:b"]); // project chưa có task nào thì chưa đóng
      expect(leafIds(frame)).not.toContain("a");
      expect(frame.groups.at(-1)!.done).toBe(0); // task của project đã đóng không rơi vào nhóm giả
      expect(frame.percent).toBe(60); // phần trăm của nhánh vẫn tính chúng
    }
  });

  it("News chỉ có chủ đề còn bài chưa đọc", () => {
    const brain = brainOf({ news: [news("p"), news("t", { topic: "Tin tức", read: true }), news("k", { topic: "Khác" })] });
    const frame = buildGraph(brain, ALL, AI).frames[0];
    expect(frame.groups.map((g) => g.name)).toEqual(["Paper", "Khác"]);
    expect(leafIds(frame)).toEqual(["p", "k"]);
  });

  it("mỗi model là một nhóm, trùng tên vẫn tách riêng", () => {
    const frame = buildGraph(brainOf({}), ALL, ["Claude (chưa gắn)", "Qwen", "Qwen"]).frames.at(-1)!;
    expect(frame.groups.map((g) => g.name)).toEqual(["Claude (chưa gắn)", "Qwen", "Qwen"]);
    expect(new Set(frame.groups.map((g) => g.id)).size).toBe(3);
  });

  it.each([
    ["300 việc trong một nhóm", 1, 300],
    ["300 việc chia hai nhóm", 2, 300],
    ["300 việc chia tám nhóm", 8, 300],
    ["40 nhóm", 40, 200],
  ])("%s vẫn nằm trong khung", (_name, groupCount, count) => {
    const groups = Array.from({ length: groupCount }, (_, i) => group("g" + i, "b"));
    const nodes = Array.from({ length: count }, (_, i) => node("n" + i, "b", "g" + (i % groupCount)));
    const [frame] = buildGraph(brainOf({ branches: [branch("b")], groups, nodes }), ALL, AI).frames;
    expect(leafIds(frame)).toHaveLength(count);
    const { x, y } = extent(frame);
    expect(x).toBeGreaterThan(0); // NaN cũng trượt ở đây
    expect(x).toBeLessThan(FRAME_W);
    expect(y).toBeLessThan(FRAME_H);
    for (const g of frame.groups) {
      expect(g.size).toBeGreaterThan(0.3);
      for (const v of [g.a, g.orbit, g.reach, g.size, g.tiltX, g.tiltZ, g.figure, ...g.rings, ...g.leaves.flatMap((l) => [l.r, l.a])]) expect(Number.isFinite(v)).toBe(true);
    }
  });

  it("các việc cùng nhóm không trùng chỗ", () => {
    const { spots } = leafSpots(120, 46);
    let nearest = Infinity;
    for (let i = 0; i < spots.length; i++) {
      for (let j = 0; j < i; j++) nearest = Math.min(nearest, Math.hypot(spots[i].r * Math.cos(spots[i].a) - spots[j].r * Math.cos(spots[j].a), spots[i].r * Math.sin(spots[i].a) - spots[j].r * Math.sin(spots[j].a)));
    }
    expect(nearest).toBeGreaterThan(2);
  });

  it("thêm một việc thì mọi thứ khác đứng yên", () => {
    const branches = [branch("b"), branch("c", 1)], groups = [group("g", "b"), group("h", "b"), group("k", "c")];
    const nodes = Array.from({ length: 9 }, (_, i) => node("n" + i, i % 3 ? "b" : "c", i % 3 === 0 ? "k" : i % 3 === 1 ? "g" : "h"));
    const before = buildGraph(brainOf({ branches, groups, nodes }), ALL, AI);
    const after = buildGraph(brainOf({ branches, groups, nodes: [...nodes, node("mới", "b", "g")] }), ALL, AI);
    const added = after.frames[0].groups[0].leaves.pop();
    expect(added?.id).toBe("mới");
    expect(after.ring).toBe(before.ring);
    // Phần trăm được phép đổi, vì tổng số việc đã đổi.
    expect(after.frames.map((f) => ({ ...f, percent: null }))).toEqual(before.frames.map((f) => ({ ...f, percent: null })));
  });

  it("đông nhánh thì vòng rộng ra và khung nhỏ lại, hai khung cạnh nhau không đè lên nhau", () => {
    for (let count = 0; count <= 14; count++) {
      const graph = buildGraph(brainOf({ branches: Array.from({ length: count }, (_, i) => branch("b" + i, i)) }), ALL, AI);
      const n = graph.frames.length;
      expect(n).toBe(count + 2);
      expect(graph.ring).toBeGreaterThanOrEqual(RING);
      if (n > 2) expect(2 * graph.ring * Math.sin(Math.PI / n)).toBeGreaterThan(2 * FRAME_W * graph.scale);
      expect(new Set(graph.frames.map((f) => (Math.cos(f.a) * 1000).toFixed(3) + (Math.sin(f.a) * 1000).toFixed(3))).size).toBe(n);
    }
  });
});

describe("nhóm đang mở", () => {
  const leaf = (id: string, kind: GraphLeaf["kind"]): GraphLeaf => ({ id, itemId: id, name: id, note: "", brief: "", kind, r: 0, a: 0 });
  const ids = (leaves: GraphLeaf[]) => leaves.map((l) => l.id);

  it("mỗi việc có một chỗ riêng nằm trong vòng, đông bao nhiêu cũng vậy", () => {
    for (const count of [0, 1, 2, 5, 13, 14, 15, 40, 300]) {
      const spots = openSpots(count);
      expect(spots).toHaveLength(count);
      expect(new Set(spots.map((s) => `${s.x.toFixed(3)},${s.y.toFixed(3)}`)).size).toBe(count);
      for (const s of spots) expect(Math.hypot(s.x, s.y)).toBeLessThanOrEqual(OPEN_RADIUS + 1e-6);
    }
  });

  it("việc có tên đứng ở vòng ngoài, tên cùng một bên cách nhau đủ xa để không đè lên nhau", () => {
    for (const count of [2, 7, 14, 60]) {
      const named = openSpots(count).filter((s) => s.named);
      expect(named.length).toBe(Math.min(count, 14));
      for (const side of [1, -1]) {
        const rows = named.filter((s) => s.side === side).map((s) => s.y);
        for (const s of named) expect(Math.sign(s.x)).toBe(s.side);
        for (let i = 1; i < rows.length; i++) expect(rows[i - 1] - rows[i]).toBeGreaterThan(14);
      }
    }
  });

  it("đang làm đứng đầu, đã xong đứng cuối, cùng loại thì giữ thứ tự cũ", () => {
    const leaves = [leaf("xong", "done"), leaf("a", "todo"), leaf("ý", "idea"), leaf("b", "todo"), leaf("làm", "doing")];
    expect(ids(openOrder(leaves))).toEqual(["làm", "a", "b", "ý", "xong"]);
    expect(ids(leaves)).toEqual(["xong", "a", "ý", "b", "làm"]);
  });

  it("đổi trạng thái thì việc đứng yên, việc mới vào sau", () => {
    const before = ["làm", "a", "b"];
    const now = [leaf("mới", "doing"), leaf("a", "todo"), leaf("b", "doing"), leaf("làm", "done")];
    expect(ids(openOrder(now, before))).toEqual(["làm", "a", "b", "mới"]);
  });

  it("tóm tắt dài được cắt ngắn cho ô chữ khi rê chuột, trống thì để trống", () => {
    const nodes = [node("dài", "b", "g", { summary: "từ  \n".repeat(200) }), node("không", "b", "g")];
    const [frame] = buildGraph(brainOf({ branches: [branch("b")], groups: [group("g", "b")], nodes }), ALL, AI).frames;
    const [long, none] = frame.groups[0].leaves;
    expect(long.brief.length).toBeLessThanOrEqual(160);
    expect(long.brief).toMatch(/^từ từ .*…$/);
    expect(none.brief).toBe("");
  });
});
