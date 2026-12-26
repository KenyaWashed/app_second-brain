// Biến dữ liệu bộ não thành bố cục của bản đồ: khung, nhóm, việc và chỗ đứng của chúng.
// Chỉ là tính toán, không đụng three.js hay trình duyệt, nên có test riêng (tests/map-graph.test.ts).
//
// Bố cục lồng nhau: các khung đứng thành vòng quanh lõi, nhóm bay quanh hình của khung,
// việc bay quanh nhóm. Mọi độ dài tính theo đơn vị của cảnh, khung rộng 2 x FRAME_W.

import type { Brain, BrainNode, LeafKind, Shape } from "../../../core/types";
import { AI_SHAPE, NEWS_SHAPE, STATUS_LABEL, TOPICS } from "../../../core/types";
import { archivedGroupIds, branchPercent, branchShape, leafKind } from "../../../core/helpers";
import { t } from "../../../core/i18n";
import "../en";
import { clamp, seeded, TAU } from "./math";

/** Lớp nào đang hiện trên bản đồ. */
export type Layers = Record<LeafKind | "news", boolean>;

/**
 * Các lớp của bản đồ lúc mở. Việc đã xong không lên bản đồ: chủ app muốn bản đồ chỉ còn thứ phải làm.
 * Chúng vẫn nằm ở trang Cây, Dự án, Tiến độ, và vẫn tính vào phần trăm của nhánh.
 */
export const MAP_LAYERS: Layers = { doing: true, todo: true, done: false, idea: true, news: true };

export interface GraphLeaf {
  id: string;
  itemId: string;
  name: string;
  note: string; // dòng nhỏ dưới tên: trạng thái của việc, hoặc nguồn của bài
  brief: string; // vài dòng đầu của tóm tắt, hiện khi rê chuột
  kind: LeafKind;
  r: number; // cách tâm nhóm
  a: number; // góc quanh nhóm
}

export interface GraphGroup {
  id: string;
  itemId: string | null; // nhóm giả và tên model không có item để mở
  name: string;
  plane: number; // nằm trên quỹ đạo nào của khung
  a: number; // góc trên quỹ đạo
  orbit: number; // cách tâm khung
  reach: number; // việc xa nhất cách tâm nhóm bao nhiêu
  rings: number[]; // bán kính các vòng việc
  figure: number; // bán kính hình nhỏ của nhóm
  corners: number;
  tiltX: number;
  tiltZ: number;
  size: number; // cỡ dấu của việc, 1 là bình thường, đông việc thì nhỏ lại
  leaves: GraphLeaf[];
  done: number; // số việc đã xong đang ẩn vì lớp "done" tắt, để bảng của nhóm nói cho người dùng biết
}

export interface GraphFrame {
  id: string;
  kind: "branch" | "news" | "ai";
  itemId: string | null;
  name: string;
  shape: Shape;
  percent: number | null; // News và Trạm AI không có phần trăm
  a: number; // góc trên vòng khung
  lift: number; // cao thấp so với lõi
  planes: { tiltX: number; tiltZ: number; orbit: number }[];
  groups: GraphGroup[];
}

export interface MapGraph {
  ring: number; // bán kính vòng khung
  scale: number; // cỡ khung, đông khung thì nhỏ lại
  frames: GraphFrame[];
}

export const FRAME_W = 98; // nửa bề rộng khung
export const FRAME_H = 80; // nửa bề cao khung
export const RING = 345;
export const NEWS_ID = "@news";
export const AI_ID = "@ai";
export const LOOSE_NAME = "Chưa vào project";

const ORBIT = 64;
const EDGE = 90; // nhóm và việc không ra quá mức này, để luôn nằm trong khung
const MAX_REACH = 46;
const RING_GAP = 9.5;
const PER_PLANE = 7; // quá số nhóm này thì mở thêm quỹ đạo nghiêng hướng khác

/** Nhóm đang mở: việc đứng thành vòng tròn nhìn thẳng, bán kính và khoảng nhô ra trước khung tính theo đơn vị cảnh. */
export const OPEN_RADIUS = 46;
export const OPEN_FRONT = 44;
const OPEN_NAMES = 14; // chừng này việc có tên đứng cạnh, đông hơn thì chữ đè lên nhau
const OPEN_KINDS: LeafKind[] = ["doing", "todo", "idea", "done"];
const BRIEF = 160;

