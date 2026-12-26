// Lịch một tháng, tuần bắt đầu từ thứ Hai. Trang Tiến độ dùng bản lớn có việc trong từng ô,
// ô chọn deadline dùng bản nhỏ. Bàn phím: mũi tên đi từng ngày, Home và End về đầu và cuối tuần,
// Page Up và Page Down đổi tháng, Enter chọn.

import { t } from "../i18n";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import Icon from "./Icon";
import { addDays, longDay, monthOf, monthTitle, monthWeeks, moveInMonths, shiftMonth, WEEK_HEAD } from "../dates";
import "./month.css";

interface Props {
  month: string; // "2026-12"
  today: string;
  picked?: string | null;
  onMonth: (month: string) => void;
  onPick: (day: string, byKeyboard: boolean) => void;
  home?: boolean; // có nút về hôm nay
  focusDay?: boolean; // vừa hiện ra thì đưa con trỏ vào ngày đang chọn
  className?: string;
  note?: (day: string) => string; // đọc thêm sau tên ngày, ví dụ "2 việc"
  children?: (day: string) => ReactNode; // thứ nằm dưới số ngày
}

export default function Month({ month, today, picked, onMonth, onPick, home, focusDay, className, note, children }: Props) {
  const weeks = useMemo(() => monthWeeks(month), [month]);
  const gridRef = useRef<HTMLDivElement>(null);
  const [cursor, setCursor] = useState<string | null>(null); // ngày vừa đứng bằng bàn phím
  const wantFocus = useRef(!!focusDay);
  // Đúng một ngày nhận phím Tab, nếu không phải bấm Tab hơn ba chục lần mới qua được lịch.
  const stop = [cursor, picked, today].find((day) => day && weeks.some((week) => week.includes(day))) ?? month + "-01";

  // Sang tháng khác thì ngày cần tới chưa được vẽ, nên đợi vẽ xong mới đưa con trỏ vào.
  useEffect(() => {
    if (!wantFocus.current) return;
    wantFocus.current = false;
    gridRef.current?.querySelector<HTMLElement>(`[data-day="${stop}"]`)?.focus();
  });

  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    const day = (e.target as HTMLElement).closest<HTMLElement>("[data-day]")?.dataset.day;
    if (!day || e.ctrlKey || e.metaKey || e.altKey) return;
    const week = weeks.find((w) => w.includes(day)) ?? weeks[0];
    const to = ({
      ArrowLeft: addDays(day, -1), ArrowRight: addDays(day, 1), ArrowUp: addDays(day, -7), ArrowDown: addDays(day, 7),
      Home: week[0], End: week[6], PageUp: moveInMonths(day, -1), PageDown: moveInMonths(day, 1),
    } as Record<string, string>)[e.key];
    if (!to) return;
    e.preventDefault();
    e.stopPropagation(); // bản đồ phía sau cũng nghe phím mũi tên
    // Ngày cần tới nằm trong tháng đang hiện thì đưa con trỏ vào ngay, ô đó tự ghi lại chỗ đứng khi nhận focus.
    // Chỉ khi phải sang tháng khác mới hẹn tới sau lần vẽ kế tiếp. Hẹn mà không có lần vẽ nào (đứng ở thứ Hai rồi bấm Home,
    // ngày cần tới chính là ngày đang đứng) thì cờ cứ bật mãi, và lần vẽ sau đó lịch giật con trỏ khỏi ô người dùng đang gõ.
    if (monthOf(to) === month) {
      gridRef.current?.querySelector<HTMLElement>(`[data-day="${to}"]`)?.focus();
      return;
    }
    wantFocus.current = true;
    setCursor(to);
    onMonth(monthOf(to));
  };

  // Nút này biến mất ngay sau khi bấm, nên đưa con trỏ sang ô hôm nay.
  const goHome = () => {
    wantFocus.current = true;
    setCursor(today);
    onMonth(monthOf(today));
  };

  return (
    <div className={"mo" + (className ? " " + className : "")}>
      <div className="mo-head">
        <strong aria-live="polite">{monthTitle(month)}</strong>
        {home && month !== monthOf(today) && <button type="button" className="ghost" onClick={goHome}>{t("Về hôm nay")}</button>}
        <button type="button" className="icon-btn" onClick={() => onMonth(shiftMonth(month, -1))} aria-label={t("Tháng trước")} title={t("Tháng trước")}><Icon name="arrowLeft" /></button>
        <button type="button" className="icon-btn" onClick={() => onMonth(shiftMonth(month, 1))} aria-label={t("Tháng sau")} title={t("Tháng sau")}><Icon name="arrowRight" /></button>
      </div>
      <div ref={gridRef} className="mo-grid" role="grid" aria-label={monthTitle(month)} onKeyDown={onKeyDown}>
        <div className="mo-week mo-names" role="row">
          {WEEK_HEAD.map((d) => <span key={d.short} role="columnheader" aria-label={t(d.full)}>{t(d.short)}</span>)}
        </div>
        {weeks.map((week) => (
          <div key={week[0]} className="mo-week" role="row">
            {week.map((day) => {
              const extra = note?.(day);
              return (
                <button
                  key={day}
                  type="button"
                  role="gridcell"
                  data-day={day}
                  className={"mo-day" + (monthOf(day) === month ? "" : " is-out") + (day < today ? " is-past" : "")}
                  aria-selected={day === picked}
                  aria-current={day === today ? "date" : undefined}
                  aria-label={longDay(day) + (day === today ? t(", hôm nay") : "") + (extra ? ", " + extra : "")}
                  tabIndex={day === stop ? 0 : -1}
                  onFocus={() => setCursor(day)}
                  onClick={(e) => onPick(day, e.detail === 0)} // detail = 0 nghĩa là bấm bằng bàn phím
                >
                  <b>{Number(day.slice(8))}</b>
                  {children?.(day)}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}
