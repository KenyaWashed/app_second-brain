// Danh sách trang, dùng chung cho top bar, ngăn mục lục và khung app.

export type ViewName = "map" | "tree" | "proj" | "due" | "news" | "edit" | "ai";

export interface NavItem {
  id: ViewName;
  label: string; // chữ ngắn trên top bar. Chữ gốc tiếng Việt, nơi hiện gọi t()
  title: string; // tên đầy đủ, dùng cho trình đọc màn hình và chú thích
}

export const NAV: NavItem[] = [
  { id: "map", label: "Bản đồ", title: "Bản đồ tri thức 3D" },
  { id: "tree", label: "Cây", title: "Toàn bộ nhánh và task" },
  { id: "proj", label: "Dự án", title: "Bảng task theo nhánh" },
  { id: "due", label: "Tiến độ", title: "Task theo deadline và lịch" },
  { id: "news", label: "News", title: "Paper mới mỗi ngày và bài cần đọc" },
  { id: "edit", label: "Sửa", title: "Sửa đồ thị" },
  { id: "ai", label: "Cài đặt", title: "Ngôn ngữ, nền, AI và đồng bộ" },
];
