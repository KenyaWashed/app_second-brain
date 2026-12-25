// Test phần tính toán của trang Cây: dựng cây, chia hai bên, xếp chỗ, dời nút, cắt chữ.

import { describe, expect, it } from "vitest";
import { buildSeedItems } from "../src/core/seed";
import type { Brain, BrainNode, Branch, Group, NewsItem, Topic } from "../src/core/types";
import { applyOffsets, buildTree, clip, countLeaves, layout, linkPath, parseOffsets, ROOT, ROOT_RADIUS, ROW, ROW_NARROW, splitSides, type LayoutOptions, type TreeNode } from "../src/modules/tree/layout";

const EMPTY: Brain = { branches: [], groups: [], nodes: [], news: [] };
const NONE = new Set<string>();
const measure = (text: string) => text.length * 7;
const wide: LayoutOptions = { width: 1470, narrow: false, measure };
const phone: LayoutOptions = { width: 390, narrow: true, measure };

const branch = (id: string, order = 0): Branch => ({ id, kind: "branch", name: id.toUpperCase(), meaning: "", color: order, keywords: [], order });
const group = (id: string, branchId: string, deploy: Group["deploy"] = null): Group => ({ id, kind: "group", branchId, name: id, keywords: [], deploy });
const task = (id: string, branchId: string, groupId: string | null, extra: Partial<BrainNode> = {}): BrainNode => ({ id, kind: "node", branchId, groupId, text: "Việc " + id, type: "Việc", status: 0, ...extra });
const news = (id: string, topic: Topic, read = false): NewsItem => ({ id, kind: "news", title: "Bài " + id, topic, minutes: 5, source: "", read });

/** Bộ não mẫu của app, tách theo loại. */
function seedBrain(): Brain {
  const items = buildSeedItems();
  return {
    branches: items.filter((it) => it.kind === "branch"),
    groups: items.filter((it) => it.kind === "group"),
    nodes: items.filter((it) => it.kind === "node"),
    news: items.filter((it) => it.kind === "news"),
  };
}

/** Bộ não lớn: nhiều nhánh, mỗi nhánh vài nhóm và vài việc rời. */
function bigBrain(): Brain {
  const brain: Brain = { branches: [], groups: [], nodes: [], news: [] };
  for (let b = 0; b < 9; b++) {
    brain.branches.push(branch("b" + b, b));
    for (let g = 0; g < 4; g++) {
      brain.groups.push(group(`b${b}g${g}`, "b" + b));
      for (let n = 0; n < (b * 3 + g) % 9; n++) brain.nodes.push(task(`b${b}g${g}n${n}`, "b" + b, `b${b}g${g}`));
    }
    brain.nodes.push(task(`b${b}x`, "b" + b, null), task(`b${b}y`, "b" + b, null));
  }
  return brain;
}

const find = (roots: TreeNode[], key: string) => roots.find((r) => r.key === key)!;

describe("buildTree", () => {
  it("bộ não trống chỉ còn nhánh News không có con", () => {
    const roots = buildTree(EMPTY);
    expect(roots.map((r) => r.key)).toEqual(["news"]);
    expect(roots[0].kids).toEqual([]);
    expect(roots[0].note).toBe("0");
  });

  it("việc không thuộc nhóm nào nối thẳng vào nhánh, đứng sau các nhóm", () => {
    const roots = buildTree({ ...EMPTY, branches: [branch("a")], groups: [group("g", "a")], nodes: [task("roi", "a", null), task("trong", "a", "g")] });
    expect(find(roots, "a").kids.map((k) => k.key)).toEqual(["g", "roi"]);
    expect(find(roots, "a").kids[0].kids.map((k) => k.key)).toEqual(["trong"]);
  });

  it("việc trỏ tới nhóm đã xoá vẫn hiện dưới nhánh", () => {
    const roots = buildTree({ ...EMPTY, branches: [branch("a")], nodes: [task("mo-coi", "a", "nhom-da-xoa")] });
    expect(find(roots, "a").kids.map((k) => k.key)).toEqual(["mo-coi"]);
  });

  it("lá mang đúng dấu trạng thái, nhóm mang ghi chú deploy, nhánh mang hình", () => {
    const nodes = [task("1", "a", "g", { status: 1 }), task("2", "a", "g", { status: 2 }), task("3", "a", "g", { type: "Ý tưởng" }), task("4", "a", "g")];
    const a = find(buildTree({ ...EMPTY, branches: [branch("a", 4)], groups: [group("g", "a", "đã deploy")], nodes }), "a");
    expect(a.shape).toEqual({ corners: 4, round: false });
    expect(a.kids[0].note).toBe("đã deploy");
    expect(a.kids[0].kids.map((k) => k.kind)).toEqual(["doing", "done", "idea", "todo"]);
  });

  it("News chỉ có chủ đề còn bài chưa đọc", () => {
    const root = find(buildTree({ ...EMPTY, news: [news("1", "Paper", true), news("2", "Tin tức"), news("3", "Tin tức", true), news("4", "Khác")] }), "news");
    expect(root.kids.map((k) => k.key)).toEqual(["topic:Tin tức", "topic:Khác"]);
    expect(root.kids.flatMap((k) => k.kids.map((n) => n.key))).toEqual(["2", "4"]);
    expect(root.note).toBe("2");
  });
});

