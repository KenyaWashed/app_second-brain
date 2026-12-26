// Bộ não mẫu cho người mới (src/core/seed.ts): dựng, nạp đúng lúc, xoá mà không mất mục của người dùng.

import { describe, expect, it } from "vitest";
import { archivedGroupIds } from "../src/core/helpers";
import { buildSeedItems, clearSamples, ownItems, shouldSeed } from "../src/core/seed";
import { changesBetween, splitItems } from "../src/core/store";
import type { BrainNode, Item } from "../src/core/types";
import { fixtureItems } from "./fixtures/brain";

const TODAY = "2026-12-26";

/** Số ngẫu nhiên lặp lại được, để test hỏng thì chạy lại vẫn hỏng y như vậy. */
function randomFrom(seed: number): () => number {
  let state = seed;
  return () => (state = (state * 16807) % 2147483647) / 2147483647;
}

const many = Array.from({ length: 60 }, (_, i) => buildSeedItems(TODAY, randomFrom(i + 1)));

describe("buildSeedItems", () => {
  it("đúng số nhánh, project, task và tin", () => {
    for (const items of many) {
      const { branches, groups, nodes, news } = splitItems(items);
      expect(branches.length).toBeGreaterThanOrEqual(4);
      expect(branches.length).toBeLessThanOrEqual(7);
      for (const b of branches) expect([2, 3]).toContain(groups.filter((g) => g.branchId === b.id).length);
      for (const g of groups) expect([1, 2, 3, 4]).toContain(nodes.filter((n) => n.groupId === g.id && n.branchId === g.branchId).length);
      expect([3, 4, 5]).toContain(news.length);
      expect(nodes.some((n) => n.status === 1)).toBe(true);
      expect(archivedGroupIds(splitItems(items)).size).toBe(0); // project đóng sẵn thì người mới không thấy nó đâu
    }
  });

  it("mọi mục mang dấu mẫu, id không trùng nhau và không trùng giữa hai máy", () => {
    const all = many.flat();
    expect(all.every((it) => it.sample === true)).toBe(true);
    expect(new Set(all.map((it) => it.id)).size).toBe(all.length);
  });

  it("có task đến hạn hôm nay, ngày mai và tuần này", () => {
    for (const items of many) {
      const dues = splitItems(items).nodes.filter((n) => n.status !== 2).map((n) => n.due);
      expect(dues).toEqual(expect.arrayContaining(["2026-12-26", "2026-12-27", "2026-12-29"]));
    }
  });

  it("hình ở trang đầu không cần deadline", () => {
    expect(splitItems(buildSeedItems()).nodes.every((n) => n.due === undefined)).toBe(true);
  });

  it("không còn tên nào của chủ app", () => {
    const textOf = (it: Item) => (it.kind === "node" ? it.text : it.kind === "news" ? it.title : it.name);
    const old = new Set(fixtureItems().map(textOf));
    old.delete("Games"); // tên chung, có trong danh sách chủ app đã duyệt
    expect(many.flat().map(textOf).filter((text) => old.has(text))).toEqual([]);
  });
});

describe("shouldSeed", () => {
  it("chỉ nạp mẫu khi kho trống ở một máy mới", () => {
    expect(shouldSeed(null, { welcomed: false })).toBe(true);
    expect(shouldSeed(null, { welcomed: false, seeded: true })).toBe(false); // đã xoá mẫu
    expect(shouldSeed(null, { welcomed: true })).toBe(false); // máy dùng từ trước, kho trống là do người dùng xoá
    expect(shouldSeed([], { welcomed: false })).toBe(false);
    expect(shouldSeed(fixtureItems(), { welcomed: false })).toBe(false);
  });
});

describe("clearSamples", () => {
  const items = many[0];
  const { branches, groups, nodes } = splitItems(items);

  it("chỉ xoá đúng các mục mẫu, mọi mục khác không bị ghi hay xoá", () => {
    const mine: Item = { id: "n-1", kind: "node", branchId: "x", groupId: null, text: "Của tôi", type: "Việc", status: 0 };
    const now = [...items, mine];
    expect(changesBetween(now, clearSamples(now))).toEqual({ save: [], gone: items.map((it) => it.id) });
  });

  it("chưa sửa gì thì trống trơn", () => {
    expect(clearSamples(items)).toEqual([]);
  });

  it("task mẫu đã sửa thì còn, kèm project và nhánh của nó", () => {
    const target = nodes[0];
    const edited = ownItems([{ ...target, text: "Đã sửa" }])[0] as BrainNode;
    const left = clearSamples(items.map((it) => (it.id === target.id ? edited : it)));
    expect(left.map((it) => it.id).sort()).toEqual([target.id, target.groupId, target.branchId].sort());
    expect(left.some((it) => it.sample)).toBe(false);
  });

  it("task mới chưa vào project nào thì chỉ giữ nhánh", () => {
    const mine: BrainNode = { id: "n-1", kind: "node", branchId: branches[1].id, groupId: null, text: "Của tôi", type: "Việc", status: 0 };
    expect(clearSamples([...items, mine]).map((it) => it.id)).toEqual([branches[1].id, "n-1"]);
  });

  it("project mẫu đã đổi tên thì giữ nhánh của nó", () => {
    const renamed = ownItems([{ ...groups[0], name: "Tên mới" }])[0];
    const left = clearSamples(items.map((it) => (it.id === renamed.id ? renamed : it)));
    expect(left.map((it) => it.id).sort()).toEqual([groups[0].id, groups[0].branchId].sort());
  });

  it("không đụng tới bộ não không có mẫu", () => {
    const real = fixtureItems();
    expect(clearSamples(real)).toEqual(real);
  });
});
