// Các AI trả lời được trong app và thứ tự hỏi.
// Có ba loại: nối bằng tài khoản (ChatGPT, Claude Code, Gemini, OpenRouter), key Claude, và model tự gắn.
// Cách nối nào được bật là do edition.json, lõi Rust cũng đọc đúng file đó.

import { t } from "./i18n";
import edition from "../../edition.json";
import type { ConnectionId, Effort, ModelConfig, Settings } from "./types";

export interface Connection {
  id: ConnectionId;
  title: string; // tên hãng, để nhận ra nhanh
  name: string; // tên thứ thật sự trả lời
  about: string;
  /** Gói đã trả tiền hằng tháng, hỏi thêm không mất thêm tiền. */
  plan: boolean;
  /** Dùng chương trình cài trên máy. Không có là đăng nhập qua trình duyệt. */
  program?: { name: string; install: string };
}

const ALL: Connection[] = [
  { id: "chatgpt", title: "ChatGPT", name: "ChatGPT", plan: true, about: "Dùng gói ChatGPT Plus hoặc Pro của bạn." },
  { id: "claude_code", title: "Claude", name: "Claude Code", plan: true, about: "Dùng gói Claude Pro hoặc Max, qua Claude Code đã cài trên máy này.", program: { name: "Claude Code", install: "https://code.claude.com/docs/en/setup" } },
  { id: "antigravity", title: "Gemini", name: "Gemini", plan: true, about: "Dùng tài khoản Google, qua Antigravity CLI đã cài trên máy này.", program: { name: "Antigravity CLI", install: "https://antigravity.google/docs/cli/install" } },
  { id: "openrouter", title: "OpenRouter", name: "OpenRouter", plan: false, about: "Một tài khoản cho hàng trăm model, trả tiền theo lượt dùng." },
];

export const CONNECTIONS = ALL.filter((c) => edition.connections.includes(c.id));

/** Bản này đã có sẵn máy chủ tài khoản, người dùng không phải tự nhập địa chỉ. */
export const CLOUD_READY = edition.cloudUrl !== "";

/** Chỗ xem và chỉnh lượt dùng gói ChatGPT, OpenAI yêu cầu app phải có link này. */
export const CHATGPT_USAGE = "https://chatgpt.com/settings/usage";

/** Các mức suy nghĩ chọn được. Lõi Rust đọc đúng ba tên này, xem effort.rs. */
export const EFFORTS: { id: Effort; name: string }[] = [
  { id: "low", name: "Low (nhanh, ít tốn)" },
  { id: "medium", name: "Medium (cân bằng)" },
  { id: "high", name: "High (kỹ, tốn hơn)" },
];

/** Mức suy nghĩ đang dùng cho một AI. Chưa chọn, hoặc giá trị lạ từ bản khác, thì là Medium. */
export const effortOf = (settings: Settings, provider: string): Effort => EFFORTS.find((e) => e.id === settings.efforts[provider])?.id ?? "medium";

/** Một AI có thể trả lời. `id` là giá trị gửi xuống lõi Rust. */
export interface Provider {
  id: string;
  name: string;
  detail: string;
}

type Keys = Record<string, boolean>;

/** Địa chỉ http:// là model chạy trong nhà (Ollama trên máy hoặc máy khác cùng mạng), không cần key. */
export const needsKey = (m: ModelConfig): boolean => !/^http:\/\//i.test(m.baseUrl);

/** Model đã chọn cho một cách nối, trống là tự chọn. Bản trước lưu mã model Gemini kèm mức suy nghĩ ở đuôi, giờ mức đó có ô chọn riêng. */
export function modelOf(settings: Settings, id: ConnectionId): string {
  const saved = settings.connectionModels[id] ?? "";
  return id === "antigravity" ? saved.replace(/-(none|low|medium|high|xhigh|max)$/, "") : saved;
}

const connected = (settings: Settings, hasKey: Keys, plan: boolean): Provider[] =>
  CONNECTIONS.filter((c) => c.plan === plan && hasKey[c.id]).map((c) => ({ id: c.id, name: c.name, detail: modelOf(settings, c.id) || t("tự chọn model") }));

const claudeKey = (settings: Settings, hasKey: Keys): Provider[] => (hasKey["claude"] ? [{ id: "claude", name: "Claude", detail: settings.claudeModel }] : []);

const custom = (m: ModelConfig): Provider => ({ id: m.id, name: m.name, detail: m.model });

/** Mọi AI hỏi được ngay lúc này. */
export function readyProviders(settings: Settings, hasKey: Keys): Provider[] {
  return [
    ...connected(settings, hasKey, true),
    ...claudeKey(settings, hasKey),
    ...connected(settings, hasKey, false),
    ...settings.models.filter((m) => hasKey[m.id] || !needsKey(m)).map(custom),
  ];
}

/**
 * Thứ tự app hỏi khi xếp chỗ: gói đã trả tiền trước, rồi tới thứ tính tiền theo lượt,
 * cuối cùng là các model được đánh dấu dự phòng. AI người dùng chọn "dùng trước" thì lên đầu.
 */
export function providerOrder(settings: Settings, hasKey: Keys): Provider[] {
  const order = [
    ...connected(settings, hasKey, true),
    ...claudeKey(settings, hasKey),
    ...connected(settings, hasKey, false),
    ...settings.models.filter((m) => m.useAsFallback).map(custom),
  ];
  const first = order.find((p) => p.id === settings.aiFirst);
  return first ? [first, ...order.filter((p) => p !== first)] : order;
}

/** Có AI nào để xếp chỗ không. Không có thì app đoán bằng từ khoá, khỏi hỏi cho mất công. */
export function hasAi(settings: Settings, hasKey: Keys): boolean {
  const ready = new Set(readyProviders(settings, hasKey).map((p) => p.id));
  return providerOrder(settings, hasKey).some((p) => ready.has(p.id));
}
