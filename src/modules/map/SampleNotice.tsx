// Dòng nhắc đây là bộ não mẫu, kèm nút xoá mẫu. Chỉ hiện khi còn mục mẫu chưa ai sửa.

import { ask } from "../../core/ui/Confirm";
import { t } from "../../core/i18n";
import { clearSamples } from "../../core/seed";
import { useStore } from "../../core/store";

export default function SampleNotice() {
  const { items, replaceAll } = useStore();
  if (!items.some((it) => it.sample)) return null;

  const clear = async () => {
    if (!(await ask({ title: t("Xoá bộ não mẫu?"), detail: t("Mục bạn đã thêm hoặc đã sửa thì ở lại."), ok: t("Xoá mẫu") }))) return;
    await replaceAll(clearSamples(items), t("Đã xoá bộ não mẫu")).catch(() => {}); // lỗi đã báo ở Toast
  };

  return (
    <p className="map-sample">
      <span>{t("Đây là bộ não mẫu.")}</span>
      <button type="button" onClick={() => void clear()}>{t("Xoá mẫu, bắt đầu trống")}</button>
    </p>
  );
}
