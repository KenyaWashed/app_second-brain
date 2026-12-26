// Trang Settings: cột bên để chọn mục, mỗi mục là một file cạnh file này.

import SideNav from "../../core/layout/SideNav";
import Icon, { type IconName } from "../../core/ui/Icon";
import { isTauri } from "../../core/backend";
import { t } from "../../core/i18n";
import AccountSection from "./AccountSection";
import AiSection from "./AiSection";
import AssistantSection from "./AssistantSection";
import DataSection from "./DataSection";
import GeneralSection from "./GeneralSection";
import "./en";
import "./settings.css";

export type SettingsSection = "general" | "ai" | "account" | "assistant" | "data";

const SECTIONS: { id: SettingsSection; label: string; icon: IconName; about: string }[] = [
  { id: "general", label: "Chung", icon: "sliders", about: "Mọi thay đổi được lưu ngay." },
  { id: "ai", label: "AI", icon: "cpu", about: "AI trả lời câu hỏi, đọc link và xếp chỗ cho ghi chú." },
  { id: "account", label: "Tài khoản", icon: "user", about: "Dùng app không cần tài khoản. Có tài khoản thì các máy giống nhau." },
  { id: "assistant", label: "Trợ lý", icon: "bell", about: "Cột trái của Dashboard: task đến hạn và lời nhắc." },
  { id: "data", label: "Dữ liệu", icon: "database", about: "Mọi thứ bạn ghi nằm trên máy này." },
];

interface Props {
  section: SettingsSection;
  onSection: (section: SettingsSection) => void;
  onWelcome: () => void;
  onEdit: () => void;
}

export default function SettingsView({ section, onSection, onWelcome, onEdit }: Props) {
  const here = SECTIONS.find((s) => s.id === section)!;
  const items = SECTIONS.map((s) => ({ id: s.id, label: t(s.label), mark: <Icon name={s.icon} />, active: s.id === section, onPick: () => onSection(s.id) }));
  const home = { id: "@home", label: t("Về trang đầu"), mark: <Icon name="arrowLeft" />, active: false, onPick: onWelcome };

  return (
    <SideNav label={t("Các mục của Settings")} groups={[{ items }]} foot={home} memory="page">
      <section className="page set">
        <div className="top">
          <div>
            <h1>{t(here.label)}</h1>
            <p>{t(here.about)}</p>
          </div>
        </div>
        {!isTauri() && (
          <p className="msg set-browser"><Icon name="info" /><span>{t("Bạn đang mở bằng trình duyệt: gọi AI, đọc link và đồng bộ chỉ chạy trong app cài trên máy.")}</span></p>
        )}
        {section === "general" && <GeneralSection />}
        {section === "ai" && <AiSection />}
        {section === "account" && <AccountSection onWelcome={onWelcome} />}
        {section === "assistant" && <AssistantSection />}
        {section === "data" && <DataSection onEdit={onEdit} />}
      </section>
    </SideNav>
  );
}
