// Settings, mục AI, phần nâng cao: key Claude, model Claude và số token mỗi câu trả lời.
// Key được gửi thẳng xuống lõi Rust và lưu trong máy; giao diện không bao giờ đọc lại key.

import { useState, type FormEvent } from "react";
import { ask } from "../../core/ui/Confirm";
import EffortSelect from "../../core/ui/Effort";
import { Field, Message } from "../../core/ui/Form";
import { isTauri, setSecret } from "../../core/backend";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import Section from "./Section";
import { useChange } from "./useChange";

const CLAUDE_MODELS: [string, string][] = [
  ["claude-sonnet-5-5", "Sonnet 5.5 (mặc định, cân bằng)"],
  ["claude-haiku-5-5", "Haiku 5.5 (rẻ, nhanh)"],
  ["claude-opus-5-5", "Opus 5.5 (mạnh, tốn hơn)"],
];

export default function ClaudeKey() {
  const { hasKey, refreshKeys } = useStore();
  const { settings, note, say, fail, change, tryProvider } = useChange();
  const [draft, setDraft] = useState("");
  const saved = hasKey["claude"];

  // Ô trống nghĩa là xoá key, nên phải hỏi trước.
  const saveKey = async (e: FormEvent) => {
    e.preventDefault();
    const key = draft.trim();
    if (!key && !saved) return say("error", t("Chưa có gì để lưu. Dán key vào ô trước."));
    if (!key && !(await ask({ title: t("Xoá key Claude đã lưu trên máy này?"), detail: t("Ô key đang trống, lưu như vậy là xoá key."), ok: t("Xoá key") }))) return;
    try {
      await setSecret("claude", key);
      setDraft("");
      await refreshKeys();
      say("ok", key ? t("Đã lưu key Claude.") : t("Đã xoá key Claude."));
    } catch (err) {
      fail(err);
    }
  };

  return (
    <Section title={t("Key Claude")} about={t("Lấy key ở console.anthropic.com. Gọi qua API tính tiền theo token trên tài khoản API, tách khỏi gói Claude Pro. Gợi ý lúc gõ dùng từ khoá nên không tốn token.")}>
      <form className="set-key" onSubmit={saveKey} autoComplete="off">
        <Field label={t("API key Claude")} state={{ on: saved, text: saved ? t("đã lưu") : t("chưa có") }}>
          <input className="field" type="password" value={draft} onChange={(e) => setDraft(e.target.value)} placeholder={t("sk-ant-... (để trống rồi lưu = xoá key)")} autoComplete="new-password" spellCheck={false} />
        </Field>
        <button className="pri" type="submit" disabled={!isTauri()}>{t("Lưu key")}</button>
        <button type="button" disabled={!saved} onClick={() => tryProvider("claude")}>{t("Thử kết nối")}</button>
      </form>
      <Message note={note} />
      <div className="fm-grid">
        <Field label="Model">
          <select className="field" value={settings.claudeModel} onChange={(e) => change({ claudeModel: e.target.value })}>
            {!CLAUDE_MODELS.some(([id]) => id === settings.claudeModel) && <option value={settings.claudeModel}>{settings.claudeModel}</option>}
            {CLAUDE_MODELS.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
          </select>
        </Field>
        <Field label={t("Mức suy nghĩ")}>
          <EffortSelect provider="claude" name="Claude" onError={fail} />
        </Field>
        <Field label={t("Số token trả lời tối đa, từ 100 đến 4000, chưa tính phần suy nghĩ")}>
          <TokenInput value={settings.maxTokens} onSave={(maxTokens) => change({ maxTokens })} />
        </Field>
      </div>
    </Section>
  );
}

/** Ô số token: để gõ tự do, chỉ ép về khoảng cho phép khi rời ô, nếu không thì gõ "8" đã bị đổi thành 100. */
function TokenInput({ value, onSave }: { value: number; onSave: (n: number) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = Math.max(100, Math.min(4000, Math.round(Number(draft)) || 600));
    setDraft(null);
    if (next !== value) onSave(next);
  };
  return <input className="field" type="number" min={100} max={4000} value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />;
}
