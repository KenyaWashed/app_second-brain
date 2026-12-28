// Ô ghi chú cạnh bản đồ: phần tính toán. Mỗi dòng là một ý, AI (hoặc từ khoá) gợi ý chỗ xếp ý đó vào bộ não.
// Không đụng React hay trình duyệt, nên có test: tests/map-notes.test.ts.

import { t } from "../../core/i18n";
import { findLink } from "../../core/routing";
import type { Brain, RouteResult } from "../../core/types";
import { readPlanSaved, type Plan } from "./noteEdits";
import type { Talk, Turn } from "./noteJobs";

export const NOTES_KEY = "kw-map-notes-v1"; // khoá localStorage: chữ đang ghi và ô đang mở hay thu gọn
export const SCAN_AFTER = 4000; // ngừng gõ chừng này mili giây thì đọc các dòng đã viết xong
export const SCAN_LAST_AFTER = 12000; // ngừng lâu chừng này thì đọc cả dòng cuối chưa xuống dòng
export const SCAN_MOST = 6; // mỗi lượt đọc tối đa chừng này dòng, để một trang ghi chú dài không tốn token một lúc
const SHORTEST = 4; // dòng ngắn hơn thì chưa thành ý
export const MOST_TEXT = 20000; // ô ghi chú nhận tối đa chừng này chữ
const MOST_SEEN = 300; // nhớ chừng này dòng đã đọc, để mở lại app không hỏi AI lại

/** Thẻ của một dòng không phải gợi ý thêm mục: lệnh sửa bộ não chờ bấm, hoặc cuộc nghĩ cùng AI. */
export type Card = { kind: "plan"; plan: Plan } | { kind: "think"; talk: Talk };

export interface NotesState {
  text: string;
  open: boolean;
  seen: string[]; // các dòng đã được đọc hoặc đã bị bỏ: không tự đọc lại, kể cả sau khi mở lại app
  hints: Record<string, RouteResult>; // gợi ý đã có cho từng dòng: mở lại app vẫn còn, không tốn token hỏi lại
  cards: Record<string, Card>; // lệnh đang chờ bấm và cuộc nghĩ dở của từng dòng
  skipped: string[]; // các dòng AI coi là tiêu đề hay câu chào: vẫn hiện để người dùng thêm được nếu AI hiểu sai
  size: number; // chiều cao ô chữ, người dùng kéo thanh ngăn để chia chỗ với danh sách gợi ý
}

export const SIZE = { least: 72, usual: 132, most: 640 };
/** Chiều cao ô chữ hợp lệ: số lạ hay ngoài khoảng thì đưa về trong khoảng. */
export const fitSize = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) ? Math.min(SIZE.most, Math.max(SIZE.least, Math.round(value))) : SIZE.usual);

/** Đọc thứ đã lưu. Hỏng hay chưa có thì là ô trống đang mở. */
export function readNotes(raw: string | null): NotesState {
  try {
    const saved: unknown = raw ? JSON.parse(raw) : null;
    if (saved && typeof saved === "object") {
      const { text, open, seen, hints, cards, skipped, size } = saved as Record<string, unknown>;
      return {
        text: typeof text === "string" ? Array.from(text).slice(0, MOST_TEXT).join("") : "", open: open !== false,
        seen: readLines(seen), hints: readHints(hints), cards: readCards(cards), skipped: readLines(skipped), size: fitSize(size),
      };
    }
  } catch {
    // chữ lưu hỏng thì coi như chưa có
  }
  return { text: "", open: true, seen: [], hints: {}, cards: {}, skipped: [], size: SIZE.usual };
}

const readLines = (raw: unknown): string[] => (Array.isArray(raw) ? raw.filter((s): s is string => typeof s === "string").slice(-MOST_SEEN) : []);

/** Gợi ý đã lưu. Chỉ nhận thứ đúng dạng, để một bản lưu hỏng không làm vỡ thanh ghi chú. */
function readHints(raw: unknown): Record<string, RouteResult> {
  const out: Record<string, RouteResult> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [line, v] of Object.entries(raw as Record<string, unknown>).slice(-MOST_SEEN)) {
    const route = readRoute(v);
    if (route) out[line] = route;
  }
  return out;
}

function readRoute(raw: unknown): RouteResult | null {
  const r = raw as Partial<RouteResult> | null;
  if (!r || typeof r.title !== "string" || (r.target !== "node" && r.target !== "news") || (r.type !== "Việc" && r.type !== "Ý tưởng") || typeof r.by !== "string") return null;
  return { ...r, confidence: Number(r.confidence) || 0, why: typeof r.why === "string" ? r.why : "" } as RouteResult;
}

