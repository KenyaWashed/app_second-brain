// Ô ghi ở đáy bản đồ. Gõ việc, ý tưởng hoặc dán link rồi bấm Gửi:
// app đoán chỗ (AI hoặc từ khoá), hiện thẻ nháp để bạn sửa, bấm "Thêm vào bộ não" mới lưu.
// Bình thường chỉ là một dòng mảnh; mở rộng khi bấm vào hoặc khi có chữ.

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type FocusEvent, type FormEvent, type KeyboardEvent } from "react";
import DueField from "../../core/ui/Due";
import Icon from "../../core/ui/Icon";
import { CHATGPT_USAGE, hasAi, providerOrder, readyProviders } from "../../core/connections";
import { useStore } from "../../core/store";
import { askAboutBrain, CHAT_STYLE, errorText, routeByKeywords, routeWithAi } from "../../core/routing";
import { aiChat, aiStop, isTauri, openExternal } from "../../core/backend";
import { itemsFromRoute } from "../../core/helpers";
import { t, typeLabel } from "../../core/i18n";
import type { Brain, RouteResult, Topic } from "../../core/types";
import { TOPICS } from "../../core/types";

interface Props {
  fallbackBranchId: string;
  onOpenItem: (id: string) => void;
  onUse: () => void; // vừa vào ô ghi hoặc bấm Gửi: thẻ của ô ghi cần được nhìn thấy, để Escape không bỏ một thẻ đang ẩn
}

/** Trạng thái phần thẻ phía trên ô ghi. */
type Card =
  | { kind: "none" }
  | { kind: "thinking"; text: string; from: string; route: boolean } // from: chữ đã gửi, route: đang xếp chỗ
  | { kind: "draft"; route: RouteResult; from: string } // from: chữ đã gửi để ra thẻ này
  | { kind: "answer"; question: string; answer: string; by: string }
  | { kind: "error"; text: string };

/**
 * Chữ đang gõ, chế độ và thẻ đang mở. Nằm ngoài component để sang trang khác rồi quay lại vẫn còn,
 * kể cả khi AI trả lời đúng lúc đang ở trang khác. Tắt app thì mất.
 */
interface Kept {
  text: string;
  mode: string; // "route", "ask" hoặc "chat:<id model>"
  card: Card;
}
let kept: Kept = { text: "", mode: "route", card: { kind: "none" } };
const watchers = new Set<() => void>();
const watch = (changed: () => void) => {
  watchers.add(changed);
  return () => void watchers.delete(changed);
};
const keep = (patch: Partial<Kept>) => {
  kept = { ...kept, ...patch };
  for (const changed of watchers) changed();
};
const setText = (text: string) => keep({ text });
const setCard = (card: Card) => keep({ card });
/** Mỗi lần gửi là một số mới. Người dùng thôi chờ thì số đổi, câu trả lời về muộn bị bỏ qua. */
let asking = 0;
/** Xoá chữ đã dùng xong. Chữ gõ thêm trong lúc chờ thì giữ lại. */
const clearSent = (sent: string) => { if (kept.text.trim() === sent) setText(""); };

/** Phần đoán chỗ có thể trả về một nhánh đã bị xoá. Lưu như vậy thì việc sẽ biến mất, nên đổi sang chỗ có thật. */
export function settleRoute(route: RouteResult, brain: Brain, fallbackBranchId: string): RouteResult {
  if (route.target === "news" || brain.branches.some((b) => b.id === route.branchId)) return route;
  if (!brain.branches.length) return { ...route, target: "news", topic: "Khác", branchId: undefined, groupName: null, confidence: 40, why: t("Chưa có nhánh nào nên tạm đặt vào News. Bạn tạo nhánh ở trang Sửa.") };
  const branch = brain.branches.find((b) => b.id === fallbackBranchId) ?? brain.branches[0];
  return { ...route, branchId: branch.id, groupName: null, confidence: 40, why: t("Nhánh hợp với mục này không có trong bộ não, tạm đặt vào {0}. Bạn chọn lại nếu sai.", branch.name) };
}

