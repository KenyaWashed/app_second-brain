// Settings, mục Trợ lý: trợ lý ở Dashboard nhắc những gì.

import { Message } from "../../core/ui/Form";
import { assistantPrefs } from "../../core/helpers";
import { t } from "../../core/i18n";
import type { AssistantPrefs } from "../../core/types";
import Section from "./Section";
import { useChange } from "./useChange";

const SWITCHES: { key: keyof AssistantPrefs; label: string }[] = [
  { key: "days", label: "Task hôm nay, ngày mai và trong 7 ngày tới" },
  { key: "late", label: "Task quá hạn" },
  { key: "trips", label: "Đặt vé cho chuyến đi sắp tới" },
];

export default function AssistantSection() {
  const { settings, note, change } = useChange();
  const prefs = assistantPrefs(settings);
  return (
    <Section title={t("Trợ lý nhắc gì")} about={t("Hiện ở cột trái của Dashboard. Mọi thứ tính trên máy này, không gọi AI.")}>
      {SWITCHES.map(({ key, label }) => (
        <div key={key}>
          <label className="set-check"><input type="checkbox" checked={prefs[key]} onChange={(e) => change({ assistant: { ...prefs, [key]: e.target.checked } })} />{t(label)}</label>
        </div>
      ))}
      <Message note={note} />
    </Section>
  );
}
