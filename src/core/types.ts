// Các kiểu dữ liệu chính của bộ não. Mỗi thứ (nhánh, nhóm, nút, tin) là một "item"
// lưu thành một dòng trong SQLite, nên đồng bộ từng dòng một giữa các máy.

export type ItemKind = "branch" | "group" | "node" | "news";

/** Phần chung của mọi item. */
interface ItemBase {
  id: string;
  /** Mục của bộ não mẫu, chưa ai sửa. Xem seed.ts. */
  sample?: true;
}

/** Nhánh lớn quanh tên bộ não, ví dụ Work, Study, Health. */
export interface Branch extends ItemBase {
  kind: "branch";
  name: string;
  meaning: string;
  color: number; // chỉ số trong BRANCH_SHAPES (giữ tên cũ để dữ liệu đã lưu và đã đồng bộ vẫn đọc được)
  keywords: string[];
  order: number;
}

/** Nhóm con bên trong một nhánh, ví dụ Study › Reading. */
export interface Group extends ItemBase {
  kind: "group";
  branchId: string;
  name: string;
  keywords: string[];
  deploy?: "đã deploy" | "chưa deploy" | null;
  url?: string;
}

/** 0 = chưa làm, 1 = đang làm, 2 = xong */
export type NodeStatus = 0 | 1 | 2;

/** Một việc hoặc ý tưởng, là lá của cây. */
export interface BrainNode extends ItemBase {
  kind: "node";
  branchId: string;
  groupId: string | null;
  text: string;
  type: "Việc" | "Ý tưởng";
  status: NodeStatus;
  due?: string; // deadline, ngày dạng "2026-12-30". Đọc qua dueOf trong dates.ts, vì giá trị từ nơi khác tới có thể hỏng
  url?: string;
  summary?: string;
  tags?: string[];
}

export type Topic = "Paper" | "Tin tức" | "Khác";

/** Một bài cần đọc trong News. */
export interface NewsItem extends ItemBase {
  kind: "news";
  title: string;
  topic: Topic;
  minutes: number;
  source: string;
  url?: string;
  summary?: string;
  tags?: string[];
  read: boolean;
}

export type Item = Branch | Group | BrainNode | NewsItem;

/** Paper vào bảng tin bằng đường nào: danh sách mỗi ngày của Hugging Face, hay tìm theo chủ đề trên arXiv. */
export type PaperSource = "daily" | "slm" | "merge";

/** Nhãn AI gắn khi tóm tắt: hai chủ đề, và "mine" là hợp hướng nghiên cứu của người dùng. */
export type PaperLabel = "slm" | "merge" | "mine";

/**
 * Một paper trong bảng tin của trang News. Không phải item của bộ não: không lên bản đồ, không đồng bộ,
 * nằm ở bảng papers của SQLite (bản trình duyệt: khoá kw-papers-v1). Bấm "Lưu để đọc" thì mới thành một NewsItem.
 */
export interface Paper {
  id: string; // mã arXiv, ví dụ "2612.39604"
  title: string;
  authors: string[]; // vài tác giả đầu, tổng số ở authorCount
  authorCount: number;
  published: string; // ngày đăng, dạng "2026-12-22"
  day: string; // ngày lên Hugging Face Daily Papers. Paper lấy từ arXiv thì là ngày đăng
  summary: string; // tóm tắt tiếng Anh một câu của nguồn, có thể trống
  abstract: string; // phần đầu abstract
  keywords: string[];
  org: string; // nơi làm
  upvotes: number;
  github: string; // link code, có thể trống
  note: string; // ghi chú của tác giả trên arXiv, thường ghi tên hội nghị
  sources: PaperSource[];
  hot: number; // thứ hạng trong danh sách đang hot của Hugging Face, 0 là không nằm trong đó
  noted: boolean; // đã hỏi arXiv về ghi chú chưa, để không hỏi lại mỗi lần cập nhật
  seen: string; // ngày gần nhất (theo UTC) một nguồn còn trả về paper này. Dọn paper cũ tính từ ngày này
  vi?: string; // tóm tắt tiếng Việt do AI viết
  labels?: PaperLabel[];
  why?: string; // vì sao hợp hướng nghiên cứu của người dùng
  by?: string; // AI đã tóm tắt
  tries?: number; // số lần đã gửi cho AI mà không nhận lại tóm tắt. Nhiều quá thì thôi, khỏi tốn token mãi
}

/** Paper như lõi Rust đọc được từ nguồn, chưa có phần app thêm vào. */
export type FetchedPaper = Pick<Paper, "id" | "title" | "authors" | "authorCount" | "published" | "day" | "summary" | "abstract" | "keywords" | "org" | "upvotes" | "github" | "note">;

/** Hỏi nguồn nào. Lõi Rust đọc đúng các tên này, xem src-tauri/src/modules/papers/service.rs. */
export type PaperAsk = { kind: "daily"; day: string } | { kind: "hot" } | { kind: "topic"; topic: "slm" | "merge" } | { kind: "notes"; ids: string[] };

