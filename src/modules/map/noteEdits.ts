// Sửa bộ não theo một dòng ghi chú: áp dụng các thay đổi AI đề nghị, hoàn tác đúng các thay đổi đó, và viết chúng ra cho người đọc.
// Không gọi AI, không đụng React, nên có test: tests/note-jobs.test.ts.

import { dayText, dueOf, readDay } from "../../core/dates";
import { itemPath, itemsFromRoute, findOrCreateGroup, itemTitle } from "../../core/helpers";
import { t, typeLabel } from "../../core/i18n";
import { ownItems } from "../../core/seed";
import { splitItems } from "../../core/store";
import { STATUS_LABEL, type Brain, type BrainNode, type Item, type NodeStatus } from "../../core/types";

/** Một thay đổi AI đề nghị. Có `id` là sửa mục đang có, không có là thêm mục mới. Trường nào thiếu thì không đổi. */
export interface Op {
  id?: string;
  text?: string;
  type?: BrainNode["type"];
  status?: NodeStatus;
  due?: string | null; // null là bỏ deadline
  branchId?: string;
  group?: string | null; // tên project, chưa có thì tạo. null là rời project
  summary?: string; // thêm vào sau tóm tắt đang có, không thay
  into?: string; // gộp mục này vào mục kia
  gone?: true;
}

/** Cách AI định làm một lệnh. */
export interface Plan {
  say: string;
  ops: Op[];
  sure: boolean; // AI thấy lệnh rõ ràng
  left: number; // số mục hợp với lệnh mà chưa được xét, vì nhiều quá
  by: string;
}

/** Một mục trước và sau. Thiếu `before` là mục mới, thiếu `after` là mục đã mất. */
export interface Change {
  before?: Item;
  after?: Item;
}

const MOST_AUTO = 10; // đổi nhiều hơn chừng này mục thì hỏi trước

