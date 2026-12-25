// Ngày hôm nay, tự đổi khi qua nửa đêm. Máy vừa thức dậy thì đồng hồ hẹn giờ có thể trễ,
// nên hỏi lại cả khi cửa sổ được mở ra xem. Mọi nơi dùng chung một đồng hồ.

import { useSyncExternalStore } from "react";
import { dayKey, untilMidnight } from "./dates";

const watchers = new Set<() => void>();
let timer = 0;

function check() {
  clearTimeout(timer);
  timer = window.setTimeout(check, untilMidnight(new Date()) + 500);
  for (const changed of watchers) changed();
}

function watch(changed: () => void): () => void {
  watchers.add(changed);
  if (watchers.size === 1) {
    check();
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
  }
  return () => {
    watchers.delete(changed);
    if (watchers.size) return;
    clearTimeout(timer);
    window.removeEventListener("focus", check);
    document.removeEventListener("visibilitychange", check);
  };
}

export function useToday(): string {
  return useSyncExternalStore(watch, () => dayKey(new Date()));
}