const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/** Bước nhảy chỗ trên một vòng: chỗ mới rơi vào khoảng trống, việc cũ vẫn đứng yên. */
function slotStep(capacity: number): number {
  let step = Math.max(1, Math.round(capacity * 0.382));
  while (gcd(step, capacity) !== 1) step++;
  return step;
}

/** Xếp `count` việc thành các vòng 5, 11, 17... chỗ quanh nhóm, gói gọn trong maxReach. */
export function leafSpots(count: number, maxReach: number): { spots: { r: number; a: number }[]; rings: number[]; reach: number; size: number } {
  let ringCount = 1;
  for (let room = 5; room < count; ringCount++) room += 5 + 6 * ringCount;
  const reach = Math.min(ringCount === 1 ? 21 : 20 + (ringCount - 1) * RING_GAP, maxReach);
  const first = ringCount === 1 ? reach : Math.max(reach - (ringCount - 1) * RING_GAP, Math.min(12, reach * 0.55));
  const gap = ringCount === 1 ? RING_GAP : (reach - first) / (ringCount - 1);
  const rings = Array.from({ length: ringCount }, (_, k) => first + k * gap);
  const spots: { r: number; a: number }[] = [];
  for (let k = 0; k < ringCount; k++) {
    const capacity = 5 + 6 * k, step = slotStep(capacity);
    for (let j = 0; j < capacity && spots.length < count; j++) spots.push({ r: rings[k], a: (((j * step) % capacity) / capacity) * TAU + k * 0.7 });
  }
  return { spots, rings, reach, size: clamp(Math.min(gap / RING_GAP, first / 16), 0.36, 1) };
}

/** Chỗ của một việc khi nhóm của nó đang mở, tính từ tâm nhóm trên mặt phẳng nhìn thẳng. */
export interface OpenSpot {
  x: number;
  y: number;
  side: 1 | -1; // tên đứng bên phải hay bên trái dấu
  named: boolean;
  size: number; // cỡ dấu, 1 là bình thường
}

/** Hai tên liền nhau ở một bên cách nhau bao xa theo chiều dọc, khi bên đó có `rows` tên. */
export const openGap = (rows: number): number => Math.min(24, (1.84 * OPEN_RADIUS) / Math.max(1, rows - 1));

/** Bên nhiều tên nhất có bao nhiêu tên, khi nhóm đang mở có `count` việc. */
export const openRows = (count: number): number => (Math.min(count, OPEN_NAMES) + 1) >> 1;

/** Vòng ngoài có tên, chia đều hai bên và cách đều theo chiều dọc để tên không đè nhau. Việc còn lại xếp ở trong. */
export function openSpots(count: number): OpenSpot[] {
  const named = Math.min(count, OPEN_NAMES);
  const out = Array.from({ length: named }, (_, i): OpenSpot => {
    const side = i % 2 ? -1 : 1, rows = (named + (side === 1 ? 1 : 0)) >> 1;
    const y = ((rows - 1) / 2 - (i >> 1)) * openGap(rows);
    return { x: side * Math.sqrt(OPEN_RADIUS ** 2 - y * y), y, side, named: true, size: 1 };
  });
  if (count > named) {
    const { spots, size } = leafSpots(count - named, OPEN_RADIUS * 0.76);
    for (const { r, a } of spots) out.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, side: Math.cos(a) < 0 ? -1 : 1, named: false, size: Math.min(0.8, size) });
  }
  return out;
}

/**
 * Thứ tự việc trong nhóm đang mở: đang làm đứng đầu, đã xong đứng cuối.
 * `before` là thứ tự đang hiện. Việc đã có trong đó đứng yên, để đổi trạng thái không làm nó nhảy chỗ.
 */
export function openOrder(leaves: GraphLeaf[], before: string[] = []): GraphLeaf[] {
  const known = new Map(before.map((id, i) => [id, i]));
  const rank = (l: GraphLeaf) => known.get(l.id) ?? before.length + OPEN_KINDS.indexOf(l.kind);
  return [...leaves].sort((a, b) => rank(a) - rank(b));
}

