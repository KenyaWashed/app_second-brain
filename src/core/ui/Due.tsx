// Deadline của một việc.
//   DueTag   - chữ ngắn để đọc: "Còn 3 ngày", "Quá 2 ngày"
//   DueField - nút hiện deadline, bấm vào thì mở lịch nhỏ ngay bên dưới để đặt, đổi hoặc bỏ
// Lịch mở ra trong dòng chứ không nổi lên trên, nên dùng được cả trong ngăn đọc và bảng cuộn mà không bị cắt.

import { t } from "../i18n";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import Icon from "./Icon";
import Month from "./Month";
import { addDays, dayText, daysBetween, dueOf, dueWord, isLate, longDay, monthOf, readDay } from "../dates";
import type { BrainNode } from "../types";
import { useToday } from "../useToday";
import "./due.css";

/** Deadline dạng chữ. Xa hơn một tuần hoặc đã xong thì ghi ngày, vì "Còn 43 ngày" khó hình dung. */
export function DueTag({ node }: { node: BrainNode }) {
  const today = useToday();
  const due = dueOf(node);
  if (!due) return null;
  const late = isLate(node, today);
  return (
    <span className={"tag du-tag" + (late ? " is-late" : "")} title={"Deadline " + longDay(due)}>
      {late && <Icon name="alert" className="du-alert" />}
      <span className="sr-only">Deadline </span>
      {node.status === 2 || daysBetween(today, due) > 7 ? dayText(due, today) : dueWord(due, today)}
    </span>
  );
}

interface Props {
  due: string | undefined;
  name: string; // tên việc, cho trình đọc màn hình
  done?: boolean; // việc đã xong thì không nói quá hạn
  onSave: (due: string | undefined, byKeyboard: boolean) => void;
}

/** Trả về nút và lịch nằm cạnh nhau, nơi dùng tự bọc trong một khung (`.du-field` hoặc khung của module). */
export default function DueField({ due: raw, name, done, onSave }: Props) {
  const today = useToday();
  const due = readDay(raw);
  const [month, setMonth] = useState<string | null>(null); // null là lịch đang đóng
  const buttonRef = useRef<HTMLButtonElement>(null);
  const pickRef = useRef<HTMLDivElement>(null);
  const open = month !== null;
  const late = !!due && !done && due < today;

  // Mở ở cuối một khung cuộn thì lịch nằm ngoài phần nhìn thấy.
  useEffect(() => {
    if (open) pickRef.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  const close = () => {
    setMonth(null);
    buttonRef.current?.focus({ preventScroll: true });
  };

  const save = (next: string | undefined, byKeyboard: boolean) => {
    close();
    if (next !== raw) onSave(next, byKeyboard);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Tab") return;
    e.stopPropagation(); // Escape ở đây chỉ đóng lịch, không đóng ngăn đọc hay nhóm trên bản đồ
    if (e.key === "Escape") close();
  };

  const quick: [string, string][] = [[t("Hôm nay"), today], [t("Ngày mai"), addDays(today, 1)], [t("Tuần sau"), addDays(today, 7)]];

  return (
    <>
      <button ref={buttonRef} type="button" className={"du-btn" + (late ? " is-late" : "") + (due ? "" : " is-none")} aria-expanded={open} onClick={() => (open ? close() : setMonth(monthOf(due ?? today)))}>
        <Icon name={late ? "alert" : "calendar"} />
        {due ? <><b>{dayText(due, today)}</b>{!done && <span>{dueWord(due, today)}</span>}</> : t("Đặt deadline")}
        <span className="sr-only">{due ? t(", đổi deadline của \"{0}\"", name) : t(" cho \"{0}\"", name)}</span>
      </button>
      {month !== null && (
        // data-keys: ngăn đọc nhường phím cho phần này, xem Drawer trong reader/Reader.tsx.
        <div ref={pickRef} className="du-pick" role="group" aria-label={t("Chọn deadline cho \"{0}\"", name)} data-keys onKeyDown={onKeyDown}>
          <Month month={month} today={today} picked={due} onMonth={setMonth} onPick={save} focusDay />
          <div className="du-quick">
            {quick.map(([label, day]) => <button key={label} type="button" onClick={(e) => save(day, e.detail === 0)}>{label}</button>)}
            {raw && <button type="button" className="ghost" onClick={(e) => save(undefined, e.detail === 0)}>{t("Bỏ deadline")}</button>}
          </div>
        </div>
      )}
    </>
  );
}
