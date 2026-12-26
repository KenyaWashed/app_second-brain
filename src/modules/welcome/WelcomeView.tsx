// Trang giới thiệu, hiện lần đầu mở app và mở lại được từ Settings.
// Ba bước, bước nào cũng bỏ qua được: tài khoản đồng bộ, đặt tên bộ não, nối AI.

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { isTauri } from "../../core/backend";
import { brainNameOf, cleanBrainName, NAME_MAX, NAME_PLAIN } from "../../core/brainName";
import { CLOUD_READY } from "../../core/connections";
import { t } from "../../core/i18n";
import { errorText } from "../../core/routing";
import { WindowBar } from "../../core/layout/WindowButtons";
import { useStore } from "../../core/store";
import Account from "../../core/ui/Account";
import Connections from "../../core/ui/Connections";
import { Message } from "../../core/ui/Form";
import Icon from "../../core/ui/Icon";
import "./welcome.css";
import "./en";

interface Props {
  picture: (name: string) => ReactNode; // hình bên phải, App.tsx đưa vào
  onDone: () => void;
  onBack?: () => void; // có khi người đã dùng app mở lại trang này
}

export default function WelcomeView({ picture, onDone, onBack }: Props) {
  const { hasKey, settings, updateSettings } = useStore();
  const signedIn = !!hasKey["sync_refresh"];
  const [step, setStep] = useState<"account" | "name" | "ai">("account");
  const saved = settings.welcomed ? brainNameOf(settings) : settings.brainName ?? "";
  const [name, setName] = useState(saved);
  const [nameError, setNameError] = useState("");
  const titleRef = useRef<HTMLHeadingElement>(null);

  // Vừa đăng nhập xong thì đi tiếp luôn. Đã đăng nhập từ trước thì ở lại, để còn xem được tài khoản.
  const wasIn = useRef(signedIn);
  useEffect(() => {
    if (signedIn && !wasIn.current) setStep("name");
    wasIn.current = signedIn;
  }, [signedIn]);

  // Đổi bước thì đưa focus về tiêu đề mới, để trình đọc màn hình đọc nó.
  const shown = useRef(step);
  useEffect(() => {
    if (shown.current !== step) titleRef.current?.focus();
    shown.current = step;
  }, [step]);

  const saveName = async (e: FormEvent) => {
    e.preventDefault();
    try {
      await updateSettings({ ...settings, brainName: cleanBrainName(name) });
      setStep("ai");
    } catch (err) {
      setNameError(t("Chưa lưu được tên. Lỗi: {0}", errorText(err)));
    }
  };

  const skipName = () => {
    setName(saved);
    setStep("ai");
  };

  return (
    <div className="wl always-dark">
      <WindowBar />
      <main className="wl-side">
        <div className="wl-body" key={step}>
          {onBack && <button type="button" className="ghost wl-back" onClick={onBack}><Icon name="arrowLeft" />{t("Quay lại app")}</button>}
          {step === "account" && (
            <>
              <h1 ref={titleRef} tabIndex={-1}>{t("Bộ não thứ\u00a0hai của bạn")}</h1>
              <p className="wl-lead">{t("Ghi task, ý tưởng hoặc dán link. App tự xếp vào đúng nhánh và vẽ tất cả thành một bản đồ.")}</p>
              <Account />
              <div className="wl-next">
                <button type="button" className={signedIn ? "pri" : "wl-skip"} onClick={() => setStep("name")}>
                  {signedIn ? t("Tiếp tục") : t("Dùng không cần tài khoản")}<Icon name="arrowRight" />
                </button>
                {!signedIn && <p>{CLOUD_READY ? t("Ghi chú nằm trên máy này. Có tài khoản thì chúng đồng bộ giữa các máy.") : t("Ghi chú nằm trên máy này. Có tài khoản thì chúng lên máy chủ của bạn và đồng bộ giữa các máy.")}</p>}
              </div>
            </>
          )}
          {step === "name" && (
            <form onSubmit={saveName}>
              <h1 ref={titleRef} tabIndex={-1}>{t("Đặt tên cho bộ\u00a0não")}</h1>
              <p className="wl-lead">{t("Tên này đứng giữa bản đồ và giữa trang Cây. Có thể là tên bạn, nhóm hay công ty. Đổi lúc nào cũng được trong Settings.")}</p>
              <label className="wl-name">
                <span>{t("Tên bộ não")}</span>
                <input className="field" value={name} maxLength={NAME_MAX} placeholder={NAME_PLAIN} spellCheck={false} onChange={(e) => setName(e.target.value)} />
              </label>
              <p className="wl-count"><span>{t("Bản đồ đổi theo lúc bạn gõ.")}</span><span>{name.length}/{NAME_MAX}</span></p>
              <Message note={nameError ? { tone: "error", text: nameError } : undefined} />
              <div className="wl-next">
                <button type="submit" className="pri">{t("Tiếp tục")}</button>
                <button type="button" className="ghost" onClick={skipName}>{t("Để sau")}</button>
              </div>
            </form>
          )}
          {step === "ai" && (
            <>
              <h1 ref={titleRef} tabIndex={-1}>{t("Nối AI của bạn")}</h1>
              <p className="wl-lead">{t("AI đọc link, tóm tắt và chọn chỗ cho từng mục. Chưa nối thì app đoán bằng từ khoá. Nối thêm hoặc đổi lúc nào cũng được ở trang Settings.")}</p>
              <Connections />
              <div className="wl-next">
                <button type="button" className="pri" onClick={onDone}>{t("Vào Dashboard")}<Icon name="arrowRight" /></button>
                <button type="button" className="ghost" onClick={() => setStep("name")}>{t("Quay lại")}</button>
              </div>
            </>
          )}
          {!isTauri() && <p className="note">{t("Bạn đang mở bằng trình duyệt: đăng nhập và nối AI chỉ chạy trong app cài trên máy.")}</p>}
        </div>
      </main>
      <div className="wl-picture">{picture(cleanBrainName(name))}</div>
    </div>
  );
}
