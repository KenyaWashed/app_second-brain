// Thanh ghi chú bên phải bản đồ. Người dùng ghi nhanh, mỗi dòng một ý. Ngừng gõ vài giây thì AI đang nối (chưa nối thì đoán bằng
// từ khoá) đọc cả loạt dòng mới trong một câu hỏi, gợi ý nên xếp vào nhánh, nhóm nào và deadline hôm nào.
// Dòng là lệnh ("dời hết task hôm nay sang mai") thì AI sửa bộ não: lệnh rõ thì làm luôn, còn lại thì chờ bấm. Dòng nghĩ dở thì AI nghĩ cùng.
// Bấm "Thêm" thì ý đó thành một mục của bộ não và rời thanh ghi chú. Gợi ý được lưu lại, nên một dòng chỉ tốn token một lần.
// Chữ đang ghi nằm ở localStorage của máy này, không đồng bộ.

import { forwardRef, useEffect, useRef, useSyncExternalStore, type KeyboardEvent, type PointerEvent } from "react";
import { PlanCard, ResultCard, ThinkCard, type Result } from "./NoteCards";
import NoteHint from "./NoteHint";
import { applyOps, revertChanges, whyAsk, type Change, type Plan } from "./noteEdits";
import { planEdit, thinkOn, type Talk } from "./noteJobs";
import { dropLine, fitSize, hintsToKeep, linesToKeep, linesToScan, MOST_TEXT, noteLines, NOTES_KEY, placeOf, readNotes, SCAN_AFTER, SCAN_LAST_AFTER, SIZE, summaryOf, type Card, type NotesState } from "./notes";
import { planByKeywords, planLink, planNotes, type Job } from "./notesAi";
import { isTauri } from "../../core/backend";
import { hasAi } from "../../core/connections";
import { dayKey } from "../../core/dates";
import { itemsFromRoute } from "../../core/helpers";
import { t } from "../../core/i18n";
import { errorText, findLink, settleRoute } from "../../core/routing";
import { splitItems, useStore } from "../../core/store";
import type { Brain, Item, RouteResult, Settings } from "../../core/types";

interface Props {
  text: string;
  onText: (text: string) => void;
  onKeyDown: (e: KeyboardEvent) => void;
  fallbackBranchId: string;
}

type Hint = { kind: "wait" } | { kind: "done"; route: RouteResult } | { kind: "error"; text: string } | { kind: "skip" } // skip: AI coi dòng này là tiêu đề hay câu chào
  | { kind: "plan"; plan: Plan; note?: string } // lệnh chờ bấm
  | { kind: "think"; talk: Talk; waiting?: boolean; error?: string };
interface Picked { line: string; route: RouteResult }
type Rewrite = ReturnType<typeof useStore>["rewrite"];
interface Live { text: string; items: Item[]; brain: Brain; rewrite: Rewrite; settings: Settings; hasKey: Record<string, boolean>; fallbackBranchId: string }

// Gợi ý và việc đọc sống ngoài component: mở một nhóm (ô ghi chú nhường chỗ) hay sang trang khác rồi quay lại thì gợi ý vẫn còn,
// lượt đọc đang chạy vẫn chạy tiếp, và không phải hỏi AI lại. Tắt app thì gợi ý mất, còn `seen` thì được lưu.
const hints = new Map<string, Hint>();
const seen = new Set<string>(); // dòng đã đọc hoặc đã bị bấm "Bỏ": không tự đọc lại
let results: Result[] = []; // lệnh đã làm trong lần mở app này, mới nhất ở đầu
const MOST_RESULTS = 5;
let resultId = 0;
let doing = false; // đang làm hay trả lại một lệnh: bấm hai lần thì mục mới không bị thêm hai lần
let onScreen = false; // thanh ghi chú đang hiện: lệnh chỉ tự chạy khi người dùng thấy được kết quả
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

