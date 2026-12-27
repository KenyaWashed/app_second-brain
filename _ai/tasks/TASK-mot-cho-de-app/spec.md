# Một chỗ để app

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

- Chạy `setup.bat` xong thì app là `kenyawashed.exe` ở thư mục gốc, không tạo hay sửa gì trong `KenyaWashed/`.
- Máy có `KenyaWashed/data` mà chưa có `data/` thì script báo chỗ ghi chú cũ và cách chuyển.
- `thay-exe.ps1` chép dự phòng rồi thay đúng một file `.exe`, thư mục `data/` còn nguyên.
- README và tài liệu chỉ đúng chỗ mới.

## Target Files

- `setup.ps1`
- `README.md`
- `_ai/skills/kiem-tra-va-build/thay-exe.ps1`
- `_ai/skills/kiem-tra-va-build/SKILL.md`
- `_ai/DECISIONS.md`

## Out of Scope

- Chuyển hay xoá `KenyaWashed/`: chờ chủ app xem ghi chú bên trong.
- Code trong `src/` và `src-tauri/`.

## Required Skills

- `kiem-tra-va-build`
