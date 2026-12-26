// Chuột, ngón tay và bàn phím trên bản đồ. Lớp này chỉ dịch thao tác thành ý định
// (xoay, dời, phóng, bấm, đổi nhánh), còn làm gì với ý định đó là việc của BrainScene.

import type { CameraRig } from "./camera";

export interface InputEvents {
  click(x: number, y: number, touch: boolean): void;
  step(direction: 1 | -1): void;
  back(): void; // lùi ra một bậc: khép nhóm đang mở, rồi về toàn cảnh
  moved(): void; // có gì đó đổi, cần vẽ lại
  /** Bỏ qua đoạn mở đầu nếu đang chạy. Trả về true nếu vừa bỏ qua, khi đó cú bấm không tính là bấm vào bản đồ. */
  skip(): boolean;
}

const DRAG = 5; // nhích quá chừng này mới là kéo, không phải bấm

const typing = (el: EventTarget | null) => el instanceof HTMLElement && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName));

export class Input {
  /** Chỗ con trỏ chuột đang đứng, hoặc null nếu chuột không ở trên bản đồ. */
  pointer: { x: number; y: number } | null = null;
  paused = false;
  private fingers = new Map<number, { x: number; y: number }>();
  private start = { x: 0, y: 0 };
  private isClick = false;
  private tapped: { x: number; y: number; touch: boolean } | null = null;
  private panning = false;
  private spread = 0;
  private mine = false; // cú bấm đầu của chuỗi bấm gần nhất có rơi vào bản đồ không
  private stop = new AbortController();

  constructor(private canvas: HTMLCanvasElement, private rig: CameraRig, private events: InputEvents) {
    const { signal } = this.stop;
    canvas.addEventListener("pointerdown", this.onDown, { signal });
    canvas.addEventListener("pointermove", this.onMove, { signal });
    canvas.addEventListener("pointerup", this.onUp, { signal });
    canvas.addEventListener("click", this.onClick, { signal });
    window.addEventListener("click", this.onAnyClick, { signal, capture: true });
    canvas.addEventListener("pointercancel", this.onCancel, { signal });
    canvas.addEventListener("pointerleave", this.onLeave, { signal });
    canvas.addEventListener("wheel", this.onWheel, { signal, passive: false });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault(), { signal });
    window.addEventListener("keydown", this.onKey, { signal });
    window.addEventListener("pointerdown", (e) => { if (e.target !== canvas) events.skip(); }, { signal, capture: true });
  }

  private at(e: PointerEvent): { x: number; y: number } {
    const box = this.canvas.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  }

  private onDown = (e: PointerEvent): void => {
    const p = this.at(e);
    // Bấm vào bản đồ thì rời ô đang gõ, để phím mũi tên và Escape điều khiển được bản đồ.
    if (typing(document.activeElement)) (document.activeElement as HTMLElement).blur();
    this.fingers.set(e.pointerId, p);
    this.tapped = null;
    this.isClick = !this.events.skip() && this.fingers.size === 1 && e.button === 0;
    this.panning = e.button === 2 || e.button === 1 || e.shiftKey;
    this.start = p;
    this.spread = this.fingers.size === 2 ? this.gap() : 0;
  };

  private gap(): number {
    const [a, b] = [...this.fingers.values()];
    return a && b ? Math.hypot(a.x - b.x, a.y - b.y) : 0;
  }

  private onMove = (e: PointerEvent): void => {
    // Nhả chuột ở ngoài bản đồ trước khi thành kéo thì không có "pointerup" ở đây: coi như đã nhả.
    if (e.pointerType === "mouse" && e.buttons === 0 && this.fingers.has(e.pointerId)) this.onCancel(e);
    const p = this.at(e), old = this.fingers.get(e.pointerId);
    if (e.pointerType === "mouse") this.pointer = p;
    if (old) {
      const dx = p.x - old.x, dy = p.y - old.y;
      if (!this.rig.dragging && Math.hypot(p.x - this.start.x, p.y - this.start.y) < DRAG) return;
      if (!this.rig.dragging) this.canvas.setPointerCapture(e.pointerId); // kéo ra ngoài bản đồ vẫn theo được
      this.rig.dragging = true;
      this.isClick = false;
      this.fingers.set(e.pointerId, p);
      if (this.fingers.size >= 2) { // hai ngón: chụm để phóng, kéo để dời
        const gap = this.gap();
        if (this.spread > 0 && gap > 0) this.rig.zoom(this.spread / gap);
        this.spread = gap;
        this.rig.pan(dx / 2, dy / 2);
      } else if (this.panning) this.rig.pan(dx, dy);
      else this.rig.orbit(dx, dy);
    }
    this.events.moved();
  };

  private onUp = (e: PointerEvent): void => {
    const click = this.isClick && this.fingers.has(e.pointerId);
    this.onCancel(e);
    this.tapped = click ? { ...this.start, touch: e.pointerType !== "mouse" } : null;
  };

  // Chờ tới "click" mới mở, không mở ngay lúc nhấc tay: với màn cảm ứng, trình duyệt bắn "click" sau
  // "pointerup", nên ngăn đọc vừa hiện ra sẽ hứng luôn cú đó vào lớp mờ và tự đóng lại.
  private onClick = (e: MouseEvent): void => {
    const tap = this.tapped;
    this.tapped = null;
    // Cú thứ hai của bấm đúp thì bỏ: cú đầu đã làm mọi thứ dời chỗ, nên cú này rơi vào chỗ người dùng không định bấm.
    if (tap && e.detail < 2) this.events.click(tap.x, tap.y, tap.touch);
  };

  // Bấm đúp vào bản đồ: cú đầu mở bảng của nhóm hoặc ngăn đọc, có khi hiện ngay dưới con trỏ và hứng luôn cú thứ hai.
  // Cú đó không dành cho nút nào ở đấy, nên chặn trước khi nó tới nơi.
  private onAnyClick = (e: MouseEvent): void => {
    const here = e.target === this.canvas;
    if (e.detail < 2) this.mine = here;
    else if (this.mine && !here) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  private onCancel = (e: PointerEvent): void => {
    this.fingers.delete(e.pointerId);
    this.isClick = false;
    if (!this.fingers.size) this.rig.dragging = false;
    this.events.moved();
  };

  private onLeave = (): void => {
    this.pointer = null;
    this.events.moved();
  };

  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    if (this.events.skip()) return;
    const lines = e.deltaMode === 1 ? 32 : e.deltaMode === 2 ? 400 : 1;
    // Chụm hai ngón trên bàn di chuột cũng tới đây, với ctrlKey và bước rất nhỏ.
    this.rig.zoom(Math.exp(Math.max(-240, Math.min(240, e.deltaY * lines)) * (e.ctrlKey ? 0.01 : 0.0012)));
    this.events.moved();
  };

  private onKey = (e: KeyboardEvent): void => {
    if (this.events.skip()) return;
    if (this.paused || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || typing(e.target)) return;
    // Đang đứng trong bảng của nhóm, danh sách nhóm hay hai cột bên thì mũi tên không kéo người dùng sang nhánh khác.
    if (e.key.startsWith("Arrow") && e.target instanceof Element && e.target.closest(".map-side, .map-groups, .map-notes, .map-assistant")) return;
    if (e.key === "ArrowRight") this.events.step(1);
    else if (e.key === "ArrowLeft") this.events.step(-1);
    else if (e.key === "Escape") this.events.back();
    else return;
    e.preventDefault();
  };

  dispose(): void {
    this.stop.abort();
  }
}
