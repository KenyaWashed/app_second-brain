// Bản tiếng Anh cho chữ của trang Tiến độ. Khoá là chữ tiếng Việt đúng như ở nơi gọi t().
// Phần cuối là chữ nằm trong hằng (GROUPS, KIND_WORD): test quét mã không thấy chúng, thêm hằng mới thì thêm ở đây.

import { addWords } from "../../core/i18n";

addWords({
  "Task xếp theo deadline, gần nhất ở trên. Bấm một ngày trên lịch để xem hoặc thêm task cho ngày đó.": "Tasks by deadline, nearest first. Click a day on the calendar to see or add tasks for that day.",
  "{0} task quá hạn": "{0} tasks overdue",
  "{0}/{1} task đã xong": "{0}/{1} tasks done",
  "Chưa có task nào": "No tasks yet",
  "{0} task": "{0} tasks",
  "{0} task, {1} quá hạn": "{0} tasks, {1} overdue",
  "Đã xong {0}": "Done {0}",
  "Đánh dấu xong {0}": "Mark {0} done",
  "Đánh dấu xong": "Mark done",
  "Đã thêm {0} vào {1}, deadline {2}": "Added {0} to {1}, deadline {2}",
  "Task theo deadline": "Tasks by deadline",
  "Tất cả task": "All tasks",
  "Không có task nào tới hạn ngày này.": "No tasks due on this day.",
  "Thêm task cho ngày này": "Add a task for this day",
  "Thêm task có deadline {0}": "Add a task with deadline {0}",
  "Nhánh của task mới": "Branch of the new task",
  "Thêm": "Add",
  "Chưa có nhánh nào. Mở trang Sửa để thêm nhánh đầu tiên, rồi mới thêm được task.": "No branches yet. Open the Edit page to add the first branch, then you can add tasks.",
  "Chưa có task nào. Bấm một ngày trên lịch để thêm task đầu tiên.": "No tasks yet. Click a day on the calendar to add the first task.",
  "Chưa task nào có deadline. Bấm {0} ở một task bên dưới để bắt đầu.": "No task has a deadline yet. Click {0} on a task below to start.",
  "Thu gọn": "Show less",
  "Hiện thêm {0} task": "Show {0} more tasks",
  "Hiện {0} task": "Show {0} tasks",

  // Chữ trong hằng, hiện qua t(biến)
  "Quá hạn": "Overdue",
  "Hôm nay": "Today",
  "Trong 7 ngày tới": "Next 7 days",
  "Sau đó": "Later",
  "Chưa có deadline": "No deadline",
  "Đã xong": "Done",
  "đang làm": "doing",
  "chưa làm": "to do",
  "đã xong": "done",
  "ý tưởng": "idea",
});
