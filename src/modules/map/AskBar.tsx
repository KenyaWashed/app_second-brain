// Thanh hỏi ở đáy Dashboard. Máy tự tìm các mục hợp với câu hỏi, AI chỉ đọc các mục đó rồi trả lời kèm số nguồn.
// Chưa nối AI hoặc AI lỗi thì vẫn hiện các mục tìm được.

import { useEffect, useLayoutEffect, useRef, useSyncExternalStore, type FormEvent, type KeyboardEvent } from "react";
import type { Source } from "./scene/sources";
import { askBrain, citedNumbers, splitAnswer } from "../../core/askBrain";
import { aiStop, isTauri, loadPapers, openExternal } from "../../core/backend";
import { CHATGPT_USAGE, hasAi, providerOrder } from "../../core/connections";
import { dayKey } from "../../core/dates";
import { itemShape, leafKind } from "../../core/helpers";
import { t } from "../../core/i18n";
import { cleanPaper } from "../../core/paper";
import { errorText } from "../../core/routing";
import { fitHits, freshHits, searchBrain, type Hit, type Scope } from "../../core/search";
import { useStore } from "../../core/store";
import { NEWS_SHAPE, type Paper } from "../../core/types";
import Icon from "../../core/ui/Icon";
import { BranchMark, StatusMark } from "../../core/ui/Marks";
import "./ask.css";

const SCOPES: { id: Scope; label: string }[] = [
  { id: "all", label: "Tất cả" },
  { id: "task", label: "Task" },
  { id: "note", label: "Ghi chú" },
  { id: "paper", label: "Paper" },
];

type Card =
  | { kind: "none" }
  | { kind: "asking"; question: string }
  | { kind: "answer"; question: string; text: string; by: string; hits: Hit[]; whole: boolean }
  | { kind: "found"; question: string; hits: Hit[]; why: string; connect: boolean }; // không có câu trả lời, chỉ có các mục tìm được

/** Chữ đang gõ và thẻ đang mở nằm ngoài component, để sang trang khác rồi quay lại vẫn còn. Tắt app thì mất. */
interface Kept {
  text: string;
  scope: Scope;
  card: Card;
}
let kept: Kept = { text: "", scope: "all", card: { kind: "none" } };
let asking = 0; // mỗi câu hỏi một số. Người dùng thôi chờ thì số đổi, câu trả lời về muộn bị bỏ
const watchers = new Set<() => void>();
const watch = (changed: () => void) => {
  watchers.add(changed);
  return () => void watchers.delete(changed);
};
const keep = (patch: Partial<Kept>) => {
  kept = { ...kept, ...patch };
  for (const changed of watchers) changed();
};

/** Hỏi chưa xong thì trả câu hỏi về ô để hỏi lại. Đã gõ câu khác trong lúc chờ thì giữ câu đó. */
const giveBack = (question: string) => { if (!kept.text.trim()) keep({ text: question }); };

async function readPapers(): Promise<Paper[]> {
  try {
    return (await loadPapers()).papers.flatMap((p) => cleanPaper(p) ?? []);
  } catch (err) {
    console.warn("[ask] không đọc được paper:", err);
    return [];
  }
}

/** Các nguồn của một câu trả lời: mục AI đã nhắc tới, không nhắc mục nào thì là mọi mục đã gửi. */
function sourcesOf(card: Card): { hit: Hit; number: number }[] {
  if (card.kind !== "answer" && card.kind !== "found") return [];
  const all = card.hits.map((hit, i) => ({ hit, number: i + 1 }));
  const cited = card.kind === "answer" ? citedNumbers(card.text, all.length) : [];
  return cited.length ? cited.map((n) => all[n - 1]) : all;
}

interface Props {
  noteLines: string[];
  onOpenItem: (id: string) => void;
  onOpenNote: (line: string) => void;
  onOpenSettings: () => void;
  onSources: (sources: Source[]) => void; // các nguồn cần đánh dấu trên đồ thị
  onUse: () => void; // vừa vào thanh hỏi: thẻ trả lời cần được nhìn thấy, để Escape không đóng một thẻ đang ẩn
}

