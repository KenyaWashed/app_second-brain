// Gửi thông báo mỗi sáng khi app đang mở, ở trang nào cũng vậy. Không vẽ gì ra màn hình.

import { useEffect, useRef } from "react";
import { buildAgenda } from "./agenda";
import { isHidden, type Memory } from "./memory";
import { isMorningDue, morningText } from "./morning";
import { findTrips } from "./trips";
import { showNotice } from "../../core/backend";
import { dayKey } from "../../core/dates";
import { assistantPrefs } from "../../core/helpers";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import "./en";

const EVERY_MS = 60_000; // hỏi giờ mỗi phút, vì hẹn đúng 8 giờ sẽ trễ khi máy vừa ngủ dậy

interface Props {
  noteLines: () => string[];
  memory: Memory;
  onMemory: (patch: Partial<Memory>) => void;
}

export default function MorningNotice({ noteLines, memory, onMemory }: Props) {
  const { brain, settings } = useStore();
  const prefs = assistantPrefs(settings);

  const check = () => {
    const now = new Date(), today = dayKey(now);
    if (!isMorningDue(now, memory.noticed)) return;
    onMemory({ noticed: today }); // không có gì để báo cũng tính là đã xét, để task thêm sau đó không bật thông báo giữa chừng
    const trips = prefs.trips ? findTrips(brain.nodes, noteLines(), today).filter((trip) => !isHidden(memory, trip.key, today)) : [];
    const text = morningText(buildAgenda(brain.nodes, today, prefs), trips.map((trip) => trip.place || trip.title));
    if (text) showNotice(t("Trợ lý"), text).catch((err) => console.warn("[assistant] không gửi được thông báo:", err));
  };
  const latest = useRef(check);
  latest.current = check;

  useEffect(() => {
    if (!prefs.toast) return;
    latest.current();
    const timer = setInterval(() => latest.current(), EVERY_MS);
    return () => clearInterval(timer);
  }, [prefs.toast]);

  return null;
}
