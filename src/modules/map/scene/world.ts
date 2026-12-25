// Những thứ đang đứng trong cảnh: khung, nhóm, việc. Giữ chỗ hiện tại của từng thứ và đưa nó
// trượt dần tới chỗ mới khi dữ liệu đổi, nên thêm hay xoá một việc không làm cảnh chạy lại từ đầu.

import * as THREE from "three";
import type { GraphFrame, GraphGroup, GraphLeaf, MapGraph, OpenSpot } from "./graph";
import { FRAME_H, FRAME_W, OPEN_FRONT, openOrder, openSpots, orbitPoint } from "./graph";
import { damp, easeOut, lerp, smoothstep } from "./math";
import { FLOOR, type MatrixTable } from "./shaders";

/** Chỗ đứng trong cảnh (x, y, z) và trên màn hình (sx, sy tính bằng điểm ảnh, depth là khoảng cách tới máy quay). */
interface Placed {
  id: string;
  born: number; // lúc bắt đầu hiện, theo đồng hồ uNow
  x: number; y: number; z: number;
  sx: number; sy: number; depth: number;
}
export interface FrameNode extends Placed {
  level: 1;
  data: GraphFrame;
  cell: number; // thứ tự trên vòng, cũng là số khung trong shader
  a: number; lift: number; percent: number; show: number; size: number; turn: number;
  planes: { tiltX: number; tiltZ: number }[];
  matrix: THREE.Matrix4;
}
export interface GroupNode extends Placed {
  level: 2;
  data: GraphGroup;
  frame: FrameNode;
  a: number; orbit: number;
  open: number; // 0 là đang bay quanh khung, 1 là đã mở ra trước khung
}
export interface LeafNode extends Placed {
  level: 3;
  data: GraphLeaf;
  group: GroupNode;
  frame: FrameNode;
  a: number; r: number;
  spot: OpenSpot | null; // chỗ khi nhóm mở; ox, oy là chỗ hiện tại, trượt dần tới đó
  ox: number; oy: number;
}
export type MapNode = FrameNode | GroupNode | LeafNode;

/** Chỗ của các ma trận cố định trong bảng. Ma trận của khung, quỹ đạo, nhóm nằm sau chúng. */
export const MATRIX = { world: 0, core: 1, coreInner: 2, ground: 3, first: 4 } as const;
export const CORE_Y = 48;

const SETTLE = 5; // tốc độ trượt về chỗ mới, mỗi giây
const UNFOLD = 3.6; // tốc độ một nhóm mở ra và khép lại

export class World {
  frames: FrameNode[] = [];
  groups: GroupNode[] = [];
  leaves: LeafNode[] = [];
  ring = 0; // bán kính vòng khung, đã trượt dần
  scale = 1;
  turn = 0.42; // vòng khung đã xoay bao nhiêu
  spin = 6; // đồng hồ của các quỹ đạo nhỏ
  stretchX = 1; // màn hình dọc thì vòng khung thành hình bầu dục
  stretchZ = 1;
  opened: GroupNode | null = null; // nhóm đang mở
  unfolding = false; // có nhóm đang mở hay đang khép, cỡ dấu của nó đổi theo từng khung hình
  private order: string[] = []; // thứ tự việc trong nhóm đang mở
  private target = { ring: 0, scale: 1 };
  private point = new Float64Array(3);
  private planeMatrix = new THREE.Matrix4();
  private local = new THREE.Matrix4();
  private rotation = new THREE.Euler();
  private quaternion = new THREE.Quaternion();
  private position = new THREE.Vector3();
  private unit = new THREE.Vector3();

  /** Đổi sang bố cục mới. `bornAt` cho biết lúc hiện của thứ vừa xuất hiện, hoặc của thứ còn chưa tới lượt hiện. */
  sync(graph: MapGraph, now: number, bornAt: (level: 1 | 2 | 3, frame: number, group: number, leaf: number) => number): void {
    const frames = new Map(this.frames.map((n) => [n.id, n]));
    const groups = new Map(this.groups.map((n) => [n.id, n]));
    const leaves = new Map(this.leaves.map((n) => [n.id, n]));
    this.target = { ring: graph.ring, scale: graph.scale };
    if (!this.ring) Object.assign(this, this.target);
    this.groups = [];
    this.leaves = [];
    this.frames = graph.frames.map((data, i) => {
      const frame: FrameNode = frames.get(data.id) ?? {
        ...blank(data.id, bornAt(1, i, 0, 0)), level: 1, data, cell: i, a: data.a, lift: data.lift, percent: 0, show: 0, size: 0, turn: 0, planes: [], matrix: new THREE.Matrix4(),
      };
      if (frame.born > now) frame.born = bornAt(1, i, 0, 0);
      frame.data = data;
      frame.cell = i;
      frame.planes = data.planes.map((p, k) => frame.planes[k] ?? { tiltX: p.tiltX, tiltZ: p.tiltZ });
      data.groups.forEach((groupData, k) => {
        const old = groups.get(groupData.id);
        const group: GroupNode = old && old.frame === frame ? old : { ...blank(groupData.id, bornAt(2, i, k, 0)), level: 2, data: groupData, frame, a: groupData.a, orbit: groupData.orbit, open: 0 };
        if (group.born > now) group.born = bornAt(2, i, k, 0);
        group.data = groupData;
        this.groups.push(group);
        groupData.leaves.forEach((leafData, m) => {
          const known = leaves.get(leafData.id);
          // Việc chuyển sang nhóm khác thì hiện lại ở chỗ mới.
          const leaf: LeafNode = known && known.group === group ? known : { ...blank(leafData.id, bornAt(3, i, k, m)), level: 3, data: leafData, group, frame, a: leafData.a, r: leafData.r, spot: null, ox: 0, oy: 0 };
          if (leaf.born > now) leaf.born = bornAt(3, i, k, m);
          leaf.data = leafData;
          this.leaves.push(leaf);
        });
      });
      return frame;
    });
    if (this.opened && !this.groups.includes(this.opened)) this.opened = null;
    this.arrange();
  }

