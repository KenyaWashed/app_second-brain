// Bản đồ 3D của bộ não: ghép bố cục, nét vẽ, chữ, máy quay và thao tác thành một cảnh chạy được.
// Lớp này không biết gì về React. React gọi setGraph() khi dữ liệu đổi, và nghe lại qua SceneEvents.
//
// Hai đồng hồ: `now` luôn chạy, quyết định thứ gì đã hiện ra; `t` là nhịp chuyển động của hình.
// Máy đặt giảm chuyển động thì cả hai đứng yên và cảnh chỉ vẽ lại khi có gì đó đổi.

import * as THREE from "three";
import { t } from "../../../core/i18n";
import { CameraRig, INTRO_END } from "./camera";
import { FigureBatch, type Figure } from "./figures";
import { FRAME_H, FRAME_W, openGap, openRows, RING, type GraphGroup, type MapGraph } from "./graph";
import { Input } from "./input";
import { Labels, type LabelFrame } from "./labels";
import { Landscape } from "./landscape";
import { Halos, MARK, markPixels, Marks } from "./marks";
import { clamp, damp, lerp, seeded, smoothstep, TAU } from "./math";
import { pick, pickOpen, project, type Screen } from "./pick";
import { SourceMarks, type Source } from "./sources";
import { BACKGROUND, FLOOR, GOLD, makeUniforms, MatrixTable, TINT, WHITE } from "./shaders";
import { Lights } from "./spot";
import { circlePoints, StrokeBatch } from "./strokes";
import { CORE_Y, MATRIX, World, type FrameNode, type MapNode } from "./world";

export interface SceneEvents {
  /** Đang đứng ở khung nào; null là toàn cảnh. */
  onFocus(frameId: string | null): void;
  /** Nhóm nào đang mở và việc nào trong đó đang được chọn. */
  onGroup(groupId: string | null, leafId: string | null): void;
  /** Mở ngăn đọc của một item. */
  onOpen(itemId: string): void;
  onOpenAi(): void;
}

export interface SceneStats {
  averageMs: number; // khoảng cách trung bình giữa hai khung hình
  cpuMs: number; // thời gian JavaScript cho một khung hình
  drawCalls: number;
  triangles: number;
  pixelRatio: number;
  frames: number;
  focus: string | null;
  opened: string | null;
  settled: boolean;
  intro: boolean;
}

const SHOWN = 100; // mốc giờ mà mọi thứ đã hiện xong
const STILL_T = 12; // dáng của các hình khi đứng yên
const SLOW_FRAME = 22; // mili giây
const SMOOTH_FRAME = 18;
const RATIOS = [2, 1.5, 1.25, 1, 0.85, 0.75];
const TIP_NAMES = 5; // rê chuột vào một nhóm thì kể tên mấy việc đầu

// Đoạn mở đầu chỉ chạy một lần mỗi lần mở app, kể cả khi rời trang Bản đồ rồi quay lại.
let introPlayed = false;

/** Dòng nhỏ dưới tên nhóm khi rê chuột. */
function groupNote(group: GraphGroup, kind: "branch" | "news" | "ai"): string {
  if (kind === "ai") return t("Mô hình AI");
  const count = group.leaves.length;
  if (!count) return group.done ? t("{0} task đã xong đang ẩn", group.done) : t("Chưa có task nào đang hiện"); // cùng câu với bảng của nhóm
  if (kind === "news") return count > TIP_NAMES ? t("{0} bài chưa đọc, {1} bài đầu:", count, TIP_NAMES) : t("{0} bài chưa đọc", count);
  return count > TIP_NAMES ? t("{0} task đang hiện, {1} task đầu:", count, TIP_NAMES) : t("{0} task đang hiện", count);
}

