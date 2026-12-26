// Kho của bảng tin paper và việc cập nhật nó: hỏi từng nguồn, gộp, dọn paper cũ, rồi nhờ AI tóm tắt bằng tiếng Việt.
// Nằm ngoài React, vì lịch tự cập nhật phải chạy ở mọi trang, và trang News mở lại phải thấy đúng tiến độ đang chạy.
// Mỗi lúc chỉ có một lần cập nhật hoặc một lượt tóm tắt. Các câu hỏi đi lần lượt, không song song, để máy nhẹ.

import { useSyncExternalStore } from "react";
import { aiChat, aiStop, fetchPapers, loadPapers, savePapers } from "../../core/backend";
import { providerOrder, readyProviders, type Provider } from "../../core/connections";
import { t } from "../../core/i18n";
import { cleanPaper } from "../../core/paper";
import { errorText } from "../../core/routing";
import type { Brain, Paper, Settings } from "../../core/types";
import {
  applyDigest, BATCH, daysToAsk, DIGEST_PER_RUN, DIGEST_STYLE, DIGEST_TOKENS, digestPrompt, EVERY_MS, FIRST_DAYS, focusOf,
  markNoted, mergeFetched, missedDigest, needDigest, needNotes, nextRun, NOTE_CHUNK, NOTE_ROUNDS, paperPrefs, prunePapers, readDigest, shortDate, utcDay, type Digest, type Merged,
} from "./papers";
import "./en";

export interface Feed {
  loaded: boolean;
  papers: Paper[];
  at: number; // lần cập nhật xong gần nhất, 0 là chưa lần nào
  tried: number; // lần thử gần nhất kể từ lúc mở app, tính cả lần hỏng
  busy: "" | "fetch" | "digest";
  step: string; // đang làm gì, hiện cho người dùng
  done: number; // lượt này đã tóm tắt được bao nhiêu paper
  total: number;
  error: string; // câu báo lỗi của lần cập nhật gần nhất, viết trọn câu để trang chỉ việc in ra
  notes: string[]; // chuyện nhỏ hơn: một nguồn phụ không trả lời, AI chưa tóm tắt được
  /** Vì sao app đang không tự tóm tắt tiếp: "stop" là người dùng vừa bấm Dừng, "pause" là AI hỏng nên đang nghỉ. Trống là vẫn tự làm. */
  hold: "" | "stop" | "pause";
}

/** Những thứ của app mà việc cập nhật cần: cài đặt, AI nào đang nối, bộ não (để biết hướng nghiên cứu). */
export interface FeedContext {
  settings: Settings;
  hasKey: Record<string, boolean>;
  brain: Brain;
}

const EMPTY: Feed = { loaded: false, papers: [], at: 0, tried: 0, busy: "", step: "", done: 0, total: 0, error: "", notes: [], hold: "" };
const ARXIV_GAP = 3200; // arXiv xin mỗi 3 giây một câu hỏi
const MAX_STRIKES = 2; // một AI hỏng chừng này lô liền (báo lỗi, hoặc trả lời mà không có tóm tắt nào) thì bỏ nó tới hết lượt
const MAX_DOWN = 2; // chừng này lô liền không AI nào cho được tóm tắt thì dừng cả lượt
const MAX_FAILED = 2; // paper nằm trong chừng này lô hỏng thì các lượt tự động không gửi nó nữa, tới khi mở lại app
const PAUSE_MS = 12 * 60 * 60 * 1000; // lượt tự động hỏng hẳn thì việc tự tóm tắt nghỉ chừng này rồi tự thử lại
// Paper vừa gửi mà không có tóm tắt thì lượt tự động chờ chừng này mới gửi lại. Lượt kế tới sau một phút, không chờ thì
// AI trục trặc vài phút là một paper đã bị gửi đủ số lần và bị bỏ hẳn. Ngắn hơn EVERY_MS để lần cập nhật sau gửi lại được.
const COOL_MS = EVERY_MS - 60 * 60 * 1000;
// Hai câu ghi chú là hàm chứ không phải hằng, vì ngôn ngữ đổi được khi app đang chạy.
const pausedNote = (): string => t("Việc tự tóm tắt đang tạm nghỉ vì AI chưa tóm tắt được. App tự thử lại sau nửa ngày, hoặc bấm {0} để thử ngay.", `"${t("Tóm tắt tiếp")}"`);
const unsavedNote = (why: string): string => t("Chưa lưu được tóm tắt xuống máy, app sẽ thử lưu lại: {0}", why);

