// Nhờ AI đọc một loạt ghi chú trong MỘT câu hỏi: xếp chỗ từng dòng và gợi ý deadline. Dòng là lệnh sửa bộ não hay ý đang nghĩ dở
// thì câu hỏi này chỉ nhận ra nó, phần còn lại nằm ở noteJobs.ts.
// Cách giữ token: AI không đọc cả bộ não, chỉ nhận tên nhánh và nhóm, cùng số việc đang tới hạn của từng ngày sắp tới.
// Gợi ý nhận về được lưu lại (xem notes.ts), nên một dòng chỉ tốn token một lần.
// File này chỉ dựng câu hỏi và đọc câu trả lời, nên có test: tests/map-notes.test.ts.

import { aiChat } from "../../core/backend";
import { providerOrder } from "../../core/connections";
import { daysBetween, dueFromText, dueOf, readDay } from "../../core/dates";
import { cut } from "../../core/helpers";
import { describeTree, errorText, routeByKeywords, routeWithAi } from "../../core/routing";
import type { Brain, RouteResult, Settings } from "../../core/types";

const LINE_CHARS = 300; // dòng dài hơn thì AI chỉ đọc phần đầu, đủ để xếp chỗ
const DAYS_AHEAD = 14; // AI chỉ gợi ý deadline trong chừng này ngày tới
const WEEKDAY = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export const PLAN_STYLE = [
  "Sort each numbered note into the user's tree and suggest a deadline. Reply with one JSON array and nothing else:",
  '[{"n":1,"pid":"branch id, or news for something to read","group":"group name, reuse an existing one if it fits","title":"max 70 characters","kind":"Ý tưởng, only if it is an idea","due":"YYYY-MM-DD","why":"max 10 words"}]',
  `"due": only for tasks. Use the day the note states. Else pick a realistic day within ${DAYS_AHEAD} days: urgent or small first, and avoid days that are already busy. Leave it out for ideas and reading.`,
  'A note that tells you to change, reschedule, finish, move, merge, delete or tidy things already in the tree, or to create several things at once: {"n":1,"do":"edit","from":"YYYY-MM-DD","to":"YYYY-MM-DD","nodue":true,"state":"open, done or any","about":"project, branch or words naming the items"}. "from" and "to" are the deadlines those items have now, not the new ones. Leave out what the note does not say. If one range cannot cover them, send one such object per range.',
  'A note that thinks out loud, asks you something or wants ideas: {"n":1,"do":"think"}. A plain task or a clear idea is not one.',
  'A note that is only a heading, a greeting or not something to keep: {"n":1,"skip":true}.',
  "Write values in Vietnamese, terse. Only sort the notes, do not carry them out.",
].join("\n");

/** Lệnh nói tới các mục nào, theo AI đọc ra. Trường nào lệnh không nhắc thì thiếu. */
export interface Find {
  from?: string; // deadline đang có, từ ngày này
  to?: string; // tới ngày này
  nodue?: boolean; // các mục chưa có deadline
  state: "open" | "done" | "any";
  about?: string;
}

/** Dòng cần hỏi AI thêm một câu. */
export type Job = { do: "edit"; finds: Find[] } | { do: "think" };

export interface NotePlan {
  hints: Map<string, RouteResult>;
  skipped: string[];
  jobs: Map<string, Job>;
}

/** Ngày nào trong hai tuần tới đã có bao nhiêu việc chưa xong tới hạn: "12-26=3, 12-28=1". Trống là chưa có hạn nào. */
export function busyDays(brain: Brain, today: string): string {
  const count = new Map<string, number>();
  for (const n of brain.nodes) {
    const due = dueOf(n);
    if (!due || n.status === 2) continue;
    const left = daysBetween(today, due);
    if (left >= 0 && left <= DAYS_AHEAD) count.set(due, (count.get(due) ?? 0) + 1);
  }
  return [...count].sort(([a], [b]) => a.localeCompare(b)).map(([day, n]) => `${day.slice(5)}=${n}`).join(", ");
}

export const todayLine = (today: string): string => `Today: ${today} (${WEEKDAY[new Date(today + "T00:00:00Z").getUTCDay()]}).`;

/** Câu hỏi cho một loạt ghi chú. */
export function planPrompt(lines: string[], brain: Brain, today: string): string {
  return [
    todayLine(today),
    `Tree (branch id=name (meaning): groups):\n${describeTree(brain)}`,
    `Busy days (month-day=open tasks due): ${busyDays(brain, today) || "none"}`,
    "Notes:",
    ...lines.map((line, i) => `${i + 1}. «${cut(line.replace(/[«»]/g, ""), LINE_CHARS)}»`),
  ].join("\n");
}

/** Các khối {...} trong câu trả lời, kể cả khi AI bọc thêm chữ hay câu trả lời bị cắt giữa chừng. */
export function objectsIn(reply: string): Record<string, unknown>[] {
  const out: Record<string, unknown>[] = [];
  for (const m of reply.matchAll(/\{[^{}]*\}/g)) {
    try {
      const value: unknown = JSON.parse(m[0]);
      if (value && typeof value === "object") out.push(value as Record<string, unknown>);
    } catch {
      // khối hỏng thì bỏ
    }
  }
  return out;
}

export const str = (value: unknown, max: number): string => (typeof value === "string" ? Array.from(value.trim()).slice(0, max).join("") : "");