  /** Mở một nhóm ra trước khung của nó, hoặc khép nhóm đang mở nếu là null. */
  open(group: GroupNode | null): void {
    if (group === this.opened) return;
    this.opened = group;
    this.order = [];
    this.arrange();
  }

  /** Xếp chỗ cho các việc của nhóm đang mở. */
  private arrange(): void {
    const group = this.opened;
    if (!group) return;
    const sorted = openOrder(group.data.leaves, this.order), spots = openSpots(sorted.length);
    this.order = sorted.map((l) => l.id);
    const at = new Map(this.order.map((id, i) => [id, spots[i]]));
    for (const l of this.leaves) {
      if (l.group !== group) continue;
      const spot = at.get(l.id)!;
      if (!l.spot || group.open < 0.01) { l.ox = spot.x; l.oy = spot.y; }
      l.spot = spot;
    }
  }

  /** Đưa vòng khung tới thẳng chỗ mới, không trượt. Máy quay nhắm theo vòng khung, nên phải gọi trước khi đặt máy quay. */
  settle(): void {
    Object.assign(this, this.target);
    for (const f of this.frames) {
      f.a = f.data.a;
      f.lift = f.data.lift;
    }
  }

  /** Số ma trận cần có: khung, quỹ đạo của khung, và hai cho mỗi nhóm (mặt phẳng việc, hình nhỏ). */
  get matrixCount(): number {
    return MATRIX.first + this.frames.reduce((n, f) => n + 1 + f.planes.length, 0) + this.groups.length * 2;
  }

  /** Góc hiện tại của một khung trên vòng, và chỗ của nó khi đã đứng yên. */
  ringPoint(frame: FrameNode, shift: number, out: { x: number; z: number }): void {
    const a = frame.a + this.turn + shift;
    out.x = Math.cos(a) * this.ring * this.stretchX;
    out.z = Math.sin(a) * this.ring * this.stretchZ;
  }

  /** Chỗ của một nhóm khi mở: nhô ra trước khung, về phía ngoài vòng, nên không gì che được nó. */
  openPoint(frame: FrameNode, out: { x: number; z: number }): void {
    this.ringPoint(frame, 0, out);
    const front = 1 + (OPEN_FRONT * this.scale) / (Math.hypot(out.x, out.z) || 1);
    out.x *= front;
    out.z *= front;
  }