function readCards(raw: unknown): Record<string, Card> {
  const out: Record<string, Card> = {};
  if (!raw || typeof raw !== "object") return out;
  for (const [line, v] of Object.entries(raw as Record<string, { kind?: unknown; plan?: unknown; talk?: unknown } | null>).slice(-MOST_SEEN)) {
    const plan = v?.kind === "plan" ? readPlanSaved(v.plan) : null, talk = v?.kind === "think" ? readTalk(v.talk) : null;
    if (plan) out[line] = { kind: "plan", plan };
    else if (talk) out[line] = { kind: "think", talk };
  }
  return out;
}

function readTalk(raw: unknown): Talk | null {
  const talk = raw as Partial<Talk> | null;
  if (!talk || typeof talk.by !== "string" || !Array.isArray(talk.turns)) return null;
  const words = (v: unknown) => (typeof v === "string" ? v : "");
  const turns = (talk.turns as (Partial<Turn> | null)[]).map((turn): Turn => ({
    ...(words(turn?.you) && { you: words(turn?.you) }), say: words(turn?.say), ask: words(turn?.ask),
    ideas: (Array.isArray(turn?.ideas) ? turn.ideas : []).flatMap((idea) => {
      const route = readRoute(idea?.route);
      return route ? [{ route, ...(idea.added === true && { added: true }) }] : [];
    }),
  }));
  return turns.length ? { by: talk.by, turns } : null;
}

/** Gợi ý để lưu lại: chỉ giữ gợi ý của dòng còn nằm trong ghi chú. */
export function hintsToKeep<T>(text: string, hints: Iterable<[string, T]>): Record<string, T> {
  const here = new Set(noteLines(text));
  return Object.fromEntries([...hints].filter(([line]) => here.has(line)).slice(-MOST_SEEN));
}

/** Danh sách dòng để lưu lại (đã đọc, bị AI bỏ qua): chỉ giữ dòng còn nằm trong ghi chú, mới nhất ở cuối. */
export const linesToKeep = (text: string, lines: Iterable<string>): string[] => {
  const here = new Set(noteLines(text));
  return [...new Set(lines)].filter((line) => here.has(line)).slice(-MOST_SEEN);
};

/** Bỏ dấu đầu dòng ("-", "*", "•", "1.") và khoảng trắng thừa. Không cắt bớt: thêm xong thì dòng gốc bị xoá, cắt ở đây là mất chữ. */
const clean = (line: string): string => line.replace(/^\s*(?:[-*+•–]|\d{1,2}[.)])\s+/, "").replace(/\s+/g, " ").trim();

/** Các ý trong ghi chú: mỗi dòng một ý. Bỏ dòng quá ngắn và dòng trùng. */
export function noteLines(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = clean(raw);
    if (line.length >= SHORTEST && !out.includes(line)) out.push(line);
  }
  return out;
}

/**
 * Các dòng cần đọc ở lượt này: chưa có gợi ý và chưa bị bỏ (`known`), tối đa SCAN_MOST dòng.
 * `typing` là người dùng còn đang gõ: dòng cuối chưa xuống dòng thì chừa lại, đọc lúc đó là tốn một câu hỏi cho nửa ý.
 */
export function linesToScan(text: string, known: ReadonlySet<string>, typing: boolean): string[] {
  const whole = typing && !/\n\s*$/.test(text) ? text.slice(0, Math.max(0, text.lastIndexOf("\n"))) : text;
  return noteLines(whole).filter((line) => !known.has(line)).slice(0, SCAN_MOST);
}

/** Xoá khỏi ghi chú dòng đã xếp vào bộ não. Các dòng khác giữ nguyên từng chữ. */
export function dropLine(text: string, line: string): string {
  return text.split(/\r?\n/).filter((raw) => clean(raw) !== line).join("\n").replace(/^\n+/, "");
}

/** Dòng này nằm từ chữ thứ mấy tới chữ thứ mấy trong ô ghi chú, để đưa con trỏ về đó. */
export function lineRange(text: string, line: string): [number, number] | null {
  for (const m of text.matchAll(/[^\r\n]+/g)) if (clean(m[0]) === line) return [m.index, m.index + m[0].length];
  return null;
}

/** Tóm tắt của mục được thêm từ một dòng. Tên mục có thể khác dòng đã ghi, nên chữ người dùng viết được giữ ở đây. */
export function summaryOf(line: string, route: RouteResult): string | undefined {
  const words = line.replace(findLink(line) ?? "", "").trim(); // link đã nằm ở ô link của mục
  if (!words || words === route.title) return route.summary;
  return [words, route.summary].filter(Boolean).join("\n");
}

/** Chỗ một gợi ý sẽ nằm, viết cho người đọc: "Research › E2D" hoặc "News › Paper". */
export function placeOf(route: RouteResult, brain: Brain): string {
  if (route.target === "news") return "News › " + t(route.topic ?? "Khác");
  const branch = brain.branches.find((b) => b.id === route.branchId)?.name ?? t("Chưa rõ nhánh");
  return route.groupName ? `${branch} › ${route.groupName}` : branch;
}