export class BrainScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private table = new MatrixTable();
  private uniforms = makeUniforms(this.table);
  private lights = new Lights(this.uniforms.uCell.value); // độ sáng của từng khung: khung đang xem giữ nguyên, khung khác mờ đi một phần
  private landscape = new Landscape(this.uniforms);
  private marks = new Marks(this.uniforms);
  private halos = new Halos(this.uniforms);
  private strokes = new StrokeBatch(this.uniforms, false);
  private links = new StrokeBatch(this.uniforms, true);
  private figures = new FigureBatch(this.uniforms);
  private world = new World();
  private rig = new CameraRig();
  private labels: Labels;
  private sources: SourceMarks;
  private input: Input;
  private canvas = document.createElement("canvas");
  private tip = document.createElement("div");
  private view = new THREE.Matrix4();
  private screen: Screen = { view: this.view, width: 1, height: 1, base: 1, unit: 1, mark: 1 };
  private observer: ResizeObserver;
  private motion = matchMedia("(prefers-reduced-motion: reduce)");
  private still = this.motion.matches;

  private now = 0;
  private t = 0;
  private pace = 1;
  private intro = false;
  private startedAt = 0;
  private request = 0;
  private previous = 0;
  private paused = false;
  private disposed = false;
  private focus: FrameNode | null = null;
  private hover: MapNode | null = null;
  private shownTip: MapNode | null = null;
  private picked: string | null = null; // việc đang chọn trong nhóm đang mở
  private insets = { top: 60, bottom: 150, rest: 150, right: 0, left: 0 };

  // Đo tốc độ để tự hạ độ phân giải.
  private ratio = Math.min(window.devicePixelRatio || 1, 2);
  private spent = 0;
  private counted = 0;
  private warm = 60; // số khung hình đầu không tính: lúc đó card hình còn đang dịch shader nên luôn chậm
  private average = 0;
  private before = 0; // tốc độ trước lần hạ gần nhất
  private tuned = false; // hạ thêm không giúp gì, thôi không thử nữa
  private calm = 0; // số lượt đo liền nhau mà máy chạy thoải mái
  private raises = 0; // đã thử nâng lại mấy lần
  private cpu = 0;
  private drawn = 0;

  constructor(private host: HTMLElement, private events: SceneEvents) {
    this.canvas.className = "map-canvas";
    host.append(this.canvas);
    try {
      // Màn hình dày điểm ảnh thì nét đã đủ mịn, không cần khử răng cưa thêm.
      this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: this.ratio < 1.5, alpha: false, stencil: false, powerPreference: "high-performance" });
    } catch (err) {
      this.canvas.remove();
      throw err;
    }
    this.renderer.setClearColor(BACKGROUND, 1);
    this.renderer.info.autoReset = true;
    this.scene.add(this.landscape.group, this.halos.mesh, this.figures.mesh, this.strokes.mesh, this.links.mesh, this.marks.group);
    this.labels = new Labels(host, () => this.invalidate());
    this.sources = new SourceMarks(host);
    this.tip.className = "map-tip";
    this.tip.hidden = true;
    this.tip.append(document.createElement("b"), document.createElement("span"), document.createElement("p"));
    host.append(this.tip);
    this.input = new Input(this.canvas, this.rig, {
      click: (x, y, touch) => this.click(x, y, touch),
      step: (direction) => this.step(direction),
      back: () => this.goTo(this.world.opened ? this.focus!.id : null),
      moved: () => this.invalidate(),
      skip: () => this.skipIntro(),
    });

    this.intro = !this.still && !introPlayed;
    this.now = this.startedAt = this.intro ? 0 : SHOWN;
    this.t = this.intro ? 0 : STILL_T;

    this.motion.addEventListener("change", this.onMotion);
    document.addEventListener("visibilitychange", this.onVisible);
    this.canvas.addEventListener("webglcontextrestored", this.onVisible); // card hình vừa khởi động lại: ảnh cũ đã mất, vẽ lại
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
  }

  // ---------------------------------------------------------------- dữ liệu

  setName(name: string): void {
    this.labels.setName(name);
  }

  /** Đổi sang dữ liệu mới. Máy quay, đồng hồ và những thứ đang có giữ nguyên. */
  setGraph(graph: MapGraph): void {
    const { world, now } = this;
    const early = now - this.startedAt < 1.2; // dữ liệu có thể tới sau lúc dựng cảnh một chút
    const opened = world.opened;
    let added = 0;
    world.sync(graph, now, (level, i, k, m) => {
      if (this.still || (early && !this.intro)) return -SHOWN;
      const frame = 1.9 + i * Math.min(0.16, 1.3 / graph.frames.length), group = frame + 0.9 + Math.min(k * 0.1, 0.8);
      const planned = level === 1 ? frame : level === 2 ? group : group + 0.6 + Math.min(m * 0.04, 0.8);
      return this.intro ? Math.max(planned, now) : now + 0.15 + Math.min(added++ * 0.03, 0.5);
    });
    if (this.still) world.settle();
    this.table.reserve(world.matrixCount);
    this.buildLines();
    this.buildFigures();
    this.buildMarks(graph.scale);
    this.labels.sync(world);
    this.sources.sync(world);
    if (this.hover && !this.exists(this.hover)) this.hover = null;
    this.fillTip(this.hover); // tên hay trạng thái có thể vừa đổi
    if (opened && !world.opened) this.closed(); // nhóm giả tự mất khi việc cuối cùng của nó đi chỗ khác
    else if (this.picked && !world.leaves.some((l) => l.group === opened && l.id === this.picked)) this.select(null);
    if (this.focus && !world.frames.includes(this.focus)) this.goTo(null);
    this.invalidate();
  }

  private exists(node: MapNode): boolean {
    return node.level === 1 ? this.world.frames.includes(node) : node.level === 2 ? this.world.groups.includes(node) : this.world.leaves.includes(node);
  }

  /** Nét của khung và quỹ đạo (đứng yên trong ma trận của chúng), rồi dây nối (đổi chỗ mỗi khung hình). */
  private buildLines(): void {
    const { frames, groups, leaves, ring } = this.world, W = FRAME_W, H = FRAME_H, back = -9;
    let matrix: number = MATRIX.first;
    for (const f of frames) {
      const cell = f.cell, at = f.born, base = matrix++;
      this.strokes.add([-W, H, 0, W, H, 0, W, -H, 0, -W, -H, 0, -W, H, 0], { w: 1.3, o: 0.62, at, dur: 1.3, cell, matrix: base });
      this.strokes.add([-W, H, back, W, H, back, W, -H, back, -W, -H, back, -W, H, back], { w: 0.7, o: 0.2, at: at + 0.3, dur: 1.3, cell, matrix: base });
      for (const [x, y] of [[-W, H], [W, H], [W, -H], [-W, -H]]) this.strokes.add([x, y, 0, x, y, back], { w: 0.8, o: 0.4, at: at + 1, dur: 0.4, cell, matrix: base });
      for (const plane of f.data.planes) {
        if (f.data.groups.length) this.strokes.add(circlePoints(plane.orbit, 90), { w: 0.8, o: 0.3 / Math.sqrt(f.data.planes.length), at: at + 0.8, dur: 1.1, cell, matrix });
        matrix++;
      }
    }
    // Vòng của nhóm không mang số nhóm (own): lúc nhóm mở, các việc rời vòng nên vòng phải mờ đi.
    for (const g of groups) {
      const { rings } = g.data;
      for (const r of rings) this.strokes.add(circlePoints(r, 48), { w: 0.7, o: 0.26 / Math.sqrt(rings.length), at: g.born + 0.5, dur: 0.8, cell: g.frame.cell, matrix });
      matrix += 2;
    }
    this.strokes.add(circlePoints(1, 220), { w: 0.9, o: 0.34, dash: 6, at: 1.4, dur: 2, matrix: MATRIX.ground }, TAU * ring);
    this.strokes.add(circlePoints(0.42, 140), { w: 0.9, o: 0.3, at: 0.6, dur: 1.6, matrix: MATRIX.ground }, TAU * ring * 0.42);
    this.strokes.flush();

    // Thứ tự ở đây phải khớp với moveLinks().
    const free = [0, 0, 0, 0, 0, 0];
    for (const f of frames) {
      const at = f.born, cell = f.cell;
      this.links.add(free, { w: 1.3, o: 0.36, at: at + 0.1, dur: 0.05, cell, signal: seeded("line" + f.id)() }, ring);
      this.links.add(free, { w: 0.8, o: 0.34, at: at + 0.6, dur: 0.8, cell, dash: 4 }, 90);
      this.links.add(free, { w: 4.2, o: 0.62, color: GOLD, at: at + 1.3, dur: 0.9, cell }, 100);
    }
    for (const g of groups) this.links.add(free, { w: 1.4, o: 0.55, at: g.born + 0.1, dur: 0.05, cell: g.frame.cell, signal: seeded("line" + g.id)() }, 64);
    const number = new Map(groups.map((g, i) => [g, i]));
    for (const l of leaves) {
      const doing = l.data.kind === "doing", count = l.group.data.leaves.length, crowd = Math.min(1, 9 / count);
      this.links.add(free, { w: 1.1, o: (l.data.kind === "done" ? 0.3 : 0.55) * crowd, own: number.get(l.group), color: doing ? GOLD : WHITE, at: l.born + 0.1, dur: 0.05, cell: l.frame.cell, signal: doing && count < 24 ? seeded("line" + l.id)() : -1 }, 24);
    }
    this.links.flush();
  }

  private buildFigures(): void {
    const { frames, groups } = this.world;
    const list: Figure[] = [
      { matrix: MATRIX.core, radius: 104, strands: 20, segments: 140, corners: 7, round: true, seed: 3.1, at: 0.3, tint: TINT.gold, cell: -5, width: 1.7, lag: 0.085, opacity: 0.8 },
      { matrix: MATRIX.coreInner, radius: 58, strands: 9, segments: 60, corners: 5, round: false, seed: 8.4, at: 0.8, tint: TINT.white, cell: -5, width: 1.1, lag: 0.13, opacity: 0.42 },
    ];
    let matrix: number = MATRIX.first;
    for (const f of frames) {
      const { corners, round } = f.data.shape;
      list.push({ matrix, radius: 40, strands: 13, segments: round ? 72 : 48, corners, round, seed: 1 + seeded("shape" + f.id)() * 20, at: f.born + 0.3, tint: TINT.gold, cell: f.cell, width: 1.7, lag: 0.1, opacity: 0.85 });
      matrix += 1 + f.data.planes.length;
    }
    for (const [own, g] of groups.entries()) {
      list.push({ own, matrix: matrix + 1, radius: g.data.figure, strands: 4, segments: 12, corners: g.data.corners, round: false, seed: seeded(g.id)() * 60, at: g.born, tint: TINT.pale, cell: g.frame.cell, width: 1.7, lag: 0.22, opacity: 1 });
      matrix += 2;
    }
    this.figures.set(list);
  }

  private buildMarks(scale: number): void {
    const { frames, groups, leaves } = this.world, { nodes } = this.marks;
    let matrix: number = MATRIX.first, i = 0;
    const halos = [{ matrix: MATRIX.core as number, size: 560, at: 0.4, cell: -9, opacity: 0.17 }];
    for (const f of frames) {
      halos.push({ matrix, size: 210 * scale, at: f.born, cell: f.cell, opacity: 0.15 });
      matrix += 1 + f.data.planes.length;
    }
    this.halos.set(halos);
    nodes.resize(groups.length + leaves.length);
    const number = new Map(groups.map((g, k) => [g, k]));
    for (const g of groups) nodes.set(i++, MARK.group.size * scale, MARK.group.shape, g.born, g.frame.cell, MARK.group.color, 1, number.get(g));
    for (const l of leaves) {
      const mark = MARK[l.data.kind];
      nodes.set(i++, mark.size * l.group.data.size * scale, mark.shape, l.born, l.frame.cell, mark.color, 1, number.get(l.group));
    }
    nodes.commit(false);
  }

  // ---------------------------------------------------------------- điều khiển

  /** Bay tới một khung, hoặc về toàn cảnh nếu id là null hay không còn tồn tại. Nhóm đang mở thì khép lại. */
  goTo(id: string | null): void {
    this.skipIntro();
    const next = this.world.frames.find((f) => f.id === id) ?? null, { opened } = this.world;
    if (next === this.focus && !this.rig.moved && !opened) return;
    const changed = next !== this.focus;
    this.rig.go(this.focus, next);
    this.focus = next;
    this.world.open(null);
    this.setHover(null);
    if (opened) this.closed();
    if (changed) this.events.onFocus(next?.id ?? null);
    this.invalidate();
  }

  /** Mở một nhóm: nó bay ra trước khung, việc xoè thành vòng kèm tên. `leafId` là việc chọn sẵn. */
  openGroup(id: string, leafId: string | null = null): void {
    const group = this.world.groups.find((g) => g.id === id);
    if (!group || group.frame.data.kind === "ai") return; // tên model không có việc nào bên trong
    this.skipIntro();
    const changed = group.frame !== this.focus;
    this.rig.go(group.frame, group.frame);
    this.focus = group.frame;
    this.world.open(group);
    this.labels.open(this.world);
    this.picked = leafId;
    this.setHover(null);
    if (changed) this.events.onFocus(group.frame.id);
    this.events.onGroup(group.id, leafId);
    this.invalidate();
  }

  /** Khung vàng quanh các nguồn của câu trả lời. Chung một khung nhánh thì bay tới đó, khác nhau thì lùi về toàn cảnh. */
  markSources(list: Source[]): void {
    this.sources.show(list, this.world);
    const frames = [...this.sources.frames(this.world)];
    if (frames.length) this.goTo(frames.length === 1 ? frames[0].id : null);
    this.invalidate();
  }

  /** Chọn một việc trong nhóm đang mở, hoặc bỏ chọn. */
  select(leafId: string | null): void {
    if (!this.world.opened || leafId === this.picked) return;
    this.picked = leafId;
    this.events.onGroup(this.world.opened.id, leafId);
    this.invalidate();
  }

  /** Nhóm vừa khép: báo cho React và thả máy quay về khung. */
  private closed(): void {
    this.picked = null;
    this.rig.go(this.focus, this.focus);
    this.events.onGroup(null, null);
  }

  private step(direction: 1 | -1): void {
    const { frames } = this.world, count = frames.length + 1;
    const at = this.focus ? frames.indexOf(this.focus) + 1 : 0, next = (at + direction + count) % count;
    this.goTo(next ? frames[next - 1].id : null);
  }

  private click(x: number, y: number, touch: boolean): void {
    const node = this.find(x, y, touch ? 14 : 4), { opened } = this.world;
    if (opened) {
      if (!node) return this.goTo(opened.frame.id);
      if (node.level === 3 && node.id !== this.picked) return this.select(node.id);
      // Bấm lần nữa vào thứ đang mở thì đọc nó trong ngăn đọc. Nhóm giả không có gì để đọc.
      if (node.level !== 1 && node.data.itemId) this.events.onOpen(node.data.itemId);
      return;
    }
    if (!node) return this.goTo(null);
    if (node.level !== 1 && node.frame.data.kind !== "ai") return node.level === 2 ? this.openGroup(node.id) : this.openGroup(node.group.id, node.id);
    // Tên model cũng như khung của nó: bấm một lần thì tới gần, bấm nữa thì mở trang AI.
    const frame = node.level === 1 ? node : node.frame;
    if (frame !== this.focus) return this.goTo(frame.id);
    if (frame.data.kind === "ai") this.events.onOpenAi();
    else if (frame.data.itemId) this.events.onOpen(frame.data.itemId);
  }

  private find(x: number, y: number, slack: number): MapNode | null {
    const { opened } = this.world;
    if (opened) return this.labels.hitLeaf(x, y, slack) ?? pickOpen(this.world, opened, x, y, slack, this.screen) ?? (this.labels.hit(x, y, slack) === opened ? opened : null);
    return this.labels.hit(x, y, slack) ?? pick(this.world, x, y, slack, this.focus, this.screen);
  }

  /** Kết thúc đoạn mở đầu ngay. Trả về true nếu nó đang chạy. */
  skipIntro(): boolean {
    if (!this.intro) return false;
    this.intro = false;
    introPlayed = true;
    this.now = Math.max(this.now, SHOWN);
    return true;
  }

  /** Có ngăn đang mở đè lên bản đồ: chạy chậm lại và thôi nghe phím. */
  setPaused(paused: boolean): void {
    this.paused = this.input.paused = paused;
    if (paused) this.setHover(null);
    this.invalidate();
  }

  /** Phần cửa sổ bị top bar, thanh hỏi và hai cột bên che. `rest` là phần dưới lúc không có thẻ trả lời. */
  setInsets(top: number, bottom: number, rest: number, right = 0, left = 0): void {
    const old = this.insets;
    if (top === old.top && bottom === old.bottom && rest === old.rest && right === old.right && left === old.left) return;
    this.insets = { top, bottom, rest, right, left };
    this.rig.layout(this.screen.width, this.screen.height, top, bottom, rest, right, left);
    this.invalidate();
  }

  private setHover(node: MapNode | null): void {
    this.hover = node;
    this.canvas.style.cursor = this.rig.dragging ? "grabbing" : node ? "pointer" : "grab";
    if (node !== this.shownTip) this.fillTip(node);
    if (node && this.input.pointer) {
      const { x, y } = this.input.pointer, w = this.tip.offsetWidth, h = this.tip.offsetHeight;
      const left = x + 18 + w > this.screen.width - 12 ? x - w - 14 : x + 18, top = Math.min(y + 18, this.screen.height - h - 12);
      this.tip.style.transform = `translate(${Math.max(12, left).toFixed(0)}px, ${top.toFixed(0)}px)`;
    }
  }

  private fillTip(node: MapNode | null): void {
    this.shownTip = node;
    // Nhóm đang mở đã ghi tên ngay trên bản đồ và ở bảng bên cạnh, chỉ việc không có tên mới cần ô này.
    this.tip.hidden = !node || node.level === 1 || (this.world.opened !== null && (node.level === 2 || this.labels.shows(node)));
    if (!node || node.level === 1) return;
    const [name, note, more] = this.tip.children as unknown as HTMLElement[];
    name.textContent = node.data.name;
    note.className = node.level === 3 && node.data.kind === "doing" ? "is-doing" : "";
    note.textContent = node.level === 3 ? node.data.note : groupNote(node.data, node.frame.data.kind);
    more.textContent = node.level === 3 ? node.data.brief : node.data.leaves.slice(0, TIP_NAMES).map((l) => l.name).join("\n");
    more.className = node.level === 3 ? "" : "is-list";
    more.hidden = !more.textContent;
  }

  // ---------------------------------------------------------------- vẽ

  private onMotion = (): void => {
    this.still = this.motion.matches;
    if (this.still) this.world.settle();
    this.skipIntro();
    this.now = Math.max(this.now, SHOWN);
    this.invalidate();
  };

  private onVisible = (): void => {
    this.previous = 0;
    this.invalidate();
  };

  private resize(): void {
    const width = this.host.clientWidth || 1, height = this.host.clientHeight || 1;
    this.screen.width = width;
    this.screen.height = height;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(width, height, false);
    this.rig.layout(width, height, this.insets.top, this.insets.bottom, this.insets.rest, this.insets.right, this.insets.left);
    // Vẽ ngay, vì đổi cỡ canvas làm ảnh cũ mất: đợi khung hình sau thì sẽ nháy đen.
    if (this.world.frames.length) this.draw(this.still ? Infinity : 0);
    this.invalidate();
  }

  /** Xin vẽ khung hình tiếp theo. Gọi nhiều lần cũng chỉ vẽ một lần. */
  private invalidate(): void {
    if (!this.request && !this.disposed && !document.hidden) this.request = requestAnimationFrame(this.loop);
  }

  private loop = (time: number): void => {
    this.request = 0;
    const gap = this.previous ? time - this.previous : 16;
    if (!this.still) {
      this.invalidate();
      // Đang đọc ở ngăn bên cạnh, hoặc đang làm việc ở cửa sổ khác: khoảng 20 hình mỗi giây là đủ, nhường máy cho việc kia.
      const idle = this.paused || !document.hasFocus();
      if (idle && !this.intro && gap < 45) return;
      if (!idle && this.previous) this.watchSpeed(gap);
    }
    this.previous = time;
    this.draw(this.still ? Infinity : Math.min(0.05, gap / 1000));
  };

  /**
   * Máy yếu: hạ độ phân giải từng nấc. Hạ mà không nhanh hơn thì trả lại như cũ.
   * Chậm chỉ vì chương trình khác vừa chiếm máy thì khi rảnh lại sẽ nâng lên, thử tối đa hai lần.
   */
  private watchSpeed(gap: number): void {
    if (gap > 250) return; // vừa chuyển cửa sổ, không phải máy chậm
    if (this.warm > 0) { this.warm--; return; }
    this.spent += gap;
    if (++this.counted < 45) return;
    this.average = this.spent / this.counted;
    this.spent = this.counted = 0;
    if (this.tuned) return;
    if (this.before && this.average > this.before * 0.93) {
      this.tuned = true;
      const back = RATIOS[RATIOS.findIndex((r) => r <= this.ratio) - 1];
      if (back) this.setRatio(Math.min(back, window.devicePixelRatio || 1));
      return;
    }
    this.before = 0;
    const full = Math.min(window.devicePixelRatio || 1, RATIOS[0]);
    this.calm = this.average < SMOOTH_FRAME && this.ratio < full - 0.01 ? this.calm + 1 : 0;
    if (this.calm >= 8 && this.raises < 2) {
      this.calm = 0;
      this.raises++;
      this.setRatio(Math.min(full, RATIOS[RATIOS.findIndex((r) => r <= this.ratio) - 1] ?? full));
      return;
    }
    if (this.average <= SLOW_FRAME) return;
    const lower = RATIOS.find((r) => r < this.ratio - 0.01);
    // Dưới 1 thì hình hơi mờ, nên chỉ dùng khi máy thật sự chậm.
    if (!lower || (lower < 1 && this.average < 25)) return;
    this.before = this.average;
    this.setRatio(lower);
  }

  private setRatio(ratio: number): void {
    this.ratio = ratio;
    this.resize();
  }

  private draw(dt: number): void {
    const begun = performance.now(), { world, rig, uniforms: u, screen, still } = this;
    const step = still ? 0 : dt;
    this.now += step;
    if (this.intro && this.now > INTRO_END) { this.intro = false; introPlayed = true; }
    // Chỉ vào thứ gì thì các vòng xoay dừng lại, để đọc và bấm trúng.
    this.pace = damp(this.pace, this.hover || rig.dragging || world.opened ? 0 : this.focus ? 0.45 : 1, 6, dt);
    this.t += step * (this.paused ? 0.4 : 1);
    world.spin += step * this.pace * (this.paused ? 0.4 : 1);
    world.turn += step * this.pace * (this.paused ? 0 : this.focus ? 0.01 : 0.025);

    rig.measure(world);
    rig.update(dt, this.t, this.intro ? this.now : INTRO_END, this.focus, world);
    const { camera } = rig, grow = world.ring / RING;
    world.place(this.now, this.t, dt, camera, this.table);
    this.table.commit();
    this.view.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);

    const unit = screen.height / (2 * Math.tan((camera.fov * Math.PI) / 360)), base = rig.distance * 0.92, density = unit / base / 1.512;
    const near = Math.min(camera.position.distanceTo(rig.target), rig.distance - 226 * grow);
    screen.unit = unit;
    screen.base = base;
    screen.mark = clamp(density, 0.45, 1.5) ** 0.85;
    u.uT.value = this.t;
    u.uNow.value = this.now;
    this.renderer.getDrawingBufferSize(u.uRes.value);
    u.uPx.value = this.ratio;
    u.uBase.value = base;
    u.uW.value = unit;
    u.uMark.value = screen.mark;
    u.uLine.value = clamp(density, 0.45, 1.5) ** 0.65;
    u.uFade.value.set(near - 60, near + 480 * grow);
    this.landscape.group.scale.set(rig.land, 1, rig.land);

    project(world, screen);
    const p = this.input.pointer;
    this.setHover(p && !this.intro && !this.paused && !rig.dragging ? this.find(p.x, p.y, 4) : null);
    const { opened } = world, lit = opened ? null : this.hover ? (this.hover.level === 1 ? this.hover : this.hover.frame) : this.focus;
    this.lights.step(world.frames, this.focus, lit, dt);
    u.uAside.value = this.lights.amount;
    // Dấu nở to: thứ đang chỉ vào, không có thì là việc đang chọn.
    const hot = this.hover && this.hover.level !== 1 ? this.hover : opened && this.picked ? world.leaves.find((l) => l.id === this.picked) : undefined;
    if (hot) u.uPick.value = hot.level === 2 ? world.groups.indexOf(hot) : world.groups.length + world.leaves.indexOf(hot);
    u.uPickAmt.value = damp(u.uPickAmt.value, hot ? 1 : 0, 14, dt);
    if (opened) u.uOpen.value = world.groups.indexOf(opened);
    u.uDim.value = damp(u.uDim.value, opened ? 1 : 0, 5, dt);

    this.moveLinks();
    this.moveMarks();
    const dot = opened ? markPixels(MARK.todo.size * world.scale, opened.depth, screen) * 0.3 + 8 : 0;
    const words: LabelFrame = {
      camera, view: this.view, now: this.now, dt, focus: this.focus, opened, hover: this.hover, picked: this.picked,
      room: opened ? rig.nameRoom(world.scale, dot) : 0, dot, row: opened ? openGap(openRows(opened.data.leaves.length)) * rig.openUnit(world.scale) : 0,
      base, near, unit, size: clamp(density, 0.62, 1.25) ** 0.8, width: screen.width, height: screen.height, ...this.insets,
    };
    this.labels.place(words);
    this.labels.placeLeaves(words);
    this.sources.place(world, screen, this.now);
    this.renderer.render(this.scene, camera);
    this.drawn++;
    this.cpu = damp(this.cpu, performance.now() - begun, 3, 0.05);
  }

  private moveLinks(): void {
    const { frames, groups, leaves } = this.world, A = this.links.array("iA"), B = this.links.array("iB");
    let i = 0;
    for (const f of frames) {
      const s = f.size, c = Math.cos(f.turn) * s, k = Math.sin(f.turn) * s, low = f.y - FRAME_H * s;
      A[i] = 0; A[i + 1] = CORE_Y; A[i + 2] = 0; // lõi tới khung
      B[i] = f.x; B[i + 1] = f.y; B[i + 2] = f.z;
      i += 3;
      A[i] = f.x; A[i + 1] = low; A[i + 2] = f.z; // chân khung xuống đất
      B[i] = f.x; B[i + 1] = FLOOR + 18; B[i + 2] = f.z;
      i += 3;
      const bar = low - 4 * s, end = FRAME_W * (f.percent / 50 - 1); // vạch vàng dài theo phần trăm đã xong
      A[i] = f.x - FRAME_W * c; A[i + 1] = bar; A[i + 2] = f.z + FRAME_W * k;
      B[i] = f.x + end * c; B[i + 1] = bar; B[i + 2] = f.z - end * k;
      if (f.percent < 0.3) { A[i + 1] = B[i + 1] = -1e5; } // chưa xong việc nào thì không có vạch
      i += 3;
    }
    for (const g of groups) {
      A[i] = g.frame.x; A[i + 1] = g.frame.y; A[i + 2] = g.frame.z;
      B[i] = g.x; B[i + 1] = g.y; B[i + 2] = g.z;
      i += 3;
    }
    for (const l of leaves) {
      A[i] = l.group.x; A[i + 1] = l.group.y; A[i + 2] = l.group.z;
      B[i] = l.x; B[i + 1] = l.y; B[i + 2] = l.z;
      i += 3;
    }
    this.links.commit("iA", "iB");
  }

  private moveMarks(): void {
    const { groups, leaves, unfolding, scale } = this.world, { nodes } = this.marks, P = nodes.position;
    if (unfolding) { // việc trong nhóm đang mở to dần tới cỡ đọc được, dù nhóm đông tới đâu
      leaves.forEach((l, k) => {
        if (l.spot) nodes.form[(groups.length + k) * 4] = MARK[l.data.kind].size * scale * lerp(l.group.data.size, l.spot.size, smoothstep(l.group.open, 0, 1));
      });
    }
    let i = 0;
    for (const n of groups) { P[i++] = n.x; P[i++] = n.y; P[i++] = n.z; }
    for (const n of leaves) { P[i++] = n.x; P[i++] = n.y; P[i++] = n.z; }
    nodes.commit(true, unfolding);
  }

  // ---------------------------------------------------------------- đo và dọn

  stats(): SceneStats {
    const { render } = this.renderer.info;
    return {
      averageMs: this.average || (this.counted ? this.spent / this.counted : 0), cpuMs: this.cpu, drawCalls: render.calls, triangles: render.triangles,
      pixelRatio: this.ratio, frames: this.drawn, focus: this.focus?.id ?? null, opened: this.world.opened?.id ?? null, settled: this.rig.settled, intro: this.intro,
    };
  }

  /** Chỗ trên màn hình của một khung, nhóm hoặc việc, để test bấm đúng vào nó. */
  locate(id: string): { x: number; y: number } | null {
    const n = [...this.world.frames, ...this.world.groups, ...this.world.leaves].find((v) => v.id === id);
    return n ? { x: n.sx, y: n.sy } : null;
  }

  /** Dọn mọi thứ và trả lại ngữ cảnh WebGL, vì trình duyệt chỉ cho mở chừng 16 cái một lúc. */
  dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.request);
    if (this.now - this.startedAt > 1) introPlayed = true;
    this.motion.removeEventListener("change", this.onMotion);
    document.removeEventListener("visibilitychange", this.onVisible);
    this.observer.disconnect();
    this.input.dispose();
    this.labels.dispose();
    this.sources.clear();
    for (const part of [this.landscape, this.marks, this.halos, this.strokes, this.links, this.figures, this.table]) part.dispose();
    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.canvas.remove();
    this.tip.remove();
  }
}
