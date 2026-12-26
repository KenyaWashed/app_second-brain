# assistant: trợ lý ở cột trái Dashboard

Thư mục `src/modules/assistant/`. Class CSS có tiền tố `as-`. `src/App.tsx` đưa bảng vào `MapView` qua prop `assistant`.

## File

- `AssistantPanel.tsx`: câu tóm tắt, các mục Quá hạn, Hôm nay, Ngày mai, Nhắc nhở và dòng gập "Đang ẩn".
- `agenda.ts`: chia task theo ngày, dựa trên `groupByDue` của `core/dates.ts`.
- `trips.ts`: tìm chuyến đi trong task và ghi chú bằng biểu thức chính quy, dựng link tìm vé trên Google.
- `memory.ts`: thứ nhớ trên máy này (khoá `kw-assistant-v1`): cột mở hay đóng, chuyến đã đặt, lời nhắc để sau, ngày đã xét báo.
- `MorningNotice.tsx`: gửi thông báo Windows mỗi sáng, `App` đặt nó cạnh `PaperClock` nên chạy ở mọi trang. `morning.ts`: giờ báo và chữ của thông báo.
- `en.ts`: bản tiếng Anh. `assistant.css`: phần bên trong bảng. Chỗ đứng và bề rộng do `.map-assistant` trong `map.css` đặt.

## Cần nhớ

- Không gọi AI. Google chỉ nhận nơi đến và ngày khi người dùng bấm "Mở trang đặt vé".
- `App` giữ bộ nhớ (`useMemory`), vì `MapView` cần biết cột đang mở hay đóng, còn bảng cần phần còn lại.
- Chuyến đi được nhớ bằng nơi đến và ngày, không bằng id. Không rõ nơi đến thì dùng chữ gốc: với task thêm từ ghi chú, chữ gốc nằm ở `summary`. Đổi cách tính khoá là chuyến đã bấm "Đã đặt" hiện lại.
- Dòng ghi chú chỉ tính ngày dạng 10/1 (`dateFromText`), không tính "mai", vì ghi chú không lưu ngày viết.
- Thứ đã qua ngày được bỏ lúc đọc bộ nhớ (`readMemory`), trong lúc app chạy thì `isHidden` so với ngày hôm nay.
- Windows bỏ im lặng thông báo của app không có trong Start Menu và không trả lỗi, nên app không biết thông báo có hiện hay không. Đã đo, xem `_ai/DECISIONS.md`.
- Mỗi ngày chỉ xét báo một lần (`noticed`), kể cả khi lúc đó không có gì để báo.
- Công tắc nằm ở `Settings.assistant`, đọc qua `assistantPrefs` trong `core/helpers.ts`.

## Test

`tests/assistant.test.ts`.
