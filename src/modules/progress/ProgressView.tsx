// Trang Tiến độ: một bên là lịch tháng, bên kia là việc xếp theo deadline, gần nhất ở trên.
// Bấm một ngày trên lịch thì cột việc đổi sang ngày đó và thêm được việc mới cho ngày đó. Bấm lại thì về danh sách đầy đủ.
// Màn hình hẹp thì lịch nằm trên, danh sách nằm dưới.

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Icon from "../../core/ui/Icon";
import { StatusMark } from "../../core/ui/Marks";
import DueField from "../../core/ui/Due";
import Month from "../../core/ui/Month";
import { byDue, dayDistance, dayText, dueNotice, dueOf, groupByDue, isLate, longDay, monthOf, type DueGroup } from "../../core/dates";
import { itemPath, leafKind, percentDone } from "../../core/helpers";
import { t } from "../../core/i18n";
import { newId, useStore } from "../../core/store";
import type { BrainNode, LeafKind } from "../../core/types";
import { useToday } from "../../core/useToday";
import "./en";
import "./progress.css";

interface Props {
  branchId: string; // nhánh đang chọn ở trang khác, làm chỗ mặc định cho việc mới
  onOpenItem: (id: string) => void;
}

// Mục dài thì chỉ hiện vài dòng đầu: việc chưa có deadline có thể tới hàng trăm, che mất phần cần theo dõi.
// Tên mục và chữ trạng thái giữ tiếng Việt ở đây, tới lúc hiện mới qua t(), vì ngôn ngữ đổi được khi app đang chạy.
const GROUPS: { key: DueGroup; title: string; limit?: number }[] = [
  { key: "late", title: "Quá hạn" },
  { key: "today", title: "Hôm nay" },
  { key: "week", title: "Trong 7 ngày tới" },
  { key: "later", title: "Sau đó" },
  { key: "none", title: "Chưa có deadline", limit: 6 },
  { key: "done", title: "Đã xong", limit: 0 },
];
const KIND_WORD: Record<LeafKind, string> = { doing: "đang làm", todo: "chưa làm", done: "đã xong", idea: "ý tưởng" };
const IN_CELL = 3; // số việc ghi tên trong một ô của lịch
const ROOMY = 2; // ít việc chừng này thì mỗi tên được xuống dòng thứ hai

