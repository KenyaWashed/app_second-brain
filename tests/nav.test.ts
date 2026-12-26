// Test danh sách trang: năm tab trên top bar, và tab nào sáng khi đang ở trang con của Dự án.

import { describe, expect, it } from "vitest";
import { NAV, PROJECT_PAGES, tabOf } from "../src/core/nav";

describe("các tab", () => {
  it("top bar có năm tab theo đúng thứ tự", () => {
    expect(NAV.map((n) => n.id)).toEqual(["map", "proj", "due", "news", "ai"]);
  });

  it("Cây và Sửa thuộc tab Dự án, trang khác thuộc chính nó", () => {
    expect(PROJECT_PAGES.map((n) => n.id)).toEqual(["proj", "tree", "edit"]);
    expect(tabOf("tree")).toBe("proj");
    expect(tabOf("edit")).toBe("proj");
    expect(NAV.map((n) => tabOf(n.id))).toEqual(NAV.map((n) => n.id));
  });
});
