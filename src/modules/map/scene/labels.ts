// Chữ trên bản đồ: tên lõi, tên khung kèm phần trăm, tên nhóm, và tên từng việc của nhóm đang mở.
// Là thẻ HTML nằm trên canvas chứ không vẽ vào canvas, nên chữ luôn nét kể cả khi máy yếu phải hạ độ phân giải.

import type * as THREE from "three";
import { FRAME_H, FRAME_W } from "./graph";
import { clamp, damp, lerp, smoothstep } from "./math";
import { frameBox } from "./pick";
import { nameDim, nameHidden, overlaps } from "./spot";
import { CORE_Y, type FrameNode, type GroupNode, type LeafNode, type MapNode, type World } from "./world";

interface Label {
  id: string;
  node: FrameNode | GroupNode | null; // null là lõi ở giữa
  el: HTMLDivElement;
  name: HTMLElement;
  percent: HTMLElement | null;
  text: string;
  shownPercent: string;
  w: number; h: number; // cỡ lúc chưa thu nhỏ
  x: number; y: number; scale: number; // chỗ đang đứng
  opacity: number;
  visible: boolean;
  depth: number;
  rank: number;
  lift: number; // tên khung được nâng lên bao nhiêu để không đè lên tên khác
  dim: number; // 1 là đậm như thường. Nhỏ hơn là tên đang nhường khung đang xem
}

/** Tên một việc của nhóm đang mở, đứng cạnh dấu của nó. */
interface LeafLabel {
  node: LeafNode;
  el: HTMLDivElement;
  name: HTMLElement;
  note: HTMLElement;
  w: number; h: number;
  x: number; y: number;
  opacity: number;
  visible: boolean;
}

/** Những gì cần để đặt chữ của một khung hình. */
export interface LabelFrame {
  camera: THREE.PerspectiveCamera;
  view: THREE.Matrix4;
  now: number;
  dt: number;
  focus: FrameNode | null;
  opened: GroupNode | null;
  hover: MapNode | null;
  picked: string | null; // việc đang chọn trong nhóm đang mở
  room: number; // tên việc được rộng bao nhiêu điểm ảnh, 0 là không hiện
  dot: number; // từ tâm dấu của việc tới chữ
  row: number; // hai tên việc liền nhau cách nhau bao nhiêu điểm ảnh theo chiều dọc
  base: number;
  near: number;
  unit: number;
  size: number;
  width: number;
  height: number;
  top: number;
  bottom: number;
  right: number;
  left: number;
}

// Chữ được dựng ở cỡ lớn nhất rồi chỉ thu nhỏ lại, để không bao giờ bị nhoè khi máy quay tới gần.
const BIG = { frame: 1.7, group: 1.25 };

const LONGEST = { frame: 18, narrow: 12, group: 24 };
const LINE = 18.2, AROUND = 25; // một dòng tên, và phần còn lại của ô chữ (dòng trạng thái, lề, khe hở) trong map.css
const LEAST_ROOM = 90; // hẹp hơn thì tên việc chỉ còn vài chữ, thà ẩn

/** Tên dài thì cắt ở khoảng trắng gần nhất. Tên đầy đủ có ở thanh nhánh và ngăn đọc. */
export function shorten(name: string, most: number): string {
  if (name.length <= most) return name;
  const cut = name.slice(0, most - 1), space = cut.lastIndexOf(" ");
  return (space > most * 0.5 ? cut.slice(0, space) : cut).trimEnd() + "…";
}

/** Các việc của nhóm đang mở được đứng cạnh tên. */
const named = (world: World): LeafNode[] => world.leaves.filter((l) => l.group === world.opened && l.spot?.named);

export class Labels {
  readonly layer = document.createElement("div");
  private labels: Label[] = [];
  private leaves: LeafLabel[] = [];
  private room = 0;
  private lines = 0;
  private tight = false;
  private stale = true;
  private taken = new Float64Array(4 * 512);
  private takenCount = 0;
  private box = new Float64Array(4); // khung đang xem chiếm chỗ nào trên màn hình
  private zoomed = 0; // 1 khi đang xem một khung: tên các khung khác thu nhỏ lại để không tranh chỗ
  private narrow = false; // cửa sổ hẹp: tên ngắn hơn và nâng ít hơn, để tên không rời xa khung của nó
  private onFonts = () => { this.stale = true; this.changed(); };