/** Ghi chú đã lưu trên máy này. Trình duyệt chặn localStorage thì là ô trống, vẫn ghi được, chỉ không nhớ. */
export function loadNotes(): NotesState {
  try {
    return readNotes(localStorage.getItem(NOTES_KEY));
  } catch {
    return readNotes(null);
  }
}

/** MapView gọi một lần lúc mở trang, với những gì đã lưu từ lần mở app trước. */
export function restoreNotes(saved: NotesState): void {
  latest = saved.text;
  size = saved.size;
  for (const line of saved.seen) seen.add(line);
  for (const [line, route] of Object.entries(saved.hints)) if (!hints.has(line)) hints.set(line, { kind: "done", route });
  for (const [line, card] of Object.entries(saved.cards)) if (!hints.has(line)) hints.set(line, card);
  for (const line of saved.skipped) if (!hints.has(line)) hints.set(line, { kind: "skip" });
}

let latest = ""; // chữ mới nhất, kể cả khi trang bản đồ đã đóng
let isOpen = true; // MapView báo qua saveNotes, để lượt đọc xong sau khi đóng cột không ghi nhầm là đang mở

/** Lưu chữ đang ghi, trạng thái mở hay thu gọn, và các dòng đã đọc. Ghi hỏng thì thôi, chữ vẫn còn trên màn hình. */
export function saveNotes(text: string, open = isOpen): void {
  latest = text;
  isOpen = open;
  try {
    const done = [...hints].flatMap(([line, hint]): [string, RouteResult][] => (hint.kind === "done" ? [[line, hint.route]] : []));
    const skipped = [...hints].flatMap(([line, hint]) => (hint.kind === "skip" ? [line] : []));
    const cards = [...hints].flatMap(([line, hint]): [string, Card][] => (hint.kind === "plan" ? [[line, { kind: "plan", plan: hint.plan }]] : hint.kind === "think" ? [[line, { kind: "think", talk: hint.talk }]] : []));
    const state: NotesState = { text, open, seen: linesToKeep(text, seen), hints: hintsToKeep(text, done), cards: hintsToKeep(text, cards), skipped: linesToKeep(text, skipped), size };
    localStorage.setItem(NOTES_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn("[notes] không lưu được ghi chú:", err);
  }
}

let onPutBack: ((text: string) => void) | null = null;

/** MapView nghe để đổi chữ trong ô khi có dòng quay lại. */
export function followPutBack(show: (text: string) => void): () => void {
  onPutBack = show;
  return () => { onPutBack = null; };
}

/** Hoàn tác việc thêm: các dòng và gợi ý của chúng về lại đầu ô ghi chú, dù người dùng đang ở trang nào. */
function putBack(picked: Picked[]): void {
  for (const { line, route } of picked) hints.set(line, { kind: "done", route });
  saveNotes([...picked.map((p) => p.line), latest].filter(Boolean).join("\n"));
  onPutBack?.(latest);
  changed();
}

/* ---------- Lệnh sửa bộ não ---------- */

/** Đổi chữ trong ô ghi chú, cả khi thanh ghi chú đang đóng. `live` đổi ngay, để lượt đọc đang chạy không thấy lại dòng vừa bỏ. */
function setText(text: string): void {
  saveNotes(text);
  if (live) live = { ...live, text };
  onPutBack?.(text);
}

/** Dòng của một lệnh vừa bị hoàn tác về lại ô ghi chú, kèm bản xem trước. Không tự chạy lại. */
function returnLine({ id, line, plan }: Result, note?: string): void {
  if (!results.some((r) => r.id === id)) return; // đã hoàn tác bằng nút kia rồi
  results = results.filter((r) => r.id !== id);
  hints.set(line, { kind: "plan", plan, note });
  seen.add(line);
  setText(noteLines(latest).includes(line) ? latest : [line, latest].filter(Boolean).join("\n"));
  changed();
}

/** Làm một lệnh trong một lần lưu. Lưu hỏng thì thông báo chung của app đã báo, lệnh ở lại dạng xem trước. */
async function carryOut(line: string, plan: Plan): Promise<void> {
  if (!live || doing) return;
  doing = true;
  let was: Item[] = [], now: Item[] = [], changes: Change[] = [];
  const id = ++resultId;
  try {
    await live.rewrite((items) => {
      was = items;
      ({ next: now, changes } = applyOps(items, plan.ops));
      return now;
    }, t("Đã làm: {0}", plan.say || line), () => {
      const result = results.find((r) => r.id === id);
      if (result) returnLine(result);
    });
  } catch {
    hints.set(line, { kind: "plan", plan });
    changed();
    return;
  } finally {
    doing = false;
  }
  results = [{ id, line, plan, changes, was, now }, ...results].slice(0, MOST_RESULTS);
  live = { ...live, items: now, brain: splitItems(now) }; // lệnh kế tiếp trong cùng lượt phải thấy bộ não mới
  hints.delete(line);
  seen.delete(line); // mai viết lại đúng lệnh này thì nó phải chạy lại
  setText(dropLine(latest, line));
  changed();
}

/** Hoàn tác từ thẻ kết quả: chỉ trả lại các mục của lệnh này, việc làm sau đó giữ nguyên. */
async function takeBack(result: Result): Promise<void> {
  if (!live || doing) return;
  doing = true;
  let left = 0, now: Item[] = [];
  try {
    await live.rewrite((items) => {
      ({ next: now, left } = revertChanges(items, result.changes));
      return now;
    }, t("Đã hoàn tác: {0}", result.plan.say || result.line));
  } catch {
    return; // thông báo chung đã báo lỗi, thẻ kết quả vẫn còn để thử lại
  } finally {
    doing = false;
  }
  live = { ...live, items: now, brain: splitItems(now) };
  returnLine(result, left ? t("Đã hoàn tác, trừ {0} mục đã được sửa tiếp sau đó.", left) : t("Đã hoàn tác."));
}

/** Hỏi tiếp cho dòng là lệnh hay ý nghĩ dở. */
async function follow(line: string, job: Job, stopped: () => boolean): Promise<void> {
  if (!live) return;
  const { brain, settings, hasKey, fallbackBranchId } = live, today = dayKey(new Date());
  try {
    if (job.do === "think") {
      const talk = await thinkOn(line, null, "", brain, settings, hasKey, fallbackBranchId, today, stopped);
      if (!stopped()) hints.set(line, { kind: "think", talk });
      return;
    }
    const plan = await planEdit(line, job.finds, brain, settings, hasKey, today, stopped);
    if (stopped()) return;
    hints.set(line, { kind: "plan", plan });
    // Trong lúc AI đọc, người dùng có thể đã sửa hay xoá dòng này: lệnh cũ thì không được chạy.
    if (!onScreen || !noteLines(live.text).includes(line)) return;
    const { changes } = applyOps(live.items, plan.ops);
    if (changes.length && !whyAsk(plan, changes)) await carryOut(line, plan);
  } catch (err) {
    if (!stopped()) hints.set(line, { kind: "error", text: errorText(err) });
  } finally {
    changed();
  }
}

/** Một việc hỏi AI do người dùng bấm. Mỗi lúc chỉ một việc, xong thì đọc tiếp các dòng viết thêm trong lúc chờ. */
async function askNow(line: string, work: (stopped: () => boolean) => Promise<void>): Promise<void> {
  if (reading || !live) return;
  const mine = stopAt;
  reading = true;
  changed();
  await work(() => mine !== stopAt);
  reading = false;
  seen.add(line);
  if (live) saveNotes(live.text);
  changed();
  void scan(false, false);
}

/** Đọc một loạt dòng và ghi gợi ý vào `hints`. Dòng nào hỏng thì chỉ dòng đó báo lỗi. */
async function read(lines: string[], { brain, settings, hasKey, fallbackBranchId }: Live, stopped: () => boolean): Promise<void> {
  const today = dayKey(new Date());
  if (!isTauri() || !hasAi(settings, hasKey)) {
    for (const [line, route] of planByKeywords(lines, brain, fallbackBranchId, today)) hints.set(line, { kind: "done", route });
    return;
  }
  // Dòng thường đi chung một câu hỏi: lời dặn và cây nhánh chỉ tốn token một lần, thay vì mỗi dòng một lần.
  const plain = lines.filter((line) => !findLink(line));
  if (plain.length) {
    try {
      const plan = await planNotes(plain, brain, settings, hasKey, fallbackBranchId, today, stopped);
      if (stopped()) return;
      for (const line of plain) hints.set(line, { kind: "error", text: "AI chưa xếp được dòng này" });
      for (const [line, route] of plan.hints) hints.set(line, { kind: "done", route });
      for (const line of plan.skipped) hints.set(line, { kind: "skip" });
      for (const line of plan.jobs.keys()) hints.set(line, { kind: "wait" });
      changed();
      for (const [line, job] of plan.jobs) {
        await follow(line, job, stopped);
        if (stopped()) return;
      }
    } catch (err) {
      if (stopped()) return;
      for (const line of plain) hints.set(line, { kind: "error", text: errorText(err) });
    }
    changed();
  }
  for (const line of lines.filter(findLink)) {
    const route = await planLink(line, brain, settings, hasKey, fallbackBranchId, today, stopped);
    if (stopped()) return;
    hints.set(line, { kind: "done", route });
    changed();
  }
}

/**
 * Đọc các dòng chưa có gợi ý, từng loạt một để máy nhẹ. Mỗi lúc chỉ một lượt: đang đọc mà có dòng mới thì lượt đang chạy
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
    await read(todo, live, stopped);
    if (stopped()) break;
    for (const line of todo) if (hints.has(line)) seen.add(line); // lệnh đã chạy xong thì dòng đã đi rồi
    changed();
    todo = next(); // dòng viết thêm trong lúc đang đọc
  }
  reading = false;
  if (live) saveNotes(live.text);
  changed();
}

const NotesPanel = forwardRef<HTMLElement, Props>(function NotesPanel({ text, onText, onKeyDown, fallbackBranchId }, ref) {
  const { items, brain, settings, hasKey, upsert, rewrite } = useStore();
  useSyncExternalStore(watch, () => version);
  const saving = useRef(false);
  const area = useRef<HTMLTextAreaElement>(null);
  live = { text, items, brain, rewrite, settings, hasKey, fallbackBranchId };

  const canUseAi = isTauri() && hasAi(settings, hasKey);
  const lines = noteLines(text);
  const shown = lines.flatMap((line) => {
    const hint = hints.get(line);
    return hint ? [{ line, hint }] : [];
  });
  const ready = shown.flatMap((s) => (s.hint.kind === "done" && s.hint.route.title.trim() ? [{ line: s.line, route: s.hint.route }] : []));
  const unread = lines.some((l) => !hints.has(l));

  useEffect(() => {
    onScreen = true;
    return () => { onScreen = false; };
  }, []);

  // Ngừng gõ vài giây thì tự đọc các dòng đã viết xong, ngừng lâu hơn thì đọc cả dòng cuối. Gõ tiếp thì hẹn lại.
  useEffect(() => {
    const first = setTimeout(() => void scan(false, false), SCAN_AFTER);
    const last = setTimeout(() => void scan(true, false), SCAN_LAST_AFTER);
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
    for (const [line, hint] of hints) {
      if (hint.kind === "wait") hints.delete(line);
      if (hint.kind === "think") hints.set(line, { ...hint, waiting: false });
    }
    changed();
  };

  const drop = (line: string) => {
    hints.delete(line);
    seen.add(line);
    saveNotes(text);
    changed();
  };

  /** Người dùng sửa gợi ý của dòng này. */
  const edit = (line: string, route: RouteResult) => {
    hints.set(line, { kind: "done", route });
    saveNotes(text);
    changed();
  };

  /** Xếp các gợi ý vào bộ não trong một lần lưu (nên "Hoàn tác" trả lại cả loạt, kể cả các dòng), rồi xoá các dòng đó khỏi ô ghi chú. */
  const add = async (picked: Picked[]) => {
    if (saving.current || !picked.length) return;
    saving.current = true;
    try {
      // Hai gợi ý cùng cần một nhóm mới thì nhóm đó chỉ được tạo một lần: mỗi gợi ý thấy luôn nhóm vừa tạo cho gợi ý trước.
      let seenBrain = brain;
      const items: Item[] = [], places: string[] = [];
      for (const { line, route } of picked) {
        const settled = settleRoute({ ...route, title: route.title.trim() }, seenBrain, fallbackBranchId);
        const made = itemsFromRoute({ ...settled, summary: summaryOf(line, settled) }, seenBrain);
        items.push(...made);
        places.push(placeOf(settled, seenBrain));
        seenBrain = { ...seenBrain, groups: [...seenBrain.groups, ...made.flatMap((it) => (it.kind === "group" ? [it] : []))] };
      }
      const first = picked[0].route.title;
      await upsert(items, picked.length === 1 ? t("Đã thêm \"{0}\" vào {1}", first, places[0]) : t("Đã thêm {0} ghi chú vào bộ não", picked.length), () => putBack(picked));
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

  /** AI hiểu dòng này là lệnh hay ý nghĩ dở, còn người dùng muốn nó thành một mục như thường. */
  const asItem = (line: string) => {
    for (const [, route] of planByKeywords([line], brain, fallbackBranchId, dayKey(new Date()))) edit(line, route);
  };

  const think = (line: string) => {
    hints.set(line, { kind: "wait" });
    void askNow(line, (stopped) => follow(line, { do: "think" }, stopped));
  };

  const reply = (line: string, talk: Talk, words: string) => {
    hints.set(line, { kind: "think", talk, waiting: true });
    void askNow(line, async (stopped) => {
      try {
        const next = await thinkOn(line, talk, words, brain, settings, hasKey, fallbackBranchId, dayKey(new Date()), stopped);
        // Trong lúc chờ người dùng có thể đã thêm vài ý: lấy các lượt cũ từ thẻ đang có, không phải từ bản lúc gửi.
        const card = hints.get(line);
        if (!stopped() && card?.kind === "think") hints.set(line, { kind: "think", talk: { by: next.by, turns: [...card.talk.turns, ...next.turns.slice(-1)] } });
      } catch (err) {
        const card = hints.get(line);
        if (!stopped() && card?.kind === "think") hints.set(line, { kind: "think", talk: card.talk, error: errorText(err) });
      }
    });
  };

  /** Lưu một ý của cuộc nghĩ. Ý đầu tiên là chính dòng ghi chú, nên giữ luôn chữ gốc. */
  const addIdea = async (line: string, turn: number, at: number) => {
    const card = hints.get(line);
    if (saving.current || card?.kind !== "think") return;
    const mark = (added: boolean) => {
      const now = hints.get(line);
      if (now?.kind !== "think") {
        // Đã bấm Xong nên dòng gốc rời ô rồi, mà ý chứa nó lại vừa bị hoàn tác: trả dòng về, nếu không chữ mất hẳn.
        if (!added && turn === 0 && at === 0 && !noteLines(latest).includes(line)) putBack([{ line, route: card.talk.turns[0].ideas[0].route }]);
        return;
      }
      const turns = now.talk.turns.map((x, i) => (i === turn ? { ...x, ideas: x.ideas.map((idea, k) => (k === at ? { ...idea, added } : idea)) } : x));
      hints.set(line, { ...now, talk: { ...now.talk, turns } });
      saveNotes(latest);
      changed();
    };
    const route = settleRoute(card.talk.turns[turn].ideas[at].route, brain, fallbackBranchId);
    saving.current = true;
    try {
      const summary = turn === 0 && at === 0 ? summaryOf(line, route) : route.why || undefined;
      await upsert(itemsFromRoute({ ...route, summary }, brain), t("Đã thêm \"{0}\" vào {1}", route.title, placeOf(route, brain)), () => mark(false));
      mark(true);
    } catch {
      // Thông báo chung của app đã báo lỗi, ý vẫn còn nút Thêm.
    } finally {
      saving.current = false;
    }
  };

  /** Nghĩ xong. Dòng gốc chỉ rời ô khi nó đã thành một mục, nếu không thì chữ ở lại. */
  const finish = (line: string, talk: Talk) => {
    drop(line);
    if (talk.turns[0]?.ideas[0]?.added) onText(dropLine(live?.text ?? text, line));
  };

  /** Dòng AI bỏ qua mà người dùng vẫn muốn thêm: chỗ xếp đoán bằng từ khoá. */
  const addAnyway = (line: string) => add([...planByKeywords([line], brain, fallbackBranchId, dayKey(new Date()))].map(([, route]) => ({ line, route })));

  const status = reading ? (canUseAi ? t("AI đang đọc ghi chú…") : t("Đang đoán bằng từ khoá…"))
    : !lines.length ? canUseAi ? t("Ghi task, ý tưởng, câu hỏi, hay bảo AI sửa bộ não.") : t("Mỗi dòng một ý. Ngừng gõ vài giây là có gợi ý.")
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
        placeholder={t(canUseAi ? "Ghi nhanh ở đây, mỗi dòng một ý.\nVí dụ: dời hết task hôm nay sang mai" : "Ghi nhanh ở đây, mỗi dòng một ý.\nVí dụ: thử gộp hai model nhỏ bằng task vector")}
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
      {shown.length + results.length > 0 && (
        <ul className="map-notes-list">
          {results.map((result) => (
            <li key={"result-" + result.id} className="map-notes-item">
              <ResultCard result={result} onUndo={() => void takeBack(result)} onClose={() => { results = results.filter((r) => r.id !== result.id); changed(); }} />
            </li>
          ))}
          {shown.map(({ line, hint }) => (
            <li key={line} className={"map-notes-item" + (hint.kind === "skip" ? " is-skip" : "")}>
              {hint.kind === "done" ? (
                <NoteHint route={settleRoute(hint.route, brain, fallbackBranchId)} onChange={(route) => edit(line, route)} onAdd={() => void add([{ line, route: hint.route }])} onSkip={() => drop(line)} onThink={canUseAi && !reading ? () => think(line) : undefined} />
              ) : hint.kind === "plan" ? (
                <PlanCard line={line} plan={hint.plan} note={hint.note} onDo={() => void carryOut(line, hint.plan)} onAsItem={() => asItem(line)} onSkip={() => drop(line)} />
              ) : hint.kind === "think" ? (
                <ThinkCard line={line} talk={hint.talk} waiting={!!hint.waiting} locked={reading || !canUseAi} error={hint.error} fallbackBranchId={fallbackBranchId}
                  onAdd={(turn, idea) => void addIdea(line, turn, idea)} onReply={(words) => reply(line, hint.talk, words)} onAsItem={() => asItem(line)} onDone={() => finish(line, hint.talk)} />
              ) : (
                <>
                  <b>{line}</b>
                  {hint.kind === "wait" && <span className="is-busy">{t("Đang chờ gợi ý…")}</span>}
                  {hint.kind === "skip" && (
                    <>
                      <span>{t("AI bỏ qua dòng này")}</span>
                      <div className="map-notes-acts"><button type="button" onClick={() => void addAnyway(line)}>{t("Vẫn thêm")}</button></div>
                    </>
                  )}
                  {hint.kind === "error" && (
                    <>
                      <span>{t("Chưa gợi ý được: {0}", t(hint.text))}</span>
                      <div className="map-notes-acts">
                        <button type="button" onClick={() => { hints.delete(line); seen.delete(line); void scan(true, false); }}>{t("Thử lại")}</button>
                        <button type="button" onClick={() => drop(line)}>{t("Bỏ")}</button>
                      </div>
                    </>
                  )}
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
