// Các hàm nhỏ dùng ở nhiều màn hình.

import { newId } from "./store";
import type { AssistantPrefs, Brain, Branch, BrainNode, Group, Item, LeafKind, NewsItem, RouteResult, Settings, Shape } from "./types";
import { BRANCH_SHAPES, NEWS_SHAPE } from "./types";

/** Hình của một nhánh theo chỉ số đã chọn. */
export function branchShape(branch: Branch | undefined): Shape {
  const n = BRANCH_SHAPES.length;
  return BRANCH_SHAPES[(((branch?.color ?? 0) % n) + n) % n] ?? BRANCH_SHAPES[0];
}

/** Hình cho một item bất kỳ: nút và nhóm lấy hình của nhánh, tin lấy hình của News. */
export function itemShape(item: Item, brain: Brain): Shape {
  if (item.kind === "news") return NEWS_SHAPE;
  if (item.kind === "branch") return branchShape(item);
  return branchShape(brain.branches.find((b) => b.id === item.branchId));
}

/** Dấu trạng thái của một nút. Đang làm và đã xong luôn thắng loại "Ý tưởng". */
export function leafKind(node: Pick<BrainNode, "status" | "type">): LeafKind {
  if (node.status === 1) return "doing";
  if (node.status === 2) return "done";
  return node.type === "Ý tưởng" ? "idea" : "todo";
}

/** Đường dẫn dễ đọc của một item, ví dụ "Research › E2D". */
export function itemPath(item: Item, brain: Brain): string {
  if (item.kind === "news") return "News › " + item.topic;
  if (item.kind === "branch") return item.name;
  const branch = brain.branches.find((b) => b.id === item.branchId)?.name ?? "?";
  if (item.kind === "group") return branch;
  const group = brain.groups.find((g) => g.id === item.groupId)?.name;
  return group ? `${branch} › ${group}` : branch;
}

/** Tên hiển thị của một item. */
export function itemTitle(item: Item): string {
  if (item.kind === "node") return item.text;
  if (item.kind === "news") return item.title;
  return item.name;
}

/**
 * Tìm nhóm theo tên trong một nhánh. Chưa có thì tạo nhóm mới.
 * Trả về nhóm và danh sách item cần lưu thêm (nhóm mới, nếu có).
 */
export function findOrCreateGroup(brain: Brain, branchId: string, name: string | null | undefined, deploy?: Group["deploy"]): { group: Group | null; created: Item[] } {
  const clean = (name || "").trim();
  if (!clean) return { group: null, created: [] };
  const found = brain.groups.find((g) => g.branchId === branchId && g.name.toLowerCase() === clean.toLowerCase());
  if (found) return { group: found, created: [] };
  const group: Group = { id: newId("g"), kind: "group", branchId, name: clean, keywords: [clean.toLowerCase()], deploy: deploy ?? null };
  return { group, created: [group] };
}

/** Biến kết quả xếp nhánh (đã được người dùng sửa trong thẻ nháp) thành item để lưu. */
export function itemsFromRoute(route: RouteResult, brain: Brain): Item[] {
  if (route.target === "news") {
    const news: NewsItem = {
      id: newId("news"), kind: "news", title: route.title, topic: route.topic ?? "Khác",
      minutes: 10, source: route.source || "tự thêm", url: route.url, summary: route.summary, tags: route.tags, read: false,
    };
    return [news];
  }
  const branchId = route.branchId || brain.branches[0]?.id || "";
  const { group, created } = findOrCreateGroup(brain, branchId, route.groupName, route.deploy);
  const node: BrainNode = {
    id: newId("n"), kind: "node", branchId, groupId: group?.id ?? null, text: route.title,
    type: route.type, status: 0, due: route.due, url: route.url, summary: route.summary, tags: route.tags,
  };
  return [...created, node];
}

/** Đếm số việc xong trên tổng số việc của một nhánh, dùng cho thanh tiến độ. */
export function branchProgress(brain: Brain, branchId: string): { done: number; total: number } {
  const nodes = brain.nodes.filter((n) => n.branchId === branchId && n.type === "Việc");
  return { done: nodes.filter((n) => n.status === 2).length, total: nodes.length };
}

/** Phần trăm việc đã xong của một nhánh, làm tròn. Nhánh chưa có việc nào thì là 0. Chỉ ghi 100 khi xong hết. */
export function branchPercent(brain: Brain, branchId: string): number {
  const { done, total } = branchProgress(brain, branchId);
  return percentDone(done, total);
}

/** Phần trăm đã xong, làm tròn. Chưa có việc nào thì là 0, chỉ ghi 100 khi xong hết. */
export function percentDone(done: number, total: number): number {
  if (!total) return 0;
  return done === total ? 100 : Math.min(99, Math.round((done / total) * 100));
}

/**
 * Id các project đã đóng: có ít nhất một nút và mọi nút đều đã xong. Tính ra từ dữ liệu, không lưu ở đâu,
 * nên đổi một task về chưa xong hoặc thêm task mới là project tự mở lại.
 */
export function archivedGroupIds(brain: Brain): Set<string> {
  const open = new Set<string>();
  const used = new Set<string>();
  for (const n of brain.nodes) {
    if (!n.groupId) continue;
    used.add(n.groupId);
    if (n.status !== 2) open.add(n.groupId);
  }
  return new Set(brain.groups.filter((g) => used.has(g.id) && !open.has(g.id)).map((g) => g.id));
}

/** Công tắc của trợ lý. Bản cài đặt cũ không có thì mọi thứ đang bật. */
export function assistantPrefs(settings: Pick<Settings, "assistant">): AssistantPrefs {
  return { days: true, late: true, trips: true, toast: false, ...settings.assistant };
}

/** Chỉ giữ link http/https để tránh link lạ như javascript:. */
export function safeUrl(url: string | undefined): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

/**
 * Cắt chuỗi mà không để lại nửa ký tự. Emoji và ký hiệu toán chiếm hai đơn vị trong chuỗi của JavaScript: cắt trúng giữa,
 * hoặc AI trả về một nửa, thì lõi Rust từ chối cả lệnh có chứa chuỗi đó (lưu paper hỏng, hỏi AI hỏng).
 */
export const cut = (value: string, max: number): string => value.slice(0, max).replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, "");
