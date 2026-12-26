// Settings, mục Dữ liệu: thư mục đang lưu, và đường sang trang Sửa để xuất hoặc nhập JSON.

import { useEffect, useState } from "react";
import Icon from "../../core/ui/Icon";
import { dataDir } from "../../core/backend";
import { t } from "../../core/i18n";
import Section from "./Section";

export default function DataSection({ onEdit }: { onEdit: () => void }) {
  const [folder, setFolder] = useState("…");
  useEffect(() => {
    void dataDir().then(setFolder).catch(() => setFolder(t("không rõ")));
  }, []);

  return (
    <>
      <Section title={t("Dữ liệu trên máy này")} about={t("Trên Windows, dữ liệu nằm trong thư mục data cạnh file app (bạn cài vào ổ D: thì nằm trên D:). Đặt biến môi trường KENYA_DATA_DIR để đổi chỗ khác.")}>
        <dl className="set-folder">
          <dt>{t("Đang lưu ở")}</dt>
          <dd>{folder}</dd>
        </dl>
      </Section>
      <Section title={t("Xuất và nhập")} about={t("Toàn bộ nhánh, project, task và tin nằm trong một khối JSON ở cuối trang Sửa.")}>
        <button type="button" onClick={onEdit}><Icon name="edit" />{t("Mở trang Sửa")}</button>
      </Section>
    </>
  );
}