/** Chữ của một item, không phụ thuộc thứ tự trường: bản đọc lại từ SQLite có thể xếp trường khác lúc lưu. */
const written = (item: Item): string => JSON.stringify(Object.entries(item).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
const same = (a: Item, b: Item): boolean => a === b || written(a) === written(b);
const joined = (...parts: (string | undefined)[]): string | undefined => parts.filter(Boolean).join("\n") || undefined;

/** Gộp `from` vào `to`: tên, tóm tắt và link của mục mất đi được giữ trong mục còn lại. */
function merged(to: BrainNode, from: BrainNode): BrainNode {
  const tags = [...new Set([...(to.tags ?? []), ...(from.tags ?? [])])];
  return {
    ...to, due: to.due ?? from.due, url: to.url ?? from.url, tags: tags.length ? tags : to.tags,
    summary: joined(to.summary, from.text === to.text ? undefined : from.text, from.summary, to.url && from.url !== to.url ? from.url : undefined),
  };
}

/** Bộ não sau khi áp dụng, và từng mục đã đổi. Mục hay nhánh không còn nữa thì bỏ qua thay đổi đó. */
export function applyOps(items: Item[], ops: Op[]): { next: Item[]; changes: Change[] } {
  let next = items;
  const put = (it: Item) => { next = next.map((x) => (x.id === it.id ? it : x)); };
  const drop = (id: string) => { next = next.filter((x) => x.id !== id); };
  for (const op of ops) {
    const brain = splitItems(next);
    const branchId = brain.branches.some((b) => b.id === op.branchId) ? op.branchId : undefined;
    if (!op.id) {
      if (op.text && (branchId ?? brain.branches[0])) {
        next = [...next, ...itemsFromRoute({ target: "node", title: op.text, type: op.type ?? "Việc", branchId, groupName: op.group, due: op.due ?? undefined, summary: op.summary, confidence: 0, why: "", by: "" }, brain)];
      }
      continue;
    }
    const item = next.find((x) => x.id === op.id);
    if (item?.kind === "group") {
      put({ ...item, name: op.text ?? item.name, branchId: branchId ?? item.branchId });
      // Mục bên trong đi theo project, nếu không chúng nằm lại nhánh cũ và rời project.
      if (branchId) next = next.map((x) => (x.kind === "node" && x.groupId === item.id && x.branchId !== branchId ? { ...x, branchId } : x));
    }
    if (item?.kind !== "node") continue;
    if (op.gone) {
      drop(item.id);
      continue;
    }
    if (op.into) {
      const to = brain.nodes.find((n) => n.id === op.into);
      if (!to || to.id === item.id) continue;
      put(merged(to, item));
      drop(item.id);
      continue;
    }
    const home = branchId ?? item.branchId;
    let groupId = home === item.branchId ? item.groupId : null;
    if (op.group !== undefined) {
      const { group, created } = findOrCreateGroup(brain, home, op.group);
      next = [...next, ...created];
      groupId = group?.id ?? null;
    }
    put({
      ...item, branchId: home, groupId, text: op.text ?? item.text, type: op.type ?? item.type, status: op.status ?? item.status,
      due: op.due === undefined ? item.due : op.due ?? undefined, summary: op.summary ? joined(item.summary, op.summary) : item.summary,
    });
  }
  const old = new Map(items.map((it) => [it.id, it])), now = new Set(next.map((it) => it.id));
  const changes: Change[] = [];
  // Mục đã sửa là của người dùng, không còn là mẫu.
  next = next.map((it) => {
    const before = old.get(it.id);
    if (before && same(before, it)) return before;
    const [after] = ownItems([it]);
    changes.push({ before, after });
    return after;
  });
  for (const before of items) if (!now.has(before.id)) changes.push({ before });
  return { next, changes };
}

/** Trả lại đúng các mục của một lệnh. Mục đã bị sửa tiếp sau lệnh đó thì giữ nguyên và được đếm trong `left`. */
export function revertChanges(items: Item[], changes: Change[]): { next: Item[]; left: number } {
  const now = new Map(items.map((it) => [it.id, it])), branches = new Set(items.filter((it) => it.kind === "branch").map((it) => it.id));
  const put = new Map<string, Item>(), drop = new Set<string>(), back: Item[] = [];
  let left = 0;
  for (const { before, after } of changes) {
    const current = now.get((before ?? after)!.id);
    const untouched = after ? !!current && same(current, after) : !current;
    const homeless = !!before && "branchId" in before && !branches.has(before.branchId); // nhánh cũ đã bị xoá: trả về đó là mất hút
    if (!untouched || homeless) left++;
    else if (!before) drop.add(after!.id);
    else if (after) put.set(before.id, before);
    else back.push(before);
  }
  const next = [...items.map((it) => put.get(it.id) ?? it), ...back];
  // Project do lệnh tạo ra mà đang chứa mục khác thì ở lại.
  for (const it of next) if (it.kind === "node" && !drop.has(it.id) && it.groupId && drop.delete(it.groupId)) left++;
  return { next: next.filter((it) => !drop.has(it.id)), left };
}

/** Vì sao phải hỏi trước khi làm. Trống là làm luôn được. */
export function whyAsk(plan: Plan, changes: Change[]): string {
  if (plan.left) return t("Nhiều mục quá nên AI chưa xét {0} mục.", plan.left);
  if (plan.ops.some((op) => op.gone || op.into)) return t("Lệnh này có xoá hoặc gộp.");
  if (changes.length > MOST_AUTO) return t("Lệnh này đổi {0} mục.", changes.length);
  return plan.sure ? "" : t("AI chưa chắc đã hiểu đúng ý bạn.");
}

/** Một thay đổi viết cho người đọc: tên mục, và nó đổi gì. `was` và `now` là bộ não trước và sau. */
export function describeChange({ before, after }: Change, ops: Op[], was: Brain, now: Brain, today: string): { title: string; detail: string } {
  if (!before) return { title: itemTitle(after!), detail: after!.kind === "group" ? t("Project mới trong {0}", itemPath(after!, now)) : [t("Mục mới trong {0}", itemPath(after!, now)), after!.kind === "node" && dueOf(after!) && dayText(dueOf(after!)!, today)].filter(Boolean).join(" · ") };
  const title = itemTitle(before);
  if (!after) {
    const into = ops.find((op) => op.id === before.id)?.into, to = was.nodes.find((n) => n.id === into);
    return { title, detail: to ? t("Gộp vào \"{0}\"", to.text) : t("Xoá") };
  }
  const parts: string[] = [], from = itemPath(before, was), at = itemPath(after, now);
  if (itemTitle(after) !== title) parts.push(t("Tên mới: {0}", itemTitle(after)));
  if (before.kind === "node" && after.kind === "node") {
    const [a, b] = [dueOf(before), dueOf(after)], day = (d?: string) => (d ? dayText(d, today) : t("chưa có DL"));
    if (a !== b) parts.push(`${day(a)} → ${day(b)}`);
    if (before.status !== after.status) parts.push(`${t(STATUS_LABEL[before.status])} → ${t(STATUS_LABEL[after.status])}`);
    if (before.type !== after.type) parts.push(`${typeLabel(before.type)} → ${typeLabel(after.type)}`);
    if (before.summary !== after.summary) parts.push(t("thêm vào tóm tắt"));
  }
  if (from !== at) parts.push(`${from} → ${at}`);
  return { title, detail: parts.join(" · ") };
}

const text = (value: unknown): string | undefined => (typeof value === "string" && value.trim() ? value : undefined);

/** Đọc bản kế hoạch đã lưu. Sai dạng thì bỏ, để một bản lưu hỏng không sửa bậy bộ não. */
export function readPlanSaved(raw: unknown): Plan | null {
  const p = raw as Partial<Plan> | null;
  if (!p || typeof p !== "object" || typeof p.say !== "string" || typeof p.by !== "string" || !Array.isArray(p.ops)) return null;
  const ops: Op[] = [];
  for (const o of p.ops as unknown as (Record<string, unknown> | null)[]) {
    if (!o || typeof o !== "object" || ("id" in o && !text(o.id)) || ("into" in o && !text(o.into))) return null;
    ops.push({
      ...(text(o.id) && { id: o.id as string }), ...(text(o.text) && { text: o.text as string }), ...(text(o.branchId) && { branchId: o.branchId as string }),
      ...((o.type === "Việc" || o.type === "Ý tưởng") && { type: o.type }), ...((o.status === 0 || o.status === 1 || o.status === 2) && { status: o.status }),
      ...((o.due === null || readDay(o.due)) && { due: o.due as string | null }), ...((o.group === null || text(o.group)) && { group: o.group as string | null }),
      ...(text(o.summary) && { summary: o.summary as string }), ...(text(o.into) && { into: o.into as string }), ...(o.gone === true && { gone: true as const }),
    });
  }
  return { say: p.say, by: p.by, ops, sure: p.sure === true, left: Number(p.left) || 0 };
}
