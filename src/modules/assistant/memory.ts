// Điều trợ lý nhớ trên máy này: đang mở hay đóng, chuyến nào đã đặt, lời nhắc nào để sau, hôm nay đã báo chưa.

import { useCallback, useState } from "react";
import { dayKey } from "../../core/dates";

const KEY = "kw-assistant-v1"; // khoá localStorage

export interface Memory {
  open: boolean;
  booked: Record<string, string>; // khoá của chuyến: ngày đi, qua ngày đó thì quên
  later: Record<string, string>; // khoá của lời nhắc: ngày được nhắc lại
  noticed: string; // ngày gần nhất đã xét thông báo buổi sáng, trống là chưa lần nào
}

/** Chỉ giữ mục có ngày còn dùng được. */
function daysAfter(raw: unknown, keep: (day: string) => boolean): Record<string, string> {
  if (!raw || typeof raw !== "object") return {};
  return Object.fromEntries(Object.entries(raw).filter((entry): entry is [string, string] => typeof entry[1] === "string" && keep(entry[1])));
}

/** Đọc thứ đã lưu, bỏ thứ đã qua ngày. Hỏng hay chưa có thì trợ lý mở và chưa ẩn gì. */
export function readMemory(raw: string | null, today: string): Memory {
  let saved: Partial<Record<keyof Memory, unknown>> = {};
  try {
    saved = (raw && JSON.parse(raw)) || {};
  } catch {
    // chữ lưu hỏng thì coi như chưa có
  }
  return {
    open: saved.open !== false,
    booked: daysAfter(saved.booked, (day) => day >= today),
    later: daysAfter(saved.later, (day) => day > today),
    noticed: typeof saved.noticed === "string" ? saved.noticed : "",
  };
}

export function isHidden(memory: Memory, key: string, today: string): boolean {
  return key in memory.booked || (memory.later[key] ?? "") > today;
}

export function useMemory(): [Memory, (patch: Partial<Memory>) => void] {
  const [memory, setMemory] = useState(() => {
    let raw: string | null = null;
    try {
      raw = localStorage.getItem(KEY);
    } catch {
      // trình duyệt chặn localStorage thì trợ lý vẫn chạy, chỉ không nhớ
    }
    return readMemory(raw, dayKey(new Date()));
  });
  const change = useCallback((patch: Partial<Memory>) => setMemory((old) => {
    const next = { ...old, ...patch };
    try {
      localStorage.setItem(KEY, JSON.stringify(next));
    } catch (err) {
      console.warn("[assistant] không lưu được:", err);
    }
    return next;
  }), []);
  return [memory, change];
}