/** Cài đặt của bảng tin paper. */
export interface PaperPrefs {
  auto: boolean; // tự cập nhật lúc mở app và 3 giờ một lần
  ai: boolean; // tự nhờ AI đang nối tóm tắt bằng tiếng Việt
  focus: string; // hướng nghiên cứu người dùng tự ghi. Trống là lấy từ nhánh Research
}

/** Toàn bộ bộ não đã tách theo loại, cho giao diện dễ dùng. */
export interface Brain {
  branches: Branch[];
  groups: Group[];
  nodes: BrainNode[];
  news: NewsItem[];
}

/** Một model gọi qua API kiểu OpenAI mà người dùng tự gắn. */
export interface ModelConfig {
  id: string;
  name: string;
  baseUrl: string;
  model: string;
  useAsFallback: boolean;
}

/** Các cách nối AI bằng tài khoản. Lõi Rust và bảng secrets dùng đúng các tên này. */
export type ConnectionId = "chatgpt" | "claude_code" | "antigravity" | "openrouter";

/** Mức suy nghĩ của AI. Nghĩ kỹ hơn thì chậm hơn và tốn token hơn. */
export type Effort = "low" | "medium" | "high";

/** Công tắc của trợ lý ở Dashboard. */
export interface AssistantPrefs {
  days: boolean; // task hôm nay, ngày mai và trong 7 ngày tới
  late: boolean; // task quá hạn
  trips: boolean; // nhắc đặt vé
  toast: boolean; // thông báo của Windows mỗi sáng
}

/** Cài đặt app. Key API không nằm ở đây, chúng nằm riêng trong bảng secrets ở máy. */
export interface Settings {
  claudeModel: string;
  maxTokens: number;
  models: ModelConfig[];
  /** Model đã chọn cho từng cách nối. Thiếu hoặc trống là để tự chọn. */
  connectionModels: Partial<Record<ConnectionId, string>>;
  /** Mức suy nghĩ theo từng AI: tên cách nối, "claude", hoặc id của model tự gắn. Thiếu là "medium". */
  efforts: Record<string, Effort>;
  /** AI được hỏi trước. Trống là theo thứ tự có sẵn, xem connections.ts. */
  aiFirst: string;
  supabaseUrl: string;
  supabaseAnonKey: string;
  syncEmail: string;
  theme: "dark" | "light";
  /** Ngôn ngữ của giao diện. Bản cài đặt cũ không có, thiếu là tiếng Việt. Đọc qua t() trong i18n.ts. */
  lang?: "vi" | "en";
  /** Đã xem trang giới thiệu. */
  welcomed: boolean;
  /** Tên bộ não. Trống là tên chung, thiếu là máy chưa từng đặt. Đọc qua brainNameOf trong brainName.ts. */
  brainName?: string;
  /** Máy này đã nạp bộ não mẫu hoặc đã từng có dữ liệu, nên không tự nạp mẫu nữa. */
  seeded?: boolean;
  /** Bảng tin paper. Bản cài đặt cũ không có, đọc qua paperPrefs trong src/modules/news/papers.ts. */
  papers?: Partial<PaperPrefs>;
  /** Công tắc của trợ lý. Đọc qua assistantPrefs trong helpers.ts. */
  assistant?: Partial<AssistantPrefs>;
}

/** Kết quả AI hoặc từ khoá đoán xem một mục nên nằm ở đâu. */
export interface RouteResult {
  target: "node" | "news";
  branchId?: string;
  groupName?: string | null;
  topic?: Topic;
  title: string;
  type: "Việc" | "Ý tưởng";
  deploy?: "đã deploy" | "chưa deploy" | null;
  due?: string; // deadline người dùng đặt trong thẻ nháp
  confidence: number;
  why: string;
  url?: string;
  source?: string;
  summary?: string;
  tags?: string[];
  by: string; // ai đã xếp: "Claude", tên model khác, hoặc "từ khoá"
}

export const TOPICS: Topic[] = ["Paper", "Tin tức", "Khác"];

/** Hình của một nhánh: số góc, và cạnh thẳng hay cong mềm. */
export interface Shape {
  corners: number;
  round: boolean;
}

/** Mỗi nhánh nhận ra nhau bằng hình, không bằng màu. Bản đồ 3D và mọi trang dùng chung bảng này. */
export const BRANCH_SHAPES: Shape[] = [
  { corners: 6, round: false },
  { corners: 7, round: false },
  { corners: 5, round: true },
  { corners: 4, round: true },
  { corners: 4, round: false },
  { corners: 3, round: true },
  { corners: 3, round: false },
];
export const NEWS_SHAPE: Shape = { corners: 5, round: false };
export const AI_SHAPE: Shape = { corners: 8, round: false };
export const CORE_SHAPE: Shape = { corners: 7, round: true };

/** Dấu trạng thái của một việc trên bản đồ và trong danh sách. */
export type LeafKind = "doing" | "todo" | "done" | "idea";

export const STATUS_LABEL = ["Chưa làm", "Đang làm", "Xong"];
