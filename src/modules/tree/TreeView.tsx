// Trang Cây: cả bộ não vẽ thành sơ đồ tư duy bằng SVG.
// Tên bộ não ở giữa, nhánh toả sang hai bên; khung hẹp thì xếp thành một cột đọc từ trên xuống.
// Bấm tên để đọc, bấm ô cộng trừ để gập nhánh, kéo nút để dời cả nhánh con,
// kéo nền để di chuyển, cuộn chuột để phóng to. Bàn phím: mũi tên, Enter, phím cách, + - 0.

import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type MouseEvent, type PointerEvent } from "react";
import Icon from "../../core/ui/Icon";
import { BranchMark, StatusMark, StrandFigure } from "../../core/ui/Marks";
import { brainNameOf } from "../../core/brainName";
import { getLang, t } from "../../core/i18n";
import { useStore } from "../../core/store";
import { CORE_SHAPE, type LeafKind } from "../../core/types";
import { applyOffsets, buildTree, countLeaves, layout, linkPath, NOTE_GAP, offsetKey, parseOffsets, ROOT, ROW, ROW_NARROW, TOGGLE, type Measure, type Offsets, type Placed } from "./layout";
import "./en";
import "./tree.css";

interface Props {
  onOpenItem: (id: string) => void;
}

/** Khung nhìn: độ dời tính bằng px màn hình và độ phóng. */
interface Camera {
  x: number;
  y: number;
  k: number;
}

interface Drag {
  key: string | null; // null là kéo nền
  startX: number;
  startY: number;
  camera: Camera;
  offsets: Offsets;
  next: Offsets | null; // chỗ mới của nút, chỉ lưu khi thả tay
  moved: boolean;
}

const OFFSETS_KEY = "kw-tree-offsets";
const NARROW_BELOW = 1160; // hẹp hơn nữa thì hai bên không đủ chỗ cho tên nhánh và nhóm
const MAX_ZOOM = 2.6;
const DEFAULT_MIN = 13 / 14; // chữ lá cỡ 14, nên ở mức này chữ vẫn còn đúng 13px
const DEFAULT_MAX = 1.2;
const ROOMY = 1550; // cây ít nút thì phóng to hơn, nhưng chỉ khi còn đủ bề ngang để khỏi phải cắt tên
const NONE: ReadonlySet<string> = new Set();
const KIND_LABEL: Record<LeafKind, string> = { doing: "Đang làm", todo: "Chưa làm", done: "Đã xong", idea: "Ý tưởng" };
const LEGEND: LeafKind[] = ["doing", "todo", "done", "idea"];

// Cỡ và độ đậm phải khớp với .tree-branch, .tree-group, .tree-leaf, .tree-note trong tree.css.
const FONTS = { branch: "500 16px ", group: "500 14px ", leaf: "400 14px ", note: "400 12px " };

/** Hàm đo chữ bằng canvas, nhớ lại kết quả vì mỗi lần xếp chỗ đo hàng trăm lần. */
function createMeasure(): Measure {
  const ctx = document.createElement("canvas").getContext("2d");
  const css = getComputedStyle(document.documentElement);
  const sans = css.getPropertyValue("--font-sans") || "sans-serif", mono = css.getPropertyValue("--font-mono") || "monospace";
  const cache = new Map<string, number>();
  return (text, style) => {
    const id = style + text;
    let width = cache.get(id);
    if (width === undefined) {
      if (ctx) ctx.font = FONTS[style] + (style === "note" ? mono : sans);
      width = ctx ? Math.ceil(ctx.measureText(text).width) : text.length * 8;
      cache.set(id, width);
    }
    return width;
  };
}

/** Font tải về sau lần vẽ đầu thì bề rộng chữ đổi, nên phải đo lại. */
function useMeasure(): Measure {
  const [measure, setMeasure] = useState(createMeasure);
  useEffect(() => {
    const again = () => setMeasure(() => createMeasure());
    document.fonts.addEventListener("loadingdone", again);
    void document.fonts.ready.then(again);
    return () => document.fonts.removeEventListener("loadingdone", again);
  }, []);
  return measure;
}

const clampZoom = (k: number, min: number) => Math.min(MAX_ZOOM, Math.max(min, k));