  /** Tính chỗ của mọi thứ ở khung hình này và ghi ma trận vào bảng. */
  place(now: number, t: number, dt: number, camera: THREE.PerspectiveCamera, table: MatrixTable): void {
    const cam = camera.position, camAngle = Math.atan2(cam.x, cam.z), p = this.point;
    this.ring = damp(this.ring, this.target.ring, SETTLE * 0.5, dt);
    this.scale = damp(this.scale, this.target.scale, SETTLE * 0.5, dt);

    this.local.makeRotationY(camAngle + 0.3 * Math.sin(t * 0.25)).setPosition(0, CORE_Y, 0);
    table.set(MATRIX.core, this.local);
    table.set(MATRIX.coreInner, this.planeMatrix.makeRotationY(t * 0.3).premultiply(this.local));
    table.set(MATRIX.ground, this.local.makeScale(this.ring * this.stretchX, 1, this.ring * this.stretchZ).setPosition(0, FLOOR + 18, 0));

    let slot: number = MATRIX.first;
    for (const f of this.frames) {
      f.a = damp(f.a, f.data.a, SETTLE * 0.5, dt);
      f.lift = damp(f.lift, f.data.lift, SETTLE * 0.5, dt);
      f.percent = damp(f.percent, f.data.percent ?? 0, SETTLE, dt);
      f.show = easeOut(now, f.born, 1.4);
      f.size = Math.max(0.001, f.show * this.scale);
      this.ringPoint(f, 0, f);
      const out = lerp(0.2, 1, f.show);
      f.x *= out;
      f.z *= out;
      f.y = f.lift + 1.5 * Math.sin(t * 0.6 + f.cell);
      // Khung quay nửa chừng về phía người xem, nên cả vòng xoè ra như những trang sách mở.
      f.turn = Math.atan2(cam.x - f.x, cam.z - f.z) + 0.62 * Math.sin(Math.atan2(f.x, f.z) - camAngle);
      f.matrix.compose(this.position.set(f.x, f.y, f.z), this.quaternion.setFromEuler(this.rotation.set(0, f.turn, 0)), this.unit.setScalar(f.size));
      table.set(slot++, f.matrix);
      for (let k = 0; k < f.planes.length; k++) {
        const plane = f.planes[k], goal = f.data.planes[k];
        plane.tiltX = damp(plane.tiltX, goal.tiltX, SETTLE, dt);
        plane.tiltZ = damp(plane.tiltZ, goal.tiltZ, SETTLE, dt);
        table.set(slot++, this.local.makeRotationFromEuler(this.rotation.set(plane.tiltX, 0, plane.tiltZ)).premultiply(f.matrix));
      }
    }

    this.unfolding = false;
    for (const g of this.groups) {
      const f = g.frame, plane = f.planes[g.data.plane];
      g.a = damp(g.a, g.data.a, SETTLE, dt);
      g.orbit = damp(g.orbit, g.data.orbit, SETTLE, dt);
      orbitPoint(p, g.orbit * easeOut(now, g.born, 1), g.a + this.spin * 0.15 + f.cell, plane.tiltX, plane.tiltZ);
      this.toScene(f, g, p[0], p[1], p[2]);
      const wide = this.unfold(g, dt);
      // Mặt phẳng của các việc, rồi hình nhỏ luôn quay mặt về người xem.
      this.local.makeRotationFromEuler(this.rotation.set(g.data.tiltX, 0, g.data.tiltZ)).setPosition(p[0], p[1], p[2]);
      table.set(slot++, this.local.premultiply(f.matrix));
      table.set(slot++, this.local.compose(this.position.set(g.x, g.y, g.z), camera.quaternion, this.unit.setScalar(f.size * (1 + 0.45 * wide))));
    }
    const m = camera.matrixWorld.elements; // cột đầu là hướng phải của ảnh, cột sau là hướng lên

    for (const l of this.leaves) {
      const g = l.group, f = l.frame, plane = f.planes[g.data.plane];
      l.a = damp(l.a, l.data.a, SETTLE, dt);
      l.r = damp(l.r, l.data.r, SETTLE, dt);
      orbitPoint(p, g.orbit * easeOut(now, g.born, 1), g.a + this.spin * 0.15 + f.cell, plane.tiltX, plane.tiltZ);
      const gx = p[0], gy = p[1], gz = p[2];
      orbitPoint(p, l.r * easeOut(now, l.born, 0.8), l.a + this.spin * 0.25, g.data.tiltX, g.data.tiltZ);
      this.toScene(f, l, gx + p[0], gy + p[1], gz + p[2]);
      if (!g.open || !l.spot) continue;
      l.ox = damp(l.ox, l.spot.x, SETTLE, dt);
      l.oy = damp(l.oy, l.spot.y, SETTLE, dt);
      const wide = smoothstep(g.open, 0, 1), x = l.ox * f.size, y = l.oy * f.size;
      l.x = lerp(l.x, g.x + m[0] * x + m[4] * y, wide);
      l.y = lerp(l.y, g.y + m[1] * x + m[5] * y, wide);
      l.z = lerp(l.z, g.z + m[2] * x + m[6] * y, wide);
    }
  }

  /** Đưa một nhóm đang mở hay đang khép tới giữa đường của nó. Trả về phần đã mở, 0 tới 1. */
  private unfold(g: GroupNode, dt: number): number {
    const goal = g === this.opened ? 1 : 0;
    if (!goal && !g.open) return 0;
    this.unfolding = true;
    g.open = damp(g.open, goal, UNFOLD, dt);
    if (Math.abs(g.open - goal) < 0.002) g.open = goal;
    const f = g.frame, wide = smoothstep(g.open, 0, 1), front = 1 + (OPEN_FRONT * f.size) / (Math.hypot(f.x, f.z) || 1);
    g.x = lerp(g.x, f.x * front, wide);
    g.y = lerp(g.y, f.y, wide);
    g.z = lerp(g.z, f.z * front, wide);
    return wide;
  }

  /** Đổi từ toạ độ trong khung sang toạ độ cảnh. */
  private toScene(f: FrameNode, out: Placed, x: number, y: number, z: number): void {
    const c = Math.cos(f.turn), s = Math.sin(f.turn);
    out.x = f.x + (x * c + z * s) * f.size;
    out.y = f.y + y * f.size;
    out.z = f.z + (z * c - x * s) * f.size;
  }
}

const blank = (id: string, born: number): Placed => ({ id, born, x: 0, y: 0, z: 0, sx: 0, sy: 0, depth: 0 });

/** Bốn góc của khung, theo toạ độ trong khung. */
export const CORNERS = [[-FRAME_W, FRAME_H], [FRAME_W, FRAME_H], [FRAME_W, -FRAME_H], [-FRAME_W, -FRAME_H]] as const;
