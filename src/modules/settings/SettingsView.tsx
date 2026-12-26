// Trang Cài đặt: ngôn ngữ, nền, nối AI bằng tài khoản, thứ tự hỏi, đồng bộ, phần nâng cao (key và model tự gắn), chỗ lưu dữ liệu.
// Key được gửi thẳng xuống lõi Rust và lưu trong máy; giao diện không bao giờ đọc lại key.

import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import Account from "../../core/ui/Account";
import Connections from "../../core/ui/Connections";
import EffortSelect from "../../core/ui/Effort";
import { Field, Message, type Note } from "../../core/ui/Form";
import { ask } from "../../core/ui/Confirm";
import Icon from "../../core/ui/Icon";
import { useStore, newId } from "../../core/store";
import { aiChat, dataDir, isTauri, setSecret } from "../../core/backend";
import { CLOUD_READY, needsKey, providerOrder } from "../../core/connections";
import { errorText } from "../../core/routing";
import { t } from "../../core/i18n";
import type { ModelConfig, Settings } from "../../core/types";
import "./en";
import "./settings.css";

/** Các nhà cung cấp có API kiểu OpenAI, điền sẵn địa chỉ và model gợi ý. */
const PRESETS: { name: string; baseUrl: string; model: string }[] = [
  { name: "OpenRouter", baseUrl: "https://openrouter.ai/api/v1", model: "deepseek/deepseek-chat" },
  { name: "DeepSeek", baseUrl: "https://api.deepseek.com/v1", model: "deepseek-chat" },
  { name: "OpenAI", baseUrl: "https://api.openai.com/v1", model: "gpt-4o-mini" },
  { name: "Gemini", baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai", model: "gemini-2.0-flash" },
  { name: "Groq", baseUrl: "https://api.groq.com/openai/v1", model: "llama-3.1-8b-instant" },
  { name: "Ollama trên máy", baseUrl: "http://localhost:11434/v1", model: "qwen3:8b" },
  { name: "Tự nhập", baseUrl: "", model: "" },
];

const CLAUDE_MODELS: [string, string][] = [
  ["claude-sonnet-5-5", "Sonnet 5.5 (mặc định, cân bằng)"],
  ["claude-haiku-5-5", "Haiku 5.5 (rẻ, nhanh)"],
  ["claude-opus-5-5", "Opus 5.5 (mạnh, tốn hơn)"],
];

/** Tên ngôn ngữ viết bằng chính ngôn ngữ đó, không dịch, để ai lỡ chọn nhầm vẫn tìm được đường về. */
const LANGS: ["vi" | "en", string][] = [["vi", "Tiếng Việt"], ["en", "English"]];

/** Một mục của trang: tên và lời giải thích ở cột trái, các ô ở cột phải. */
function Section({ title, about, children }: { title: string; about: ReactNode; children: ReactNode }) {
  const id = useId();
  return (
    <section className="set-sec" aria-labelledby={id}>
      <div className="set-about">
        <h2 id={id}>{title}</h2>
        <p>{about}</p>
      </div>
      <div className="set-body">{children}</div>
    </section>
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

export default function SettingsView() {
  const { settings, updateSettings, hasKey, refreshKeys } = useStore();
  const [claudeKey, setClaudeKey] = useState("");
  const [preset, setPreset] = useState(0);
  const [form, setForm] = useState({ name: PRESETS[0].name, baseUrl: PRESETS[0].baseUrl, model: PRESETS[0].model, key: "", fallback: true });
  const [folder, setFolder] = useState("");
  const [notes, setNotes] = useState<Record<string, Note>>({}); // theo chỗ: "order", "claude", "add" hoặc id của model
  const desktop = isTauri();

  const say = (where: string, tone: Note["tone"], text: string) => setNotes((all) => ({ ...all, [where]: { tone, text } }));
  const fail = (where: string, err: unknown) => say(where, "error", t("Lỗi: {0}", errorText(err)));
  const change = (patch: Partial<Settings>, where: string) => updateSettings({ ...settings, ...patch }).catch((err) => fail(where, err));

  useEffect(() => {
    void dataDir().then(setFolder).catch(() => setFolder(t("không rõ")));
  }, []);

  // Danh sách model đổi thì hỏi lại key nào đã lưu. Phải chờ tới đây vì ngay lúc thêm, kho dữ liệu chưa biết id của model mới.
  const modelIds = settings.models.map((m) => m.id).join();
  useEffect(() => {
    void refreshKeys().catch((err) => console.warn("[ai] không đọc được trạng thái key:", err));
  }, [modelIds]);

  // Lưu key Claude xuống máy rồi xoá khỏi ô nhập. Ô trống nghĩa là xoá key, nên phải hỏi trước.
  const saveClaudeKey = async (e: FormEvent) => {
    e.preventDefault();
    const key = claudeKey.trim();
    if (!key && !hasKey["claude"]) return say("claude", "error", t("Chưa có gì để lưu. Dán key vào ô trước."));
    if (!key && !(await ask({ title: t("Xoá key Claude đã lưu trên máy này?"), detail: t("Ô key đang trống, lưu như vậy là xoá key."), ok: t("Xoá key") }))) return;
    try {
      await setSecret("claude", key);
      setClaudeKey("");
      await refreshKeys();
      say("claude", "ok", key ? t("Đã lưu key Claude.") : t("Đã xoá key Claude."));
    } catch (err) {
      fail("claude", err);
    }
  };

  // Gửi một câu ngắn để thử key và model có chạy không.
  const testProvider = async (provider: string) => {
    say(provider, "busy", t("Đang thử…"));
    try {
      const reply = await aiChat({ provider, system: "Trả lời đúng một từ.", prompt: "Nói 'ok'.", maxTokens: 20 });
      say(provider, "ok", t("Chạy được ({0}): {1}", reply.model, reply.text.slice(0, 40)));
    } catch (err) {
      fail(provider, err);
    }
  };

  // Chọn nhà cung cấp mẫu thì điền sẵn địa chỉ và tên model.
  const pickPreset = (index: number) => {
    setPreset(index);
    const p = PRESETS[index];
    setForm((f) => ({ ...f, name: p.name, baseUrl: p.baseUrl, model: p.model }));
  };

  // Thêm model mới: cấu hình lưu trong cài đặt, key lưu riêng trong máy.
  const addModel = async (e: FormEvent) => {
    e.preventDefault();
    const baseUrl = form.baseUrl.trim().replace(/\/+$/, "");
    if (!/^https?:\/\//.test(baseUrl) || !form.model.trim()) return say("add", "error", t("Cần địa chỉ API bắt đầu bằng http(s):// và tên model."));
    const model: ModelConfig = { id: newId("m"), name: form.name.trim() || form.model.trim(), baseUrl, model: form.model.trim(), useAsFallback: form.fallback };
    try {
      if (form.key.trim()) await setSecret(model.id, form.key.trim());
      await updateSettings({ ...settings, models: [...settings.models, model] });
      setForm((f) => ({ ...f, key: "" }));
      say("add", "ok", t("Đã thêm {0}.", model.name));
    } catch (err) {
      fail("add", err);
    }
  };

  // Xoá model kéo theo xoá key của nó và không hoàn tác được, nên hỏi trước.
  const removeModel = async (model: ModelConfig) => {
    if (!(await ask({ title: t("Xoá model {0}?", model.name), detail: t("Key của nó trên máy này cũng bị xoá."), ok: t("Xoá model") }))) return;
    try {
      const { [model.id]: _, ...efforts } = settings.efforts;
      await updateSettings({ ...settings, efforts, models: settings.models.filter((m) => m.id !== model.id) });
      if (desktop) await setSecret(model.id, "");
      say("add", "ok", t("Đã xoá {0}.", model.name));
    } catch (err) {
      fail("add", err);
    }
  };

  const toggleFallback = (model: ModelConfig) =>
    change({ models: settings.models.map((m) => (m.id === model.id ? { ...m, useAsFallback: !m.useAsFallback } : m)) }, model.id);

  // Cùng thứ tự với lúc app hỏi AI, cuối cùng luôn là từ khoá.
  const order = [...providerOrder(settings, hasKey), { id: "words", name: t("Từ khoá"), detail: t("luôn chạy được") }];
  const orderWord = (i: number) => (order.length === 1 ? t("đang dùng") : i === 0 ? t("hỏi trước") : i === order.length - 1 ? t("cuối cùng") : t("nếu lỗi thì"));
  // Đang dùng key hay model tự gắn thì mở sẵn phần nâng cao, để người dùng cũ không phải đi tìm.
  const [advanced] = useState(() => !!hasKey["claude"] || settings.models.length > 0);

  return (
    <section className="page set" id="v-ai">
      <div className="top">
        <div>
          <h1>{t("Cài đặt")}</h1>
          <p>{t("Ngôn ngữ, nền, AI và đồng bộ. Mọi thay đổi được lưu ngay.")}</p>
        </div>
      </div>

      {!desktop && (
        <p className="msg set-browser"><Icon name="info" /><span>{t("Bạn đang mở bằng trình duyệt: gọi AI, đọc link và đồng bộ chỉ chạy trong app cài trên máy.")}</span></p>
      )}

      <Section title={t("Ngôn ngữ")} about={t("Chữ trên mọi trang đổi ngay. Ghi chú của bạn và câu AI trả lời thì giữ nguyên.")}>
        <div className="tabs set-pick" role="group" aria-label={t("Ngôn ngữ")}>
          {LANGS.map(([id, name]) => (
            <button key={id} type="button" aria-pressed={(settings.lang ?? "vi") === id} onClick={() => change({ lang: id }, "look")}>{name}</button>
          ))}
        </div>
      </Section>

      <Section title={t("Nền")} about={t("Trang Bản đồ luôn tối.")}>
        <div className="tabs set-pick" role="group" aria-label={t("Nền")}>
          <button type="button" aria-pressed={settings.theme === "dark"} onClick={() => change({ theme: "dark" }, "look")}>{t("Tối")}</button>
          <button type="button" aria-pressed={settings.theme === "light"} onClick={() => change({ theme: "light" }, "look")}>{t("Sáng")}</button>
        </div>
        <Message note={notes["look"]} />
      </Section>

      <Section title={t("Nối AI")} about={t("Nối tài khoản AI bạn đang có. AI đọc link, tóm tắt và chọn chỗ cho từng mục. Câu hỏi đi thẳng từ máy bạn tới hãng AI, không qua máy chủ nào khác. Mỗi câu gửi kèm tên các nhánh trong bộ não, riêng lúc hỏi về bộ não thì gửi cả danh sách task.")}>
        <Connections />
      </Section>

      <Section title={t("Thứ tự hỏi")} about={t("App đi từ trên xuống, AI nào trả lời được thì dừng ở đó.")}>
        <ol className="set-order">
          {order.map((o, i) => (
            <li key={o.id}>
              <span className={"set-when" + (i === 0 ? " is-first" : "")}>{orderWord(i)}</span>
              <span className="set-name">{o.name}</span>
              <span className="set-detail">{o.detail}</span>
              {i > 0 && o.id !== "words" && <button type="button" className="ghost" onClick={() => change({ aiFirst: o.id }, "order")} aria-label={t("Hỏi {0} trước", o.name)}>{t("Hỏi trước")}</button>}
            </li>
          ))}
        </ol>
        <Message note={notes["order"]} />
      </Section>

      <Section title={t("Đồng bộ giữa các máy")} about={CLOUD_READY ? t("Đăng nhập cùng một tài khoản trên các máy để ghi chú giống nhau.") : t("Ghi chú nằm trên Supabase của bạn. Anon key là key công khai, an toàn khi bảng đã bật RLS như trong file supabase/schema.sql.")}>
        <Account />
      </Section>

      <details className="set-more" open={advanced}>
        <summary><Icon name="chevronRight" />{t("Nâng cao: dùng key riêng và model tự gắn")}</summary>

        <Section title={t("Key Claude")} about={t("Lấy key ở console.anthropic.com. Gọi qua API tính tiền theo token trên tài khoản API, tách khỏi gói Claude Pro. Gợi ý lúc gõ dùng từ khoá nên không tốn token.")}>
          <form className="set-key" onSubmit={saveClaudeKey} autoComplete="off">
            <Field label={t("API key Claude")} state={{ on: hasKey["claude"], text: hasKey["claude"] ? t("đã lưu") : t("chưa có") }}>
              <input className="field" type="password" value={claudeKey} onChange={(e) => setClaudeKey(e.target.value)} placeholder={t("sk-ant-... (để trống rồi lưu = xoá key)")} autoComplete="new-password" spellCheck={false} />
            </Field>
            <button className="pri" type="submit" disabled={!desktop}>{t("Lưu key")}</button>
            <button type="button" disabled={!hasKey["claude"]} onClick={() => testProvider("claude")}>{t("Thử kết nối")}</button>
          </form>
          <Message note={notes["claude"]} />
          <div className="fm-grid">
            <Field label="Model">
              <select className="field" value={settings.claudeModel} onChange={(e) => change({ claudeModel: e.target.value }, "claude")}>
                {!CLAUDE_MODELS.some(([id]) => id === settings.claudeModel) && <option value={settings.claudeModel}>{settings.claudeModel}</option>}
                {CLAUDE_MODELS.map(([id, label]) => <option key={id} value={id}>{t(label)}</option>)}
              </select>
            </Field>
            <Field label={t("Mức suy nghĩ")}>
              <EffortSelect provider="claude" name="Claude" onError={(err) => fail("claude", err)} />
            </Field>
            <Field label={t("Số token trả lời tối đa, từ 100 đến 4000, chưa tính phần suy nghĩ")}>
              <TokenInput value={settings.maxTokens} onSave={(maxTokens) => change({ maxTokens }, "claude")} />
            </Field>
          </div>
        </Section>

        <Section title={t("Model khác")} about={t("Mọi nơi có API kiểu OpenAI, kể cả model chạy trên máy bằng Ollama. Đánh dấu dự phòng thì app thử model đó khi các AI ở trên lỗi.")}>
          {settings.models.length > 0 && (
            <ul className="set-models">
              {settings.models.map((m) => (
                <li key={m.id}>
                  <div className="set-model">
                    <span className="set-name">{m.name}</span>
                    <span className="set-detail">
                      {m.model}
                      <span className={"fm-state" + (hasKey[m.id] ? " is-on" : "")}>{hasKey[m.id] ? t("key đã lưu") : needsKey(m) ? t("chưa có key") : t("không cần key")}</span>
                    </span>
                  </div>
                  <EffortSelect provider={m.id} name={m.name} onError={(err) => fail(m.id, err)} />
                  <label className="set-check"><input type="checkbox" checked={m.useAsFallback} onChange={() => toggleFallback(m)} aria-label={t("Dùng {0} làm dự phòng", m.name)} />{t("dự phòng")}</label>
                  <div className="set-row-act">
                    <button type="button" className="ghost" aria-label={t("Thử {0}", m.name)} onClick={() => testProvider(m.id)}>{t("Thử")}</button>
                    <button type="button" className="ghost" aria-label={t("Xoá {0}", m.name)} onClick={() => removeModel(m)}>{t("Xoá")}</button>
                  </div>
                  <Message note={notes[m.id]} />
                </li>
              ))}
            </ul>
          )}
          <form onSubmit={addModel} autoComplete="off">
            <h3>{t("Thêm model")}</h3>
            <div className="fm-grid">
              <Field label={t("Nhà cung cấp")}>
                <select className="field" value={preset} onChange={(e) => pickPreset(Number(e.target.value))}>
                  {PRESETS.map((p, i) => <option key={p.name} value={i}>{t(p.name)}</option>)}
                </select>
              </Field>
              <Field label={t("Tên hiển thị")}><input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
              <Field label={t("Địa chỉ API")} wide><input className="field" value={form.baseUrl} onChange={(e) => setForm({ ...form, baseUrl: e.target.value })} placeholder="https://..." spellCheck={false} /></Field>
              <Field label={t("Tên model")}><input className="field" value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} spellCheck={false} /></Field>
              <Field label="API key"><input className="field" type="password" value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} autoComplete="new-password" spellCheck={false} placeholder={t("Ollama thì để trống")} /></Field>
            </div>
            <div className="fm-act">
              <button type="submit" disabled={!desktop}><Icon name="plus" />{t("Thêm model")}</button>
              <label className="set-check"><input type="checkbox" checked={form.fallback} onChange={(e) => setForm({ ...form, fallback: e.target.checked })} />{t("Dùng làm dự phòng")}</label>
            </div>
          </form>
          <Message note={notes["add"]} />
        </Section>
      </details>

      <Section title={t("Dữ liệu trên máy này")} about={t("Trên Windows, dữ liệu nằm trong thư mục data cạnh file app (bạn cài vào ổ D: thì nằm trên D:). Đặt biến môi trường KENYA_DATA_DIR để đổi chỗ khác.")}>
        <dl className="set-folder">
          <dt>{t("Đang lưu ở")}</dt>
          <dd>{folder || "…"}</dd>
        </dl>
        <p className="fm-hint">{t("Xuất hoặc nhập toàn bộ dữ liệu bằng JSON ở cuối trang Sửa.")}</p>
      </Section>
    </section>
  );
}