export default function ProgressView({ branchId, onOpenItem }: Props) {
  const { brain, upsert } = useStore();
  const today = useToday();
  const [month, setMonth] = useState(() => monthOf(today));
  const [picked, setPicked] = useState<string | null>(null);
  const [full, setFull] = useState<DueGroup[]>([]); // các mục đang hiện đủ
  const [text, setText] = useState("");
  const [target, setTarget] = useState(branchId);
  const listRef = useRef<HTMLDivElement>(null);
  const focusNext = useRef<string | null>(null);

  const groups = useMemo(() => groupByDue(brain.nodes, today), [brain.nodes, today]);
  const days = useMemo(() => byDue(brain.nodes), [brain.nodes]);
  const tasks = brain.nodes.filter((n) => n.type === "Việc");
  const done = tasks.filter((n) => n.status === 2).length;
  const percent = percentDone(done, tasks.length);
  const into = brain.branches.find((b) => b.id === target) ?? brain.branches[0];

  // Đổi deadline hay đánh dấu xong làm dòng nhảy sang mục khác hoặc biến mất, con trỏ bàn phím rơi mất theo.
  // Đưa nó tới đúng việc đó, việc không còn trong cột thì về đầu cột.
  useEffect(() => {
    const id = focusNext.current;
    if (id === null) return;
    focusNext.current = null;
    (listRef.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"] .du-btn`) ?? listRef.current)?.focus();
  }, [brain.nodes]);

  // Lưu hỏng thì Toast đã báo và dữ liệu đã trả về như cũ.
  const save = (node: BrainNode, label: string) => void upsert([node], label).catch(() => {});

  const setDue = (node: BrainNode, due: string | undefined, byKeyboard: boolean) => {
    if (byKeyboard) focusNext.current = node.id;
    save({ ...node, due }, dueNotice(node.text, due, today));
  };

  // Ở danh sách đầy đủ, việc vừa xong nhảy xuống mục "Đã xong" đang gập, nên bàn phím sang việc nằm kề.
  // Đang xem một ngày thì dòng đó vẫn còn trong danh sách của ngày (xuống cuối), bàn phím đi theo nó.
  const finish = (e: MouseEvent<HTMLElement>, node: BrainNode) => {
    const row = e.currentTarget.closest("li");
    const near = row?.nextElementSibling ?? row?.previousElementSibling;
    if (e.detail === 0) focusNext.current = picked ? node.id : (near instanceof HTMLElement && near.dataset.task) || "";
    save({ ...node, status: 2 }, t("Đã xong {0}", `"${node.text}"`));
  };

  // Nút "Tất cả việc" biến mất ngay khi bấm. Bấm bằng bàn phím (detail = 0) thì đưa con trỏ về đầu cột việc.
  const showAll = (e: MouseEvent<HTMLElement>) => {
    setPicked(null);
    if (e.detail === 0) listRef.current?.focus();
  };

  const pickDay = (day: string) => {
    setPicked(day === picked ? null : day);
    // Màn hình hẹp: cột việc nằm dưới lịch, có thể đang ở ngoài khung nhìn.
    if (day !== picked) requestAnimationFrame(() => listRef.current?.querySelector("h2")?.scrollIntoView({ block: "nearest" }));
  };

  // Thêm một việc có deadline là ngày đang xem.
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    const name = text.trim();
    if (!name || !picked || !into) return;
    setText("");
    // Lưu hỏng thì trả chữ lại ô nhập, trừ khi đang gõ việc khác.
    upsert([{ id: newId("n"), kind: "node", branchId: into.id, groupId: null, text: name, type: "Việc", status: 0, due: picked }], t("Đã thêm {0} vào {1}, deadline {2}", `"${name}"`, into.name, dayText(picked, today)))
      .catch(() => setText((now) => now || name));
  };

  const dayNote = (day: string) => {
    const list = days.get(day);
    if (!list) return "";
    const late = list.filter((n) => isLate(n, today)).length;
    return late ? t("{0} task, {1} quá hạn", list.length, late) : t("{0} task", list.length);
  };

  const row = (n: BrainNode) => {
    const kind = leafKind(n);
    return (
      <li key={n.id} className="pg-task" data-task={n.id} data-kind={kind}>
        <StatusMark kind={kind} />
        <button type="button" className="pg-name" onClick={() => onOpenItem(n.id)}>{n.text}<span className="sr-only">, {t(KIND_WORD[kind])}</span></button>
        {n.status !== 2 && <button type="button" className="icon-btn" onClick={(e) => finish(e, n)} aria-label={t("Đánh dấu xong {0}", `"${n.text}"`)} title={t("Đánh dấu xong")}><Icon name="check" /></button>}
        <div className="pg-due">
          <DueField due={n.due} name={n.text} done={n.status === 2} onSave={(due, byKeyboard) => setDue(n, due, byKeyboard)} />
          <span className="tag">{itemPath(n, brain)}</span>
        </div>
      </li>
    );
  };

  const ofDay = picked ? days.get(picked) ?? [] : [];
  const noneDated = !brain.nodes.some((n) => dueOf(n));
  const empty = GROUPS.every((g) => groups[g.key].length === 0);

  return (
    <section className="page pg">
      <div className="top">
        <div className="top-main">
          <h1>{t("Tiến độ")}</h1>
          <p>{t("Task xếp theo deadline, gần nhất ở trên. Bấm một ngày trên lịch để xem hoặc thêm task cho ngày đó.")}</p>
        </div>
        <div className="figures">
          <b>{percent}%</b>
          <span>
            {groups.late.length > 0 && <>{t("{0} task quá hạn", groups.late.length)}<br /></>}
            {tasks.length ? t("{0}/{1} task đã xong", done, tasks.length) : t("Chưa có task nào")}
          </span>
          <div className="pct-bar" style={{ ["--pct" as string]: percent + "%" }} aria-hidden="true" />
        </div>
      </div>

      <div className="pg-desk">
        <Month className="pg-cal" month={month} today={today} picked={picked} onMonth={setMonth} onPick={pickDay} note={dayNote} home>
          {(day) => {
            const list = days.get(day);
            if (!list) return null;
            const shown = list.length > IN_CELL ? list.slice(0, IN_CELL - 1) : list;
            return (
              <span className={"pg-in" + (list.length <= ROOMY ? " is-roomy" : "")} aria-hidden="true">
                {shown.map((n) => (
                  <span key={n.id} className={"pg-mini" + (n.status === 2 ? " is-done" : isLate(n, today) ? " is-late" : "")} title={n.text}>
                    <StatusMark kind={leafKind(n)} size={12} /><span>{n.text}</span>
                  </span>
                ))}
                {shown.length < list.length && <span className="pg-more">+{list.length - shown.length}<span> task</span></span>}
              </span>
            );
          }}
        </Month>

        <div className="pg-list" ref={listRef} tabIndex={-1} role="region" aria-label={picked ? longDay(picked) : t("Task theo deadline")}>
          {picked ? (
            <section>
              <button type="button" className="ghost pg-back" onClick={showAll}><Icon name="arrowLeft" />{t("Tất cả task")}</button>
              <h2>{longDay(picked)}<span>{dayDistance(picked, today)}</span></h2>
              {ofDay.length > 0 ? <ul>{ofDay.map(row)}</ul> : <p className="pg-none">{t("Không có task nào tới hạn ngày này.")}</p>}
              {into ? (
                <form className="pg-add" onSubmit={addTask}>
                  <input className="field" value={text} onChange={(e) => setText(e.target.value)} placeholder={t("Thêm task cho ngày này")} aria-label={t("Thêm task có deadline {0}", longDay(picked))} autoComplete="off" />
                  <select className="field" value={into.id} onChange={(e) => setTarget(e.target.value)} aria-label={t("Nhánh của task mới")}>
                    {brain.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                  <button type="submit" className="pri" disabled={!text.trim()}>{t("Thêm")}</button>
                </form>
              ) : <p className="note">{t("Chưa có nhánh nào. Mở trang Sửa để thêm nhánh đầu tiên, rồi mới thêm được task.")}</p>}
            </section>
          ) : (
            <>
              {empty && <p className="pg-none">{t("Chưa có task nào. Bấm một ngày trên lịch để thêm task đầu tiên.")}</p>}
              {!empty && noneDated && <p className="pg-none">{t("Chưa task nào có deadline. Bấm {0} ở một task bên dưới để bắt đầu.", `"${t("Đặt deadline")}"`)}</p>}
              {GROUPS.map(({ key, title, limit }) => {
                const list = groups[key];
                if (!list.length) return null;
                const cut = limit !== undefined && list.length > limit;
                const open = !cut || full.includes(key);
                return (
                  <section key={key} aria-labelledby={"pg-" + key}>
                    <h2 id={"pg-" + key}>{key === "late" && <Icon name="alert" />}{t(title)}<span>{list.length}</span></h2>
                    {(open || limit! > 0) && <ul>{(open ? list : list.slice(0, limit)).map(row)}</ul>}
                    {cut && (
                      <button type="button" className="ghost pg-all" aria-expanded={open} onClick={() => setFull(open ? full.filter((k) => k !== key) : [...full, key])}>
                        {open ? t("Thu gọn") : limit ? t("Hiện thêm {0} task", list.length - limit!) : t("Hiện {0} task", list.length)}
                      </button>
                    )}
                  </section>
                );
              })}
            </>
          )}
        </div>
      </div>
    </section>
  );
}
