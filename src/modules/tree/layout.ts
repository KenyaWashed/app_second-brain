// Phần tính toán của trang Cây, không đụng tới màn hình nên test được:
// dựng cây từ bộ não, chia hai bên, xếp chỗ từng nút và vẽ đường nối.
// Khung rộng: Kenyawashed ở giữa, nhánh toả hai bên. Khung hẹp: một cột thụt vào dần, đọc từ trên xuống.

import { branchShape, leafKind } from "../../core/helpers";
import { t } from "../../core/i18n";
import type { Brain, LeafKind, Shape } from "../../core/types";
import { NEWS_SHAPE, TOPICS } from "../../core/types";

export type NodeType = "branch" | "group" | "leaf";

/** Một nút trên sơ đồ. Chủ đề tin cũng là "group", nhưng không có itemId vì không mở để đọc được. */
export interface TreeNode {
  key: string;
  type: NodeType;
  label: string;
  itemId?: string;
  shape?: Shape;
  kind?: LeafKind;
  note?: string;
  kids: TreeNode[];
}

export interface Point {
  x: number;
  y: number;
}

/** Một nút đã có chỗ. x là đầu phía trong, nơi đường nối đi vào; mọi độ dài đều tính ra phía ngoài. */
export interface Placed extends Point {
  node: TreeNode;
  depth: number;
  side: 1 | -1;
  parentKey: string;
  label: string; // tên đã cắt cho vừa chỗ
  note: string; // ghi chú đứng sau tên, bỏ trống khi không đủ chỗ
  textAt: number; // từ x tới đầu chữ
  length: number; // từ x tới hết chữ hoặc hết vạch
  toggleAt: number; // từ x tới giữa ô gập mở, chỉ có nghĩa khi có con
}

export interface Layout {
  placed: Placed[];
  root: Point;
  width: number;
  height: number;
  narrow: boolean;
}

export type Offsets = Record<string, { dx: number; dy: number }>;

/** Đo bề rộng chữ theo kiểu chữ của từng loại nút. */
export type Measure = (text: string, style: NodeType | "note") => number;

export interface LayoutOptions {
  width: number;
  narrow: boolean;
  measure: Measure;
}

export const ROOT = "root";
export const ROOT_RADIUS = 82;
export const ROW = 24; // một hàng ở khung rộng
export const ROW_NARROW = 42; // một hàng ở khung hẹp, đủ cao để bấm bằng ngón tay
export const MARK = 20; // chỗ cho dấu trước chữ
export const NOTE_GAP = 8;
export const TOGGLE = 12; // cạnh ô gập mở
export const NARROW_ROOT: Point = { x: 48, y: 52 };

const BRANCH_GAP = 14;
const STUB = 14; // từ nút cha tới đường dọc
const EDGE = 28; // lề hai bên khung
const BREATH = 8; // khoảng trống giữa tên và ô gập mở
const LEAF_MIN = 130;
const COLUMN = { branch: { min: 84, max: 170 }, group: { min: 84, max: 200 } };
const NARROW = { top: 124, left: 66, indent: 26, right: 16, toggle: 44, maxWidth: 560 };

/** Dựng cây dữ liệu từ bộ não: nhánh > nhóm > việc, cộng thêm nhánh News chỉ gồm bài chưa đọc. */
export function buildTree(brain: Brain): TreeNode[] {
  const toLeaf = (n: Brain["nodes"][number]): TreeNode => ({ key: n.id, type: "leaf", label: n.text, itemId: n.id, kind: leafKind(n), kids: [] });
  const roots = brain.branches.map((b): TreeNode => {
    const nodes = brain.nodes.filter((n) => n.branchId === b.id);
    const own = brain.groups.filter((g) => g.branchId === b.id);
    const groups = own.map((g): TreeNode => ({ key: g.id, type: "group", label: g.name, itemId: g.id, note: g.deploy ? t(g.deploy) : undefined, kids: nodes.filter((n) => n.groupId === g.id).map(toLeaf) }));
    // Việc trỏ tới một nhóm đã xoá hay nhóm của nhánh khác thì nối thẳng vào nhánh, nếu không nó biến mất khỏi cây.
    const loose = nodes.filter((n) => !own.some((g) => g.id === n.groupId)).map(toLeaf);
    return { key: b.id, type: "branch", label: b.name, itemId: b.id, shape: branchShape(b), kids: [...groups, ...loose] };
  });
  const unread = brain.news.filter((n) => !n.read);
  const topics = TOPICS.map((topic): TreeNode => ({
    key: "topic:" + topic,
    type: "group",
    label: t(topic),
    kids: unread.filter((n) => n.topic === topic).map((n): TreeNode => ({ key: n.id, type: "leaf", label: n.title, itemId: n.id, kind: "todo", kids: [] })),
  }));
  roots.push({ key: "news", type: "branch", label: "News", shape: NEWS_SHAPE, note: String(unread.length), kids: topics.filter((topic) => topic.kids.length > 0) });
  return roots;
}

