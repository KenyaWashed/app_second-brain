// Ô có nhãn và dòng báo kết quả, dùng chung cho trang AI, phần tài khoản và phần nối AI.

import type { ReactNode } from "react";
import Icon, { type IconName } from "./Icon";
import "./form.css";

/** Một lời báo sau khi bấm nút. "hint" là câu thường trực, không có nét và icon. */
export interface Note {
  tone: "ok" | "error" | "busy" | "hint";
  text: string;
}

const NOTE_ICON: Record<Exclude<Note["tone"], "hint">, IconName> = { ok: "check", error: "alert", busy: "refresh" };

/** Chỗ hiện lời báo. Khung luôn có mặt để trình đọc màn hình đọc được khi chữ thay đổi. */
export function Message({ note }: { note: Note | undefined }) {
  return (
    <div role="status" className="fm-live">
      {note && (note.tone === "hint" ? <p className="fm-hint">{note.text}</p> : (
        <p className={"msg is-" + note.tone}><Icon name={NOTE_ICON[note.tone]} /><span>{note.text}</span></p>
      ))}
    </div>
  );
}

/** Ô có nhãn ở trên. `state` là trạng thái ngắn cạnh nhãn, ví dụ "đã lưu". */
export function Field({ label, state, wide, children }: { label: string; state?: { on: boolean; text: string }; wide?: boolean; children: ReactNode }) {
  return (
    <label className={"fm-field" + (wide ? " is-wide" : "")}>
      <span>{label}{state && <span className={"fm-state" + (state.on ? " is-on" : "")}>{state.text}</span>}</span>
      {children}
    </label>
  );
}