export default function TreeView({ onOpenItem }: Props) {
  const { brain, settings } = useStore();
  const name = brainNameOf(settings);
  const measure = useMeasure();
  const [folded, setFolded] = useState<ReadonlySet<string>>(NONE);
  const [offsets, setOffsets] = useState(() => parseOffsets(localStorage.getItem(OFFSETS_KEY)));
  const [userCamera, setUserCamera] = useState<Camera | null>(null); // null = tự căn vừa khung
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [activeKey, setActiveKey] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<Drag | null>(null);
  const draggedRef = useRef(false); // vừa kéo xong thì cú click đi kèm không tính là bấm

  useLayoutEffect(() => {
    const board = boardRef.current!;
    const read = () => setSize((s) => (s.w === board.clientWidth && s.h === board.clientHeight ? s : { w: board.clientWidth, h: board.clientHeight }));
    read();
    const observer = new ResizeObserver(read);
    observer.observe(board);
    return () => observer.disconnect();
  }, []);

  const narrow = size.w < NARROW_BELOW;
  const lang = getLang(); // tên chủ đề tin và ghi chú deploy nằm trong cây, nên đổi ngôn ngữ thì dựng lại
  const roots = useMemo(() => buildTree(brain), [brain, lang]);

  // Độ phóng ban đầu tính theo lúc mở hết, để gập một nhánh không làm cả hình to nhỏ theo.
  const fullHeight = useMemo(() => layout(roots, NONE, { width: size.w, narrow, measure }).height, [roots, size.w, narrow, measure]);
  const fit = narrow ? 1 : Math.min(DEFAULT_MAX, Math.max(DEFAULT_MIN, Math.min(size.w / ROOMY, size.h / (fullHeight + 24))));
  const minZoom = narrow ? 0.6 : Math.min(0.4, size.h / (fullHeight + 24) || 0.4);
  const shape = useMemo(() => layout(roots, folded, { width: size.w / fit, narrow, measure }), [roots, folded, size.w, fit, narrow, measure]);
  const positions = useMemo(() => applyOffsets(shape, offsets), [shape, offsets]);

  // Ở khung hẹp, trang tự cuộn dọc nên khung nhìn chỉ dời ngang, và không trượt ra khỏi hình.
  const settle = useCallback((c: Camera): Camera => (narrow ? { ...c, x: Math.min(0, Math.max(size.w * (1 - c.k), c.x)), y: 0 } : c), [narrow, size.w]);
  const camera = settle(userCamera ?? (narrow ? { x: 0, y: 0, k: 1 } : { x: size.w / 2, y: size.h / 2, k: fit }));

  // Các hàm xử lý chuột đọc giá trị mới nhất qua ref, nên không phải gắn lại mỗi lần vẽ.
  const live = useRef({ camera, size, minZoom, narrow });
  live.current = { camera, size, minZoom, narrow };

  // Đổi giữa khung rộng và khung hẹp thì toạ độ cũ không còn nghĩa.
  useEffect(() => setUserCamera(null), [narrow]);

  /** Phóng quanh một điểm trong khung, mặc định là giữa khung. */
  const zoomBy = useCallback((factor: number, at?: { x: number; y: number }) => {
    const { camera: c, size: s, minZoom: min } = live.current;
    const k = clampZoom(c.k * factor, min), p = at ?? { x: s.w / 2, y: s.h / 2 };
    const next = { k, x: p.x - ((p.x - c.x) * k) / c.k, y: p.y - ((p.y - c.y) * k) / c.k };
    live.current.camera = next; // nhiều nấc cuộn có thể tới trước lần vẽ kế tiếp, phải cộng dồn
    setUserCamera(next);
  }, []);

  // React gắn sự kiện cuộn ở chế độ passive nên không chặn được trang cuộn theo; phải tự gắn.
  useEffect(() => {
    const board = boardRef.current!;
    const onWheel = (e: WheelEvent) => {
      if (live.current.narrow && !e.ctrlKey) return; // khung hẹp: cuộn là để đọc tiếp xuống dưới
      e.preventDefault();
      const box = board.getBoundingClientRect(), lines = e.deltaMode === 1 ? 33 : 1;
      const delta = Math.max(-240, Math.min(240, e.deltaY * lines));
      zoomBy(Math.exp(-delta * (e.ctrlKey && Math.abs(delta) < 50 ? 0.01 : 0.001)), { x: e.clientX - box.left, y: e.clientY - box.top });
    };
    board.addEventListener("wheel", onWheel, { passive: false });
    return () => board.removeEventListener("wheel", onWheel);
  }, [zoomBy]);

  const toggleFold = (key: string) => {
    setFolded((prev) => {
      const next = new Set(prev);
      if (!next.delete(key)) next.add(key);
      return next;
    });
  };

  // Gập hết: mỗi nhánh còn lại tên các nhóm. Nhánh nào đang gập sẵn thì giữ nguyên.
  const foldAll = () => setFolded((prev) => new Set([...prev, ...roots.flatMap((b) => b.kids).filter((n) => n.kids.length > 0).map((n) => n.key)]));

  const saveOffsets = (next: Offsets) => {
    setOffsets(next);
    localStorage.setItem(OFFSETS_KEY, JSON.stringify(next));
  };

  // Chỉ xoá chỗ kéo tay của bố cục đang xem, bố cục kia giữ nguyên.
  const reset = () => {
    saveOffsets(Object.fromEntries(Object.entries(offsets).filter(([key]) => key.startsWith("narrow:") !== narrow)));
    setUserCamera(null);
  };

  const keyAt = (target: EventTarget) => (target as Element).closest("[data-key]")?.getAttribute("data-key") ?? null;

  const onPointerDown = (e: PointerEvent) => {
    draggedRef.current = false;
    if (e.button !== 0 || !e.isPrimary) return;
    // Trên điện thoại, vuốt là để cuộn nên không dời nút, tránh xếp nhầm chỗ.
    const key = narrow && e.pointerType === "touch" ? null : keyAt(e.target);
    dragRef.current = { key, startX: e.clientX, startY: e.clientY, camera, offsets, next: null, moved: false };
  };

  const onPointerMove = (e: PointerEvent) => {
    const drag = dragRef.current;
    if (!drag) return;
    if (e.buttons === 0) { dragRef.current = null; return; } // đã nhả chuột ở ngoài khung
    const dx = e.clientX - drag.startX, dy = e.clientY - drag.startY;
    if (!drag.moved) {
      if (Math.hypot(dx, dy) < 4) return;
      drag.moved = draggedRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (drag.key === null) {
      setUserCamera({ ...drag.camera, x: drag.camera.x + dx, y: drag.camera.y + dy });
      return;
    }
    const id = offsetKey(drag.key, narrow), old = drag.offsets[id] ?? { dx: 0, dy: 0 };
    drag.next = { ...drag.offsets, [id]: { dx: old.dx + dx / drag.camera.k, dy: old.dy + dy / drag.camera.k } };
    setOffsets(drag.next);
  };

  const endDrag = () => {
    const next = dragRef.current?.next;
    dragRef.current = null;
    if (next) saveOffsets(next);
  };

  /** Mở để đọc; nút không có gì để đọc (News, chủ đề tin) thì gập hoặc mở. */
  const activate = (p: Placed) => {
    if (p.node.itemId) onOpenItem(p.node.itemId);
    else if (p.node.kids.length) toggleFold(p.node.key);
  };

  const onClick = (e: MouseEvent) => {
    if (draggedRef.current) return;
    const p = shape.placed.find((it) => it.node.key === keyAt(e.target));
    if (!p) return;
    if ((e.target as Element).closest("[data-toggle]")) toggleFold(p.node.key);
    else activate(p);
  };

  /** Đưa một nút vào trong khung nếu nó đang nằm ngoài. */
  const reveal = (key: string) => {
    const pos = positions.get(key), p = shape.placed.find((it) => it.node.key === key);
    if (!pos || !p) return;
    if (narrow) {
      const top = boardRef.current!.getBoundingClientRect().top + pos.y * camera.k;
      if (top < 110) window.scrollBy(0, top - 110);
      else if (top > window.innerHeight - 50) window.scrollBy(0, top - window.innerHeight + 50);
      return;
    }
    const shift = (from: number, to: number, max: number) => (from < 24 ? 24 - from : to > max - 24 ? max - 24 - to : 0);
    const a = camera.x + pos.x * camera.k, b = a + p.side * p.length * camera.k, y = camera.y + pos.y * camera.k;
    const dx = shift(Math.min(a, b), Math.max(a, b), size.w), dy = shift(y - 14, y + 8, size.h);
    if (dx || dy) setUserCamera({ ...camera, x: camera.x + dx, y: camera.y + dy });
  };

  const onFocus = (e: FocusEvent) => {
    const key = keyAt(e.target);
    if (!key) return;
    setActiveKey(key);
    // Bấm chuột cũng gây focus; dời khung lúc đó sẽ làm nút chạy khỏi con trỏ.
    if (e.target.matches(":focus-visible")) reveal(key);
  };

  // Mũi tên theo hướng nhìn thấy trên màn hình: bên trái thì "ra ngoài" là mũi tên trái.
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const list = shape.placed, i = list.findIndex((p) => p.node.key === keyAt(e.target)), p = list[i];
    if (!p) return;
    const focus = (key?: string) => boardRef.current!.querySelector<SVGGElement>(`[data-key="${CSS.escape(key ?? "")}"]`)?.focus({ preventScroll: true });
    const open = p.node.kids.length > 0 && !folded.has(p.node.key), shut = folded.has(p.node.key) && p.node.kids.length > 0;
    const outward = p.side === 1 ? "ArrowRight" : "ArrowLeft", inward = p.side === 1 ? "ArrowLeft" : "ArrowRight";
    if (e.key === "ArrowDown") focus(list[i + 1]?.node.key);
    else if (e.key === "ArrowUp") focus(list[i - 1]?.node.key);
    else if (e.key === "Home") focus(list[0].node.key);
    else if (e.key === "End") focus(list[list.length - 1].node.key);
    else if (e.key === outward) { if (shut) toggleFold(p.node.key); else if (open) focus(list[i + 1].node.key); }
    else if (e.key === inward) { if (open) toggleFold(p.node.key); else if (p.parentKey !== ROOT) focus(p.parentKey); }
    else if (e.key === "Enter") activate(p);
    else if (e.key === " ") { if (open || shut) toggleFold(p.node.key); else activate(p); }
    else if (e.key === "+" || e.key === "=") zoomBy(1.2);
    else if (e.key === "-") zoomBy(1 / 1.2);
    else if (e.key === "0") setUserCamera(null);
    else return;
    e.preventDefault();
  };

  // Đường của việc đang làm vẽ sau cùng để nét vàng không bị nét khác đè lên.
  const links = useMemo(() => {
    const byKey = new Map(shape.placed.map((p) => [p.node.key, p]));
    return shape.placed
      .map((p) => ({ key: p.node.key, doing: p.node.kind === "doing", depth: p.depth, d: linkPath(positions.get(p.parentKey)!, byKey.get(p.parentKey), positions.get(p.node.key)!, p.side, narrow) }))
      .sort((a, b) => Number(a.doing) - Number(b.doing) || b.depth - a.depth)
      .map((l) => <path key={l.key} className={l.doing ? "tree-link doing" : "tree-link d" + l.depth} d={l.d} />);
  }, [shape, positions, narrow]);

  const tabKey = shape.placed.some((p) => p.node.key === activeKey) ? activeKey : shape.placed[0]?.node.key;
  const root = positions.get(ROOT)!;
  const figure = narrow ? 84 : 244;
  const leaves = shape.placed.filter((p) => p.node.type === "leaf").length;

  return (
    <div className="tree">
      <div className="tree-head">
        <h1>{t("Cây")}</h1>
        <p>{t("Bấm tên để đọc, bấm ô cộng trừ để gập nhánh, kéo để dời chỗ.")}</p>
        <div className="tree-tools" role="toolbar" aria-label={t("Điều khiển sơ đồ")}>
          <button type="button" className="ghost" onClick={foldAll}>{t("Gập hết")}</button>
          <button type="button" className="ghost" onClick={() => setFolded(NONE)}>{t("Mở hết")}</button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(1 / 1.2)} disabled={camera.k <= minZoom} aria-label={t("Thu nhỏ")} title={t("Thu nhỏ")}><Icon name="minus" className="h-4 w-4" /></button>
          <button type="button" className="icon-btn" onClick={() => zoomBy(1.2)} disabled={camera.k >= MAX_ZOOM} aria-label={t("Phóng to")} title={t("Phóng to")}><Icon name="plus" className="h-4 w-4" /></button>
          <button type="button" className="ghost" onClick={reset} title={t("Bỏ các chỗ đã kéo tay và căn lại vừa khung")}>{t("Đặt lại")}</button>
        </div>
      </div>

      <div ref={boardRef} className={"tree-board" + (narrow ? " narrow" : "")} style={narrow ? { height: shape.height * camera.k } : undefined}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={endDrag} onPointerCancel={endDrag} onClick={onClick} onFocus={onFocus} onKeyDown={onKeyDown}>
        {size.w > 0 && (
          <svg className="tree-svg" role="tree" aria-label={t("Cây của bộ não")}>
            <g role="presentation" transform={`translate(${camera.x} ${camera.y}) scale(${camera.k})`}>
              <g aria-hidden="true">{links}</g>
              <g className="tree-root" data-key={ROOT} transform={`translate(${root.x} ${root.y})`} aria-hidden="true">
                <circle r={figure / 2.6} />
                <svg x={-figure / 2} y={-figure / 2} width={figure} height={figure}><StrandFigure shape={CORE_SHAPE} strands={narrow ? 9 : 16} /></svg>
                <text x={narrow ? 50 : 0} y={narrow ? 6 : 5} textAnchor={narrow ? "start" : "middle"} className={name.length > 12 ? "is-long" : undefined}>{name}</text>
              </g>
              {shape.placed.map((p) => {
                const pos = positions.get(p.node.key)!;
                return <NodeView key={p.node.key} p={p} x={pos.x} y={pos.y} narrow={narrow} folded={folded.has(p.node.key)} tabbable={p.node.key === tabKey} />;
              })}
            </g>
          </svg>
        )}
      </div>
      {brain.branches.length === 0 && <p className="tree-empty">{t("Chưa có nhánh nào. Mở trang Sửa để thêm nhánh đầu tiên.")}</p>}

      <div className="tree-foot">
        <ul aria-label={t("Chú thích dấu")}>
          {LEGEND.map((kind) => <li key={kind}><StatusMark kind={kind} />{t(KIND_LABEL[kind])}</li>)}
        </ul>
        <span>{t("{0} nhánh, {1} mục đang hiện", brain.branches.length, leaves)}</span>
      </div>
    </div>
  );
}

