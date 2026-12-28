// Các thẻ của thanh ghi chú không phải gợi ý thêm mục: lệnh sửa bộ não (xem trước, kết quả) và cuộc nghĩ cùng AI.

import { useState, type ReactNode } from "react";
import { applyOps, describeChange, whyAsk, type Change, type Op, type Plan } from "./noteEdits";
import type { Talk } from "./noteJobs";
import { placeOf } from "./notes";
import { dayKey } from "../../core/dates";
import { t, typeLabel } from "../../core/i18n";
import { settleRoute } from "../../core/routing";
import { splitItems, useStore } from "../../core/store";
import type { Item } from "../../core/types";

const FIRST = 6; // danh sách dài hơn thì gập lại, bấm mới hiện hết

function ChangeList({ changes, ops, was, now }: { changes: Change[]; ops: Op[]; was: Item[]; now: Item[] }) {
  const [all, setAll] = useState(false);
  const before = splitItems(was), after = splitItems(now), today = dayKey(new Date());
  return (
    <>
      <ul className="map-notes-changes">
        {(all ? changes : changes.slice(0, FIRST)).map((change) => {
          const { title, detail } = describeChange(change, ops, before, after, today);
          return <li key={(change.before ?? change.after)!.id}><b>{title}</b><span>{detail}</span></li>;
        })}
      </ul>
      {changes.length > FIRST && <div className="map-notes-acts"><button type="button" aria-expanded={all} onClick={() => setAll(!all)}>{all ? t("Thu gọn") : t("Xem cả {0} mục", changes.length)}</button></div>}
    </>
  );
}

interface PlanProps {
  line: string;
  plan: Plan;
  note?: string;
  onDo: () => void;
  onAsItem: () => void;
  onSkip: () => void;
}

/** Lệnh đang chờ bấm. Danh sách tính lại theo bộ não bây giờ, nên thấy gì là sẽ làm đúng cái đó. */
export function PlanCard({ line, plan, note, onDo, onAsItem, onSkip }: PlanProps) {
  const { items } = useStore();
  const { next, changes } = applyOps(items, plan.ops);
  return (
    <>
      <b>{plan.say || line}</b>
      <span>{note || (changes.length ? whyAsk(plan, changes) || t("Chưa làm. Xem lại rồi bấm Làm.") : t("Không có mục nào cần đổi."))}</span>
      <ChangeList changes={changes} ops={plan.ops} was={items} now={next} />
      <div className="map-notes-acts">
        {changes.length > 0 && <button type="button" className="pri" onClick={onDo}>{t("Làm")}</button>}
        <button type="button" onClick={onAsItem}>{t("Lưu thành mục")}</button>
        <button type="button" onClick={onSkip}>{t("Bỏ")}</button>
      </div>
    </>
  );
}

/** Lệnh đã làm xong: đã đổi gì, và nút trả lại. */
export interface Result {
  id: number;
  line: string;
  plan: Plan;
  changes: Change[];
  was: Item[];
  now: Item[];
}

export function ResultCard({ result, onUndo, onClose }: { result: Result; onUndo: () => void; onClose: () => void }) {
  return (
    <>
      <b>{result.plan.say || result.line}</b>
      <span>{t("Đã đổi {0} mục · {1}", result.changes.length, result.plan.by)}</span>
      <ChangeList changes={result.changes} ops={result.plan.ops} was={result.was} now={result.now} />
      <div className="map-notes-acts">
        <button type="button" onClick={onUndo}>{t("Hoàn tác")}</button>
        <button type="button" onClick={onClose}>{t("Đóng")}</button>
      </div>
    </>
  );
}

interface ThinkProps {
  line: string;
  talk: Talk;
  waiting: boolean; // đang chờ lượt này
  locked: boolean; // AI đang bận việc khác của thanh ghi chú
  error?: string;
  fallbackBranchId: string;
  onAdd: (turn: number, idea: number) => void;
  onReply: (words: string) => void;
  onAsItem: () => void;
  onDone: () => void;
}

export function ThinkCard({ line, talk, waiting, locked, error, fallbackBranchId, onAdd, onReply, onAsItem, onDone }: ThinkProps) {
  const { brain } = useStore();
  const [words, setWords] = useState("");
  const last = talk.turns.length - 1;
  const row = (turn: number): ReactNode => talk.turns[turn].ideas.map(({ route, added }, i) => {
    const home = settleRoute(route, brain, fallbackBranchId);
    return (
      <li key={i}>
        <b>{route.title}</b>
        <span>{[route.why, `${typeLabel(route.type)} · ${placeOf(home, brain)}`].filter(Boolean).join(" · ")}</span>
        <button type="button" disabled={added} aria-label={t("Thêm \"{0}\"", route.title)} onClick={() => onAdd(turn, i)}>{added ? t("Đã thêm") : t("Thêm")}</button>
      </li>
    );
  });
  const send = () => {
    if (!words.trim() || waiting || locked) return;
    onReply(words.trim());
    setWords("");
  };

  return (
    <>
      <b>{line}</b>
      {talk.turns.map((turn, i) => (
        <div key={i} className="map-notes-turn">
          {turn.you && <span>{t("Bạn: {0}", turn.you)}</span>}
          {turn.say && <p>{turn.say}</p>}
          {turn.ideas.length > 0 && <ul className="map-notes-ideas">{row(i)}</ul>}
          {turn.ask && <p className={i === last ? "is-ask" : undefined}>{turn.ask}</p>}
        </div>
      ))}
      {waiting && <span className="is-busy">{t("AI đang nghĩ…")}</span>}
      {error && <span>{t("AI chưa trả lời được: {0}", t(error))}</span>}
      <form className="map-notes-reply" onSubmit={(e) => { e.preventDefault(); send(); }}>
        <input className="field" value={words} maxLength={600} placeholder={t("Trả lời để nghĩ tiếp")} aria-label={t("Trả lời để nghĩ tiếp")} onChange={(e) => setWords(e.target.value)} />
        <button type="submit" disabled={!words.trim() || waiting || locked}>{t("Gửi")}</button>
      </form>
      <div className="map-notes-acts">
        <button type="button" onClick={onDone}>{t("Xong")}</button>
        <button type="button" onClick={onAsItem}>{t("Lưu thành mục")}</button>
      </div>
    </>
  );
}
