// Đổi cài đặt và báo kết quả ngay tại chỗ vừa bấm. Mỗi mục của trang Settings gọi một lần và giữ dòng báo của riêng nó.

import { useState } from "react";
import type { Note } from "../../core/ui/Form";
import { aiChat } from "../../core/backend";
import { t } from "../../core/i18n";
import { errorText } from "../../core/routing";
import { useStore } from "../../core/store";
import type { Settings } from "../../core/types";

export function useChange() {
  const { settings, updateSettings } = useStore();
  const [note, setNote] = useState<Note>();

  const say = (tone: Note["tone"], text: string) => setNote({ tone, text });
  const fail = (err: unknown) => say("error", t("Lỗi: {0}", errorText(err)));
  const change = (patch: Partial<Settings>) => updateSettings({ ...settings, ...patch }).catch(fail);

  /** Gửi một câu ngắn để thử key và model có chạy không. */
  const tryProvider = async (provider: string) => {
    say("busy", t("Đang thử…"));
    try {
      const reply = await aiChat({ provider, system: "Trả lời đúng một từ.", prompt: "Nói 'ok'.", maxTokens: 20 });
      say("ok", t("Chạy được ({0}): {1}", reply.model, reply.text.slice(0, 40)));
    } catch (err) {
      fail(err);
    }
  };

  return { settings, note, say, fail, change, tryProvider };
}
