// Tìm thứ nằm dưới con trỏ. Vật nhỏ thắng khung ở sau nó, khung ở gần thắng khung ở xa.

import type { Matrix4 } from "three";
import { MARK, markPixels } from "./marks";
import { CORNERS, type FrameNode, type GroupNode, type LeafNode, type MapNode, type World } from "./world";

export interface Screen {
  view: Matrix4; // từ toạ độ cảnh ra màn hình
  width: number;
  height: number;
  base: number; // khoảng cách mà dấu có đúng cỡ đã ghi
  unit: number; // đơn vị cảnh sang điểm ảnh, ở khoảng cách 1
  mark: number; // cỡ dấu theo màn hình
}

/** Tính chỗ trên màn hình của mọi khung, nhóm, việc. */
export function project(world: World, s: Screen): void {
  for (const n of world.frames) projectNode(n, s);
  for (const n of world.groups) projectNode(n, s);
  for (const n of world.leaves) projectNode(n, s);
}

function projectNode(n: MapNode, s: Screen): void {
  const e = s.view.elements;
  const w = e[3] * n.x + e[7] * n.y + e[11] * n.z + e[15];
  n.depth = w;
  n.sx = ((e[0] * n.x + e[4] * n.y + e[8] * n.z + e[12]) / w * 0.5 + 0.5) * s.width;
  n.sy = (0.5 - (e[1] * n.x + e[5] * n.y + e[9] * n.z + e[13]) / w * 0.5) * s.height;
}

type View = Pick<Screen, "view" | "width" | "height">;
const at = { x: 0, y: 0 };

/** Góc thứ `i` của khung nằm ở đâu trên màn hình, ghi vào `at`. Trả về false khi góc đó ở sau máy quay. */
function corner(f: FrameNode, i: number, s: View): boolean {
  const e = s.view.elements, m = f.matrix.elements, [cx, cy] = CORNERS[i];
  const wx = m[0] * cx + m[4] * cy + m[12], wy = m[1] * cx + m[5] * cy + m[13], wz = m[2] * cx + m[6] * cy + m[14];
  const w = e[3] * wx + e[7] * wy + e[11] * wz + e[15];
  if (w < 4) return false;
  at.x = ((e[0] * wx + e[4] * wy + e[8] * wz + e[12]) / w * 0.5 + 0.5) * s.width;
  at.y = (0.5 - (e[1] * wx + e[5] * wy + e[9] * wz + e[13]) / w * 0.5) * s.height;
  return true;
}

/** Hộp bao quanh một khung trên màn hình, ghi vào `out` thành [trái, trên, phải, dưới]. Trả về false khi khung có góc ở sau máy quay. */
export function frameBox(f: FrameNode, s: View, out: Float64Array): boolean {
  out[0] = out[1] = Infinity;
  out[2] = out[3] = -Infinity;
  for (let i = 0; i < 4; i++) {
    if (!corner(f, i, s)) return false;
    out[0] = Math.min(out[0], at.x); out[1] = Math.min(out[1], at.y);
    out[2] = Math.max(out[2], at.x); out[3] = Math.max(out[3], at.y);
  }
  return true;
}

/** Con trỏ có nằm trong bốn cạnh của khung không. */
function insideFrame(f: FrameNode, x: number, y: number, s: Screen): boolean {
  let side = 0, px = 0, py = 0, fx = 0, fy = 0;
  for (let i = 0; i <= 4; i++) {
    let qx = fx, qy = fy;
    if (i < 4) {
      if (!corner(f, i, s)) return false;
      qx = at.x;
      qy = at.y;
    }
    if (i === 0) { fx = qx; fy = qy; }
    else {
      const turn = Math.sign((qx - px) * (y - py) - (qy - py) * (x - px));
      if (side && turn && turn !== side) return false;
      side = side || turn;
    }
    px = qx;
    py = qy;
  }
  return true;
}

/** `slack` là khoảng nới thêm quanh mỗi dấu: ngón tay cần nhiều hơn chuột. */
export function pick(world: World, x: number, y: number, slack: number, focus: FrameNode | null, s: Screen): MapNode | null {
  let top: FrameNode | null = null;
  for (const f of world.frames) {
    if (f.show < 0.9 || !insideFrame(f, x, y, s)) continue;
    if (f === focus) { top = f; break; }
    if (!top || f.depth < top.depth) top = f;
  }
  let best: MapNode | null = top, bestRank = Infinity;
  const consider = (n: MapNode, frame: FrameNode, radius: number) => {
    if (n.depth < 4) return;
    const away = Math.hypot(n.sx - x, n.sy - y) - radius;
    if (away > slack) return;
    // Thấy được qua khung ở trước nhưng thuộc khung khác thì phải chỉ thật trúng.
    // Khung ở trước là khung đang xem thì không chỉ được: thứ sau nó đã mờ đi, bấm nhầm vào là bị đưa sang nhóm của khung khác.
    if (top && frame !== top && (top === focus || away > -radius * 0.4)) return;
    const rank = Math.max(away, -5) - n.level * 8 + (top && frame !== top ? 12 : 0);
    if (rank < bestRank) { bestRank = rank; best = n; }
  };
  for (const g of world.groups) consider(g, g.frame, nodeRadius(g, s));
  for (const l of world.leaves) consider(l, l.frame, nodeRadius(l, s));
  return best;
}

/** Khi một nhóm đang mở thì chỉ bấm được vào nhóm đó và việc của nó, mọi thứ khác là chỗ trống. */
export function pickOpen(world: World, group: GroupNode, x: number, y: number, slack: number, s: Screen): GroupNode | LeafNode | null {
  let best: GroupNode | LeafNode | null = null, nearest = slack + 6;
  const consider = (n: GroupNode | LeafNode, radius: number) => {
    const away = Math.hypot(n.sx - x, n.sy - y) - radius;
    if (away < nearest) { nearest = away; best = n; }
  };
  for (const l of world.leaves) if (l.group === group) consider(l, markRadius(MARK.todo.size, l.frame.size * (l.spot?.size ?? 1), l.depth, s));
  consider(group, (group.data.figure * 1.2 * s.unit * group.frame.size) / group.depth);
  return best;
}

/** Nửa bề rộng của một nhóm hay một việc trên màn hình. */
export function nodeRadius(n: GroupNode | LeafNode, s: Screen): number {
  if (n.level === 2) return (n.data.figure * s.unit * n.frame.size) / n.depth;
  const grown = n.spot && n.group.open > 0.5 ? n.spot.size : n.group.data.size; // nhóm đang mở thì việc của nó to lên
  return markRadius(n.data.kind === "doing" ? MARK.todo.size : MARK[n.data.kind].size, grown * n.frame.size, n.depth, s);
}

const markRadius = (size: number, scale: number, depth: number, s: Screen) => markPixels(size * scale, depth, s) * 0.3;
