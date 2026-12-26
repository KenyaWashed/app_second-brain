// Hộp hỏi lại trước một việc không hoàn tác được (xoá model, xoá nhánh, đăng xuất). Thay cho confirm() của trình duyệt,
// vì hộp đó màu trắng, lạc khỏi giao diện của app. Nơi cần hỏi gọi `await ask({...})`, App.tsx gắn <ConfirmHost /> một lần.

import { t } from "../i18n";
import { useEffect, useRef, useSyncExternalStore } from "react";
import "./confirm.css";

export interface Question {
  title: string; // câu hỏi, ngắn
  detail?: string; // hệ quả, nếu cần nói thêm
  ok: string; // chữ trên nút đồng ý, là động từ của chính việc đó: "Xoá", "Đăng xuất"
}

let current: (Question & { done: (yes: boolean) => void }) | null = null;
const watchers = new Set<() => void>();
const change = (next: typeof current) => {
  current = next;
  for (const w of watchers) w();
};

/** Hỏi người dùng. Trả về true khi họ bấm nút đồng ý. Đang có một câu hỏi khác thì câu đó coi như bị huỷ. */
export function ask(question: Question): Promise<boolean> {
  current?.done(false);
  return new Promise((resolve) => change({ ...question, done: resolve }));
}

export function ConfirmHost() {
  const question = useSyncExternalStore((w) => { watchers.add(w); return () => watchers.delete(w); }, () => current);
  const box = useRef<HTMLDialogElement>(null);

  // showModal giữ bàn phím trong hộp và cho Escape đóng hộp. Con trỏ đứng sẵn ở "Thôi", để lỡ tay bấm Enter không xoá gì.
  useEffect(() => {
    const el = box.current;
    if (question && el && !el.open) el.showModal();
  }, [question]);

  if (!question) return null;
  const answer = (yes: boolean) => {
    question.done(yes);
    if (current === question) change(null);
  };

  return (
    <dialog ref={box} className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); answer(false); }} onClick={(e) => { if (e.target === box.current) answer(false); }}>
      <div className="ask-body">
        <h2 id="ask-title">{question.title}</h2>
        {question.detail && <p>{question.detail}</p>}
        <div className="ask-acts">
          <button type="button" autoFocus onClick={() => answer(false)}>{t("Thôi")}</button>
          <button type="button" className="pri" onClick={() => answer(true)}>{question.ok}</button>
        </div>
      </div>
    </dialog>
  );
}