describe("splitSides", () => {
  it("giữ thứ tự và hai bên lệch nhau không quá một nhánh", () => {
    for (const brain of [seedBrain(), bigBrain()]) {
      const roots = buildTree(brain);
      const [left, right] = splitSides(roots);
      expect([...left, ...right]).toEqual(roots);
      const rows = (list: TreeNode[]) => list.reduce((sum, r) => sum + Math.max(1, countLeaves(r)) + 1, 0);
      expect(Math.abs(rows(left) - rows(right))).toBeLessThanOrEqual(Math.max(...roots.map((r) => rows([r]))));
    }
  });

  it("không có nhánh, một nhánh, hai nhánh", () => {
    const roots = buildTree({ ...EMPTY, branches: [branch("a")] });
    expect(splitSides([])).toEqual([[], []]);
    expect(splitSides(roots.slice(1))).toEqual([[], roots.slice(1)]);
    expect(splitSides(roots).map((s) => s.length)).toEqual([1, 1]);
  });
});

describe("layout", () => {
  it.each([["rộng", wide], ["hẹp", phone]])("khung %s: không nút nào trùng chỗ, hai lá cùng cột cách nhau ít nhất một hàng", (_, options) => {
    for (const brain of [seedBrain(), bigBrain()]) {
      const { placed } = layout(buildTree(brain), NONE, options);
      expect(new Set(placed.map((p) => `${p.x},${p.y}`)).size).toBe(placed.length);
      const row = options.narrow ? ROW_NARROW : ROW;
      for (const side of [-1, 1]) {
        const ys = placed.filter((p) => p.side === side && p.node.type === "leaf").map((p) => p.y).sort((a, b) => a - b);
        for (let i = 1; i < ys.length; i++) expect(ys[i] - ys[i - 1]).toBeGreaterThanOrEqual(row - 1);
      }
    }
  });

  it.each([1000, 1200, 1470, 2000])("khung rộng %i: mọi chữ nằm trong khung và không đè cột sau", (width) => {
    const roots = buildTree({ ...seedBrain(), branches: seedBrain().branches.map((b, i) => (i ? b : { ...b, name: "Một nhánh có cái tên dài hơn hẳn các nhánh khác" })) });
    const { placed } = layout(roots, NONE, { ...wide, width });
    for (const p of placed) {
      expect(Math.abs(p.x) + p.length).toBeLessThanOrEqual(width / 2);
      expect(Math.sign(p.x)).toBe(p.side);
      const parent = placed.find((q) => q.node.key === p.parentKey);
      expect(Math.abs(p.x)).toBeGreaterThan(parent ? Math.abs(parent.x) + parent.toggleAt : ROOT_RADIUS);
    }
  });

  it("cột nhóm chật thì bỏ ghi chú deploy trước khi cắt tên", () => {
    const roots = buildTree(seedBrain()), at = (width: number) => layout(roots, NONE, { ...wide, width }).placed.find((p) => p.node.label === "Prompt")!;
    expect(at(1470)).toMatchObject({ label: "Prompt", note: "chưa deploy" });
    expect(at(1000)).toMatchObject({ label: "Prompt", note: "" });
  });

  it("khung hẹp: mọi nút nằm gọn trong 390px, một cột từ trên xuống", () => {
    const { placed, height } = layout(buildTree(seedBrain()), NONE, phone);
    placed.forEach((p, i) => {
      expect(p.x + p.length).toBeLessThanOrEqual(390);
      if (i) expect(p.y).toBeGreaterThan(placed[i - 1].y);
    });
    expect(height).toBeGreaterThan(placed[placed.length - 1].y);
  });

  it("nhánh đang gập ẩn hết con cháu, các nhánh khác giữ nguyên bên", () => {
    const roots = buildTree(seedBrain());
    const open = layout(roots, NONE, wide).placed, shut = layout(roots, new Set(["research"]), wide).placed;
    expect(shut.some((p) => p.node.key === "research")).toBe(true);
    expect(shut.some((p) => p.parentKey === "research")).toBe(false);
    expect(shut.length).toBe(open.length - 3 - countLeaves(find(roots, "research")));
    for (const p of shut) expect(p.side).toBe(open.find((q) => q.node.key === p.node.key)!.side);
  });

  it("cha luôn đứng trước con trong danh sách", () => {
    const seen = new Set([ROOT]);
    for (const p of layout(buildTree(bigBrain()), NONE, wide).placed) {
      expect(seen.has(p.parentKey)).toBe(true);
      seen.add(p.node.key);
    }
  });

  it("bộ não trống vẫn xếp được ở cả hai khung", () => {
    for (const options of [wide, phone]) {
      const { placed, height } = layout(buildTree(EMPTY), NONE, options);
      expect(placed.map((p) => p.node.key)).toEqual(["news"]);
      expect(Number.isFinite(height) && height > 0).toBe(true);
    }
  });
});