/** Một nhóm chưa có chỗ đứng. */
interface RawGroup {
  id: string;
  itemId: string | null;
  name: string;
  leaves: Omit<GraphLeaf, "r" | "a">[];
  done: number;
}

/** Đặt các nhóm lên một hay nhiều quỹ đạo của khung. */
function placeGroups(frameId: string, raw: RawGroup[]): Pick<GraphFrame, "planes" | "groups"> {
  const planeCount = Math.max(1, Math.ceil(raw.length / PER_PLANE));
  const random = seeded("moon" + frameId);
  const planes = Array.from({ length: planeCount }, (_, p) => ({
    tiltX: planeCount === 1 ? 0.42 + random() * 0.3 : -0.62 + (1.24 * p) / (planeCount - 1),
    tiltZ: (random() - 0.5) * 0.6,
    orbit: ORBIT,
  }));
  // Cả nhánh đông việc thì mọi dấu nhỏ lại, nếu không ánh sáng cộng dồn thành một mảng trắng.
  const crowd = Math.sqrt(110 / Math.max(110, raw.reduce((n, g) => n + g.leaves.length, 0)));
  const groups = raw.map((g, i): GraphGroup => {
    const plane = i % planeCount, slot = Math.floor(i / planeCount);
    const mates = Math.floor((raw.length - 1 - plane) / planeCount) + 1; // số nhóm cùng quỹ đạo
    const room = mates < 2 ? MAX_REACH : Math.max(13, (ORBIT * Math.sin(Math.PI / mates)) / Math.sqrt(planeCount)); // không lấn sang nhóm bên cạnh
    const { spots, rings, reach, size } = leafSpots(g.leaves.length, Math.min(MAX_REACH, room));
    const tilt = seeded("leaf" + g.id);
    return {
      id: g.id, itemId: g.itemId, name: g.name, plane,
      a: (slot / mates) * TAU + (plane * Math.PI) / mates,
      orbit: Math.min(ORBIT, EDGE - reach), reach,
      rings: g.leaves.length ? rings : [],
      figure: 11 * clamp(rings[0] / 20, 0.6, 1),
      corners: 3 + Math.floor(seeded("k" + g.id)() * 3),
      tiltX: rings.length > 1 ? 0.85 + tilt() * 0.3 : 0.6 + tilt() * 0.35, tiltZ: tilt() - 0.5, size: Math.min(size, crowd), // luôn ngả về phía người xem để các việc không che nhau
      leaves: g.leaves.map((leaf, m) => ({ ...leaf, ...spots[m] })),
      done: g.done,
    };
  });
  return { planes, groups };
}

/** Phần đầu của tóm tắt, gọn thành một đoạn. */
const briefOf = (summary: string | undefined): string => {
  const text = (summary ?? "").slice(0, BRIEF * 2).replace(/\s+/g, " ").trim();
  return text.length > BRIEF ? text.slice(0, BRIEF - 1).trimEnd() + "…" : text;
};

const nodeLeaf = (n: BrainNode): RawGroup["leaves"][number] => {
  const kind = leafKind(n);
  return { id: n.id, itemId: n.id, name: n.text, note: kind === "idea" ? t("Ý tưởng") : t(STATUS_LABEL[n.status]), brief: briefOf(n.summary), kind };
};

