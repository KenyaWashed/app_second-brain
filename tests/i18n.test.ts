// Test hai ngôn ngữ của giao diện (src/core/i18n.ts), và quét mã nguồn để không chữ nào trong t("...") thiếu bản tiếng Anh.

import { afterEach, describe, expect, it } from "vitest";
import { addWords, getLang, hasWord, setLang, t, typeLabel } from "../src/core/i18n";
import { dayText, dueWord, longDay, monthTitle } from "../src/core/dates";
import { NAV } from "../src/core/nav";
import { STATUS_LABEL, TOPICS } from "../src/core/types";

const sources = import.meta.glob<string>("../src/**/*.{ts,tsx}", { query: "?raw", import: "default", eager: true });
import.meta.glob("../src/**/en.ts", { eager: true }); // nạp mọi bản dịch

afterEach(() => setLang("vi"));

describe("t", () => {
  it("tiếng Việt thì trả chữ gốc, tiếng Anh thì trả bản dịch", () => {
    addWords({ "Chữ thử": "Test text" });
    expect(t("Chữ thử")).toBe("Chữ thử");
    setLang("en");
    expect(t("Chữ thử")).toBe("Test text");
  });

  it("thiếu bản dịch thì hiện chữ gốc", () => {
    setLang("en");
    expect(t("Chữ chưa ai dịch")).toBe("Chữ chưa ai dịch");
  });

  it("thay {0}, {1} ở cả hai ngôn ngữ, thứ tự trong câu được đổi", () => {
    addWords({ "{0} của {1}": "{1}'s {0}" });
    expect(t("{0} của {1}", "sách", "Lan")).toBe("sách của Lan");
    setLang("en");
    expect(t("{0} của {1}", "book", "Lan")).toBe("Lan's book");
  });

  it("giá trị lạ trong cài đặt coi như tiếng Việt", () => {
    setLang("fr");
    expect(getLang()).toBe("vi");
    setLang(undefined);
    expect(getLang()).toBe("vi");
  });

  it("loại Việc hiện là Task ở cả hai ngôn ngữ, dữ liệu không đổi", () => {
    expect(typeLabel("Việc")).toBe("Task");
    expect(typeLabel("Ý tưởng")).toBe("Ý tưởng");
    setLang("en");
    expect(typeLabel("Việc")).toBe("Task");
    expect(typeLabel("Ý tưởng")).toBe("Idea");
  });
});

describe("ngày tháng bằng tiếng Anh", () => {
  it("tên tháng, tên ngày và số ngày còn lại", () => {
    setLang("en");
    expect(monthTitle("2026-12")).toBe("December 2026");
    expect(longDay("2026-12-24")).toMatch(/^Thursday,? 24 December 2026$/);
    expect(dayText("2026-12-24", "2026-12-20")).toBe("Thu, 24/12");
    expect(dueWord("2026-12-24", "2026-12-20")).toBe("4 days left");
    expect(dueWord("2026-12-19", "2026-12-20")).toBe("1 days late");
  });
});

describe("bản dịch tiếng Anh", () => {
  const keys = new Map<string, string>(); // chữ, file đầu tiên dùng nó
  for (const [file, code] of Object.entries(sources)) {
    for (const m of code.matchAll(/\bt\(\s*"((?:[^"\\]|\\.)*)"/g)) {
      const key = JSON.parse(`"${m[1]}"`) as string;
      if (!keys.has(key)) keys.set(key, file);
    }
  }

  it("quét ra được chữ trong mã nguồn", () => {
    expect(keys.size).toBeGreaterThan(200);
  });

  it("mọi chữ trong t(\"...\") đều có bản tiếng Anh", () => {
    const missing = [...keys].filter(([key]) => !hasWord(key)).map(([key, file]) => `${file}: ${key}`);
    expect(missing).toEqual([]);
  });

  it("khoá của t() luôn là chuỗi thường, không phải template", () => {
    const bad = Object.entries(sources).filter(([, code]) => /\bt\(\s*`/.test(code)).map(([file]) => file);
    expect(bad).toEqual([]);
  });

  it("chữ nằm trong hằng số của core cũng có bản dịch", () => {
    const words = [...NAV.flatMap((n) => [n.label, n.title]), ...STATUS_LABEL, ...TOPICS.filter((topic) => topic !== "Paper")];
    expect(words.filter((w) => !hasWord(w))).toEqual([]);
  });
});
