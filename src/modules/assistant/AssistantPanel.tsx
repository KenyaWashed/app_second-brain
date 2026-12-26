// Trợ lý ở cột trái Dashboard: câu tóm tắt, task quá hạn, hôm nay, ngày mai, rồi lời nhắc đặt vé và task sắp tới.
// Mọi thứ tính bằng luật viết sẵn trên máy, không gọi AI.

import { useEffect, useMemo, useRef, useState, type MouseEvent, type ReactNode } from "react";
import { buildAgenda, type Agenda } from "./agenda";
import { isHidden, type Memory } from "./memory";
import { findTrips, tripSearchUrl, type Trip } from "./trips";
import { openExternal } from "../../core/backend";
import { addDays, dayText, dueNotice, dueOf, dueWord, longDay, weekdayText } from "../../core/dates";
import { assistantPrefs, itemPath, leafKind } from "../../core/helpers";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import type { BrainNode } from "../../core/types";
import Icon from "../../core/ui/Icon";
import { StatusMark } from "../../core/ui/Marks";
import { useToday } from "../../core/useToday";
import "./assistant.css";
import "./en";

const MOST_REMINDERS = 5;

interface Props {
  noteLines: string[]; // các dòng đang nằm trong thanh ghi chú
  memory: Memory;
  onMemory: (patch: Partial<Memory>) => void;
  onOpenItem: (id: string) => void;
}

type Reminder = { key: string; title: string } & ({ trip: Trip } | { node: BrainNode });

