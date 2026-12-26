// Cầu nối giữa giao diện và lõi Rust.
// Trong app Tauri, mọi hàm gọi sang Rust bằng invoke().
// Khi mở bằng trình duyệt (npm run dev hoặc bản PWA cho iPhone), dữ liệu nằm trong
// localStorage và các việc cần Rust (gọi AI, đọc link, đồng bộ) báo là chưa có.

import { t } from "./i18n";
import { invoke } from "@tauri-apps/api/core";
import type { ConnectionId, FetchedPaper, Item, Paper, PaperAsk, Settings } from "./types";
import { guessTokens, recordUsage } from "./usage";

/** Một dòng trong bảng items của SQLite. */
interface StoredItem {
  id: string;
  kind: string;
  data: Item;
  updated_at: number;
}

export interface AiRequest {
  provider: string; // "claude", tên một cách nối, hoặc id của model tự gắn
  system: string;
  prompt: string;
  maxTokens: number;
}

export interface AiReply {
  text: string;
  model: string;
  tokens?: number; // số token đã tốn, khi nhà cung cấp có báo
}

/** Tình trạng một cách nối AI. */
export interface AiStatus {
  id: ConnectionId;
  connected: boolean;
  account: string; // email hoặc tên gói, trống nếu không biết
  remembered: string; // tài khoản lần trước, khi đang ngắt
}

export interface AiConnected {
  state: "connected" | "missing" | "signed_out";
  account: string;
  first: boolean; // lần đầu tài khoản này nối với app
}

export interface ModelChoice {
  id: string;
  name: string;
}

export interface LinkInfo {
  url: string;
  title: string;
  description: string;
  site: string;
  snippet: string;
}

export interface SyncReport {
  pushed: number;
  pulled: number;
  at: number;
}

export const DEFAULT_SETTINGS: Settings = {
  claudeModel: "claude-sonnet-5-5",
  maxTokens: 600,
  models: [],
  connectionModels: {},
  efforts: {},
  aiFirst: "",
  supabaseUrl: "",
  supabaseAnonKey: "",
  syncEmail: "",
  theme: "dark",
  welcomed: false,
};

