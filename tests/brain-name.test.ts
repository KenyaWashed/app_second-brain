// Luật đặt tên bộ não (src/core/brainName.ts).

import { describe, expect, it } from "vitest";
import { brainNameOf, cleanBrainName, NAME_MAX } from "../src/core/brainName";

describe("brainNameOf", () => {
  it.each([
    ["Minh An", true, "Minh An"],
    ["Minh An", false, "Minh An"],
    ["", true, "Your brain"],
    ["   ", false, "Your brain"],
    [undefined, true, "Kenyawashed"], // máy đang dùng app từ trước khi có tên bộ não
    [undefined, false, "Your brain"],
  ])("tên %j, đã xem trang đầu: %j", (brainName, welcomed, shown) => {
    expect(brainNameOf({ brainName, welcomed })).toBe(shown);
  });
});

describe("cleanBrainName", () => {
  it("bỏ khoảng trắng hai đầu và cắt ở số ký tự cho phép", () => {
    expect(cleanBrainName("  Minh An ")).toBe("Minh An");
    expect(cleanBrainName("a".repeat(30))).toHaveLength(NAME_MAX);
  });

  it("chữ tách dấu và biểu tượng tính là một ký tự, không bị cắt đôi", () => {
    expect(cleanBrainName("ế".repeat(NAME_MAX).normalize("NFD"))).toBe("ế".repeat(NAME_MAX));
    expect([...cleanBrainName("🧠".repeat(30))]).toHaveLength(NAME_MAX);
  });
});