let state: Feed = EMPTY;
let loading: Promise<void> | null = null;
let stopping = false;
let lastArxiv = 0;
const listeners = new Set<() => void>();

// Các thứ dưới đây chỉ sống tới khi tắt app. Tắt app thì: phần chưa ghi được mất (lần cập nhật sau lấy lại, tóm tắt thì phải
// nhờ AI viết lại), còn hai thứ về AI lỗi thì tính lại từ đầu.
const unsaved = new Map<string, Paper>(); // paper đã đổi trên màn hình mà chưa ghi được xuống máy
const unsavedGone = new Set<string>(); // mã đã dọn trên màn hình mà chưa xoá được dưới máy
const failed = new Map<string, number>(); // paper đã nằm trong bao nhiêu lô không được tóm tắt nào. Lượt mà AI hỏng hẳn thì không tính
const tried = new Map<string, number>(); // lúc gần nhất một paper được gửi mà không có tóm tắt
let pausedAt = 0; // lúc lượt tóm tắt tự động gần nhất hỏng hẳn (mấy lô liền không AI nào cho được tóm tắt). 0 là không nghỉ
let fetchNotes: string[] = []; // ghi chú của lần cập nhật gần nhất
let digestNote = ""; // ghi chú của lượt tóm tắt gần nhất. Lượt sau chạy thì thay, nên câu cũ không nằm lại khi AI đã chạy được
let digestUnsaved = false; // digestNote đang là câu "chưa lưu được". Nhớ riêng, vì chữ của câu đổi theo ngôn ngữ nên không dò lại được

