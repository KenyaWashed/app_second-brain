// Sổ đếm token các AI đã dùng trong app này. Mỗi lần hỏi AI, backend.ts ghi vào đây.
// Nhà cung cấp có báo số token thì ghi số thật, không báo thì ước chừng từ số chữ và đánh dấu là ước chừng.
// Số nằm ở localStorage của máy này (khoá kw-ai-usage-v1), không đồng bộ.

import { useSyncExternalStore } from "react";

const KEY = "kw-ai-usage-v1";
const CHARS_PER_TOKEN = 3; // tiếng Việt và JSON tốn chừng một token cho ba ký tự

export interface Usage {
  tokens: number; // tổng token đã dùng, cả gửi lẫn nhận
  calls: number; // số câu đã hỏi
  guessed: number; // trong `tokens`, phần là số ước chừng
  model?: string; // model đã trả lời câu hỏi gần nhất, đúng tên nhà cung cấp báo
}
export type UsageBook = Record<string, Usage>;

/** Ước chừng số token của một câu hỏi và câu trả lời, khi nhà cung cấp không báo. */
export const guessTokens = (...texts: string[]): number => Math.ceil(texts.reduce((n, t) => n + t.length, 0) / CHARS_PER_TOKEN);

/** Cộng một câu hỏi vào sổ. `exact` là số nhà cung cấp báo, thiếu thì dùng `guess`. */
export function addUsage(book: UsageBook, provider: string, exact: number | undefined, guess: number, model = ""): UsageBook {
  const old = book[provider] ?? { tokens: 0, calls: 0, guessed: 0 };
  const real = typeof exact === "number" && Number.isFinite(exact) && exact > 0;
  const spent = real ? Math.round(exact) : Math.max(0, guess);
  return { ...book, [provider]: { tokens: old.tokens + spent, calls: old.calls + 1, guessed: old.guessed + (real ? 0 : spent), ...(model || old.model ? { model: model || old.model } : {}) } };
}

/** Đọc sổ đã lưu, bỏ dòng hỏng. */
export function readUsage(raw: string | null): UsageBook {
  const out: UsageBook = {};
  try {
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (!saved || typeof saved !== "object") return out;
    for (const [id, v] of Object.entries(saved as Record<string, unknown>)) {
      const u = v as Partial<Usage> | null;
      const ok = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n) && n >= 0;
      if (u && ok(u.tokens) && ok(u.calls)) out[id] = { tokens: u.tokens, calls: u.calls, guessed: ok(u.guessed) ? Math.min(u.guessed, u.tokens) : 0, ...(typeof u.model === "string" && u.model ? { model: u.model.slice(0, 80) } : {}) };
    }
  } catch {
    // sổ hỏng thì đếm lại từ đầu
  }
  return out;
}

/** Viết số token theo triệu: "0,42 M". Dưới mười nghìn thì thêm một số lẻ để không ra "0,00 M". */
export function inMillions(tokens: number): string {
  const m = tokens / 1e6;
  return m.toFixed(m >= 100 ? 0 : m >= 10 ? 1 : m >= 0.01 || m === 0 ? 2 : 3).replace(".", ",") + " M";
}

let book: UsageBook | null = null;
const watchers = new Set<() => void>();
const load = (): UsageBook => {
  if (!book) {
    try {
      book = readUsage(localStorage.getItem(KEY));
    } catch {
      book = {};
    }
  }
  return book;
};

/** Ghi một câu vừa hỏi. Lưu hỏng thì số vẫn đúng tới khi tắt app. */
export function recordUsage(provider: string, exact: number | undefined, guess: number, model = ""): void {
  book = addUsage(load(), provider, exact, guess, model);
  try {
    localStorage.setItem(KEY, JSON.stringify(book));
  } catch (err) {
    console.warn("[usage] không lưu được sổ token:", err);
  }
  for (const w of watchers) w();
}

/** Xoá sổ, đếm lại từ đầu. */
export function resetUsage(): void {
  book = {};
  try {
    localStorage.removeItem(KEY);
  } catch {
    // không xoá được thì lần mở app sau sổ cũ hiện lại
  }
  for (const w of watchers) w();
}

/** Sổ token hiện tại, tự vẽ lại khi có câu hỏi mới. */
export function useUsage(): UsageBook {
  return useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, load, load);
}
