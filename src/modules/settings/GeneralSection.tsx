// Settings, mục Chung: tên bộ não, ngôn ngữ và nền.

import { useState } from "react";
import { Field, Message } from "../../core/ui/Form";
import { brainNameOf, cleanBrainName, NAME_MAX, NAME_PLAIN } from "../../core/brainName";
import { t } from "../../core/i18n";
import Section from "./Section";
import { useChange } from "./useChange";

// Tên hai ngôn ngữ không dịch, để người chọn nhầm vẫn tìm được đường về.
const LANGS: ["vi" | "en", string][] = [["vi", "Tiếng Việt"], ["en", "English"]];
const THEMES: ["dark" | "light", string][] = [["dark", "Tối"], ["light", "Sáng"]];

export default function GeneralSection() {
  const { settings, note, change } = useChange();
  return (
    <>
      <Section title={t("Tên bộ não")} about={t("Hiện ở giữa Dashboard và giữa trang Cây.")}>
        <Field label={t("Tên, tối đa {0} ký tự", NAME_MAX)}>
          <NameInput value={brainNameOf(settings)} onSave={(brainName) => change({ brainName })} />
        </Field>
      </Section>
      <Section title={t("Ngôn ngữ")} about={t("Chữ trên mọi trang đổi ngay. Ghi chú của bạn và câu AI trả lời thì giữ nguyên.")}>
        <div className="tabs set-pick" role="group" aria-label={t("Ngôn ngữ")}>
          {LANGS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={(settings.lang ?? "vi") === id} onClick={() => change({ lang: id })}>{name}</button>
          ))}
        </div>
      </Section>
      <Section title={t("Nền")} about={t("Dashboard luôn tối.")}>
        <div className="tabs set-pick" role="group" aria-label={t("Nền")}>
          {THEMES.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={settings.theme === id} onClick={() => change({ theme: id })}>{t(name)}</button>
          ))}
        </div>
        <Message note={note} />
      </Section>
    </>
  );
}

/** Gõ xong rời ô hoặc bấm Enter thì mới lưu. */
function NameInput({ value, onSave }: { value: string; onSave: (name: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = cleanBrainName(draft);
    setDraft(null);
    if (next !== value) onSave(next);
  };
  return <input className="field" value={draft ?? value} maxLength={NAME_MAX} placeholder={NAME_PLAIN} spellCheck={false} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} />;
}
