// Ngày tháng cho deadline: đọc, đếm ngày, dựng lịch tháng, xếp việc theo deadline.
// Mọi ngày là chữ dạng "2026-12-24" theo lịch của máy, không có giờ, nên so sánh bằng < > như chữ thường.
// Phép cộng trừ chạy trên giờ quốc tế, vì giờ của máy có ngày chỉ dài 23 tiếng ở nơi đổi giờ mùa hè.

import { getLang, t } from "./i18n";
import type { BrainNode } from "./types";

const DAY_MS = 86400000;
const WEEKDAYS = ["Chủ nhật", "Thứ Hai", "Thứ Ba", "Thứ Tư", "Thứ Năm", "Thứ Sáu", "Thứ Bảy"];
const WEEKDAYS_SHORT = ["CN", "T2", "T3", "T4", "T5", "T6", "T7"];

/** Đầu cột của lịch, tuần bắt đầu từ thứ Hai. */
export const WEEK_HEAD = [1, 2, 3, 4, 5, 6, 0].map((i) => ({ short: WEEKDAYS_SHORT[i], full: WEEKDAYS[i] }));

const pad = (n: number) => String(n).padStart(2, "0");
const toUtc = (day: string) => Date.parse(day + "T00:00:00Z");
const fromUtc = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const parts = (day: string) => day.split("-").map(Number);
const weekday = (day: string) => new Date(toUtc(day)).getUTCDay(); // 0 là Chủ nhật

/** Ngày theo giờ của máy. */
export function dayKey(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Còn bao nhiêu mili giây thì sang ngày mới. */
export function untilMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1).getTime() - now.getTime();
}

/** Nhận một giá trị bất kỳ, trả lại ngày nếu đó là ngày có thật. "2026-02-30" thì không. */
export function readDay(value: unknown): string | undefined {
  if (typeof value !== "string" || !/^[1-9]\d{3}-\d\d-\d\d$/.test(value)) return undefined;
  const ms = toUtc(value);
  return !Number.isNaN(ms) && fromUtc(ms) === value ? value : undefined;
}

/** Deadline của một việc. Giá trị hỏng (từ máy khác, từ JSON nhập vào) coi như chưa có. */
export function dueOf(node: Pick<BrainNode, "due">): string | undefined {
  return readDay(node.due);
}

export function addDays(day: string, count: number): string {
  return fromUtc(toUtc(day) + count * DAY_MS);
}

/** Từ ngày này tới ngày kia bao nhiêu ngày. Ngày kia ở trước thì ra số âm. */
export function daysBetween(from: string, to: string): number {
  return Math.round((toUtc(to) - toUtc(from)) / DAY_MS);
}

/* ---------- Đọc ngày trong chữ người dùng ghi ---------- */

/** Ngày viết dạng "25/12" trong một dòng. Ngày đã qua trong năm nay thì là của năm sau. */
export function dateFromText(line: string, today: string): string | undefined {
  const date = line.replace(/https?:\/\/\S+/gi, "").match(/\b(\d{1,2})\/(\d{1,2})\b/); // "2026/05/06" trong link không phải deadline
  if (!date) return undefined;
  const year = Number(today.slice(0, 4)), rest = `-${date[2].padStart(2, "0")}-${date[1].padStart(2, "0")}`;
  const day = readDay(year + rest);
  return day && day < today ? readDay(year + 1 + rest) : day;
}

/** Deadline viết ngay trong dòng ghi chú: "hôm nay", "mai", "ngày kia", "25/12". */
export function dueFromText(line: string, today: string): string | undefined {
  const text = line.toLowerCase();
  if (/\bhôm nay\b|\bnay\b/.test(text)) return today;
  if (/\bngày mai\b|\bmai\b/.test(text)) return addDays(today, 1);
  if (/\bngày kia\b|\bmốt\b/.test(text)) return addDays(today, 2);
  return dateFromText(text, today);
}

/* ---------- Lịch tháng. Một tháng viết dạng "2026-12" ---------- */

export function monthOf(day: string): string {
  return day.slice(0, 7);
}

export function shiftMonth(month: string, count: number): string {
  const [y, m] = parts(month);
  const total = y * 12 + (m - 1) + count;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Cùng ngày ở tháng khác. Tháng đó ngắn hơn thì lấy ngày cuối tháng. */
export function moveInMonths(day: string, count: number): string {
  const month = shiftMonth(monthOf(day), count);
  const last = addDays(shiftMonth(month, 1) + "-01", -1);
  const same = `${month}-${day.slice(8)}`;
  return same < last ? same : last;
}

/** Các tuần của một tháng, mỗi tuần bảy ngày từ thứ Hai. Tuần đầu và tuần cuối có thể lẫn ngày của tháng bên cạnh. */
export function monthWeeks(month: string): string[][] {
  const first = month + "-01";
  const next = shiftMonth(month, 1) + "-01";
  const weeks: string[][] = [];
  for (let monday = addDays(first, -((weekday(first) + 6) % 7)); monday < next; monday = addDays(monday, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(monday, i)));
  }
  return weeks;
}

