// Hai ngôn ngữ của giao diện: tiếng Việt (gốc) và tiếng Anh.
// Chữ tiếng Việt chính là khoá: t("Thêm") trả "Thêm" hoặc "Add". Thiếu bản dịch thì hiện chữ gốc, không hỏng trang.
// Bản dịch nằm cạnh nơi dùng: src/core/en.ts và src/modules/<tên>/en.ts, mỗi file gọi addWords một lần.
// Giá trị đã lưu trong dữ liệu ("Việc", "Tin tức", "đã deploy"...) không đổi theo ngôn ngữ, chỉ đổi chữ lúc hiện.

import type { BrainNode } from "./types";

export type Lang = "vi" | "en";

let lang: Lang = "vi";
const EN = new Map<string, string>();

/** Thêm bản dịch tiếng Anh. Khoá là chữ tiếng Việt, đúng từng ký tự như ở nơi gọi t(). */
export function addWords(words: Record<string, string>): void {
  for (const [vi, en] of Object.entries(words)) EN.set(vi, en);
}

/** Kho dữ liệu gọi mỗi khi cài đặt đổi. Giá trị lạ (bản cài đặt cũ chưa có) coi như tiếng Việt. */
export function setLang(next: unknown): void {
  lang = next === "en" ? "en" : "vi";
  if (typeof document !== "undefined") document.documentElement.lang = lang;
}

export function getLang(): Lang {
  return lang;
}

/** Đã có bản dịch tiếng Anh cho chữ này chưa. Test dùng để tìm chữ bị sót. */
export function hasWord(vi: string): boolean {
  return EN.has(vi);
}

/** Bản tiếng Anh của một chữ, bất kể đang chọn ngôn ngữ nào. */
export function english(vi: string): string {
  return EN.get(vi) ?? vi;
}

/** Chữ theo ngôn ngữ đang chọn. {0}, {1}... được thay bằng các giá trị đi kèm. */
export function t(vi: string, ...vars: (string | number)[]): string {
  const text = lang === "en" ? english(vi) : vi;
  return vars.length ? text.replace(/\{(\d)\}/g, (_, i) => String(vars[Number(i)] ?? "")) : text;
}

/** Tên loại của một nút. Dữ liệu vẫn lưu "Việc", giao diện gọi nó là Task. */
export function typeLabel(type: BrainNode["type"]): string {
  return type === "Việc" ? "Task" : t("Ý tưởng");
}
