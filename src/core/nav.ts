// Danh sách trang, dùng chung cho top bar, ngăn mục lục và khung app.

export type ViewName = "map" | "tree" | "proj" | "due" | "news" | "edit" | "ai";

export interface NavItem {
  id: ViewName;
  label: string; // chữ ngắn trên top bar
  title: string; // tên đầy đủ, dùng cho trình đọc màn hình và chú thích
}

export const NAV: NavItem[] = [
  { id: "map", label: "Bản đồ", title: "Bản đồ tri thức 3D" },
  { id: "tree", label: "Cây", title: "Toàn bộ nhánh và việc" },
  { id: "proj", label: "Dự án", title: "Bảng việc theo nhánh" },
  { id: "due", label: "Tiến độ", title: "Việc theo deadline và lịch" },
  { id: "news", label: "News", title: "Paper mới mỗi ngày và bài cần đọc" },
  { id: "edit", label: "Sửa", title: "Sửa đồ thị" },
  { id: "ai", label: "AI", title: "Cài đặt AI và đồng bộ" },
];