/* ---------- Chữ hiện ra ---------- */

/** "Tháng 12, 2026" */
export function monthTitle(month: string): string {
  const [y, m] = parts(month);
  if (getLang() === "en") return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  return `Tháng ${m}, ${y}`;
}

/** "Thứ Năm, 24 tháng 12, 2026" */
export function longDay(day: string): string {
  const [y, m, d] = parts(day);
  if (getLang() === "en") return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  return `${WEEKDAYS[weekday(day)]}, ${d} tháng ${m}, ${y}`;
}

/** "Thứ Năm, 24/12" */
export function weekdayText(day: string): string {
  const [, m, d] = parts(day);
  return `${t(WEEKDAYS[weekday(day)])}, ${d}/${m}`;
}

/** "T5, 24/12", thêm năm khi khác năm nay. */
export function dayText(day: string, today: string): string {
  const [y, m, d] = parts(day);
  return `${t(WEEKDAYS_SHORT[weekday(day)])}, ${d}/${m}` + (day.slice(0, 4) === today.slice(0, 4) ? "" : "/" + y);
}

/** Còn hay quá bao nhiêu ngày. */
export function dueWord(due: string, today: string): string {
  const left = daysBetween(today, due);
  if (left < 0) return t("Quá {0} ngày", -left);
  return left === 0 ? t("Hôm nay") : left === 1 ? t("Ngày mai") : t("Còn {0} ngày", left);
}

/** Một ngày cách hôm nay bao xa, khi không nói về việc nào. */
export function dayDistance(day: string, today: string): string {
  const left = daysBetween(today, day);
  if (left < 0) return left === -1 ? t("Hôm qua") : t("{0} ngày trước", -left);
  return left === 0 ? t("Hôm nay") : left === 1 ? t("Ngày mai") : t("{0} ngày nữa", left);
}

/** Câu báo cạnh nút Hoàn tác sau khi đặt, đổi hoặc bỏ deadline. */
export function dueNotice(name: string, due: string | undefined, today: string): string {
  return due ? t("Đã đặt deadline của \"{0}\" là {1}", name, dayText(due, today)) : t("Đã bỏ deadline của \"{0}\"", name);
}

/* ---------- Xếp việc ---------- */

/** Quá hạn: deadline đã qua mà việc chưa xong. */
export function isLate(node: Pick<BrainNode, "due" | "status">, today: string): boolean {
  const due = dueOf(node);
  return !!due && node.status !== 2 && due < today;
}

export type DueGroup = "late" | "today" | "week" | "later" | "none" | "done";

/**
 * Chia việc theo deadline, gần nhất trước, cùng ngày thì việc đang làm lên trên.
 * Đã xong thì nằm riêng: deadline mới nhất trước, thứ không có deadline đứng cuối. Mọi thứ đã xong đều vào đây,
 * kể cả khi không có deadline, nếu không thì bấm "Đánh dấu xong" ở mục "Chưa có deadline" là việc biến mất khỏi trang.
 * Ý tưởng chưa có deadline và chưa bắt đầu thì bỏ, vì nó chưa phải việc cần theo dõi.
 */
export function groupByDue(nodes: BrainNode[], today: string): Record<DueGroup, BrainNode[]> {
  const out: Record<DueGroup, BrainNode[]> = { late: [], today: [], week: [], later: [], none: [], done: [] };
  const weekEnd = addDays(today, 7);
  for (const n of nodes) {
    const due = dueOf(n);
    if (n.status === 2) out.done.push(n);
    else if (!due) {
      if (n.type === "Việc" || n.status === 1) out.none.push(n);
    } else out[due < today ? "late" : due === today ? "today" : due <= weekEnd ? "week" : "later"].push(n);
  }
  const day = (n: BrainNode) => dueOf(n) ?? "";
  const idle = (n: BrainNode) => (n.status === 1 ? 0 : 1);
  for (const key of ["late", "today", "week", "later", "none"] as const) {
    out[key].sort((a, b) => (day(a) < day(b) ? -1 : day(a) > day(b) ? 1 : idle(a) - idle(b)));
  }
  out.done.sort((a, b) => (day(a) > day(b) ? -1 : day(a) < day(b) ? 1 : 0));
  return out;
}

/** Việc theo từng ngày cho lịch: đang làm, chưa làm, rồi đã xong. */
export function byDue(nodes: BrainNode[]): Map<string, BrainNode[]> {
  const days = new Map<string, BrainNode[]>();
  const rank = [1, 0, 2]; // theo trạng thái: chưa làm, đang làm, xong
  for (const n of nodes) {
    const due = dueOf(n);
    if (due) days.set(due, [...(days.get(due) ?? []), n]);
  }
  for (const list of days.values()) list.sort((a, b) => rank[a.status] - rank[b.status]);
  return days;
}
