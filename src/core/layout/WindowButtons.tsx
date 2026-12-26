// Ba nút của cửa sổ (thu nhỏ, phóng to, đóng) và thanh tiêu đề cho màn hình không có top bar.
// Trên Windows và Linux, lõi Rust bỏ thanh tiêu đề của hệ điều hành rồi đặt __KENYA_FRAME__ (xem lib.rs).
// Không có biến đó (trình duyệt, macOS, điện thoại) thì các nút không hiện.

import { t } from "../i18n";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { useEffect, useState } from "react";
import Brand from "../ui/Brand";
import "./window.css";

declare global {
  interface Window {
    __KENYA_FRAME__?: boolean;
  }
}

const ownFrame = typeof window !== "undefined" && window.__KENYA_FRAME__ === true;
// window.css dựa vào data-frame để đổi chỗ cuộn và vẽ viền cửa sổ.
if (ownFrame) document.documentElement.dataset.frame = "normal";

const complain = (err: unknown) => console.warn("[window] lệnh cửa sổ lỗi:", err);

export default function WindowButtons() {
  const [full, setFull] = useState(false);

  // Cửa sổ có thể được phóng to bằng phím tắt hoặc kéo lên mép, nên hỏi lại mỗi lần đổi cỡ.
  useEffect(() => {
    if (!ownFrame) return;
    const win = getCurrentWindow();
    const check = () => win.isMaximized().then((yes) => {
      setFull(yes);
      document.documentElement.dataset.frame = yes ? "full" : "normal";
    }).catch(complain);
    void check();
    const stop = win.onResized(check);
    stop.catch(complain);
    return () => void stop.then((off) => off()).catch(complain);
  }, []);

  if (!ownFrame) return null;
  const win = getCurrentWindow();
  return (
    <div className="win-buttons" role="group" aria-label={t("Cửa sổ")}>
      <button type="button" onClick={() => win.minimize().catch(complain)} aria-label={t("Thu nhỏ")} title={t("Thu nhỏ")}>
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M0 5.5h10" /></svg>
      </button>
      <button type="button" onClick={() => win.toggleMaximize().catch(complain)} aria-label={full ? t("Về cỡ cũ") : t("Phóng to")} title={full ? t("Về cỡ cũ") : t("Phóng to")}>
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d={full ? "M2.5 2.5v-2h7v7h-2M.5 2.5h7v7h-7z" : "M.5.5h9v9h-9z"} /></svg>
      </button>
      <button type="button" className="win-close" onClick={() => win.close().catch(complain)} aria-label={t("Đóng")} title={t("Đóng")}>
        <svg viewBox="0 0 10 10" aria-hidden="true"><path d="M.5.5l9 9M9.5.5l-9 9" /></svg>
      </button>
    </div>
  );
}

/** Thanh tiêu đề cho màn hình chờ và trang giới thiệu, nơi không có top bar. */
export function WindowBar() {
  return (
    <header className="win-bar" data-tauri-drag-region="deep">
      <span className="win-brand"><Brand /></span>
      <WindowButtons />
    </header>
  );
}
