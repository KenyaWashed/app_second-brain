// Trang giới thiệu, hiện lần đầu mở app và mở lại được từ Settings.
// Hai bước: tài khoản đồng bộ (bỏ qua được), rồi nối AI (bỏ qua được).

import { useEffect, useRef, useState, type ReactNode } from "react";
import { isTauri } from "../../core/backend";
import { CLOUD_READY } from "../../core/connections";
import { t } from "../../core/i18n";
import { WindowBar } from "../../core/layout/WindowButtons";
import { useStore } from "../../core/store";
import Account from "../../core/ui/Account";
import Connections from "../../core/ui/Connections";
import Icon from "../../core/ui/Icon";
import "./welcome.css";
import "./en";

interface Props {
  picture: ReactNode; // hình bên phải, App.tsx đưa vào
  onDone: () => void;
}

export default function WelcomeView({ picture, onDone }: Props) {
  const { hasKey } = useStore();
  const signedIn = !!hasKey["sync_refresh"];
  const [step, setStep] = useState<"account" | "ai">("account");
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Vừa đăng nhập xong thì đi tiếp luôn. Đã đăng nhập từ trước thì ở lại, để còn xem được tài khoản.
  const wasIn = useRef(signedIn);
  useEffect(() => {
    if (signedIn && !wasIn.current) setStep("ai");
    wasIn.current = signedIn;
  }, [signedIn]);

  // Đổi bước thì đưa focus về tiêu đề mới, để trình đọc màn hình đọc nó.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) titleRef.current?.focus();
    shown.current = step;
  }, [step]);

  return (
    <div className="wl always-dark">
      <WindowBar />
      <main className="wl-side">
        <div className="wl-body" key={step}>
          {step === "account" ? (
            <>
              <h1 ref={titleRef} tabIndex={-1}>{t("Bộ não thứ\u00a0hai của bạn")}</h1>
              <p className="wl-lead">{t("Ghi task, ý tưởng hoặc dán link. App tự xếp vào đúng nhánh và vẽ tất cả thành một bản đồ.")}</p>
              <Account />
              <div className="wl-next">
                <button type="button" className={signedIn ? "pri" : "wl-skip"} onClick={() => setStep("ai")}>
                  {signedIn ? t("Tiếp tục") : t("Dùng không cần tài khoản")}<Icon name="arrowRight" />
                </button>
                {!signedIn && <p>{CLOUD_READY ? t("Ghi chú nằm trên máy này. Có tài khoản thì chúng đồng bộ giữa các máy.") : t("Ghi chú nằm trên máy này. Có tài khoản thì chúng lên máy chủ của bạn và đồng bộ giữa các máy.")}</p>}
              </div>
            </>
          ) : (
            <>
              <h1 ref={titleRef} tabIndex={-1}>{t("Nối AI của bạn")}</h1>
              <p className="wl-lead">{t("AI đọc link, tóm tắt và chọn chỗ cho từng mục. Chưa nối thì app đoán bằng từ khoá. Nối thêm hoặc đổi lúc nào cũng được ở trang Settings.")}</p>
              <Connections />
              <div className="wl-next">
                <button type="button" className="pri" onClick={onDone}>{t("Vào Dashboard")}<Icon name="arrowRight" /></button>
                <button type="button" className="ghost" onClick={() => setStep("account")}>{t("Quay lại")}</button>
              </div>
            </>
          )}
          {!isTauri() && <p className="note">{t("Bạn đang mở bằng trình duyệt: đăng nhập và nối AI chỉ chạy trong app cài trên máy.")}</p>}
        </div>
      </main>
      <div className="wl-picture">{picture}</div>
    </div>
  );
}