interface NodeProps {
  p: Placed;
  x: number;
  y: number;
  narrow: boolean;
  folded: boolean;
  tabbable: boolean;
}

/** Một nút: tên trên vạch mảnh (nhánh, nhóm) hoặc dấu trạng thái kèm tên (việc, tin). Sự kiện do khung xử lý chung. */
const NodeView = memo(function NodeView({ p, x, y, narrow, folded, tabbable }: NodeProps) {
  const { node, side } = p;
  const leaf = node.type === "leaf", hasKids = node.kids.length > 0, onRule = !leaf && !narrow;
  const hidden = hasKids && folded ? countLeaves(node) : 0;
  const row = narrow ? ROW_NARROW : ROW, top = onRule ? 5 - row : -row / 2;
  const markAt = side * 7, markY = onRule ? -12 : 0;
  const state = leaf ? (node.key.startsWith("news") ? t("chưa đọc") : t(KIND_LABEL[node.kind!]).toLowerCase()) : node.key === "news" ? t("{0} bài chưa đọc", node.note ?? "") : node.note;
  const toggle = side * p.toggleAt, half = TOGGLE / 2;

  return (
    <g className={`tree-node tree-${node.type}${node.kind ? " " + node.kind : ""}`} data-key={node.key} transform={`translate(${x} ${y})`}
      role="treeitem" tabIndex={tabbable ? 0 : -1} aria-level={p.depth} aria-expanded={hasKids ? !folded : undefined} aria-label={state ? `${node.label}, ${state}` : node.label}>
      {(p.label !== node.label || (node.note && !p.note)) && <title>{node.note ? `${node.label}, ${node.note}` : node.label}</title>}
      <rect className="tree-hit" x={side === 1 ? -4 : -p.length - 4} y={top} width={p.length + 8} height={row} />
      {onRule && <path className={"tree-link d" + p.depth} d={`M0 0H${side * p.length}`} />}
      {node.shape && <g transform={`translate(${markAt - 7.5} ${markY - 7.5})`}><BranchMark shape={node.shape} size={15} /></g>}
      {node.kind && <g transform={`translate(${markAt - 7} -7)`}><StatusMark kind={node.kind} /></g>}
      <text x={side * p.textAt} y={onRule ? -7 : 5} textAnchor={side === 1 ? "start" : "end"}>
        {p.label}
        {p.note && <tspan className="tree-note" dx={NOTE_GAP}>{p.note}</tspan>}
      </text>
      {hasKids && (
        <g className="tree-toggle" data-toggle="" transform={`translate(${toggle} 0)`}>
          <rect className="tree-hit" x={narrow ? -22 : -12} y={narrow ? -21 : -13} width={narrow ? 44 : 24} height={narrow ? 42 : 26} />
          <rect className="tree-box" x={-half} y={-half} width={TOGGLE} height={TOGGLE} />
          <path d={folded ? "M-3 0H3M0 -3V3" : "M-3 0H3"} />
          {hidden > 0 && <text className="tree-note" x={(narrow ? -1 : side) * (half + 7)} y={4} textAnchor={(narrow ? -1 : side) === 1 ? "start" : "end"}>{hidden}</text>}
        </g>
      )}
    </g>
  );
});
