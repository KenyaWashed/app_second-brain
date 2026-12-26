# settings: trang Settings

Thư mục `src/modules/settings/`. Class CSS có tiền tố `set-`. Phần Rust cùng tên nằm ở `src-tauri/src/modules/settings/`.

## File

- `SettingsView.tsx`: cột bên và danh sách mục (`SECTIONS`). Thêm mục mới: thêm một dòng vào đó và một file `...Section.tsx`.
- `GeneralSection.tsx`: ngôn ngữ, nền. `AiSection.tsx`: nối AI, thứ tự hỏi, phần "Nâng cao" gồm `ClaudeKey.tsx` và `CustomModels.tsx`. `AccountSection.tsx`: đồng bộ, nút về trang đầu. `AssistantSection.tsx`: công tắc của trợ lý. `DataSection.tsx`: thư mục dữ liệu, đường sang trang Sửa.
- `Section.tsx`: khung hai cột của một mục. `useChange.ts`: đổi cài đặt và báo kết quả tại chỗ.
- `settings.css`: toàn bộ CSS của trang.
- `en.ts`: bản tiếng Anh của trang.

## Cần nhớ

- Key đi một chiều: `setSecret` gửi xuống Rust rồi xoá khỏi ô. Giao diện chỉ hỏi được "đã lưu hay chưa" qua `hasKey`. Không thêm cách đọc key lên giao diện.
- Lưu ô key Claude khi đang trống nghĩa là xoá key, nên app hỏi trước.
- Xoá model thì xoá luôn key của nó.
- Thứ tự hỏi lấy thẳng từ `providerOrder` trong `src/core/connections.ts`, thêm từ khoá ở cuối. Nút "Hỏi trước" ghi vào `settings.aiFirst`.
- Phần "Nâng cao" tự mở khi đã có key Claude hoặc model tự gắn, để người dùng cũ không phải tìm.
- Mức suy nghĩ của mỗi AI lưu trong `settings.efforts`, đọc bằng `effortOf`. AI nối bằng tài khoản có ô này ngay trong danh sách nối, key Claude và model tự gắn có ô ở phần "Nâng cao". Xoá model thì xoá luôn mức đã chọn.
- Danh sách nhà cung cấp mẫu là `PRESETS` trong `CustomModels.tsx`, danh sách model Claude là `CLAUDE_MODELS` trong `ClaudeKey.tsx`.
- Trong trình duyệt, các nút cần Rust bị khoá và trang có dòng báo.
- Mục đang mở do `src/App.tsx` giữ (`settingsAt`), để nút "nối AI" ở trang khác mở thẳng mục AI.
- Trang này trước tên là "AI". Mã trang trong `ViewName` vẫn là `"ai"`, chỉ đổi chữ hiện ra.
- Ngôn ngữ lưu ở `settings.lang` (`"vi"` hoặc `"en"`, thiếu là `"vi"`). Tên hai ngôn ngữ trong `LANGS` không dịch, để người chọn nhầm vẫn tìm được đường về.
- Nền lưu ở `settings.theme`, cùng chỗ với nút mặt trời trên top bar.

## Test

Chưa có test riêng ở giao diện. Phần Rust có test trong `src-tauri/src/modules/settings/service.rs`.
