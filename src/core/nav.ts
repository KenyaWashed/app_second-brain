// Danh sách trang, dùng chung cho top bar, cột bên của Dự án, ngăn mục lục và khung app.

export type ViewName = "map" | "tree" | "proj" | "due" | "news" | "edit" | "ai";

export interface NavItem {
  id: ViewName;
  label: string; // chữ ngắn trên nút. Chữ gốc tiếng Việt, nơi hiện gọi t()
  title: string; // tên đầy đủ, dùng cho trình đọc màn hình và chú thích
}

/** Các tab trên top bar. */
export const NAV: NavItem[] = [
  { id: "map", label: "Dashboard", title: "Trợ lý, bản đồ 3D và ghi chú" },
  { id: "proj", label: "Dự án", title: "Bảng task, cây và trang sửa" },
  { id: "due", label: "Tiến độ", title: "Task theo deadline và lịch" },
  { id: "news", label: "News", title: "Paper mới mỗi ngày và bài cần đọc" },
  { id: "ai", label: "Settings", title: "Ngôn ngữ, AI, tài khoản và dữ liệu" },
];

/** Các trang nằm trong tab Dự án, chọn ở cột bên. */
export const PROJECT_PAGES: NavItem[] = [
  { id: "proj", label: "Bảng", title: "Bảng task theo nhánh" },
  { id: "tree", label: "Cây", title: "Toàn bộ nhánh và task" },
  { id: "edit", label: "Sửa", title: "Sửa đồ thị" },
];

/** Tab đang sáng trên top bar khi đứng ở một trang. */
export function tabOf(view: ViewName): ViewName {
  return PROJECT_PAGES.some((page) => page.id === view) ? "proj" : view;
}
