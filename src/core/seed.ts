// Dữ liệu mẫu cho lần mở app đầu tiên, lấy từ bản giả lập.
// Sau khi app chạy, bạn sửa hết trong tab "Sửa đồ thị" hoặc xoá đi rồi tự thêm.

import type { Branch, BrainNode, Group, Item, NewsItem, Topic } from "./types";

type BranchSeed = { id: string; name: string; meaning: string; color: number; kw: string[]; groups: [string, string[], Group["deploy"]?][] };

const BRANCHES: BranchSeed[] = [
  { id: "job", name: "Job", meaning: "Kolia Phan", color: 4, kw: ["kolia", "họp", "sếp", "báo cáo", "công ty", "khách", "sprint", "chatbot", "cskh", "jira"],
    groups: [["Bot CSKH", ["bot", "cskh", "chatbot"]], ["Báo cáo & họp", ["báo cáo", "họp", "sprint", "sếp"]]] },
  { id: "learn", name: "Learn", meaning: "Kiến thức cần học", color: 5, kw: ["học", "khoá", "khóa", "llmops", "mlops", "docker", "kubernetes", "sách", "fastapi", "system design", "postgres"],
    groups: [["LLMOps", ["llmops", "mlops", "docker", "kubernetes", "ci"]], ["Backend", ["backend", "api", "fastapi", "postgres"]], ["System design", ["system design", "cache", "queue", "hàng đợi"]]] },
  { id: "research", name: "Research", meaning: "Nghiên cứu", color: 0, kw: ["e2d", "boolq", "hrm", "lfm", "merge", "ghép", "seed", "benchmark", "rsi", "trading", "xauusd", "mt5", "backtest", "aqua", "vnese", "naive", "paper"],
    groups: [["E2D", ["e2d", "boolq", "hrm", "lfm", "merge", "ghép", "seed"]], ["Trading RSI", ["rsi", "trading", "xauusd", "mt5", "backtest", "aqua", "vàng"]], ["Vnese naive", ["vnese", "naive", "tiếng việt"]]] },
  { id: "personal", name: "Personal", meaning: "Sản phẩm Kenyawashed", color: 2, kw: ["kenyawashed", "trang", "cloudflare", "deploy", "prompt", "game", "boom", "portfolio", "logo"],
    groups: [["Trang cá nhân", ["trang cá nhân", "portfolio", "learning", "logo"], "đã deploy"], ["Trading", ["trang trading"], "đã deploy"], ["Prompt", ["prompt"], "chưa deploy"], ["Games", ["game", "boom", "maichin"], "chưa deploy"]] },
  { id: "comp", name: "Competitions", meaning: "Cuộc thi", color: 6, kw: ["kaggle", "leaderboard", "submission", "cuộc thi", "vnpt", "hackathon", "challenge"],
    groups: [["Kaggle", ["kaggle", "leaderboard", "submission"]], ["VNPT AI", ["vnpt"]]] },
  { id: "notice", name: "Notices", meaning: "Khóa học & sự kiện", color: 3, kw: ["khóa học", "sự kiện", "meetup", "hội thảo", "webinar", "đăng ký", "học bổng"],
    groups: [["Khóa học", ["khóa học", "khoá học", "học bổng", "course"]], ["Sự kiện", ["sự kiện", "meetup", "hội thảo", "webinar"]]] },
];