  constructor(host: HTMLElement, private changed: () => void) {
    this.layer.className = "map-labels";
    this.layer.setAttribute("aria-hidden", "true");
    host.append(this.layer);
    this.labels.push(this.create("@core", null));
    // Font tải xong thì đo lại. Font không bao giờ tới thì chữ vẫn hiện bằng font của máy.
    document.fonts?.addEventListener("loadingdone", this.onFonts);
    void document.fonts?.ready.then(this.onFonts);
  }

  private create(id: string, node: Label["node"]): Label {
    const el = document.createElement("div"), name = document.createElement("b");
    el.className = "map-label " + (!node ? "is-core" : node.level === 1 ? "is-frame" : "is-group");
    el.append(name);
    let percent: HTMLElement | null = null;
    if (node?.level === 1 && node.data.percent !== null) el.append((percent = document.createElement("i")));
    this.layer.append(el);
    return { id, node, el, name, percent, text: "", shownPercent: "", w: 0, h: 0, x: 0, y: 0, scale: 1, opacity: 0, visible: false, depth: 0, rank: 0, lift: 0, dim: 1 };
  }

  /** Tên bộ não, đứng giữa hình lõi. */
  setName(name: string): void {
    const core = this.labels.find((l) => l.id === "@core")!; // danh sách được xếp lại theo xa gần, lõi không luôn đứng đầu
    if (core.name.textContent === name) return;
    core.name.textContent = name;
    core.el.classList.toggle("is-long", name.length > 12);
    this.stale = true;
    this.changed();
  }

  sync(world: World): void {
    const old = new Map(this.labels.map((l) => [l.id, l]));
    const next: Label[] = [old.get("@core")!];
    for (const node of [...world.frames, ...world.groups]) {
      let label = old.get(node.id);
      if (!label || label.node !== node) {
        label?.el.remove();
        label = this.create(node.id, node);
      }
      old.delete(node.id);
      this.write(label);
      next.push(label);
    }
    old.delete("@core");
    for (const label of old.values()) label.el.remove();
    this.labels = next;
    this.stale = true;
    // Không có nhóm nào mở thì giữ tên cũ để nó mờ dần, trừ tên của việc vừa mất.
    const left = new Set(world.leaves);
    this.syncLeaves(world.opened ? named(world) : this.leaves.map((l) => l.node).filter((n) => left.has(n)));
  }

  /** Vừa mở một nhóm: dựng tên cho các việc của nó. */
  open(world: World): void {
    this.syncLeaves(named(world));
  }

  private syncLeaves(nodes: LeafNode[]): void {
    const old = new Map(this.leaves.map((l) => [l.node, l]));
    this.leaves = nodes.map((node) => {
      const label = old.get(node) ?? this.createLeaf(node), { name, note, kind } = node.data;
      old.delete(node);
      if (label.name.textContent !== name) label.name.textContent = name;
      if (label.note.textContent !== note) label.note.textContent = note;
      label.note.className = kind === "doing" ? "is-doing" : "";
      return label;
    });
    for (const label of old.values()) label.el.remove();
    this.stale = true;
  }

  private createLeaf(node: LeafNode): LeafLabel {
    const el = document.createElement("div"), name = document.createElement("b"), note = document.createElement("i");
    el.className = "map-label is-leaf";
    el.append(name, note);
    this.layer.append(el);
    return { node, el, name, note, w: 0, h: 0, x: 0, y: 0, opacity: 0, visible: false };
  }

  private write(l: Label): void {
    if (!l.node) return;
    const text = shorten(l.node.data.name, l.node.level === 2 ? LONGEST.group : this.narrow ? LONGEST.narrow : LONGEST.frame);
    if (l.text !== text) l.name.textContent = l.text = text;
  }

