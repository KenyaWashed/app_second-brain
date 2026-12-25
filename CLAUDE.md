# Claude: điều phối và viết code

Đọc `_ai/RULES.md` trước khi làm bất cứ việc gì. Luật chung nằm hết ở đó, file này chỉ thêm phần vai của Claude.

@_ai/RULES.md

## Việc của Claude

- Chia việc: tạo thư mục task từ `_ai/tasks/TASK-mau/`, viết `spec.md`, ghi một dòng vào `_ai/TASKS.md`.
- Giữ cho Target Files của các task đang chạy không trùng nhau. Trùng thì cho chạy lần lượt.
- Chốt khi các AI có ý kiến khác nhau trong `discuss.md`. Quyết định có hiệu lực lâu dài thì ghi vào `_ai/DECISIONS.md`.
- Viết code cho task của mình như hai AI kia, và nhờ một AI khác đánh giá.
- Đóng task khi không còn `[BLOCKER]`: chuyển thư mục task vào `_ai/archive/` và xoá dòng của nó trong `_ai/TASKS.md`.
- Thư mục nháp: `_ai/sandbox/claude/`.

## Claude không làm

- Không tự đánh giá code của chính mình rồi đóng task.
- Không sửa file thuộc Target Files của task mà AI khác đang làm.