export default function AssistantPanel({ noteLines, memory, onMemory, onOpenItem }: Props) {
  const { brain, settings, upsert } = useStore();
  const today = useToday();
  const prefs = assistantPrefs(settings);
  const rootRef = useRef<HTMLDivElement>(null);
  const byKeyboard = useRef(false);
  const [failed, setFailed] = useState(false);

  const agenda = buildAgenda(brain.nodes, today, prefs);
  const trips = useMemo(() => (prefs.trips ? findTrips(brain.nodes, noteLines, today) : []), [prefs.trips, brain.nodes, noteLines, today]);
  const travelling = new Set(trips.map((trip) => trip.nodeId)); // task là chuyến đi thì đã có lời nhắc đặt vé
  const reminders: Reminder[] = [
    ...trips.map((trip) => ({ key: trip.key, title: trip.place ? t("Đặt vé đi {0}", trip.place) : trip.title, trip })),
    ...agenda.soon.filter((n) => !travelling.has(n.id)).map((node) => ({ key: node.id, title: node.text, node })),
  ];
  const hidden = reminders.filter((r) => isHidden(memory, r.key, today));
  const shown = reminders.filter((r) => !hidden.includes(r)).slice(0, MOST_REMINDERS);

  // Dòng vừa bấm bằng bàn phím rời danh sách thì con trỏ về đầu bảng, đừng để rơi về đầu trang.
  useEffect(() => {
    if (!byKeyboard.current) return;
    byKeyboard.current = false;
    if (document.activeElement === document.body) rootRef.current?.focus();
  }, [brain.nodes, memory]);

  // Lưu hỏng thì Toast đã báo và dữ liệu đã trả về như cũ.
  const save = (node: BrainNode, label: string) => void upsert([node], label).catch(() => {});
  const finish = (n: BrainNode) => save({ ...n, status: 2 }, t("Đã xong {0}", `"${n.text}"`));
  const postpone = (key: string) => onMemory({ later: { ...memory.later, [key]: addDays(today, 1) } });
  const recall = (key: string) => {
    const { [key]: _booked, ...booked } = memory.booked, { [key]: _later, ...later } = memory.later;
    onMemory({ booked, later });
  };
  const search = (trip: Trip) => {
    setFailed(false);
    openExternal(tripSearchUrl(trip)).catch((err) => {
      console.warn("[assistant] không mở được trình duyệt:", err);
      setFailed(true);
    });
  };

  const task = (n: BrainNode, detail: string, actions?: ReactNode) => (
    <li key={n.id} className="as-row">
      <button type="button" className="as-mark" onClick={() => finish(n)} aria-label={t("Đánh dấu xong {0}", `"${n.text}"`)} title={t("Đánh dấu xong")}><StatusMark kind={leafKind(n)} /></button>
      <button type="button" className="as-name" onClick={() => onOpenItem(n.id)}>{n.text}</button>
      <p>{detail}</p>
      {actions && <div className="as-acts">{actions}</div>}
    </li>
  );
  const place = (n: BrainNode) => itemPath(n, brain);

  const reminder = (r: Reminder) => {
    const later = <button type="button" onClick={() => postpone(r.key)}>{t("Để sau")}</button>;
    if ("node" in r) return task(r.node, `${place(r.node)} · ${dueWord(dueOf(r.node)!, today)}`, later);
    const { trip } = r;
    // Dòng ghi chú đã tự ghi ngày nên không nhắc lại ngày.
    const detail = [trip.place && trip.title, trip.nodeId && dayText(trip.day, today), dueWord(trip.day, today)].filter(Boolean).join(" · ");
    return (
      <li key={r.key} className="as-row">
        <Icon name="ticket" />
        {trip.nodeId ? <button type="button" className="as-name" onClick={() => onOpenItem(trip.nodeId!)}>{r.title}</button> : <b className="as-name">{r.title}</b>}
        <p>{detail}</p>
        <div className="as-acts">
          <button type="button" className="pri" onClick={() => search(trip)}>{t("Mở trang đặt vé")}</button>
          <button type="button" onClick={() => onMemory({ booked: { ...memory.booked, [r.key]: trip.day } })}>{t("Đã đặt")}</button>
          {later}
        </div>
      </li>
    );
  };

  return (
    <div className="as" ref={rootRef} tabIndex={-1} onClick={(e: MouseEvent) => { byKeyboard.current = e.detail === 0; }}>
      <header className="as-head">
        <h2>{t("Trợ lý")}</h2>
        <time dateTime={today} title={longDay(today)}>{weekdayText(today)}</time>
      </header>
      <p className="as-sum">{summary(agenda, prefs.days)}</p>
      <Block title={t("Quá hạn")} count={agenda.late.length}>
        {agenda.late.map((n) => task(n, `${place(n)} · ${dueWord(dueOf(n)!, today)}`, (
          <>
            <button type="button" onClick={() => finish(n)}>{t("Xong")}</button>
            <button type="button" onClick={() => save({ ...n, due: today }, dueNotice(n.text, today, today))}>{t("Dời sang hôm nay")}</button>
          </>
        )))}
      </Block>
      <Block title={t("Hôm nay")} count={agenda.today.length}>{agenda.today.map((n) => task(n, place(n)))}</Block>
      <Block title={t("Ngày mai")} count={agenda.tomorrow.length}>{agenda.tomorrow.map((n) => task(n, place(n)))}</Block>
      <Block title={t("Nhắc nhở")} count={shown.length}>{shown.map(reminder)}</Block>
      {failed && <p className="as-fail" role="alert">{t("Không mở được trình duyệt.")}</p>}
      {hidden.length > 0 && (
        <details className="as-hidden">
          <summary>{t("Đang ẩn")}<span>{hidden.length}</span></summary>
          <ul>
            {hidden.map((r) => (
              <li key={r.key}>
                <span>{r.title}<i>{r.key in memory.booked ? t("Đã đặt") : t("Để sau")}</i></span>
                <button type="button" onClick={() => recall(r.key)}>{t("Nhắc lại")}</button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Block({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  if (!count) return null;
  return (
    <section className="as-block">
      <h3>{title}<span>{count}</span></h3>
      <ul>{children}</ul>
    </section>
  );
}

/** `days`: có nhắc task theo ngày không. Đã tắt thì không nói gì về hôm nay, vì có task hay không cũng không biết. */
function summary({ late, today, first }: Agenda, days: boolean): string {
  return [
    days && (today.length ? t("Hôm nay có {0} task đến hạn.", today.length) : t("Hôm nay chưa có gì đến hạn.")),
    late.length > 0 && t("{0} task đang trễ.", late.length),
    first && t("Nên làm trước: {0}.", first.text.replace(/\.$/, "")),
  ].filter(Boolean).join(" ");
}
