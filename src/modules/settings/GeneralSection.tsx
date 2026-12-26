// Settings, mục Chung: ngôn ngữ và nền.

import { Message } from "../../core/ui/Form";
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
