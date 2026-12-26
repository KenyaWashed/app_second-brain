// Hai cột bên của Dashboard: trợ lý và ghi chú. Rộng thì cùng mở được, vừa thì mỗi lúc một bên,
// hẹp thì cả hai là ngăn đè lên bản đồ, vào trang luôn đóng. Các mốc bề rộng phải khớp với map.css.

import { useState, useSyncExternalStore } from "react";

export type Side = "assistant" | "notes";
export type SideState = Record<Side, boolean>;
type Room = "both" | "one" | "over";

const roomOf = (width: number): Room => (width >= 1360 ? "both" : width >= 1100 ? "one" : "over");

function watch(changed: () => void): () => void {
  window.addEventListener("resize", changed);
  return () => window.removeEventListener("resize", changed);
}

/** `saved` là trạng thái app nhớ qua các lần mở, `save` ghi lại nó. Ngăn đè thì không nhớ. */
export function useSides(saved: SideState, save: (side: Side, open: boolean) => void): { shown: SideState; over: boolean; toggle: (side: Side, open: boolean) => void } {
  const room = useSyncExternalStore(watch, () => roomOf(window.innerWidth));
  const [drawer, setDrawer] = useState<Side | null>(null);

  if (room === "over") {
    return { shown: { assistant: drawer === "assistant", notes: drawer === "notes" }, over: true, toggle: (side, open) => setDrawer(open ? side : null) };
  }
  if (room === "both") return { shown: saved, over: false, toggle: save };
  return {
    shown: { assistant: saved.assistant, notes: saved.notes && !saved.assistant },
    over: false,
    toggle: (side, open) => {
      save(side, open);
      save(side === "notes" ? "assistant" : "notes", false);
    },
  };
}