  private measure(): void {
    this.stale = false;
    for (const l of this.labels) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
    for (const l of this.leaves) { l.w = l.el.offsetWidth; l.h = l.el.offsetHeight; }
  }

  private hits(x: number, y: number, w: number, h: number): boolean {
    const t = this.taken;
    for (let i = 0; i < this.takenCount; i += 4) if (x < t[i] + t[i + 2] + 8 && x + w + 8 > t[i] && y < t[i + 1] + t[i + 3] + 5 && y + h + 5 > t[i + 1]) return true;
    return false;
  }

  private take(x: number, y: number, w: number, h: number): void {
    if (this.takenCount + 4 > this.taken.length) return;
    this.taken[this.takenCount++] = x; this.taken[this.takenCount++] = y; this.taken[this.takenCount++] = w; this.taken[this.takenCount++] = h;
  }

  /** Đặt chữ vào chỗ của khung hình này. Chữ gần và quan trọng được giữ, chữ đè lên nó thì mờ đi. */
  place(o: LabelFrame): void {
    if (this.narrow !== o.width < 700) {
      this.narrow = !this.narrow;
      for (const l of this.labels) this.write(l);
      this.stale = true;
    }
    // Tên được dài tới đâu, bao nhiêu dòng là tuỳ chỗ trống, để tên nào cũng hiện chứ không phải tên này đẩy mất tên kia.
    const room = Math.floor(o.room / 4) * 4, lines = clamp(Math.floor((o.row - AROUND) / LINE), 1, 3);
    if (o.opened && (room !== this.room || lines !== this.lines)) {
      this.room = room;
      this.lines = lines;
      this.layer.style.setProperty("--leaf", Math.max(room, LEAST_ROOM) + "px");
      this.layer.style.setProperty("--lines", String(lines));
      this.stale = true;
    }
    const tight = o.opened !== null && o.row < LINE + AROUND; // một dòng tên kèm trạng thái vẫn quá cao: bỏ dòng trạng thái
    if (tight !== this.tight) {
      this.tight = tight;
      this.layer.classList.toggle("is-tight", tight);
      this.stale = true;
    }
    if (this.stale) this.measure();
    const e = o.view.elements, cam = o.camera.position;
    for (const l of this.labels) {
      const n = l.node, x = n?.x ?? 0, y = n?.y ?? CORE_Y, z = n?.z ?? 0;
      l.depth = Math.hypot(cam.x - x, cam.y - y, cam.z - z);
      const frame = !n ? null : n.level === 1 ? n : n.frame, first = frame !== null && frame === o.focus;
      l.rank = l.depth + (!n ? 3000 : n.level === 1 ? 0 : 6000) - (first ? 2900 : 0) - (l.visible ? 25 : 0);
    }
    // Danh sách gần như đã đúng thứ tự từ khung hình trước nên sắp xếp chèn là nhanh nhất.
    for (let i = 1; i < this.labels.length; i++) {
      const l = this.labels[i];
      let k = i - 1;
      for (; k >= 0 && this.labels[k].rank > l.rank; k--) this.labels[k + 1] = this.labels[k];
      this.labels[k + 1] = l;
    }

    this.takenCount = 0;
    this.zoomed = damp(this.zoomed, o.focus ? 1 : 0, 4, o.dt);
    // Đang xem một khung thì tên của thứ khác lùi lại: mờ đi, và ẩn hẳn nếu nằm đè lên khung đó. Khung đang rê chuột vào thì đậm lại
    // và hiện tên nhóm, nhưng tên nào đè lên khung đang xem thì vẫn ẩn.
    const stage = o.opened ? null : o.focus, lit = !o.hover ? null : o.hover.level === 1 ? o.hover : o.hover.frame;
    const boxed = stage !== null && frameBox(stage, o, this.box);
    for (const l of this.labels) {
      const n = l.node, level = n?.level ?? 0, focused = level === 1 && n === o.focus;
      const frame = !n ? null : n.level === 1 ? n : n.frame, other = stage !== null && frame !== stage, hot = frame !== null && frame === lit;
      let x: number, y: number, z: number;
      if (n?.level === 1) { // tên khung đứng trên góc trái của khung
        const s = n.size, c = Math.cos(n.turn), k = Math.sin(n.turn);
        x = n.x - FRAME_W * c * s; y = n.y + FRAME_H * s; z = n.z + FRAME_W * k * s;
      } else { x = n?.x ?? 0; y = n?.y ?? CORE_Y; z = n?.z ?? 0; }
      const w = e[3] * x + e[7] * y + e[11] * z + e[15];
      let sx = ((e[0] * x + e[4] * y + e[8] * z + e[12]) / w * 0.5 + 0.5) * o.width, sy = (0.5 - (e[1] * x + e[5] * y + e[9] * z + e[13]) / w * 0.5) * o.height;
      const close = clamp(o.base / l.depth, 0.8, 1.7);
      l.scale = (level === 1 ? Math.max(close * o.size * (focused ? 1 : 1 - 0.2 * this.zoomed), 0.6) / BIG.frame : level === 2 ? clamp(close, 1, BIG.group) / BIG.group : clamp(o.size, 0.72, 1) * (1 - 0.2 * this.zoomed));
      const bw = l.w * l.scale, bh = l.h * l.scale;
      let fits = true;
      if (n?.level === 1) sy -= bh + 8 * o.size;
      else if (n) {
        // Tên đứng trên cả đĩa việc, để không việc nào bay ngang qua chữ.
        const above = n.data.rings.length ? n.data.reach * Math.sin(n.data.tiltX) + 6 : 13, perUnit = (o.unit * n.frame.size) / l.depth;
        sx -= bw / 2;
        // Nhóm đang mở: tên nằm dưới hình nhỏ, trong lòng vòng việc.
        sy = lerp(sy - above * perUnit - bh, sy + n.data.figure * 1.4 * perUnit + 8, smoothstep(n.open, 0, 1));
        // Khung đang quá nhỏ trên màn hình thì chỉ giữ tên khung. Trạm AI ít nhóm và tên ngắn nên còn đủ chỗ lâu hơn.
        fits = 2 * FRAME_W * perUnit > (n.frame.data.kind === "ai" ? 110 : 205);
      } else { sx -= bw / 2; sy -= bh / 2; }
      if (focused) { sx = clamp(sx, o.left + 12, Math.max(o.left + 12, o.width - o.right - bw - 12)); sy = Math.max(sy, o.top + 4); }
      else if (n?.level === 1 && n.sx > 0 && n.sx < o.width) { // màn hình hẹp: khung còn thấy được thì tên không bị cắt ở mép
        const free = 1 - this.zoomed;
        sx -= Math.max(0, sx + bw + 10 - o.width) * free;
        sx += Math.max(0, 10 - sx) * free;
      }
      if (n?.level === 1) { // tên khung quan trọng hơn tên nhóm: vướng thì nâng lên một hai bậc, đừng ẩn
        let steps = 0;
        while (!focused && steps < (this.narrow ? 1 : 2) && this.hits(sx, sy - steps * (bh + 6), bw, bh)) steps++;
        const goal = steps * (bh + 6);
        l.lift = l.opacity < 0.02 ? goal : damp(l.lift, goal, 8, o.dt);
        sy -= l.lift;
      }
      const inside = w > 4 && sx > -bw && sx < o.width && sy > (focused ? 0 : o.top - 6) && sy + bh < o.height - o.bottom;
      const born = o.now > (n ? n.born + 0.9 : 1.5);
      // Đang đọc một nhóm thì tên của mọi thứ khác nhường chỗ. Cửa sổ hẹp thì cả tên khung và tên nhóm cũng nhường, vì bảng đã ghi.
      const yielding = o.opened !== null && (o.room <= 0 || (n !== o.opened && !focused));
      const hidden = other && nameHidden(hot, level === 2, boxed && overlaps(this.box, sx, sy, bw, bh));
      l.visible = born && inside && fits && !yielding && !hidden && !this.hits(sx, sy, bw, bh);
      if (l.visible) this.take(sx, sy, bw, bh);
      const goal = !l.visible ? 0 : level === 0 ? 1 - 0.45 * this.zoomed : 1 - (level === 1 ? 0.42 + 0.08 * this.zoomed : 0.35) * smoothstep(l.depth, o.near - 20, o.near + 440);
      l.dim = other ? nameDim(hot) : 1;
      l.opacity = damp(l.opacity, goal * l.dim, 9, o.dt);
      l.x = sx;
      l.y = sy;
      if (l.opacity < 0.02) { l.el.style.visibility = "hidden"; continue; }
      l.el.style.visibility = "visible";
      l.el.style.opacity = l.opacity.toFixed(3);
      l.el.style.transform = `translate(${sx.toFixed(1)}px, ${sy.toFixed(1)}px) scale(${l.scale.toFixed(4)})`;
      if (l.percent && n?.level === 1) {
        const text = Math.round(n.percent) + "%";
        if (text !== l.shownPercent) {
          if (text.length !== l.shownPercent.length) { // chữ dài ra hay ngắn lại thì phải đo lại bề ngang rồi đặt lại chỗ
            this.stale = true;
            this.changed();
          }
          l.percent.textContent = l.shownPercent = text;
        }
      }
    }
  }

