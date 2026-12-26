// Ô nhỏ dưới thanh ghi chú: các AI đã dùng bao nhiêu token trong app này, tính theo triệu (M).
// Số lấy từ sổ ở src/core/usage.ts. Nhà cung cấp không báo số token thì đó là số ước chừng, có dấu "~".

import { useStore } from "../../core/store";
import { CONNECTIONS } from "../../core/connections";
import { t } from "../../core/i18n";
import { inMillions, resetUsage, useUsage } from "../../core/usage";
import { ask } from "../../core/ui/Confirm";

export default function UsageBox() {
  const { settings } = useStore();
  const book = useUsage();
  // Tên để hiện: cách nối có sẵn, key Claude, rồi model tự thêm. AI đã gỡ khỏi app thì hiện mã của nó.
  const names = new Map<string, string>([...CONNECTIONS.map((c): [string, string] => [c.id, c.name]), ["claude", "Claude"], ...settings.models.map((m): [string, string] => [m.id, m.name])]);
  const rows = Object.entries(book).sort(([, a], [, b]) => b.tokens - a.tokens);
  const total = rows.reduce((n, [, u]) => n + u.tokens, 0);
  const guessed = rows.some(([, u]) => u.guessed > 0);

  const reset = async () => {
    if (await ask({ title: t("Đếm token lại từ đầu?"), detail: t("Số đã đếm trên máy này sẽ về 0."), ok: t("Đếm lại") })) resetUsage();
  };

  return (
    <section className="map-tokens" aria-label={t("Token AI đã dùng trong app")}>
      <header>
        <h2>{t("Token đã dùng")}</h2>
        <b>{inMillions(total)}</b>
      </header>
      {rows.length === 0 ? <p>{t("Chưa hỏi AI lần nào.")}</p> : (
        <ul>
          {rows.map(([id, u]) => (
            <li key={id} title={u.guessed ? t("{0} câu hỏi, có phần ước chừng vì AI này không báo số token", u.calls) : t("{0} câu hỏi", u.calls)}>
              <span>{names.get(id) ?? id}</span>
              <i>{u.guessed > 0 ? "~" : ""}{inMillions(u.tokens)}</i>
            </li>
          ))}
        </ul>
      )}
      {rows.length > 0 && (
        <footer>
          <span>{guessed ? t("~ là ước chừng") : t("Số do AI báo")}</span>
          <button type="button" onClick={() => void reset()}>{t("Đếm lại")}</button>
        </footer>
      )}
    </section>
  );
}
