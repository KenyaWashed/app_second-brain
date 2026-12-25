// Seed data copied from src/lib/seed.ts so the mockups show the app's real shape.

export const BRANCH_COLORS = ["#a69cff", "#5fd39a", "#f5b14c", "#ff7d74", "#62b8ff", "#e08cff", "#9ad94f"];
export const TOPICS = ["Paper", "Tin tức", "Khác"];

const BRANCHES = [
  { id: "job", name: "Job", meaning: "Kolia Phan", color: 4, groups: [["Bot CSKH"], ["Báo cáo & họp"]] },
  { id: "learn", name: "Learn", meaning: "Kiến thức cần học", color: 5, groups: [["LLMOps"], ["Backend"], ["System design"]] },
  { id: "research", name: "Research", meaning: "Nghiên cứu", color: 0, groups: [["E2D"], ["Trading RSI"], ["Vnese naive"]] },
  { id: "personal", name: "Personal", meaning: "Sản phẩm Kenyawashed", color: 2, groups: [["Trang cá nhân", "đã deploy"], ["Trading", "đã deploy"], ["Prompt", "chưa deploy"], ["Games", "chưa deploy"]] },
  { id: "comp", name: "Competitions", meaning: "Cuộc thi", color: 6, groups: [["Kaggle"], ["VNPT AI"]] },
  { id: "notice", name: "Notices", meaning: "Khóa học & sự kiện", color: 3, groups: [["Khóa học"], ["Sự kiện"]] },
];

const NODES = [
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

const NEWS = [
  ["Small models can reason", "arXiv", "Paper", 18],
  ["Model merging survey", "Hugging Face Papers", "Paper", 25],
  ["Self-improving agents for quant research", "arXiv", "Paper", 22],
  ["Harness as a Language", "arXiv", "Paper", 15],
  ["Attention sinks in small LMs", "arXiv", "Paper", 11],
  ["Postgres pooling on serverless", "Blog", "Tin tức", 9],
  ["Agent memory", "Blog", "Tin tức", 16],
  ["Kubernetes for ML engineers", "Blog", "Tin tức", 14],
  ["Ensembles that keep winning", "Kaggle", "Tin tức", 13],
];

const gid = (b, name) => "g-" + b + "-" + name.toLowerCase().replace(/[^a-z0-9]+/g, "-");

export function buildBrain() {
  const branches = [], groups = [], nodes = [], news = [];
  BRANCHES.forEach((b, order) => {
    branches.push({ id: b.id, name: b.name, meaning: b.meaning, color: b.color, order });
    for (const [name, deploy] of b.groups) groups.push({ id: gid(b.id, name), branchId: b.id, name, deploy: deploy ?? null });
  });
  NODES.forEach(([branchId, g, text, status, type], i) => nodes.push({ id: "n" + i, branchId, groupId: gid(branchId, g), text, status, type }));
  NEWS.forEach(([title, source, topic, minutes], i) => news.push({ id: "news" + i, title, source, topic, minutes, read: false }));
  return { branches, groups, nodes, news };
}

export function branchStats(brain, branchId) {
  const ns = brain.nodes.filter((n) => n.branchId === branchId);
  const done = ns.filter((n) => n.status === 2).length;
  return { total: ns.length, done, pct: ns.length ? Math.round((done / ns.length) * 100) : 0 };
}
