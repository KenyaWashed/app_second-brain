// Settings, mục AI, phần nâng cao: các model tự gắn qua API kiểu OpenAI.

import { useEffect, useState, type FormEvent } from "react";
import { ask } from "../../core/ui/Confirm";
import EffortSelect from "../../core/ui/Effort";
import { Field, Message } from "../../core/ui/Form";
import Icon from "../../core/ui/Icon";
import { isTauri, setSecret } from "../../core/backend";
import { needsKey } from "../../core/connections";
import { t } from "../../core/i18n";
import { newId, useStore } from "../../core/store";
import type { ModelConfig } from "../../core/types";
import Section from "./Section";
import { useChange } from "./useChange";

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

export default function CustomModels() {
  const { updateSettings, refreshKeys } = useStore();
  const { settings, note, say, fail } = useChange();
  const [preset, setPreset] = useState(0);
  const [form, setForm] = useState({ ...PRESETS[0], key: "", fallback: true });

  // Danh sách model đổi thì hỏi lại key nào đã lưu. Phải chờ tới đây vì ngay lúc thêm, kho dữ liệu chưa biết id của model mới.
  const modelIds = settings.models.map((m) => m.id).join();
  useEffect(() => {
    void refreshKeys().catch((err) => console.warn("[ai] không đọc được trạng thái key:", err));
  }, [modelIds]);

  const pickPreset = (index: number) => {
    setPreset(index);
    setForm((f) => ({ ...f, ...PRESETS[index] }));
  };

  // Cấu hình lưu trong cài đặt, key lưu riêng trong máy.
  const addModel = async (e: FormEvent) => {
    e.preventDefault();
    const baseUrl = form.baseUrl.trim().replace(/\/+$/, "");
    if (!/^https?:\/\//.test(baseUrl) || !form.model.trim()) return say("error", t("Cần địa chỉ API bắt đầu bằng http(s):// và tên model."));
    const model: ModelConfig = { id: newId("m"), name: form.name.trim() || form.model.trim(), baseUrl, model: form.model.trim(), useAsFallback: form.fallback };
    try {
      if (form.key.trim()) await setSecret(model.id, form.key.trim());
      await updateSettings({ ...settings, models: [...settings.models, model] });
      setForm((f) => ({ ...f, key: "" }));
      say("ok", t("Đã thêm {0}.", model.name));
    } catch (err) {
      fail(err);
    }
  };

  // Xoá model kéo theo xoá key của nó và không hoàn tác được, nên hỏi trước.
  const removeModel = async (model: ModelConfig) => {
    if (!(await ask({ title: t("Xoá model {0}?", model.name), detail: t("Key của nó trên máy này cũng bị xoá."), ok: t("Xoá model") }))) return;
    try {
      const { [model.id]: _, ...efforts } = settings.efforts;
      await updateSettings({ ...settings, efforts, models: settings.models.filter((m) => m.id !== model.id) });
      if (isTauri()) await setSecret(model.id, "");
      say("ok", t("Đã xoá {0}.", model.name));
    } catch (err) {
      fail(err);
    }
  };

  return (
    <Section title={t("Model khác")} about={t("Mọi nơi có API kiểu OpenAI, kể cả model chạy trên máy bằng Ollama. Đánh dấu dự phòng thì app thử model đó khi các AI ở trên lỗi.")}>
      {settings.models.length > 0 && (
        <ul className="set-models">
          {settings.models.map((m) => <ModelRow key={m.id} model={m} onRemove={() => removeModel(m)} />)}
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
          <button type="submit" disabled={!isTauri()}><Icon name="plus" />{t("Thêm model")}</button>
          <label className="set-check"><input type="checkbox" checked={form.fallback} onChange={(e) => setForm({ ...form, fallback: e.target.checked })} />{t("Dùng làm dự phòng")}</label>
        </div>
      </form>
      <Message note={note} />
    </Section>
  );
}

function ModelRow({ model, onRemove }: { model: ModelConfig; onRemove: () => void }) {
  const { hasKey } = useStore();
  const { settings, note, fail, change, tryProvider } = useChange();
  const saved = hasKey[model.id];
  const toggleFallback = () => change({ models: settings.models.map((m) => (m.id === model.id ? { ...m, useAsFallback: !m.useAsFallback } : m)) });

  return (
    <li>
      <div className="set-model">
        <span className="set-name">{model.name}</span>
        <span className="set-detail">
          {model.model}
          <span className={"fm-state" + (saved ? " is-on" : "")}>{saved ? t("key đã lưu") : needsKey(model) ? t("chưa có key") : t("không cần key")}</span>
        </span>
      </div>
      <EffortSelect provider={model.id} name={model.name} onError={fail} />
      <label className="set-check"><input type="checkbox" checked={model.useAsFallback} onChange={toggleFallback} aria-label={t("Dùng {0} làm dự phòng", model.name)} />{t("dự phòng")}</label>
      <div className="set-row-act">
        <button type="button" className="ghost" aria-label={t("Thử {0}", model.name)} onClick={() => tryProvider(model.id)}>{t("Thử")}</button>
        <button type="button" className="ghost" aria-label={t("Xoá {0}", model.name)} onClick={onRemove}>{t("Xoá")}</button>
      </div>
      <Message note={note} />
    </li>
  );
}