  /** Đặt tên các việc của nhóm đang mở vào hai bên vòng. Gọi sau place(), để tên khung và tên nhóm được chọn chỗ trước. */
  placeLeaves(o: LabelFrame): void {
    for (const l of this.leaves) {
      const n = l.node, spot = n.spot, left = spot?.side === -1;
      const x = left ? n.sx - o.dot - l.w : n.sx + o.dot, y = n.sy - l.h / 2;
      const inside = x > o.left + 6 && x + l.w < o.width - o.right - 6 && y > o.top - 4 && y + l.h < o.height - o.bottom + 4;
      l.visible = n.group === o.opened && n.group.open > 0.5 && !!spot?.named && this.room >= LEAST_ROOM && inside && o.now > n.born && !this.hits(x, y, l.w, l.h);
      if (l.visible) this.take(x, y, l.w, l.h);
      l.opacity = damp(l.opacity, l.visible ? 1 : 0, 9, o.dt);
      l.x = x;
      l.y = y;
      if (l.opacity < 0.02) { l.el.style.visibility = "hidden"; continue; }
      l.el.className = "map-label is-leaf" + (left ? " is-left" : "") + (n.id === o.picked ? " is-on" : n === o.hover ? " is-hot" : "");
      l.el.style.visibility = "visible";
      l.el.style.opacity = l.opacity.toFixed(3);
      l.el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
    }
  }