describe("dời nút", () => {
  const roots = buildTree(seedBrain());

  it("dời một nhánh thì con cháu đi theo, nhánh khác đứng yên", () => {
    const shape = layout(roots, NONE, wide), at = applyOffsets(shape, { "wide:job": { dx: 30, dy: -10 } });
    for (const p of shape.placed) {
      const top = p.depth === 1 ? p.node.key : p.depth === 2 ? p.parentKey : shape.placed.find((q) => q.node.key === p.parentKey)!.parentKey;
      const moved = top === "job" ? { x: p.x + 30, y: p.y - 10 } : { x: p.x, y: p.y };
      expect(at.get(p.node.key)).toEqual(moved);
    }
  });

  it("chỗ kéo lưu từ sơ đồ cũ (không có tiền tố) bị bỏ qua", () => {
    const shape = layout(roots, NONE, wide), job = shape.placed.find((p) => p.node.key === "job")!;
    expect(applyOffsets(shape, { job: { dx: -300, dy: 200 } }).get("job")).toEqual({ x: job.x, y: job.y });
  });

  it("chỗ kéo ở khung rộng không làm lệch khung hẹp", () => {
    const shape = layout(roots, NONE, phone), first = shape.placed[0];
    expect(applyOffsets(shape, { "wide:job": { dx: 30, dy: 5 } }).get(first.node.key)).toEqual({ x: first.x, y: first.y });
    expect(applyOffsets(shape, { "narrow:job": { dx: 30, dy: 5 } }).get(first.node.key)).toEqual({ x: first.x + 30, y: first.y + 5 });
  });

  it("dữ liệu lưu bị hỏng thì bỏ qua", () => {
    expect(parseOffsets(null)).toEqual({});
    expect(parseOffsets("null")).toEqual({});
    expect(parseOffsets("{hỏng")).toEqual({});
    expect(parseOffsets('{"a":{"dx":1,"dy":2},"b":null,"c":{"dx":"x","dy":1}}')).toEqual({ a: { dx: 1, dy: 2 } });
  });

  it("đường nối đi từ nút cha ra phía ngoài rồi vào đúng nút con", () => {
    const shape = layout(roots, NONE, wide), job = shape.placed[0];
    expect(linkPath(shape.root, undefined, job, job.side, false)).toBe(`M${10 - ROOT_RADIUS} 0H${-ROOT_RADIUS - 14}V${job.y}H${job.x}`);
  });
});

describe("clip", () => {
  it("giữ nguyên khi vừa, thêm ba chấm khi dài, không vượt quá bề rộng", () => {
    expect(clip("Job", 100, measure)).toBe("Job");
    const cut = clip("Ghép chuyên gia trong không gian trọng số", 100, measure);
    expect(cut.endsWith("…")).toBe(true);
    expect(measure(cut)).toBeLessThanOrEqual(100);
  });
});
