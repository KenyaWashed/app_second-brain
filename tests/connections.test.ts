// Kiểm tra thứ tự hỏi AI (src/core/connections.ts).

import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../src/core/backend";
import { CONNECTIONS, EFFORTS, effortOf, hasAi, needsKey, providerOrder, readyProviders } from "../src/core/connections";
import type { ModelConfig, Settings } from "../src/core/types";

const model = (id: string, patch: Partial<ModelConfig> = {}): ModelConfig => ({ id, name: id, baseUrl: "https://may-chu.example/v1", model: id + "-model", useAsFallback: true, ...patch });
const settings = (patch: Partial<Settings> = {}): Settings => ({ ...DEFAULT_SETTINGS, ...patch });
const ids = (list: { id: string }[]) => list.map((p) => p.id);

describe("providerOrder", () => {
  it("gói đã trả tiền trước, rồi key Claude, OpenRouter, cuối cùng là model dự phòng", () => {
    const keys = { claude: true, openrouter: true, antigravity: true, chatgpt: true, claude_code: true };
    expect(ids(providerOrder(settings({ models: [model("rieng")] }), keys))).toEqual(["chatgpt", "claude_code", "antigravity", "claude", "openrouter", "rieng"]);
  });

  it("AI được chọn hỏi trước thì lên đầu, các AI khác giữ thứ tự", () => {
    expect(ids(providerOrder(settings({ aiFirst: "openrouter" }), { chatgpt: true, claude: true, openrouter: true }))).toEqual(["openrouter", "chatgpt", "claude"]);
  });

  it("AI được chọn đã bị ngắt thì bỏ qua lựa chọn đó", () => {
    expect(ids(providerOrder(settings({ aiFirst: "chatgpt" }), { claude: true }))).toEqual(["claude"]);
  });

  it("người dùng cũ chỉ có key Claude và model dự phòng: thứ tự như trước", () => {
    expect(ids(providerOrder(settings({ models: [model("a"), model("b", { useAsFallback: false })] }), { claude: true, a: true, b: true }))).toEqual(["claude", "a"]);
  });

  it("ghi model đang chọn, để trống thì nói là tự chọn", () => {
    const list = providerOrder(settings({ connectionModels: { chatgpt: "model-x" } }), { chatgpt: true, claude_code: true });
    expect(list.map((p) => p.detail)).toEqual(["model-x", "tự chọn model"]);
  });
});

describe("readyProviders và hasAi", () => {
  it("chưa nối gì thì không có AI", () => {
    expect(readyProviders(settings(), {})).toEqual([]);
    expect(hasAi(settings(), {})).toBe(false);
  });

  it("model chạy trong nhà không cần key, model trên mạng thì cần", () => {
    const home = model("ollama", { baseUrl: "http://localhost:11434/v1" });
    expect([needsKey(home), needsKey(model("a"))]).toEqual([false, true]);
    expect(ids(readyProviders(settings({ models: [home, model("a")] }), {}))).toEqual(["ollama"]);
  });

  it("model không đánh dấu dự phòng hỏi được, nhưng không dùng để xếp chỗ", () => {
    const only = settings({ models: [model("a", { useAsFallback: false })] });
    expect(ids(readyProviders(only, { a: true }))).toEqual(["a"]);
    expect(hasAi(only, { a: true })).toBe(false);
  });

  it("model dự phòng thiếu key thì chưa tính là có AI", () => {
    expect(hasAi(settings({ models: [model("a")] }), {})).toBe(false);
  });
});

it("mức suy nghĩ: chưa chọn hoặc giá trị lạ thì là medium", () => {
  const saved = settings({ efforts: { claude: "high", chatgpt: "max" as never } });
  expect(["claude", "chatgpt", "antigravity"].map((id) => effortOf(saved, id))).toEqual(["high", "medium", "medium"]);
  expect(EFFORTS.map((e) => e.id)).toEqual(["low", "medium", "high"]);
});

it("mỗi cách nối có tên và lời giải thích", () => {
  expect(CONNECTIONS.length).toBeGreaterThan(0);
  for (const c of CONNECTIONS) expect([c.id, c.title, c.name, c.about].every(Boolean)).toBe(true);
});