/** Số lá nằm dưới một nút. */
export function countLeaves(node: TreeNode): number {
  return node.type === "leaf" ? 1 : node.kids.reduce((sum, k) => sum + countLeaves(k), 0);
}

/** Số hàng một nút chiếm khi mở hết. */
const rowsOf = (node: TreeNode): number => (node.kids.length ? node.kids.reduce((sum, k) => sum + rowsOf(k), 0) : 1);

/**
 * Chia các nhánh sang trái và phải sao cho hai bên cao gần bằng nhau, vẫn giữ thứ tự.
 * Tính theo lúc mở hết, để gập một nhánh không làm nhánh khác nhảy sang bên kia.
 */
export function splitSides(roots: TreeNode[]): [TreeNode[], TreeNode[]] {
  const weights = roots.map((r) => rowsOf(r) + BRANCH_GAP / ROW);
  const total = weights.reduce((a, b) => a + b, 0);
  let cut = 0, best = Infinity, left = 0;
  for (let i = 0; i < roots.length; i++) {
    const diff = Math.abs(total - 2 * left);
    if (diff < best) { best = diff; cut = i; }
    left += weights[i];
  }
  return [roots.slice(0, cut), roots.slice(cut)];
}

/** Cắt chữ cho vừa bề rộng, thêm dấu ba chấm nếu phải cắt. */
export function clip(text: string, max: number, width: (text: string) => number): string {
  if (width(text) <= max) return text;
  const chars = Array.from(text);
  let low = 0, high = chars.length;
  while (low < high) {
    const mid = Math.ceil((low + high) / 2);
    if (width(chars.slice(0, mid).join("").trimEnd() + "…") <= max) low = mid;
    else high = mid - 1;
  }
  return chars.slice(0, low).join("").trimEnd() + "…";
}

/** Tên và ghi chú vừa trong một bề rộng. Chật quá thì bỏ ghi chú trước, rồi mới cắt tên. */
function fitHead(node: TreeNode, room: number, measure: Measure): { label: string; note: string; length: number } {
  const width = (t: string) => measure(t, node.type);
  const noteWidth = node.note ? NOTE_GAP + measure(node.note, "note") : 0;
  if (width(node.label) + noteWidth <= room) return { label: node.label, note: node.note ?? "", length: width(node.label) + noteWidth };
  const label = clip(node.label, room, width);
  return { label, note: "", length: width(label) };
}

/** Xếp chỗ mọi nút đang hiện. Danh sách trả về theo thứ tự đọc: cha trước, con sau. */
export function layout(roots: TreeNode[], folded: ReadonlySet<string>, options: LayoutOptions): Layout {
  return options.narrow ? layoutNarrow(roots, folded, options) : layoutWide(roots, folded, options);
}

/** Bề rộng của tên kèm ghi chú và dấu. */
function headWidth(node: TreeNode, measure: Measure): number {
  return (node.shape ? MARK : 0) + measure(node.label, node.type) + (node.note ? NOTE_GAP + measure(node.note, "note") : 0);
}

function layoutWide(roots: TreeNode[], folded: ReadonlySet<string>, { width, measure }: LayoutOptions): Layout {
  const placed: Placed[] = [];
  const half = width / 2 - EDGE;
  const [left, right] = splitSides(roots);
  let height = 2 * ROOT_RADIUS;

  for (const [list, side] of [[left, -1], [right, 1]] as [TreeNode[], 1 | -1][]) {
    // Bề rộng cột theo tên dài nhất của bên đó, kể cả nút đang gập, để cột không xê dịch khi gập mở.
    const columnOf = (nodes: TreeNode[], { min, max }: { min: number; max: number }) => Math.min(max, Math.max(min, ...nodes.map((n) => headWidth(n, measure) + BREATH)));
    const groups = list.flatMap((b) => b.kids).filter((n) => n.type === "group");
    let branchWidth = columnOf(list, COLUMN.branch), groupWidth = groups.length ? columnOf(groups, COLUMN.group) : 0;
    const step = TOGGLE + 2 * STUB; // từ hết vạch của một cột tới đầu cột sau
    const branchX = ROOT_RADIUS + 2 * STUB;
    // Khung không đủ rộng thì bóp hai cột tên trước, để lá vẫn đọc được.
    let lack = LEAF_MIN + MARK - (half - branchX - branchWidth - groupWidth - 2 * step);
    if (lack > 0 && groupWidth) { const cut = Math.min(lack, groupWidth - COLUMN.group.min); groupWidth -= cut; lack -= cut; }
    if (lack > 0) branchWidth -= Math.min(lack, branchWidth - COLUMN.branch.min);
    const groupX = branchX + branchWidth + step;
    const columns = [0, branchX, groupX, groupWidth ? groupX + groupWidth + step : groupX];

    let cursor = 0;
    const mine: Placed[] = [];
    const place = (node: TreeNode, depth: number, parentKey: string): number => {
      const x = columns[depth], leaf = node.type === "leaf";
      const textAt = leaf || node.shape ? MARK : 0;
      const rule = node.type === "branch" ? branchWidth : groupWidth;
      const head = fitHead(node, (leaf ? half - x : rule - BREATH) - textAt, measure);
      const length = leaf ? textAt + head.length : rule;
      const spot: Placed = { node, depth, side, parentKey, x: side * x, y: 0, label: head.label, note: head.note, textAt, length, toggleAt: length + TOGGLE / 2 };
      mine.push(spot);
      const kids = folded.has(node.key) ? [] : node.kids;
      if (kids.length === 0) {
        spot.y = cursor + ROW / 2;
        cursor += ROW;
      } else {
        const ys = kids.map((k) => place(k, depth + 1, node.key));
        spot.y = (ys[0] + ys[ys.length - 1]) / 2;
      }
      return spot.y;
    };
    list.forEach((branch, i) => {
      if (i > 0) cursor += BRANCH_GAP;
      place(branch, 1, ROOT);
    });
    // Cả bên nằm cân quanh Kenyawashed. Làm tròn để nét ngang luôn sắc.
    const middle = cursor / 2;
    for (const p of mine) p.y = Math.round(p.y - middle);
    placed.push(...mine);
    height = Math.max(height, cursor);
  }
  return { placed, root: { x: 0, y: 0 }, width, height, narrow: false };
}

