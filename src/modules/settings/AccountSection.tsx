// Settings, mục Tài khoản: đăng nhập, đồng bộ, và đường về trang đầu.

import Account from "../../core/ui/Account";
import Icon from "../../core/ui/Icon";
import { CLOUD_READY } from "../../core/connections";
import { t } from "../../core/i18n";
import Section from "./Section";

export default function AccountSection({ onWelcome }: { onWelcome: () => void }) {
  return (
    <>
      <Section title={t("Đồng bộ giữa các máy")} about={CLOUD_READY ? t("Đăng nhập cùng một tài khoản trên các máy để ghi chú giống nhau.") : t("Ghi chú nằm trên Supabase của bạn. Anon key là key công khai, an toàn khi bảng đã bật RLS như trong file supabase/schema.sql.")}>
        <Account />
      </Section>
      <Section title={t("Trang đầu")} about={t("Mở lại trang chọn cách dùng app. Không đăng xuất, ghi chú trên máy giữ nguyên.")}>
        <button type="button" onClick={onWelcome}><Icon name="arrowLeft" />{t("Về trang đầu")}</button>
      </Section>
    </>
  );
}