/**
 * Đọc câu trả lời. Trả về gợi ý cho từng dòng AI đã xếp, các dòng cần hỏi thêm (lệnh, ý nghĩ dở), và các dòng AI bảo bỏ qua
 * (tiêu đề, câu chào). Dòng AI không nhắc tới thì không có ở đâu cả, lượt sau thử lại. Deadline phải là ngày thật, từ hôm nay trở đi.
 */
export function readPlan(reply: string, lines: string[], brain: Brain, by: string, fallbackBranchId: string, today: string): NotePlan {
  const hints = new Map<string, RouteResult>(), skipped: string[] = [], jobs = new Map<string, Job>();
  const branchIds = new Set(brain.branches.map((b) => b.id));
  for (const v of objectsIn(reply)) {
    const line = lines[Number(v.n) - 1];
    if (!line || hints.has(line) || skipped.includes(line)) continue;
    const known = jobs.get(line);
    if (known && !(known.do === "edit" && v.do === "edit")) continue;
    if (v.skip === true) {
      skipped.push(line);
      continue;
    }
    if (v.do === "think") {
      jobs.set(line, { do: "think" });
      continue;
    }
    if (v.do === "edit") {
      const state = v.state === "done" || v.state === "any" ? v.state : "open";
      const find: Find = { from: readDay(v.from), to: readDay(v.to), nodue: v.nodue === true, state, about: str(v.about, 120) || undefined };
      // "Hôm nay hoặc hôm qua" hay được AI tách thành hai điều kiện. Bỏ cái sau là sót task, nên giữ hết.
      if (known?.do === "edit") known.finds.push(find);
      else jobs.set(line, { do: "edit", finds: [find] });
      continue;
    }
    const base = routeByKeywords(line, brain, fallbackBranchId), pid = str(v.pid, 40);
    const title = str(v.title, 90) || base.title, why = str(v.why, 160) || `${by} xếp mục này vào đây.`;
    if (pid === "news") {
      hints.set(line, { ...base, target: "news", topic: "Khác", branchId: undefined, groupName: null, title, why, confidence: 70, by });
      continue;
    }
    const idea = v.kind === "Ý tưởng";
    const day = idea ? undefined : readDay(v.due);
    const due = day && daysBetween(today, day) >= 0 ? day : idea ? undefined : dueFromText(line, today);
    hints.set(line, {
      ...base, target: "node", branchId: branchIds.has(pid) ? pid : base.branchId ?? fallbackBranchId, groupName: str(v.group, 40) || null,
      title, type: idea ? "Ý tưởng" : "Việc", due, why, confidence: 70, by,
    });
  }
  return { hints, skipped, jobs };
}

/** Đoán bằng từ khoá, không tốn token. Deadline chỉ có khi dòng ghi chú tự nói ngày. */
export function planByKeywords(lines: string[], brain: Brain, fallbackBranchId: string, today: string): Map<string, RouteResult> {
  return new Map(lines.map((line) => [line, withStatedDue(routeByKeywords(line, brain, fallbackBranchId), line, today)]));
}

/** Task thì nhận deadline mà dòng ghi chú tự nói. */
const withStatedDue = (route: RouteResult, line: string, today: string): RouteResult =>
  route.target === "node" && route.type === "Việc" ? { ...route, due: dueFromText(line, today) } : route;

/** Dòng có link: AI đọc trang rồi mới đặt tên, tóm tắt và xếp chỗ, nên mỗi dòng là một câu hỏi. Không ném lỗi, xem routeWithAi. */
export async function planLink(line: string, brain: Brain, settings: Settings, hasKey: Record<string, boolean>, fallbackBranchId: string, today: string, stopped: () => boolean): Promise<RouteResult> {
  return withStatedDue(await routeWithAi(line, brain, settings, hasKey, fallbackBranchId, stopped), line, today);
}

/** Hỏi AI, đọc câu trả lời bằng `read`. AI đầu không trả lời được hay trả lời sai dạng (`read` trả null) thì hỏi AI kế. Không AI nào được thì ném lỗi. */
export async function askInTurn<T>(settings: Settings, hasKey: Record<string, boolean>, system: string, prompt: string, tokens: number, stopped: () => boolean, read: (reply: string, by: string) => T | null): Promise<T> {
  const order = providerOrder(settings, hasKey);
  if (!order.length) throw new Error("chưa nối AI nào");
  let lastError: unknown = null;
  for (const provider of order) {
    if (stopped()) throw new Error("đã dừng");
    try {
      const reply = await aiChat({ provider: provider.id, system, prompt, maxTokens: Math.max(settings.maxTokens, tokens) });
      const out = read(reply.text, provider.name);
      if (out) return out;
      lastError = new Error(`${provider.name} trả lời không đúng dạng`);
    } catch (err) {
      console.warn("[notes] AI chưa đọc được ghi chú:", provider.name, err);
      lastError = err;
    }
  }
  throw new Error(errorText(lastError));
}

/** Hỏi AI một câu cho cả loạt. */
export async function planNotes(lines: string[], brain: Brain, settings: Settings, hasKey: Record<string, boolean>, fallbackBranchId: string, today: string, stopped: () => boolean): Promise<NotePlan> {
  return askInTurn(settings, hasKey, PLAN_STYLE, planPrompt(lines, brain, today), 150 + lines.length * 120, stopped, (reply, by) => {
    const plan = readPlan(reply, lines, brain, by, fallbackBranchId, today);
    return plan.hints.size || plan.skipped.length || plan.jobs.size ? plan : null;
  });
}