/** Các nhóm của mọi nhánh, đi qua danh sách việc đúng một lần để hàng nghìn việc vẫn nhanh. */
function groupsByBranch(brain: Brain, layers: Layers): Map<string, RawGroup[]> {
  const byBranch = new Map<string, RawGroup[]>(brain.branches.map((b) => [b.id, []]));
  const byGroup = new Map<string, { branchId: string; raw: RawGroup }>();
  const archived = archivedGroupIds(brain); // project đã xong hết: rời bản đồ, nằm ở tab Lưu trữ của trang Dự án
  for (const g of brain.groups) {
    if (archived.has(g.id)) continue;
    const raw: RawGroup = { id: g.id, itemId: g.id, name: g.name, leaves: [], done: 0 };
    byBranch.get(g.branchId)?.push(raw);
    byGroup.set(g.id, { branchId: g.branchId, raw });
  }
  const loose = new Map<string, RawGroup>();
  const looseDone = new Map<string, number>(); // việc lẻ đã xong đang ẩn, đếm theo nhánh
  for (const n of brain.nodes) {
    if (n.groupId && archived.has(n.groupId)) continue; // không rơi vào nhóm giả, cũng không tính là đang ẩn
    const kind = leafKind(n);
    const home = n.groupId ? byGroup.get(n.groupId) : undefined;
    const own = home && home.branchId === n.branchId ? home.raw : undefined;
    if (!layers[kind]) {
      if (kind !== "done") continue;
      if (own) own.done++;
      else looseDone.set(n.branchId, (looseDone.get(n.branchId) ?? 0) + 1);
      continue;
    }
    if (own) {
      own.leaves.push(nodeLeaf(n));
      continue;
    }
    // Không có nhóm, hoặc nhóm đã bị xoá: vẫn phải thấy việc đó trên bản đồ.
    let raw = loose.get(n.branchId);
    if (!raw) loose.set(n.branchId, (raw = { id: "@loose:" + n.branchId, itemId: null, name: t(LOOSE_NAME), leaves: [], done: 0 }));
    raw.leaves.push(nodeLeaf(n));
  }
  // Nhóm giả chỉ có khi còn việc lẻ đang hiện: việc lẻ đã xong không tự dựng ra một nhóm trống.
  for (const [branchId, raw] of loose) {
    raw.done = looseDone.get(branchId) ?? 0;
    byBranch.get(branchId)?.push(raw);
  }
  return byBranch;
}

/** Dựng bố cục bản đồ từ dữ liệu, lớp đang hiện và tên các model AI. */
export function buildGraph(brain: Brain, layers: Layers, aiNames: string[], say: (vi: string) => string = t): MapGraph {
  const groups = groupsByBranch(brain, layers);
  const frames: Omit<GraphFrame, "a" | "lift">[] = brain.branches.map((b) => ({
    id: b.id, kind: "branch", itemId: b.id, name: b.name, shape: branchShape(b), percent: branchPercent(brain, b.id),
    ...placeGroups(b.id, groups.get(b.id) ?? []),
  }));
  if (layers.news) {
    const unread = brain.news.filter((n) => !n.read);
    const topics = TOPICS.map((topic): RawGroup => ({
      id: "@topic:" + topic, itemId: null, name: say(topic), done: 0,
      leaves: unread.filter((n) => (TOPICS.includes(n.topic) ? n.topic : "Khác") === topic).map((n) => ({ id: n.id, itemId: n.id, name: n.title, note: t("{0}, {1} phút đọc", n.source, n.minutes), brief: briefOf(n.summary), kind: "todo" })),
    }));
    frames.push({ id: NEWS_ID, kind: "news", itemId: null, name: "News", shape: NEWS_SHAPE, percent: null, ...placeGroups(NEWS_ID, topics.filter((t) => t.leaves.length)) });
  }
  const models = aiNames.map((name, i): RawGroup => ({ id: `@model:${i}`, itemId: null, name, leaves: [], done: 0 }));
  frames.push({ id: AI_ID, kind: "ai", itemId: null, name: say("Trạm AI"), shape: AI_SHAPE, percent: null, ...placeGroups(AI_ID, models) });

  // Quá 8 khung thì vừa nới vòng vừa thu khung, để hai khung cạnh nhau không đè lên nhau.
  const crowd = Math.max(1, frames.length / 8);
  const phase = frames.length <= 2 ? 0.7 : 0;
  return {
    ring: RING * crowd ** 0.62,
    scale: crowd ** -0.36,
    frames: frames.map((f, i) => ({ ...f, a: Math.PI / 2 + phase - (i / frames.length) * TAU, lift: i % 2 ? -22 : -42 })),
  };
}

/** Một điểm trên quỹ đạo nghiêng, ghi vào `out` để vòng lặp vẽ không phải tạo mảng mới. */
export function orbitPoint(out: Float64Array, radius: number, angle: number, tiltX: number, tiltZ: number): void {
  const flat = Math.cos(angle) * radius, y = flat * Math.sin(tiltZ), z = Math.sin(angle) * radius;
  out[0] = flat * Math.cos(tiltZ);
  out[1] = y * Math.cos(tiltX) - z * Math.sin(tiltX);
  out[2] = y * Math.sin(tiltX) + z * Math.cos(tiltX);
}
