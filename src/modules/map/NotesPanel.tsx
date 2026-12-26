// Thanh ghi chú bên phải bản đồ. Người dùng ghi nhanh, mỗi dòng một ý. Ngừng gõ vài giây thì AI đang nối (chưa nối thì đoán bằng
// từ khoá) đọc cả loạt dòng mới trong một câu hỏi, gợi ý nên xếp vào nhánh, nhóm nào và deadline hôm nào.
// Bấm "Thêm" thì ý đó thành một mục của bộ não và rời thanh ghi chú. Gợi ý được lưu lại, nên một dòng chỉ tốn token một lần.
// Chữ đang ghi nằm ở localStorage của máy này, không đồng bộ.

import { forwardRef, useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { settleRoute } from "./Composer";
import { dropLine, fitSize, hintsToKeep, linesToScan, MOST_TEXT, noteLines, NOTES_KEY, placeOf, SCAN_AFTER, SCAN_LAST_AFTER, seenToKeep, SIZE } from "./notes";
import { planByKeywords, planNotes } from "./notesAi";
import { isTauri } from "../../core/backend";
import { hasAi } from "../../core/connections";
import { dayKey } from "../../core/dates";
import { itemsFromRoute } from "../../core/helpers";
import { t, typeLabel } from "../../core/i18n";
import { errorText } from "../../core/routing";
import { useStore } from "../../core/store";
import type { Brain, Item, RouteResult, Settings } from "../../core/types";
import DueField from "../../core/ui/Due";

interface Props {
  text: string;
  onText: (text: string) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  fallbackBranchId: string;
}

type Hint = { kind: "wait" } | { kind: "done"; route: RouteResult } | { kind: "error"; text: string };
interface Live { text: string; brain: Brain; settings: Settings; hasKey: Record<string, boolean>; fallbackBranchId: string }

// Gợi ý và việc đọc sống ngoài component: mở một nhóm (ô ghi chú nhường chỗ) hay sang trang khác rồi quay lại thì gợi ý vẫn còn,
// lượt đọc đang chạy vẫn chạy tiếp, và không phải hỏi AI lại. Tắt app thì gợi ý mất, còn `seen` thì được lưu.
const hints = new Map<string, Hint>();
const seen = new Set<string>(); // dòng đã đọc hoặc đã bị bấm "Bỏ": không tự đọc lại
let reading = false;
let size = SIZE.usual; // chiều cao ô chữ, đổi khi người dùng kéo thanh ngăn
let stopAt = 0; // tăng lên mỗi lần người dùng bấm Dừng, lượt đang chạy thấy số đổi thì thôi
let live: Live | null = null; // thứ mới nhất của trang, lượt đọc đang chạy dở cũng thấy
let version = 0;
const watchers = new Set<() => void>();
const changed = () => {
  version++;
  for (const w of watchers) w();
};
const watch = (w: () => void) => {
  watchers.add(w);
  return () => watchers.delete(w);
};

/** MapView gọi một lần lúc mở trang, với các dòng đã đọc và các gợi ý còn lại từ lần mở app trước. */
export function rememberSeen(lines: string[], saved: Record<string, RouteResult> = {}, height: number = SIZE.usual): void {
  size = fitSize(height);
  for (const line of lines) seen.add(line);
  for (const [line, route] of Object.entries(saved)) if (!hints.has(line)) hints.set(line, { kind: "done", route });
}

let isOpen = true; // MapView báo qua saveNotes, để lượt đọc xong sau khi đóng cột không ghi nhầm là đang mở

/** Lưu chữ đang ghi, trạng thái mở hay thu gọn, và các dòng đã đọc. Ghi hỏng thì thôi, chữ vẫn còn trên màn hình. */
export function saveNotes(text: string, open = isOpen): void {
  isOpen = open;
  try {
    const done = [...hints].flatMap(([line, hint]): [string, RouteResult][] => (hint.kind === "done" ? [[line, hint.route]] : []));
    localStorage.setItem(NOTES_KEY, JSON.stringify({ text, open, seen: seenToKeep(text, seen), hints: hintsToKeep(text, done), size }));
  } catch (err) {
    console.warn("[notes] không lưu được ghi chú:", err);
  }
}

/**
 * Đọc các dòng chưa có gợi ý, lần lượt từng dòng để máy nhẹ. Mỗi lúc chỉ một lượt: đang đọc mà có dòng mới thì lượt đang chạy
 * tự đọc tiếp khi xong. `all`: đọc cả dòng cuối chưa xuống dòng. `again`: đọc cả dòng đã đọc ở lần mở app trước (người dùng bấm nút).
 */
async function scan(all: boolean, again: boolean): Promise<void> {
  if (reading || !live) return;
  const mine = stopAt, stopped = () => mine !== stopAt;
  const next = () => (live ? linesToScan(live.text, new Set([...hints.keys(), ...(again ? [] : seen)]), !all) : []);
  let todo = next();
  if (!todo.length) return;
  reading = true;
  while (todo.length && !stopped()) {
    for (const line of todo) hints.set(line, { kind: "wait" });
    changed();
    // Cả loạt đi trong một câu hỏi: lời dặn và cây nhánh chỉ tốn token một lần, thay vì mỗi dòng một lần.
    const { brain, settings, hasKey, fallbackBranchId } = live, today = dayKey(new Date());
    try {
      if (isTauri() && hasAi(settings, hasKey)) {
        const plan = await planNotes(todo, brain, settings, hasKey, fallbackBranchId, today, stopped);
        if (stopped()) break;
        for (const [line, route] of plan.hints) hints.set(line, { kind: "done", route });
        for (const line of plan.skipped) hints.delete(line); // tiêu đề hay câu chào: không gợi ý, và không hỏi lại
        for (const line of todo) if (hints.get(line)?.kind === "wait") hints.set(line, { kind: "error", text: "AI chưa xếp được dòng này" });
      } else {
        for (const [line, route] of planByKeywords(todo, brain, fallbackBranchId, today)) hints.set(line, { kind: "done", route });
      }
    } catch (err) {
      if (stopped()) break;
      for (const line of todo) hints.set(line, { kind: "error", text: errorText(err) });
    }
    for (const line of todo) seen.add(line);
    changed();
    for (const line of todo) if (hints.get(line)?.kind === "wait") hints.delete(line);
    todo = stopped() ? [] : next(); // dòng viết thêm trong lúc đang đọc
  }
  reading = false;
  if (live) saveNotes(live.text);
  changed();
}

const NotesPanel = forwardRef<HTMLElement, Props>(function NotesPanel({ text, onText, onKeyDown, fallbackBranchId }, ref) {
  const { brain, settings, hasKey, upsert } = useStore();
  useSyncExternalStore(watch, () => version);
  const saving = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  live = { text, brain, settings, hasKey, fallbackBranchId };

  const canUseAi = isTauri() && hasAi(settings, hasKey);
  const lines = noteLines(text);
  const shown = lines.flatMap((line) => {
    const hint = hints.get(line);
    return hint ? [{ line, hint }] : [];
  });
  const ready = shown.flatMap((s) => (s.hint.kind === "done" ? [{ line: s.line, route: s.hint.route }] : []));
  const unread = lines.some((l) => !hints.has(l));

  // Ngừng gõ vài giây thì tự đọc các dòng đã viết xong, ngừng lâu hơn thì đọc cả dòng cuối. Gõ tiếp thì hẹn lại.
  // Cửa sổ hẹp thì CSS ẩn ô này: lúc đó không đọc, khỏi tốn token cho thứ không ai thấy.
  useEffect(() => {
    const visible = () => area.current?.offsetParent != null;
    const first = setTimeout(() => { if (visible()) void scan(false, false); }, SCAN_AFTER);
    const last = setTimeout(() => { if (visible()) void scan(true, false); }, SCAN_LAST_AFTER);
    return () => {
      clearTimeout(first);
      clearTimeout(last);
    };
  }, [text]);

  // Kéo thanh ngăn để chia chỗ giữa ô chữ và danh sách gợi ý. Bàn phím: mũi tên lên, xuống.
  const resize = (next: number, done: boolean) => {
    size = fitSize(next);
    if (done) saveNotes(text);
    changed();
  };
  const onGripDown = (e: PointerEvent<HTMLDivElement>) => {
    const grip = e.currentTarget, from = e.clientY, was = area.current?.offsetHeight ?? size;
    try {
      grip.setPointerCapture(e.pointerId); // kéo ra ngoài thanh ngăn vẫn theo được
    } catch {
      // con trỏ vừa mất (nhấc tay rất nhanh): vẫn kéo được khi còn ở trên thanh ngăn
    }
    grip.classList.add("is-on");
    const move = (m: globalThis.PointerEvent) => resize(was + m.clientY - from, false);
    const up = () => {
      grip.removeEventListener("pointermove", move);
      grip.classList.remove("is-on");
      resize(size, true);
    };
    grip.addEventListener("pointermove", move);
    grip.addEventListener("pointerup", up, { once: true });
    grip.addEventListener("pointercancel", up, { once: true });
  };
  const onGripKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== "ArrowUp" && e.key !== "ArrowDown") return;
    e.preventDefault();
    resize(size + (e.key === "ArrowDown" ? 24 : -24), true);
  };

  const stop = () => {
    stopAt++;
    for (const [line, hint] of hints) if (hint.kind === "wait") hints.delete(line);
    changed();
  };

  const skip = (line: string) => {
    hints.delete(line);
    seen.add(line);
    saveNotes(text);
    changed();
  };

  /** Người dùng sửa deadline (DL) AI gợi ý cho dòng này: đổi ngày, bỏ hẳn, hoặc tự đặt khi AI chưa gợi ý. */
  const setDue = (line: string, route: RouteResult, due: string | undefined) => {
    hints.set(line, { kind: "done", route: { ...route, due } });
    saveNotes(text);
    changed();
  };

  /** Xếp các gợi ý vào bộ não trong một lần lưu (nên "Hoàn tác" trả lại cả loạt), rồi xoá các dòng đó khỏi ô ghi chú. */
  const add = async (picked: { line: string; route: RouteResult }[]) => {
    if (saving.current || !picked.length) return;
    saving.current = true;
    try {
      // Hai gợi ý cùng cần một nhóm mới thì nhóm đó chỉ được tạo một lần: mỗi gợi ý thấy luôn nhóm vừa tạo cho gợi ý trước.
      let seenBrain = brain;
      const items: Item[] = [], places: string[] = [];
      for (const { line, route } of picked) {
        const settled = settleRoute(route, seenBrain, fallbackBranchId);
        // Tên mục có thể ngắn hơn dòng đã ghi. Phần còn lại không được mất, nên cả dòng vào phần tóm tắt của mục.
        const made = itemsFromRoute(settled.summary || settled.title === line ? settled : { ...settled, summary: line }, seenBrain);
        items.push(...made);
        places.push(placeOf(settled, seenBrain));
        seenBrain = { ...seenBrain, groups: [...seenBrain.groups, ...made.flatMap((it) => (it.kind === "group" ? [it] : []))] };
      }
      const first = picked[0].route.title;
      await upsert(items, picked.length === 1 ? t("Đã thêm \"{0}\" vào {1}", first, places[0]) : t("Đã thêm {0} ghi chú vào bộ não", picked.length));
      let rest = live?.text ?? text; // chữ gõ thêm trong lúc đang lưu vẫn được giữ
      for (const { line } of picked) {
        hints.delete(line);
        rest = dropLine(rest, line);
      }
      onText(rest);
    } catch {
      // Thông báo chung của app đã báo lỗi. Dòng chưa thêm được vẫn nằm trong ô ghi chú.
    } finally {
      saving.current = false;
      changed();
    }
  };

  const status = reading ? (canUseAi ? t("AI đang đọc ghi chú…") : t("Đang đoán bằng từ khoá…"))
    : !lines.length ? t("Mỗi dòng một ý. Ngừng gõ vài giây là có gợi ý.")
    : canUseAi ? t("AI tự đọc khi bạn ngừng gõ.") : t("Chưa nối AI, đang đoán bằng từ khoá.");

  return (
    <aside className="map-notes" id="map-notes" ref={ref} aria-label={t("Ghi chú nhanh")} onKeyDown={onKeyDown}>
      <header className="map-notes-head">
        <h2>{t("Ghi chú")}</h2>
      </header>
      <textarea
        ref={area}
        className="field map-notes-text"
        value={text}
        style={{ height: size }}
        maxLength={MOST_TEXT}
        spellCheck={false}
        placeholder={t("Ghi nhanh ở đây, mỗi dòng một ý.\nVí dụ: thử gộp hai model nhỏ bằng task vector")}
        aria-label={t("Ghi chú, mỗi dòng một ý")}
        onChange={(e) => onText(e.target.value)}
        onBlur={() => void scan(true, false)}
      />
      <div className="map-notes-grip" role="separator" aria-orientation="horizontal" aria-label={t("Kéo để chia chỗ giữa ô chữ và gợi ý")} aria-valuenow={size} aria-valuemin={SIZE.least} aria-valuemax={SIZE.most} tabIndex={0} onPointerDown={onGripDown} onKeyDown={onGripKey} />
      <p className={"map-notes-status" + (reading ? " is-busy" : "")} role="status">
        <span>{status}</span>
        {reading
          ? <button type="button" onClick={stop}>{t("Dừng")}</button>
          : unread && <button type="button" onClick={() => void scan(true, true)}>{t("Gợi ý ngay")}</button>}
      </p>
      {shown.length > 0 && (
        <ul className="map-notes-list">
          {shown.map(({ line, hint }) => (
            <li key={line} className="map-notes-item">
              {hint.kind === "done" ? (
                <>
                  <b>{hint.route.title}</b>
                  <span>{t("Vào {0} · {1} · {2} gợi ý", placeOf(settleRoute(hint.route, brain, fallbackBranchId), brain), hint.route.target === "news" ? t("Bài đọc") : typeLabel(hint.route.type), t(hint.route.by))}</span>
                  {hint.route.target === "node" && hint.route.type === "Việc" && (
                    <div className="map-notes-due">
                      {hint.route.due && <span>{t("DL gợi ý")}</span>}
                      <DueField due={hint.route.due} name={hint.route.title} onSave={(due) => setDue(line, hint.route, due)} />
                    </div>
                  )}
                  <div className="map-notes-acts">
                    <button type="button" className="pri" onClick={() => void add([{ line, route: hint.route }])}>{t("Thêm")}</button>
                    <button type="button" onClick={() => skip(line)}>{t("Bỏ")}</button>
                  </div>
                </>
              ) : hint.kind === "wait" ? (
                <>
                  <b>{line}</b>
                  <span className="is-busy">{t("Đang chờ gợi ý…")}</span>
                </>
              ) : (
                <>
                  <b>{line}</b>
                  <span>{t("Chưa gợi ý được: {0}", t(hint.text))}</span>
                  <div className="map-notes-acts">
                    <button type="button" onClick={() => { hints.delete(line); seen.delete(line); void scan(true, false); }}>{t("Thử lại")}</button>
                    <button type="button" onClick={() => skip(line)}>{t("Bỏ")}</button>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {ready.length > 1 && <button type="button" className="map-notes-all" onClick={() => void add(ready)}>{t("Thêm cả {0} gợi ý", ready.length)}</button>}
    </aside>
  );
});

export default NotesPanel;