// [nhánh, nhóm, nội dung, trạng thái, loại]
const NODES: [string, string, string, 0 | 1 | 2, "Việc" | "Ý tưởng"][] = [
  ["job", "Bot CSKH", "Chuẩn bị demo bot CSKH", 1, "Việc"],
  ["job", "Bot CSKH", "Sửa lỗi API chatbot CSKH", 0, "Việc"],
  ["job", "Báo cáo & họp", "Báo cáo tuần cho sếp", 0, "Việc"],
  ["job", "Báo cáo & họp", "Họp sprint thứ Hai", 2, "Việc"],
  ["learn", "LLMOps", "Học Docker cơ bản", 1, "Việc"],
  ["learn", "LLMOps", "Đọc chương 3 sách MLOps", 0, "Việc"],
  ["learn", "LLMOps", "Dựng pipeline CI cho một model nhỏ", 0, "Ý tưởng"],
  ["learn", "Backend", "Viết API đầu tiên bằng FastAPI", 2, "Việc"],
  ["learn", "Backend", "Tìm hiểu connection pooling", 0, "Việc"],
  ["learn", "System design", "Đọc chương cache và hàng đợi", 0, "Việc"],
  ["research", "E2D", "Chạy BoolQ trên GPU với 3 seed", 1, "Việc"],
  ["research", "E2D", "Viết phần Related Work", 0, "Việc"],
  ["research", "E2D", "Ghép chuyên gia trong không gian trọng số", 0, "Ý tưởng"],
  ["research", "E2D", "Đẩy handoff vào RESEARCH_LOG", 2, "Việc"],
  ["research", "Trading RSI", "Cài 2 EA lên MT5 demo", 0, "Việc"],
  ["research", "Trading RSI", "So sánh dự báo với giữ nguyên 4 tháng", 1, "Việc"],
  ["research", "Trading RSI", "Đọc lại paper AQuA", 2, "Việc"],
  ["research", "Vnese naive", "Chọn tập dữ liệu tiếng Việt", 0, "Việc"],
  ["research", "Vnese naive", "Chạy baseline đầu tiên", 0, "Ý tưởng"],
  ["personal", "Trang cá nhân", "Thêm phần ML/DL vào Learning", 2, "Việc"],
  ["personal", "Trang cá nhân", "Gắn app second brain vào menu", 0, "Ý tưởng"],
  ["personal", "Trading", "Nối trang với kênh XAUUSD", 1, "Việc"],
  ["personal", "Prompt", "Gom prompt hay dùng thành thư viện", 0, "Việc"],
  ["personal", "Games", "Sửa lỗi bom nổ xuyên tường", 1, "Việc"],
  ["personal", "Games", "Thêm map mùa đông", 0, "Ý tưởng"],
  ["comp", "Kaggle", "Nộp bản submission thứ 2", 0, "Việc"],
  ["comp", "Kaggle", "Thử ensemble 3 model", 0, "Ý tưởng"],
  ["comp", "Kaggle", "Xem lại leaderboard", 2, "Việc"],
  ["comp", "VNPT AI", "Đọc thể lệ vòng loại", 0, "Việc"],
  ["comp", "VNPT AI", "Đăng ký đội thi", 1, "Việc"],
  ["notice", "Khóa học", "Khóa LLMOps mở đăng ký", 0, "Việc"],
  ["notice", "Khóa học", "Hạn nộp học bổng khóa MLOps", 0, "Việc"],
  ["notice", "Sự kiện", "Meetup AI ở Đà Nẵng", 0, "Việc"],
  ["notice", "Sự kiện", "Hội thảo về mô hình nhỏ", 0, "Ý tưởng"],
];

// [tiêu đề, nguồn, chủ đề, phút đọc]
const NEWS: [string, string, Topic, number][] = [
  ["Small models can reason: distilling long chains into 1B models", "arXiv", "Paper", 18],
  ["Model merging survey: from task arithmetic to routed experts", "Hugging Face Papers", "Paper", 25],
  ["Self-improving agents for quant research", "arXiv", "Paper", 22],
  ["Harness as a Language: one invoke primitive for agents", "arXiv", "Paper", 15],
  ["Attention sinks in small language models", "arXiv", "Paper", 11],
  ["Postgres connection pooling on serverless, explained", "Blog", "Tin tức", 9],
  ["Agent memory: what to keep and what to forget", "Blog", "Tin tức", 16],
  ["Kubernetes for ML engineers, a practical intro", "Blog", "Tin tức", 14],
  ["Ensembles that keep winning tabular competitions", "Kaggle", "Tin tức", 13],
];

/** Tạo id nhóm cố định từ nhánh và tên nhóm, để dữ liệu mẫu ở mọi máy trùng id khi đồng bộ. */
function groupId(branchId: string, name: string): string {
  return "g-" + branchId + "-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
}

/** Dựng danh sách item mẫu: nhánh, nhóm, nút và tin. */
export function buildSeedItems(): Item[] {
  const items: Item[] = [];
  BRANCHES.forEach((b, order) => {
    const branch: Branch = { id: b.id, kind: "branch", name: b.name, meaning: b.meaning, color: b.color, keywords: b.kw, order };
    items.push(branch);
    for (const [name, kw, deploy] of b.groups) {
      const group: Group = { id: groupId(b.id, name), kind: "group", branchId: b.id, name, keywords: kw, deploy: deploy ?? null };
      items.push(group);
    }
  });
  NODES.forEach(([branchId, groupName, text, status, type], i) => {
    const node: BrainNode = { id: "n-seed-" + (i + 1), kind: "node", branchId, groupId: groupId(branchId, groupName), text, status, type };
    items.push(node);
  });
  NEWS.forEach(([title, source, topic, minutes], i) => {
    const news: NewsItem = { id: "news-seed-" + (i + 1), kind: "news", title, source, topic, minutes, read: false };
    items.push(news);
  });
  return items;
}
