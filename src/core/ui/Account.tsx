// Tài khoản đồng bộ: đăng nhập, tạo tài khoản, đồng bộ ngay, đăng xuất.
// Dùng ở trang giới thiệu và trang AI, nên nằm trong core.

import { t } from "../i18n";
import { useRef, useState, type FormEvent } from "react";
import { isTauri, syncNow, syncSignIn, syncSignOut, syncSignUp } from "../backend";
import { CLOUD_READY } from "../connections";
import { errorText } from "../routing";
import { useStore } from "../store";
import type { Settings } from "../types";
import { Field, Message, type Note } from "./Form";
import { ask } from "./Confirm";
import Icon from "./Icon";

export default function Account() {
  const { settings, updateSettings, hasKey, refreshKeys, reload } = useStore();
  const [password, setPassword] = useState("");
  const [note, setNote] = useState<Note>();
  const [busy, setBusy] = useState(false);
  const [showServer, setShowServer] = useState(false);
  const urlRef = useRef<HTMLInputElement>(null);
  const desktop = isTauri();
  const signedIn = !!hasKey["sync_refresh"];

  const fail = (err: unknown) => setNote({ tone: "error", text: t("Lỗi: {0}", errorText(err)) });
  const change = (patch: Partial<Settings>) => updateSettings({ ...settings, ...patch }).catch(fail);

  /** Chưa có địa chỉ máy chủ thì mở hai ô đó ra và nói lý do, thay vì để lõi Rust báo lỗi. */
  const serverMissing = () => {
    if (CLOUD_READY || (settings.supabaseUrl && settings.supabaseAnonKey)) return false;
    setShowServer(true);
    setTimeout(() => urlRef.current?.focus()); // đợi phần gập mở ra rồi mới chọn được ô
    setNote({ tone: "error", text: t("Cần địa chỉ và key máy chủ của bạn trước đã. Điền hai ô ở trên rồi bấm lại.") });
    return true;
  };

  /** Chạy một việc phải chờ, khoá các nút trong lúc đó. Trả về lời báo khi xong. */
  const run = async (text: string, work: () => Promise<string>) => {
    if (busy) return;
    setBusy(true);
    setNote({ tone: "busy", text });
    try {
      setNote({ tone: "ok", text: await work() });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const email = settings.syncEmail.trim();
  const ready = desktop && !busy && email !== "" && password !== "";

  // App nhớ phiên đăng nhập, không nhớ mật khẩu.
  const signIn = (e: FormEvent) => {
    e.preventDefault();
    if (!ready || serverMissing()) return;
    void run(t("Đang đăng nhập…"), async () => {
      await syncSignIn(email, password);
      setPassword("");
      await refreshKeys();
      return t("Đã đăng nhập. App đang đồng bộ.");
    });
  };

  const signUp = () => !serverMissing() && run(t("Đang tạo tài khoản…"), async () => {
    const inside = await syncSignUp(email, password);
    if (!inside) return t("Đã gửi thư tới {0}. Bấm vào link trong thư, rồi quay lại đây bấm Đăng nhập.", email);
    setPassword("");
    await refreshKeys();
    return t("Đã tạo tài khoản và đăng nhập.");
  });

  const syncAgain = () => run(t("Đang đồng bộ…"), async () => {
    const report = await syncNow();
    await reload();
    return t("Xong: đẩy lên {0}, kéo về {1}.", report.pushed, report.pulled);
  });

  const signOut = async () => {
    if (!(await ask({ title: t("Đăng xuất trên máy này?"), detail: t("Ghi chú trên máy vẫn còn, chỉ thôi đồng bộ."), ok: t("Đăng xuất") }))) return;
    void run(t("Đang đăng xuất…"), async () => {
      await syncSignOut();
      await refreshKeys();
      return t("Đã đăng xuất.");
    });
  };

  if (signedIn) {
    return (
      <div>
        <p>{t("Đã đăng nhập")}{email && <> {t("bằng")} <b>{email}</b></>}. {t("App tự đồng bộ mỗi 5 phút.")}</p>
        <div className="fm-act">
          <button type="button" disabled={busy} onClick={syncAgain}><Icon name="refresh" />{t("Đồng bộ ngay")}</button>
          <button type="button" className="ghost" disabled={busy} onClick={signOut}>{t("Đăng xuất")}</button>
        </div>
        <Message note={note} />
      </div>
    );
  }

  return (
    <form onSubmit={signIn}>
      <div className="fm-grid">
        <Field label="Email"><input className="field" type="email" value={settings.syncEmail} onChange={(e) => change({ syncEmail: e.target.value })} autoComplete="email" spellCheck={false} /></Field>
        <Field label={t("Mật khẩu")}><input className="field" type="password" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" /></Field>
      </div>
      {!CLOUD_READY && (
        <details className="cx-server" open={showServer} onToggle={(e) => setShowServer(e.currentTarget.open)}>
          <summary><Icon name="chevronRight" />{t("Máy chủ của bạn")}</summary>
          <p>{t("Tài khoản nằm trên Supabase do bạn tự tạo. Tạo bảng bằng file supabase/schema.sql, rồi chép hai dòng dưới từ mục Project Settings, API.")}</p>
          <div className="fm-grid">
            <Field label="Project URL" wide><input className="field" ref={urlRef} value={settings.supabaseUrl} onChange={(e) => change({ supabaseUrl: e.target.value.trim() })} placeholder="https://xxxx.supabase.co" spellCheck={false} /></Field>
            <Field label="Anon (publishable) key" wide><input className="field" value={settings.supabaseAnonKey} onChange={(e) => change({ supabaseAnonKey: e.target.value.trim() })} spellCheck={false} /></Field>
          </div>
        </details>
      )}
      <div className="fm-act">
        <button type="submit" className="pri" disabled={!ready}>{t("Đăng nhập")}</button>
        <button type="button" disabled={!ready} onClick={signUp}>{t("Tạo tài khoản")}</button>
      </div>
      <Message note={note} />
    </form>
  );
}