/** Kiểm tra có đang chạy trong app Tauri không (trình duyệt thường thì không). */
export function isTauri(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

const LS_ITEMS = "kw-items-v1";
const LS_SETTINGS = "kw-settings-v1";
const LS_PAPERS = "kw-papers-v1";

/** Đọc toàn bộ item đã lưu. Trả về null nếu máy chưa có dữ liệu (lần mở đầu). */
export async function loadItems(): Promise<Item[] | null> {
  if (isTauri()) {
    const rows = await invoke<StoredItem[]>("items_list");
    return rows.length ? rows.map((r) => r.data) : null;
  }
  const raw = localStorage.getItem(LS_ITEMS);
  return raw ? (JSON.parse(raw) as Item[]) : null;
}

/** Lưu (thêm hoặc sửa) một hay nhiều item. */
export async function saveItems(items: Item[], allItems: Item[]): Promise<void> {
  if (isTauri()) {
    await invoke("items_save", { items: items.map((it) => ({ id: it.id, kind: it.kind, data: it })) });
    return;
  }
  localStorage.setItem(LS_ITEMS, JSON.stringify(allItems));
}

/** Xoá item theo id. Trong SQLite chỉ đánh dấu xoá để máy khác cũng biết mà xoá theo. */
export async function deleteItems(ids: string[], allItems: Item[]): Promise<void> {
  if (isTauri()) {
    await invoke("items_delete", { ids });
    return;
  }
  localStorage.setItem(LS_ITEMS, JSON.stringify(allItems));
}

/**
 * Thay toàn bộ dữ liệu, dùng khi nạp dữ liệu mẫu hoặc nhập JSON.
 * `sample` là dữ liệu mẫu của lần mở đầu: nó phải nhường mọi bản đồng bộ về sau, vì chưa ai sửa gì ở đó.
 */
export async function replaceAllItems(items: Item[], sample = false): Promise<void> {
  if (isTauri()) {
    await invoke("items_replace_all", { items: items.map((it) => ({ id: it.id, kind: it.kind, data: it })), sample });
    return;
  }
  localStorage.setItem(LS_ITEMS, JSON.stringify(items));
}

/** Đọc cài đặt, gộp với mặc định để thiếu trường nào cũng không lỗi. */
export async function loadSettings(): Promise<Settings> {
  let saved: Partial<Settings> = {};
  if (isTauri()) saved = (await invoke<Partial<Settings> | null>("settings_get")) ?? {};
  else saved = JSON.parse(localStorage.getItem(LS_SETTINGS) || "{}");
  return { ...DEFAULT_SETTINGS, ...saved };
}

/** Lưu cài đặt (không chứa key API). */
export async function saveSettings(settings: Settings): Promise<void> {
  if (isTauri()) await invoke("settings_save", { settings });
  else localStorage.setItem(LS_SETTINGS, JSON.stringify(settings));
}

/** Lưu một key bí mật (key API, mật khẩu đồng bộ) vào máy. Giao diện không đọc lại được key. */
export async function setSecret(name: string, value: string): Promise<void> {
  requireTauri("Lưu key");
  await invoke("secret_set", { name, value });
}

/** Hỏi xem những key nào đã được lưu, trả về { tên: true/false }. */
export async function secretStatus(names: string[]): Promise<Record<string, boolean>> {
  if (!isTauri()) return Object.fromEntries(names.map((n) => [n, false]));
  return invoke("secret_status", { names });
}

/** Gửi một câu hỏi tới một AI, qua lõi Rust (Rust giữ key và token). */
export async function aiChat(req: AiRequest): Promise<AiReply> {
  requireTauri("Gọi AI");
  const reply = await invoke<AiReply>("ai_chat", { req });
  recordUsage(req.provider, reply.tokens, guessTokens(req.system ?? "", req.prompt, reply.text), reply.model);
  return reply;
}

/** Thôi chờ câu trả lời, tắt chương trình AI đang chạy trên máy nếu có. */
export async function aiStop(): Promise<void> {
  if (isTauri()) await invoke("ai_stop");
}

/** Tình trạng các cách nối AI. Trong trình duyệt thì chưa có cái nào. */
export async function aiStatus(): Promise<AiStatus[]> {
  return isTauri() ? invoke("ai_status") : [];
}

/** Nối một AI. Với ChatGPT và OpenRouter, hàm này chờ tới khi đăng nhập xong trên trình duyệt. */
export async function aiConnect(id: ConnectionId, other = false): Promise<AiConnected> {
  requireTauri("Nối AI");
  return invoke("ai_connect", { id, other });
}

/** Thôi chờ đăng nhập. */
export async function aiConnectCancel(): Promise<void> {
  if (isTauri()) await invoke("ai_connect_cancel");
}

/** Mở cửa sổ đăng nhập của Claude Code hoặc Antigravity. */
export async function aiCliLogin(id: ConnectionId): Promise<void> {
  requireTauri("Nối AI");
  await invoke("ai_cli_login", { id });
}

/** Ngắt nối. Trả về lời nhắc, trống nếu không còn gì phải làm. */
export async function aiDisconnect(id: ConnectionId): Promise<string> {
  requireTauri("Nối AI");
  return invoke("ai_disconnect", { id });
}

/** Các model chọn được của một cách nối. */
export async function aiModels(id: ConnectionId): Promise<ModelChoice[]> {
  requireTauri("Nối AI");
  return invoke("ai_models", { id });
}

/** Nhờ Rust tải trang và lấy tiêu đề, mô tả, một đoạn chữ đầu trang. */
export async function readLink(url: string): Promise<LinkInfo> {
  requireTauri("Đọc link");
  return invoke<LinkInfo>("link_read", { url });
}

/** Các paper đang giữ và lúc cập nhật xong gần nhất (mili giây, 0 là chưa lần nào). */
export interface PaperStore {
  papers: unknown[]; // dữ liệu đã lưu có thể từ bản app khác, nơi dùng phải kiểm lại từng paper
  at: number;
}

/** Đọc bảng tin paper đã lưu. */
export async function loadPapers(): Promise<PaperStore> {
  if (isTauri()) return invoke<PaperStore>("papers_list");
  try {
    const saved = JSON.parse(localStorage.getItem(LS_PAPERS) || "null");
    return { papers: Array.isArray(saved?.papers) ? saved.papers : [], at: Number(saved?.at) || 0 };
  } catch {
    return { papers: [], at: 0 };
  }
}

/** Nhờ Rust hỏi một nguồn (Hugging Face hoặc arXiv) và đọc các paper trong câu trả lời. Chưa lưu gì. */
export async function fetchPapers(what: PaperAsk): Promise<FetchedPaper[]> {
  requireTauri("Lấy paper mới");
  return invoke<FetchedPaper[]>("papers_fetch", { what });
}

/**
 * Lưu các paper mới hoặc vừa đổi, bỏ các mã trong `gone`. `at` là lúc vừa cập nhật xong, null là giữ mốc cũ.
 * `all` là cả danh sách sau khi đổi: bản trình duyệt lưu nguyên nó.
 */
export async function savePapers(changed: Paper[], gone: string[], at: number | null, all: { papers: Paper[]; at: number }): Promise<void> {
  if (isTauri()) await invoke("papers_save", { papers: changed, gone, at });
  else localStorage.setItem(LS_PAPERS, JSON.stringify(all));
}

/** Đăng nhập Supabase để đồng bộ. Mật khẩu chỉ dùng một lần, máy giữ token làm mới. */
export async function syncSignIn(email: string, password: string): Promise<void> {
  requireTauri("Đồng bộ");
  await invoke("sync_sign_in", { email, password });
}

/** Tạo tài khoản đồng bộ. Trả về false nếu phải bấm link trong email trước khi đăng nhập. */
export async function syncSignUp(email: string, password: string): Promise<boolean> {
  requireTauri("Đồng bộ");
  return invoke("sync_sign_up", { email, password });
}

/** Đăng xuất trên máy này. Ghi chú trên máy vẫn còn. */
export async function syncSignOut(): Promise<void> {
  requireTauri("Đồng bộ");
  await invoke("sync_sign_out");
}

/** Đẩy thay đổi lên Supabase và kéo thay đổi từ máy khác về. */
export async function syncNow(): Promise<SyncReport> {
  requireTauri("Đồng bộ");
  return invoke<SyncReport>("sync_now");
}

/** Cho biết thư mục dữ liệu app đang dùng, để bạn biết nó nằm ổ nào. */
export async function dataDir(): Promise<string> {
  if (!isTauri()) return t("localStorage của trình duyệt");
  return invoke<string>("data_dir");
}

/** Mở link bằng trình duyệt mặc định của máy. */
export async function openExternal(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  if (isTauri()) await invoke("open_url", { url });
  else window.open(url, "_blank", "noopener");
}

/** Hiện một thông báo của hệ điều hành. Windows bỏ im lặng thông báo của app không có trong Start Menu, không có lỗi nào trả về. */
export async function showNotice(title: string, body: string): Promise<void> {
  if (isTauri()) await invoke("plugin:notification|notify", { options: { title, body } });
}

/** Báo lỗi dễ hiểu khi tính năng cần lõi Rust mà đang chạy trong trình duyệt. */
function requireTauri(what: string): void {
  if (!isTauri()) throw new Error(t("{0} chỉ chạy trong app cài trên máy, bản trình duyệt chưa có.", t(what)));
}