export default function Composer({ fallbackBranchId, onOpenItem, onUse }: Props) {
  const { brain, settings, hasKey, refreshKeys, upsert } = useStore();
  const { text, mode: chosenMode, card } = useSyncExternalStore(watch, () => kept);
  const [active, setActive] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const savingRef = useRef(false); // đang lưu thẻ nháp: bấm đúp không được thêm hai lần

  const canUseAi = isTauri() && hasAi(settings, hasKey);
  const ready = isTauri() ? readyProviders(settings, hasKey) : [];
  // Model vừa chọn có thể đã bị gỡ ở trang AI.
  const canChat = ready.some((p) => chosenMode === "chat:" + p.id);
  const mode = canChat || (chosenMode === "ask" && canUseAi) ? chosenMode : "route";
  // Nhánh trong thẻ nháp có thể vừa bị xoá ở máy khác, nên luôn đối chiếu với bộ não đang có.
  const draft = card.kind === "draft" ? settleRoute(card.route, brain, fallbackBranchId) : null;
  const open = active || text.trim() !== "";
  const busy = card.kind === "thinking";
  // Thẻ nháp của đúng chữ này đang mở. Gửi lại lần nữa sẽ dựng thẻ mới và mất những gì vừa sửa trong thẻ.
  const drafted = card.kind === "draft" && mode === "route" && text.trim() === card.from;

  // Ô cao dần theo số dòng, tới mức tối đa ghi trong map.css thì cuộn bên trong.
  useLayoutEffect(() => {
    const area = areaRef.current;
    if (!area) return;
    area.style.height = "auto";
    if (open) area.style.height = area.scrollHeight + "px";
  }, [text, open]);

  // Gợi ý lúc đang gõ: chỉ dùng từ khoá nên không tốn token.
  const suggestion = useMemo(() => {
    if (mode !== "route" || text.trim().length < 3) return null;
    return settleRoute(routeByKeywords(text, brain, fallbackBranchId), brain, fallbackBranchId);
  }, [text, mode, brain, fallbackBranchId]);

  /** Tên chỗ đặt dễ đọc của một kết quả xếp nhánh. */
  const routeLabel = (r: RouteResult) => {
    if (r.target === "news") return `News › ${t(r.topic ?? "Khác")}`;
    const branch = brain.branches.find((b) => b.id === r.branchId)?.name ?? "?";
    return r.groupName ? `${branch} › ${r.groupName}` : branch;
  };

  const modelName = (id: string) => ready.find((p) => p.id === id)?.name ?? id;
  // AI sẽ trả lời ở chế độ đang chọn. Là ChatGPT thì phải nói rõ đang dùng gói của người dùng.
  const answerer = mode.startsWith("chat:") ? mode.slice(5) : canUseAi ? providerOrder(settings, hasKey)[0].id : "";

  // Bấm Gửi: tuỳ chế độ mà xếp vào bộ não, hỏi về bộ não, hoặc chat với một model.
  const submit = async (e?: FormEvent) => {
    e?.preventDefault();
    onUse();
    const input = text.trim();
    if (!input || busy || drafted) return;
    const turn = ++asking;
    const late = () => turn !== asking;
    try {
      if (mode === "route") {
        setCard({ kind: "thinking", text: canUseAi ? t("AI đang xếp chỗ…") : t("Đang đoán bằng từ khoá…"), from: input, route: true });
        const route = canUseAi ? await routeWithAi(input, brain, settings, hasKey, fallbackBranchId, late) : routeByKeywords(input, brain, fallbackBranchId);
        if (late()) return;
        setCard({ kind: "draft", route: settleRoute(route, brain, fallbackBranchId), from: input });
      } else if (mode === "ask") {
        setCard({ kind: "thinking", text: t("Đang hỏi AI về bộ não…"), from: input, route: false });
        const reply = await askAboutBrain(input, brain, settings, hasKey, late);
        if (late()) return;
        setCard({ kind: "answer", question: input, answer: reply.text, by: reply.by });
        clearSent(input);
      } else {
        const modelId = mode.slice(5), name = modelName(modelId);
        setCard({ kind: "thinking", text: t("Đang hỏi {0}…", name), from: input, route: false });
        const reply = await aiChat({ provider: modelId, system: CHAT_STYLE, prompt: input, maxTokens: settings.maxTokens });
        if (late()) return;
        setCard({ kind: "answer", question: input, answer: reply.text, by: name });
        clearSent(input);
      }
    } catch (err) {
      if (!late()) setCard({ kind: "error", text: errorText(err) });
    } finally {
      // Phiên của một AI có thể vừa hết trong lúc hỏi, hỏi lại để ô ghi không nói sai AI đang dùng.
      if (canUseAi) void refreshKeys().catch((err) => console.warn("[ai] không đọc được trạng thái key:", err));
    }
  };

  /** Thôi chờ AI. Đang xếp chỗ thì dùng luôn kết quả đoán bằng từ khoá, còn lại thì chỉ đóng thẻ. */
  const stopWaiting = () => {
    if (card.kind !== "thinking") return;
    asking++;
    void aiStop().catch((err) => console.warn("[ai] không tắt được chương trình đang chạy:", err));
    const guess = card.route ? settleRoute(routeByKeywords(card.from, brain, fallbackBranchId), brain, fallbackBranchId) : null;
    setCard(guess ? { kind: "draft", route: guess, from: card.from } : { kind: "none" });
    areaRef.current?.focus();
  };

  const closeCard = () => {
    setCard({ kind: "none" });
    areaRef.current?.focus();
  };

  // Enter để gửi, Shift+Enter xuống dòng, Escape để đóng thẻ rồi thu gọn ô ghi.
  const onKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.nativeEvent.isComposing) return; // bộ gõ tiếng Việt đang ghép dấu, Enter lúc này là để chốt chữ
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      void submit();
    }
    if (e.key === "Escape") {
      if (busy) stopWaiting();
      else if (card.kind !== "none") setCard({ kind: "none" });
      else areaRef.current?.blur();
    }
  };

  const onBlur = (e: FocusEvent<HTMLFormElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget)) setActive(false);
  };

  // Sửa một trường trong thẻ nháp.
  const editDraft = (patch: Partial<RouteResult>) => {
    if (card.kind === "draft" && draft) setCard({ ...card, route: { ...draft, ...patch } });
  };

  // Lưu thẻ nháp thành nút thật trên đồ thị.
  const confirmDraft = async () => {
    if (card.kind !== "draft" || !draft || savingRef.current) return;
    savingRef.current = true;
    const route = { ...draft, title: draft.title.trim() };
    const newItems = itemsFromRoute(route, brain);
    try {
      await upsert(newItems, t("Đã thêm \"{0}\" vào {1}", route.title, routeLabel(route)));
    } catch {
      return; // Toast đã báo lỗi, giữ thẻ nháp để thử lại
    } finally {
      savingRef.current = false;
    }
    setCard({ kind: "none" });
    clearSent(card.from);
    onOpenItem(newItems[newItems.length - 1].id);
  };

  const placeholder = mode === "route" ? t("Ghi task, ý tưởng hoặc dán link") : mode === "ask" ? t("Hỏi AI về bộ não của bạn") : t("Nhắn cho {0}", modelName(mode.slice(5)));

  return (
    <>
      <div className="map-live" aria-live="polite">
        {card.kind === "thinking" && <p className="map-card map-thinking"><i aria-hidden="true" />{card.text}<button type="button" onClick={stopWaiting}>{card.route ? t("Dùng từ khoá") : t("Thôi chờ")}</button></p>}
        {card.kind === "error" && (
          <div className="map-card map-fail">
            <p><Icon name="alert" className="h-4 w-4 shrink-0" />{card.text}</p>
            <button type="button" onClick={closeCard}>{t("Đóng")}</button>
          </div>
        )}
        {card.kind === "answer" && (
          <div className="map-card">
            <p className="map-asked">{card.question}</p>
            <div className="map-answer">{card.answer}</div>
            <div className="map-actions"><span className="tag">{t(card.by)}</span><button type="button" onClick={closeCard}>{t("Đóng")}</button></div>
          </div>
        )}
        {draft && <p className="sr-only">{t("Đã có bản nháp, xem lại rồi thêm vào bộ não.")}</p>}
      </div>
      {/* Nằm ngoài vùng trên, nếu không trình đọc màn hình đọc lại cả thẻ mỗi lần sửa một ô. */}
      {draft && <DraftCard route={draft} onEdit={editDraft} onConfirm={confirmDraft} onCancel={closeCard} />}

      <form className={"map-write" + (open ? " is-open" : "")} onSubmit={submit} onFocus={() => { setActive(true); onUse(); }} onBlur={onBlur}>
        <div className="map-line">
          <textarea ref={areaRef} rows={1} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={placeholder} />
          {!open && <Icon name="edit" className="h-4 w-4 shrink-0" />}
        </div>
        {open && (
          <div className="map-send">
            <select value={mode} onChange={(e) => keep({ mode: e.target.value })} aria-label={t("Gửi để làm gì")}>
              <option value="route">{t("Xếp vào bộ não")}</option>
              <option value="ask" disabled={!canUseAi}>{t("Hỏi AI về bộ não")}</option>
              {ready.map((p) => <option key={p.id} value={"chat:" + p.id}>{t("Chat với {0}", p.name)}</option>)}
            </select>
            <p className="map-hint" title={suggestion ? routeLabel(suggestion) : undefined}>
              {suggestion ? <>{t("Vào")} <b>{routeLabel(suggestion)}</b>{t(", {0}% chắc", suggestion.confidence)}</> : answerer === "chatgpt" ? t("Đang dùng gói ChatGPT") : canUseAi ? t("AI sẵn sàng") : t("Chưa nối AI, đoán bằng từ khoá")}
            </p>
            {!suggestion && answerer === "chatgpt" && <button type="button" className="map-usage" onClick={() => openExternal(CHATGPT_USAGE)}>{t("Xem lượt dùng")}</button>}
            <button className="pri" type="submit" disabled={!text.trim() || busy || drafted}>{t("Gửi")}<Icon name="arrowUp" className="h-4 w-4" /></button>
          </div>
        )}
      </form>
    </>
  );
}