function set(patch: Partial<Feed>): void {
  state = { ...state, ...patch };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export const getFeed = (): Feed => state;

/** Bảng tin hiện tại, tự vẽ lại khi nó đổi. */
export function useFeed(): Feed {
  return useSyncExternalStore(subscribe, getFeed, getFeed);
}

/** Đọc các paper đã lưu, chỉ một lần cho cả app. Đọc hỏng thì vẫn coi là đã mở, để lần cập nhật sau lấy lại. */
export function loadFeed(): Promise<void> {
  loading ??= loadPapers()
    .then((saved) => set({ loaded: true, papers: saved.papers.flatMap((p) => cleanPaper(p) ?? []), at: saved.at }))
    .catch((err) => set({ loaded: true, error: t("Không đọc được các paper đã lưu: {0}", errorText(err)) }));
  return loading;
}

/** Đã tới lúc tự cập nhật chưa. */
export const isDue = (feed: Feed, now: number): boolean => feed.loaded && !feed.busy && now >= nextRun(feed.at, feed.tried, now);

/** Còn trong khoảng `span` kể từ mốc `since` không. Mốc nằm ở tương lai (đồng hồ máy vừa bị chỉnh lùi) thì coi như đã hết. */
const within = (since: number, span: number, now: number): boolean => since > 0 && now >= since && now - since < span;

/** Các paper mà lượt tự động kế tiếp sẽ gửi: chưa có tóm tắt, chưa hỏng quá số lần, và không vừa mới được gửi. */
const autoTodo = (now: number): Paper[] => needDigest(state.papers).filter((p) => (failed.get(p.id) ?? 0) < MAX_FAILED && !within(tried.get(p.id) ?? 0, COOL_MS, now));

/** Lượt tự động kế tiếp còn bao nhiêu paper để gửi. Trang News dùng số này để không hứa "tự tóm tắt tiếp" khi chẳng còn gì gửi được. */
export const digestReady = (now = Date.now()): number => autoTodo(now).length;

/** Các dòng ghi chú đang hiện: của lần cập nhật gần nhất, của lượt tóm tắt gần nhất, và câu báo đang nghỉ. */
const notesFor = (hold: Feed["hold"]): string[] => [...fetchNotes, ...(digestNote ? [digestNote] : []), ...(hold === "pause" ? [pausedNote()] : [])];

/** Các AI tóm tắt được ngay lúc này, đúng thứ tự app vẫn hỏi. */
export function digestProviders(ctx: FeedContext): Provider[] {
  const ready = new Set(readyProviders(ctx.settings, ctx.hasKey).map((p) => p.id));
  return providerOrder(ctx.settings, ctx.hasKey).filter((p) => ready.has(p.id));
}

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

/** Hỏi arXiv, chờ cho đủ khoảng nghỉ kể từ câu hỏi trước. Không bao giờ chờ lâu hơn một khoảng nghỉ, kể cả khi đồng hồ máy bị chỉnh. */
async function askArxiv<T>(ask: () => Promise<T>): Promise<T> {
  const wait = Math.min(ARXIV_GAP, lastArxiv + ARXIV_GAP - Date.now());
  if (wait > 0) await sleep(wait);
  try {
    return await ask();
  } finally {
    lastArxiv = Date.now();
  }
}

/**
 * Ghi xuống máy: các paper vừa đổi, các mã vừa dọn, và mốc cập nhật nếu có. Lần ghi trước hỏng thì phần chưa ghi được
 * gửi kèm lần này. Không làm vậy thì màn hình có mà máy không có, tắt app là mất, và tóm tắt phải nhờ AI viết lại.
 */
async function store(changed: Paper[], gone: string[], at: number | null, all: Paper[]): Promise<void> {
  for (const p of changed) {
    unsaved.set(p.id, p);
    unsavedGone.delete(p.id);
  }
  for (const id of gone) {
    unsaved.delete(id);
    unsavedGone.add(id);
  }
  const papers = [...unsaved.values()], ids = [...unsavedGone];
  if (!papers.length && !ids.length && at === null) return;
  await savePapers(papers, ids, at, { papers: all, at: at ?? state.at });
  for (const p of papers) if (unsaved.get(p.id) === p) unsaved.delete(p.id);
  for (const id of ids) unsavedGone.delete(id);
}

/**
 * Lấy paper mới từ mọi nguồn rồi lưu. Daily Papers là nguồn chính: không lấy được ngày nào thì coi như hỏng.
 * Các nguồn còn lại hỏng thì chỉ ghi chú, danh sách vẫn được cập nhật. Xong thì tóm tắt nếu người dùng bật.
 */
export async function refreshFeed(ctx: FeedContext): Promise<void> {
  await loadFeed();
  if (state.busy) return;
  stopping = false;
  const started = Date.now(), today = utcDay(started);
  // Một lần cập nhật mới thì việc tự tóm tắt chạy lại, kể cả khi người dùng đã bấm Dừng ở lượt trước.
  const hold = state.hold === "stop" ? "" : state.hold;
  fetchNotes = [];
  set({ busy: "fetch", step: t("Đang lấy paper mới"), error: "", notes: notesFor(hold), tried: started, done: 0, total: 0, hold });

  const notes: string[] = [];
  const changed = new Map<string, Paper>();
  let papers = state.papers;
  const take = (merged: Merged) => {
    papers = merged.all;
    for (const p of merged.changed) changed.set(p.id, p);
    set({ papers }); // paper hiện dần lên trang, không đợi tới cuối
  };

  let ok = false, error = "";
  try {
    // Ngày lấy hỏng hoặc chưa kịp hỏi không cần ghi lại ở đâu: lần sau daysToAsk thấy ngày đó chưa có paper nên hỏi lại.
    const first = !papers.some((p) => p.sources.includes("daily"));
    let filled = 0, asked = 0, failedDays = 0, lastError: unknown = null;
    for (const day of daysToAsk(papers, today)) {
      if (stopping || (first && filled >= FIRST_DAYS)) break; // lần đầu chỉ lấy vài ngày gần nhất
      set({ step: t("Đang lấy paper ngày {0}", shortDate(day)) });
      asked++;
      try {
        const got = await fetchPapers({ kind: "daily", day });
        if (got.length) filled++;
        take(mergeFetched(papers, got, "daily", today));
      } catch (err) {
        failedDays++;
        lastError = err;
      }
    }
    if (asked > 0 && failedDays === asked) throw lastError;
    if (failedDays) notes.push(t("Có ngày chưa lấy được, lần cập nhật sau sẽ thử lại."));

    if (!stopping) {
      set({ step: t("Đang lấy các paper đang hot") });
      try {
        take(mergeFetched(papers, await fetchPapers({ kind: "hot" }), "hot", today));
      } catch (err) {
        console.warn("[news] không lấy được danh sách hot:", err);
        notes.push(t("Chưa lấy được danh sách đang hot trên Hugging Face."));
      }
    }

    let arxivDown = false;
    for (const topic of ["slm", "merge"] as const) {
      if (stopping || arxivDown) break;
      set({ step: t("Đang tìm paper mới về {0} trên arXiv", topic === "slm" ? "SLM" : "model merging") });
      try {
        take(mergeFetched(papers, await askArxiv(() => fetchPapers({ kind: "topic", topic })), topic, today));
      } catch (err) {
        console.warn("[news] arXiv không trả lời:", err);
        arxivDown = true;
      }
    }
    const waiting = needNotes(papers);
    for (let round = 0; round < NOTE_ROUNDS && !stopping && !arxivDown; round++) {
      const ids = waiting.slice(round * NOTE_CHUNK, (round + 1) * NOTE_CHUNK);
      if (!ids.length) break;
      set({ step: t("Đang xem paper nào có ghi tên hội nghị") });
      try {
        take(markNoted(papers, ids, await askArxiv(() => fetchPapers({ kind: "notes", ids }))));
      } catch (err) {
        console.warn("[news] arXiv không trả lời:", err);
        arxivDown = true;
      }
    }
    if (arxivDown) notes.push(t("arXiv chưa trả lời, nên mục SLM, Model merging và Hội nghị lớn có thể thiếu paper mới."));
    ok = !stopping;
  } catch (err) {
    error = papers.length ? t("Chưa cập nhật được: {0}. Danh sách bên dưới là của lần trước.", errorText(err)) : t("Chưa cập nhật được: {0}.", errorText(err));
  }

  // Lấy được tới đâu lưu tới đó. Mốc "đã cập nhật" chỉ ghi khi chạy trọn, để lần hỏng được thử lại sớm.
  // Dọn paper cũ cũng chỉ làm khi chạy trọn: mở app lúc mất mạng sau một tháng, hoặc đồng hồ máy chạy sai,
  // mà dọn thì mọi paper và tóm tắt bị xoá trong khi chưa lấy được paper mới nào.
  try {
    const { kept, gone } = ok ? prunePapers(papers, today) : { kept: papers, gone: [] };
    const keptIds = new Set(kept.map((p) => p.id));
    const at = ok ? Date.now() : null;
    await store([...changed.values()].filter((p) => keptIds.has(p.id)), gone, at, kept);
    set({ papers: kept, at: at ?? state.at });
  } catch (err) {
    error = t("Lấy được paper nhưng chưa lưu được, lần cập nhật sau sẽ lưu lại: {0}", errorText(err));
  }
  fetchNotes = notes;
  set({ busy: "", step: "", error, notes: notesFor(state.hold) });

  // Bấm Dừng đúng lúc đang ghi xuống máy thì `ok` đã tính xong, nên phải xem `hold` nữa mới biết người dùng có vừa bảo dừng không.
  if (ok && !error && state.hold !== "stop" && paperPrefs(ctx.settings).ai) await digest(ctx, DIGEST_PER_RUN, false);
}

/** Tóm tắt tiếp các paper còn thiếu, khi người dùng bấm nút. */
export async function digestFeed(ctx: FeedContext): Promise<void> {
  await loadFeed();
  if (state.busy) return;
  digestNote = "";
  digestUnsaved = false;
  set({ notes: notesFor(""), hold: "" });
  await digest(ctx, DIGEST_PER_RUN, true);
}

/**
 * Còn paper chưa có tóm tắt tiếng Việt thì tự tóm tắt tiếp một lượt. PaperClock gọi mỗi phút, nên sau lần cập nhật
 * danh sách thành tiếng Việt dần cho tới hết, không phải chờ 3 giờ tới lần cập nhật sau, và mở lại app thì làm nốt phần dở.
 * Không chạy khi người dùng đã tắt tự tóm tắt, hoặc vừa bấm Dừng (khi đó chờ lần cập nhật sau hoặc nút "Tóm tắt tiếp").
 */
export async function digestMore(ctx: FeedContext): Promise<void> {
  await loadFeed();
  if (state.busy || state.hold === "stop" || !paperPrefs(ctx.settings).ai) return;
  await digest(ctx, DIGEST_PER_RUN, false);
}

/**
 * Nhờ AI tóm tắt tối đa `limit` paper, mỗi câu hỏi một lô. Tóm tắt xong lô nào lưu lô đó.
 * Mỗi lô, từng AI được hỏi một lần theo thứ tự. AI báo lỗi, hoặc trả lời mà không có tóm tắt nào dùng được, thì bị đẩy xuống cuối
 * và AI kế tiếp được hỏi. Hỏng MAX_STRIKES lô liền thì bỏ AI đó tới hết lượt.
 * Lô mà không AI nào cho được tóm tắt thì bỏ qua để đi tiếp: một paper làm AI từ chối không được chặn các paper sau.
 * MAX_DOWN lô như vậy liền nhau thì dừng lượt. Cả lượt không được paper nào thì đó là AI đang hỏng chứ không phải tại paper:
 * lượt tự động nghỉ PAUSE_MS, và không lô nào bị tính là hỏng. Không nghỉ thì lượt kế tới sau một phút lại tốn token cho cùng một lỗi.
 * Paper vừa gửi mà không có tóm tắt thì lượt tự động chờ COOL_MS mới gửi lại.
 * Số lần thử ghi xuống máy (`tries`) chỉ tăng khi có cớ để nghĩ là tại paper: AI tóm tắt các paper khác trong lô mà bỏ nó,
 * hoặc nó từng bị bỏ như vậy và nay nằm trong một lô AI trả lời mà không có tóm tắt nào. AI trả lời hỏng cho paper chưa từng
 * bị bỏ thì không ghi, nếu không một AI viết sai dạng sẽ làm mọi paper bị bỏ hẳn, đổi sang AI khác cũng không tóm tắt lại được.
 * `manual` là người dùng tự bấm: lượt đó chạy cả khi đang nghỉ và thử lại cả những paper từng hỏng.
 */
async function digest(ctx: FeedContext, limit: number, manual: boolean): Promise<void> {
  if (state.busy) return;
  // Lần ghi trước hỏng thì ghi lại đã, kể cả khi không còn gì để hỏi. Vẫn hỏng thì chưa hỏi AI: tóm tắt không ghi được
  // thì tắt app là mất, hỏi thêm chỉ tốn token.
  if (unsaved.size || unsavedGone.size) {
    let error = "";
    stopping = false;
    set({ busy: "digest", step: t("Đang lưu xuống máy"), done: 0, total: 0 });
    try {
      await store([], [], null, state.papers);
    } catch (err) {
      error = errorText(err);
    }
    if (error || digestUnsaved) {
      digestNote = error ? unsavedNote(error) : "";
      digestUnsaved = !!error;
    }
    set({ busy: "", step: "", notes: notesFor(state.hold) });
    if (error || stopping) return;
  }
  const started = Date.now();
  const todo = (manual ? needDigest(state.papers) : autoTodo(started)).slice(0, limit);
  let order = digestProviders(ctx);
  if (!todo.length || !order.length) return; // chưa nối AI thì trang News tự nhắc
  if (!manual && within(pausedAt, PAUSE_MS, started)) {
    if (state.hold !== "pause") set({ hold: "pause", notes: notesFor("pause") }); // lần cập nhật vừa rồi có thể đã gỡ dấu đang nghỉ
    return;
  }
  const focus = focusOf(paperPrefs(ctx.settings), ctx.brain);
  const strikes = new Map<string, number>();
  const suspects: { batch: Paper[]; blank: boolean }[] = []; // các lô hỏng. `blank`: có AI trả lời mà không có tóm tắt nào. Cuối lượt mới biết có tính không
  let down = 0, got = 0, problem = "", gaveUp = false, saveFailed = false;
  stopping = false;
  digestNote = "";
  digestUnsaved = false;
  if (!manual) pausedAt = 0; // tới được đây là đã hết hạn nghỉ
  const open = state.hold === "pause" ? "" : state.hold;
  set({ busy: "digest", step: t("Đang tóm tắt bằng tiếng Việt"), done: 0, total: todo.length, hold: open, notes: notesFor(open) });

  for (let from = 0; from < todo.length && !stopping && order.length; from += BATCH) {
    const batch = todo.slice(from, from + BATCH);
    const prompt = digestPrompt(batch, focus);
    let reply: { digests: Map<string, Digest>; by: string } | null = null, blank = false;
    for (const provider of [...order]) {
      if (stopping) break;
      let why: string;
      try {
        const answer = await aiChat({ provider: provider.id, system: DIGEST_STYLE, prompt, maxTokens: DIGEST_TOKENS });
        const digests = new Map(readDigest(answer.text, batch, !!focus).map((d) => [d.id, d]));
        // Bấm Dừng mà câu trả lời đã về tới nơi thì vẫn dùng nó, vì token đã tốn rồi. Chỉ không hỏi lô tiếp theo.
        if (digests.size) {
          reply = { digests, by: provider.name };
          strikes.delete(provider.id);
          break;
        }
        why = t("{0} không trả lại tóm tắt nào cho lô vừa hỏi.", provider.name);
        blank = !stopping;
      } catch (err) {
        if (stopping) break; // chương trình AI vừa bị tắt vì người dùng bấm Dừng, không phải lỗi của nó
        console.warn("[news] AI chưa tóm tắt được:", provider.name, err);
        why = t("{0} chưa tóm tắt được: {1}", provider.name, errorText(err));
      }
      if (stopping) break;
      problem = why;
      const count = (strikes.get(provider.id) ?? 0) + 1;
      strikes.set(provider.id, count);
      order = order.filter((p) => p !== provider);
      if (count < MAX_STRIKES) order.push(provider);
    }
    if (!reply) {
      if (stopping) break;
      suspects.push({ batch, blank });
      if (++down >= MAX_DOWN) {
        gaveUp = true;
        break;
      }
      continue;
    }
    down = 0;
    problem = "";
    got += reply.digests.size;

    // Câu trả lời có tóm tắt cho paper khác mà thiếu paper này thì AI đã bỏ qua nó: ghi một lần thử, đủ MAX_TRIES lần thì thôi gửi.
    // Lô không được tóm tắt nào thì không ghi (xem `suspects`): lúc đó chưa chắc là tại paper.
    const { digests, by } = reply, asked = new Set(batch.map((p) => p.id)), changed: Paper[] = [], now = Date.now();
    const papers = state.papers.map((p) => {
      if (!asked.has(p.id)) return p;
      const d = digests.get(p.id);
      const next = d ? applyDigest(p, d, by) : missedDigest(p);
      if (d) tried.delete(p.id);
      else tried.set(p.id, now);
      changed.push(next);
      return next;
    });
    set({ papers, done: got });
    try {
      await store(changed, [], null, papers);
    } catch (err) {
      problem = unsavedNote(errorText(err));
      saveFailed = true;
      break;
    }
  }

  // Cả lượt không được gì mà mấy lô liền hỏng thì là AI đang hỏng: không tính lô nào là hỏng, và lượt tự động thì nghỉ.
  // Một lô hỏng lẻ loi (paper làm AI từ chối, hoặc chương trình AI vừa bị tắt vì người dùng bấm "Thôi chờ" ở thanh hỏi) thì không nghỉ:
  // nghỉ lúc đó là paper mới về sau không còn được tự tóm tắt. Lô đó được tính một lần hỏng và chờ COOL_MS mới gửi lại.
  const ended = Date.now(), dead = gaveUp && got === 0;
  const again = new Set<string>(); // paper từng bị AI bỏ qua, nay lại nằm trong lô AI trả lời mà không có tóm tắt nào
  for (const { batch, blank } of suspects) {
    for (const p of batch) {
      tried.set(p.id, ended);
      if (dead) continue;
      failed.set(p.id, (failed.get(p.id) ?? 0) + 1);
      if (blank && (p.tries ?? 0) > 0) again.add(p.id);
    }
  }
  if (again.size) {
    const changed: Paper[] = [];
    const papers = state.papers.map((p) => {
      if (!again.has(p.id)) return p;
      const next = missedDigest(p);
      changed.push(next);
      return next;
    });
    set({ papers });
    try {
      await store(changed, [], null, papers);
    } catch (err) {
      problem = unsavedNote(errorText(err));
      saveFailed = true;
    }
  }
  if (got > 0) pausedAt = 0;
  else if (!manual && dead) pausedAt = ended;
  // Người dùng bấm thử lúc đang nghỉ mà vẫn không được gì thì việc tự tóm tắt nghỉ tiếp cho hết hạn cũ.
  const hold = state.hold === "stop" ? "stop" : within(pausedAt, PAUSE_MS, ended) ? "pause" : "";
  digestNote = problem;
  digestUnsaved = saveFailed;
  set({ busy: "", step: "", hold, notes: notesFor(hold) });
}

/** Dừng việc đang chạy. Paper đã lấy và đã tóm tắt vẫn được giữ. */
export function stopFeed(): void {
  if (!state.busy) return;
  stopping = true;
  if (state.busy === "digest") void aiStop().catch(() => {});
  // Đặt cả lúc đang lấy paper: không thì một phút sau lượt tự động lại gọi AI, bấm Dừng thành vô nghĩa.
  set({ step: t("Đang dừng"), hold: "stop", notes: notesFor("stop") });
}
