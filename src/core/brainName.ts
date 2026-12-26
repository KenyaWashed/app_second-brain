// Tên bộ não: chữ đứng giữa Dashboard và giữa trang Cây.

import type { Settings } from "./types";

export const NAME_MAX = 20;
export const NAME_PLAIN = "Your brain"; // tên chung, giống nhau ở mọi ngôn ngữ
const NAME_BEFORE = "Kenyawashed"; // tên có sẵn ở các bản app chưa cho đặt tên

/** Bỏ khoảng trắng hai đầu và cắt bớt chữ thừa. */
export function cleanBrainName(text: string): string {
  return [...text.normalize("NFC").trim()].slice(0, NAME_MAX).join("").trim();
}

/** Tên để hiện. Máy đã dùng app từ trước khi có tên bộ não thì giữ tên cũ. */
export function brainNameOf({ brainName, welcomed }: Pick<Settings, "brainName" | "welcomed">): string {
  if (brainName === undefined && welcomed) return NAME_BEFORE;
  return cleanBrainName(brainName ?? "") || NAME_PLAIN;
}