function layoutNarrow(roots: TreeNode[], folded: ReadonlySet<string>, { width, measure }: LayoutOptions): Layout {
  const placed: Placed[] = [];
  const right = Math.min(width, NARROW.maxWidth) - NARROW.right;
  let y = NARROW.top;
  const place = (node: TreeNode, depth: number, parentKey: string) => {
    const x = NARROW.left + (depth - 1) * NARROW.indent;
    const textAt = node.type === "group" ? 0 : MARK;
    const { label, note, length } = fitHead(node, right - x - textAt - (node.kids.length ? NARROW.toggle : 0), measure);
    placed.push({ node, depth, side: 1, parentKey, x, y, label, note, textAt, length: textAt + length, toggleAt: right - x - NARROW.toggle / 2 });
    y += ROW_NARROW;
    if (!folded.has(node.key)) node.kids.forEach((k) => place(k, depth + 1, node.key));
  };
  roots.forEach((branch, i) => {
    if (i > 0) y += BRANCH_GAP;
    place(branch, 1, ROOT);
  });
  return { placed, root: NARROW_ROOT, width, height: y, narrow: true };
}

/**
 * Mỗi bố cục lưu chỗ kéo tay riêng, vì chỗ đã kéo ở khung rộng không hợp với cột dọc.
 * Khoá không có tiền tố là của sơ đồ cũ trước giao diện E6, dùng lại thì các nhánh đè lên nhau nên bỏ qua.
 */
export function offsetKey(key: string, narrow: boolean): string {
  return (narrow ? "narrow:" : "wide:") + key;
}

/** Vị trí cuối cùng = vị trí tự xếp + tổng độ dời của chính nó và các nút cha. */
export function applyOffsets({ placed, root, narrow }: Layout, offsets: Offsets): Map<string, Point> {
  const own = (key: string) => offsets[offsetKey(key, narrow)] ?? { dx: 0, dy: 0 };
  const moved = new Map([[ROOT, own(ROOT)]]);
  const result = new Map<string, Point>([[ROOT, { x: root.x + own(ROOT).dx, y: root.y + own(ROOT).dy }]]);
  // Cha luôn đứng trước con trong danh sách nên độ dời của cha đã tính xong.
  for (const p of placed) {
    const parent = moved.get(p.parentKey)!, self = own(p.node.key);
    const total = { dx: parent.dx + self.dx, dy: parent.dy + self.dy };
    moved.set(p.node.key, total);
    result.set(p.node.key, { x: p.x + total.dx, y: p.y + total.dy });
  }
  return result;
}

/** Đường nối vuông góc từ nút cha (undefined là Kenyawashed) tới nút con. */
export function linkPath(from: Point, parent: Placed | undefined, to: Point, side: 1 | -1, narrow: boolean): string {
  if (narrow) return `M${from.x + (parent ? 7 : 0)} ${from.y + (parent ? 12 : 34)}V${to.y}H${to.x - 4}`;
  const exit = from.x + side * (parent ? parent.toggleAt + TOGGLE / 2 : ROOT_RADIUS);
  // Nét từ Kenyawashed bắt đầu lùi vào một chút để chạm khối sợi, vì khối không tròn đều.
  return `M${parent ? exit : exit - side * 10} ${from.y}H${exit + side * STUB}V${to.y}H${to.x}`;
}

/** Đọc chỗ kéo tay đã lưu. Dữ liệu hỏng thì bỏ qua từng mục, không làm hỏng cả trang. */
export function parseOffsets(raw: string | null): Offsets {
  try {
    const saved: unknown = JSON.parse(raw || "{}");
    if (!saved || typeof saved !== "object") return {};
    return Object.fromEntries(Object.entries(saved as Offsets).filter(([, o]) => Number.isFinite(o?.dx) && Number.isFinite(o?.dy)));
  } catch {
    return {};
  }
}