export default function AskBar({ noteLines, onOpenItem, onOpenNote, onOpenSettings, onSources, onUse }: Props) {
  const { brain, items, settings, hasKey, refreshKeys } = useStore();
  const { text, scope, card } = useSyncExternalStore(watch, () => kept);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const canUseAi = isTauri() && hasAi(settings, hasKey);
  const busy = card.kind === "asking";
  const cited = card.kind === "answer" && citedNumbers(card.text, card.hits.length).length > 0;

  // Chỉ đánh dấu nguồn AI đã nhắc tới. Paper chưa lưu và ghi chú nháp không có trên đồ thị.
  useEffect(() => {
    const marked = cited ? sourcesOf(card).filter(({ hit }) => hit.kind === "item") : [];
    onSources(marked.map(({ hit, number }) => ({ id: hit.id, number })));
  }, [card, cited, onSources]);

  // Ô cao dần theo số dòng, tới mức tối đa ghi trong ask.css thì cuộn bên trong.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = "auto";
    area.style.height = area.scrollHeight + "px";
  }, [text]);

  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    onUse();
    const question = text.trim();
    if (!question || busy) return;
    const turn = ++asking, late = () => turn !== asking;
    const previous = card.kind === "answer" ? { question: card.question, answer: card.text, hits: card.hits } : undefined;
    const keptHits = card.kind === "answer" ? sourcesOf(card).map((s) => s.hit) : [];
    keep({ text: "", card: { kind: "asking", question } });

    const today = dayKey(new Date());
    const papers = scope === "all" || scope === "paper" ? await readPapers() : [];
    if (late()) return;
    const sources = { brain, notes: noteLines, papers };
    const matches = searchBrain(question, sources, scope, today), hits = fitHits(matches, freshHits(keptHits, sources));
    const whole = matches.length < 2 && (scope === "all" || scope === "task");
    const found = (why: string, connect: boolean) => keep({ card: { kind: "found", question, hits, why, connect } });

    if (!hits.length && !(whole && canUseAi)) return found(t("Không thấy mục nào khớp với câu này."), false);
    if (!canUseAi) return found(t("Chưa nối AI nên chỉ có các mục tìm được."), true);
    try {
      const reply = await askBrain({ question, hits, today, previous, whole: whole ? brain : undefined }, settings, hasKey, late);
      if (!late()) keep({ card: { kind: "answer", question, ...reply, hits, whole } });
    } catch (err) {
      if (late()) return;
      found(t("AI chưa trả lời được: {0}", errorText(err)), true);
      giveBack(question);
    } finally {
      // Phiên của một AI có thể vừa hết trong lúc hỏi, đọc lại để không nói sai AI đang dùng.
      void refreshKeys().catch((err) => console.warn("[ask] không đọc được trạng thái key:", err));
    }
  };

  const close = () => {
    if (card.kind === "asking") {
      asking++;
      giveBack(card.question);
      void aiStop().catch((err) => console.warn("[ask] không tắt được chương trình đang chạy:", err));
    }
    keep({ card: { kind: "none" } });
    areaRef.current?.focus();
  };

  // Enter để hỏi, Shift+Enter xuống dòng, Escape để đóng thẻ rồi rời ô.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return; // bộ gõ tiếng Việt đang ghép dấu, Enter lúc này là để chốt chữ
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
    if (e.key === "Escape") {
      if (card.kind === "none") areaRef.current?.blur();
      else close();
    }
  };

  const open = (hit: Hit) => {
    if (hit.kind === "note") onOpenNote(hit.id);
    else if (hit.kind === "item") onOpenItem(hit.id);
    else openExternal(hit.url!).catch((err) => console.warn("[ask] không mở được link:", err));
  };

  const markOf = (hit: Hit) => {
    if (hit.kind === "note") return <Icon name="edit" />;
    const item = items.find((it) => it.id === hit.id);
    if (item?.kind === "node") return <StatusMark kind={leafKind(item)} />;
    return <BranchMark shape={item ? itemShape(item, brain) : NEWS_SHAPE} />;
  };

  // Mục vừa bị xoá thì không còn gì để mở.
  const rows = sourcesOf(card).filter(({ hit }) => hit.kind !== "item" || items.some((it) => it.id === hit.id));
  const placeholder = card.kind === "answer" ? t("Hỏi tiếp") : t("Hỏi bộ não của bạn");

  return (
    <>
      <div className="map-live" aria-live="polite">
        {card.kind === "asking" && <p className="map-card map-thinking"><i aria-hidden="true" />{t("Đang tìm và hỏi AI…")}<button type="button" onClick={close}>{t("Thôi chờ")}</button></p>}
        {(card.kind === "answer" || card.kind === "found") && (
          <div className="map-card">
            <p className="map-asked">{card.question}</p>
            {card.kind === "answer" ? (
              <>
                <div className="map-answer">{splitAnswer(card.text, card.hits.length).map((part, i) => (typeof part === "number" ? <b key={i}>[{part}]</b> : part))}</div>
                {card.whole && <p className="map-asked">{t("Không thấy mục nào khớp rõ, AI đọc tóm tắt cả bộ não.")}</p>}
                {!cited && rows.length > 0 && <p className="map-asked">{t("Các mục AI đã đọc")}</p>}
              </>
            ) : <p className="map-answer">{card.why}</p>}
            {rows.length > 0 && (
              <ol className={"map-hits" + (cited ? " is-cited" : "")}>
                {rows.map(({ hit, number }) => (
                  <li key={hit.kind + hit.id}>
                    <button type="button" onClick={() => open(hit)}>
                      <b>{number}</b>{markOf(hit)}<span>{hit.title}</span><em>{hit.detail}</em>
                    </button>
                  </li>
                ))}
              </ol>
            )}
            <div className="map-actions">
              <span className="tag">{card.kind === "answer" ? t(card.by) : ""}</span>
              {card.kind === "found" && card.connect && <button type="button" onClick={onOpenSettings}>{t("Mở Settings, mục AI")}</button>}
              <button type="button" onClick={close}>{t("Đóng")}</button>
            </div>
          </div>
        )}
      </div>

      <form className="map-ask" onSubmit={submit} onFocus={onUse}>
        <div className="map-ask-line">
          <Icon name="search" />
          <textarea ref={areaRef} rows={1} value={text} onChange={(e) => keep({ text: e.target.value })} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={placeholder} />
          <button type="submit" className="icon-btn" disabled={!text.trim() || busy} aria-label={t("Hỏi")} title={t("Hỏi")}><Icon name="arrowRight" /></button>
        </div>
        <div className="map-ask-scope" role="group" aria-label={t("Tìm trong")}>
          {SCOPES.map(({ id, label }) => <button key={id} type="button" aria-pressed={scope === id} onClick={() => keep({ scope: id })}>{t(label)}</button>)}
          {/* OpenAI yêu cầu nói rõ khi app dùng gói ChatGPT của người dùng. */}
          {canUseAi && providerOrder(settings, hasKey)[0].id === "chatgpt" && (
            <p>{t("Đang dùng gói ChatGPT")} <button type="button" onClick={() => openExternal(CHATGPT_USAGE)}>{t("Xem lượt dùng")}</button></p>
          )}
        </div>
      </form>
    </>
  );
}
