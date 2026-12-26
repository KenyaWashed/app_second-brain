// Thông báo sau mỗi lần sửa: lưu xong thì có nút "Hoàn tác", lưu hỏng thì nói rõ lỗi.

import { t } from "../i18n";
import { useEffect, useState } from "react";
import Icon from "./Icon";
import { useStore } from "../store";
import "./toast.css";

/** `onMap`: trên bản đồ, đáy màn hình đã có thanh hỏi và thanh tên nhánh nên thông báo nằm dưới top bar. */
export default function Toast({ onMap }: { onMap: boolean }) {
  const { notice, undo, dismissNotice } = useStore();
  const [visible, setVisible] = useState(false);

  // Hoàn tác được thì hiện 6 giây rồi ẩn. Lỗi thì hiện tới khi bấm "Đã hiểu", để không ai bỏ lỡ.
  useEffect(() => {
    setVisible(notice.kind !== "none");
    if (notice.kind !== "undo") return;
    const timer = setTimeout(() => setVisible(false), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  return (
    <div className={"toast" + (visible ? " on" : "") + (onMap ? " at-top" : "") + (notice.kind === "error" ? " is-error" : "")}>
      <span className="toast-msg" role="status">{notice.text}</span>
      {notice.kind === "error"
        ? <button type="button" onClick={dismissNotice}>{t("Đã hiểu")}</button>
        : <button type="button" onClick={() => { void undo().catch(() => {}); setVisible(false); }}><Icon name="reset" className="h-4 w-4" />{t("Hoàn tác")}</button>}
    </div>
  );
}