  /** Việc có tên nằm dưới con trỏ, khi một nhóm đang mở. */
  hitLeaf(x: number, y: number, slack: number): LeafNode | null {
    return this.leaves.find((l) => l.visible && x > l.x - slack && x < l.x + l.w + slack && y > l.y - slack && y < l.y + l.h + slack)?.node ?? null;
  }

  /** Tên của việc này có đang hiện không. Hiện rồi thì không cần ô chữ nhỏ cạnh con trỏ. */
  shows(node: MapNode): boolean {
    return this.leaves.some((l) => l.node === node && l.visible);
  }

  /** Khung hoặc nhóm có tên nằm dưới con trỏ. Tên đang nhường khung đang xem thì mờ hơn, nên ngưỡng "đủ đậm để bấm" hạ theo. */
  hit(x: number, y: number, slack: number): FrameNode | GroupNode | null {
    for (const l of this.labels) {
      if (l.node && l.visible && l.opacity > 0.3 * l.dim && x > l.x - slack && x < l.x + l.w * l.scale + slack && y > l.y - slack && y < l.y + l.h * l.scale + slack) return l.node;
    }
    return null;
  }

  dispose(): void {
    document.fonts?.removeEventListener("loadingdone", this.onFonts);
    this.changed = () => {};
    this.layer.remove();
  }
}
