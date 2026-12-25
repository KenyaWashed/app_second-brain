// Kiểm tra phần giữ dữ liệu của kho dùng chung (src/core/store.tsx):
// hoàn tác chỉ ghi thứ khác nhau, và các lần lưu chạy lần lượt.

import { describe, expect, it } from "vitest";
import { changesBetween, createQueue } from "../src/core/store";
import type { BrainNode } from "../src/core/types";

const task = (id: string, text = id): BrainNode => ({ id, kind: "node", branchId: "a", groupId: null, text, type: "Việc", status: 0 });

describe("changesBetween", () => {
  const before = [task("1"), task("2"), task("3")];

  it("chỉ trả item đã đổi, không đụng tới item khác", () => {
    const now = [before[0], task("2", "sửa"), before[2]];
    expect(changesBetween(now, before)).toEqual({ save: [before[1]], gone: [] });
  });

  it("item mới thêm thì xoá đi", () => {
    expect(changesBetween([...before, task("4")], before)).toEqual({ save: [], gone: ["4"] });
  });

  it("item đã xoá thì lưu lại", () => {
    expect(changesBetween([before[0], before[2]], before)).toEqual({ save: [before[1]], gone: [] });
  });

  it("nội dung giống nhau thì không ghi gì, dù là object khác", () => {
    expect(changesBetween(before.map((it) => ({ ...it })), before)).toEqual({ save: [], gone: [] });
  });
});

describe("createQueue", () => {
  const later = () => new Promise<void>((done) => setTimeout(done, 5));

  it("đang rảnh thì chạy ngay", () => {
    let ran = false;
    void createQueue()(async () => { ran = true; });
    expect(ran).toBe(true);
  });

  it("việc sau chờ việc trước xong", async () => {
    const inTurn = createQueue(), log: string[] = [];
    const first = inTurn(async () => { log.push("a"); await later(); log.push("a xong"); });
    const second = inTurn(async () => { log.push("b"); });
    await Promise.all([first, second]);
    expect(log).toEqual(["a", "a xong", "b"]);
  });

  it("việc trước hỏng thì việc sau vẫn chạy, và nơi gọi vẫn nhận được lỗi", async () => {
    const inTurn = createQueue();
    let ran = false;
    const first = inTurn(async () => { await later(); throw new Error("đĩa đầy"); });
    const second = inTurn(async () => { ran = true; });
    await expect(first).rejects.toThrow("đĩa đầy");
    await second;
    expect(ran).toBe(true);
  });
});
