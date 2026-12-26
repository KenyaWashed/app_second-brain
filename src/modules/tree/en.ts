// Bản tiếng Anh cho chữ của trang Cây. Khoá là chữ tiếng Việt đúng như ở nơi gọi t().
// "Đã xong" nằm trong hằng KIND_LABEL: test quét mã không thấy nó. Ba chữ còn lại của hằng đó do src/core/en.ts giữ.

import { addWords } from "../../core/i18n";

addWords({
  "Bấm tên để đọc, bấm ô cộng trừ để gập nhánh, kéo để dời chỗ.": "Click a name to read, click the plus or minus box to fold a branch, drag to move.",
  "Điều khiển sơ đồ": "Diagram controls",
  "Gập hết": "Fold all",
  "Mở hết": "Unfold all",
  "Thu nhỏ": "Zoom out",
  "Phóng to": "Zoom in",
  "Bỏ các chỗ đã kéo tay và căn lại vừa khung": "Drop the positions set by hand and fit the frame again",
  "Đặt lại": "Reset",
  "Cây của bộ não": "Tree of the brain",
  "Chưa có nhánh nào. Mở trang Sửa để thêm nhánh đầu tiên.": "No branches yet. Open the Edit page to add the first branch.",
  "Chú thích dấu": "Legend",
  "{0} nhánh, {1} mục đang hiện": "{0} branches, {1} items shown",
  "chưa đọc": "unread",
  "{0} bài chưa đọc": "{0} unread",
  "Đã xong": "Done",
});