interface DraftProps {
  route: RouteResult;
  onEdit: (patch: Partial<RouteResult>) => void;
  onConfirm: () => void;
  onCancel: () => void;
}

/** Thẻ nháp: cho sửa tên, nhánh, nhóm, tóm tắt trước khi thêm vào bộ não. */
function DraftCard({ route, onEdit, onConfirm, onCancel }: DraftProps) {
  const { brain } = useStore();
  const isNews = route.target === "news";

  // Đổi nhánh: chọn News thì thành bài cần đọc, chọn nhánh khác thì thành việc.
  const changeTarget = (value: string) => {
    if (value === "@news") onEdit({ target: "news", topic: "Khác", branchId: undefined, groupName: null });
    else onEdit({ target: "node", branchId: value, groupName: null });
  };

  return (
    <div className="map-card" role="group" aria-label={t("Bản nháp, xem lại trước khi lưu")}>
      <p className="map-why">{route.why}</p>
      <div className="map-fields">
        <label className="is-wide">{t("Tên")}<input className="field" value={route.title} onChange={(e) => onEdit({ title: e.target.value })} /></label>
        <label>{t("Nhánh")}
          <select className="field" value={isNews ? "@news" : route.branchId ?? ""} onChange={(e) => changeTarget(e.target.value)}>
            {brain.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
            <option value="@news">News</option>
          </select>
        </label>
        {isNews ? (
          <label>{t("Chủ đề")}
            <select className="field" value={route.topic ?? "Khác"} onChange={(e) => onEdit({ topic: e.target.value as Topic })}>
              {TOPICS.map((topic) => <option key={topic} value={topic}>{t(topic)}</option>)}
            </select>
          </label>
        ) : (
          <>
            <label>{t("Project")}
              <input className="field" list="map-draft-groups" placeholder={t("Chưa vào project")} value={route.groupName ?? ""} onChange={(e) => onEdit({ groupName: e.target.value })} />
              <datalist id="map-draft-groups">{brain.groups.filter((g) => g.branchId === route.branchId).map((g) => <option key={g.id} value={g.name} />)}</datalist>
            </label>
            <label>{t("Loại")}
              <select className="field" value={route.type} onChange={(e) => onEdit({ type: e.target.value as RouteResult["type"] })}>
                <option value="Việc">{typeLabel("Việc")}</option>
                <option value="Ý tưởng">{typeLabel("Ý tưởng")}</option>
              </select>
            </label>
            <div className="is-wide map-due">
              <span>{t("Deadline")}</span>
              <DueField due={route.due} name={route.title} onSave={(due) => onEdit({ due })} />
            </div>
          </>
        )}
        {route.url && <label className="is-wide">{t("Tóm tắt")}<textarea className="field" rows={2} value={route.summary ?? ""} onChange={(e) => onEdit({ summary: e.target.value })} /></label>}
      </div>
      {route.url && <p className="map-url" title={route.url}>{route.url}</p>}
      <div className="map-actions">
        <span className="tag">{t("{0}, {1}% chắc", t(route.by), route.confidence)}</span>
        <button type="button" className="ghost" onClick={onCancel}>{t("Huỷ")}</button>
        <button type="button" className="pri" disabled={!route.title.trim()} onClick={onConfirm}><Icon name="check" className="h-4 w-4" />{t("Thêm vào bộ não")}</button>
      </div>
    </div>
  );
}
