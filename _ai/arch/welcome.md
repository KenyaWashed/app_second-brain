# welcome: trang giới thiệu

Thư mục `src/modules/welcome/`. Class CSS có tiền tố `wl-`. Hiện lần đầu mở app trên máy, mở lại được từ nút "Về trang đầu" trong Settings.

## File

- `WelcomeView.tsx`: ba bước. Tài khoản: đăng nhập, tạo tài khoản, hoặc dùng không cần tài khoản. Đặt tên bộ não. AI: bốn cách nối.
- `en.ts`: bản tiếng Anh cho chữ của trang. `WelcomeView.tsx` nạp nó.
- `welcome.css`: bố cục hai cột, chữ bên trái, bản đồ 3D bên phải. Hẹp hơn 1000px thì bỏ hình.

## Cần nhớ

- Trang này phủ cả cửa sổ nên phải có `WindowBar`, nếu không thì không kéo và không đóng được cửa sổ.
- Ô tài khoản là `src/core/ui/Account.tsx`, danh sách cách nối là `src/core/ui/Connections.tsx`. Trang Settings dùng chung hai thứ đó.
- Hình bên phải do `src/App.tsx` đưa vào qua prop `picture(tên)`, vì module này không được dùng thẳng module `map`.
- Xem xong thì `src/App.tsx` lưu `welcomed: true` trong cài đặt, kèm tên trống nếu máy mới chưa đặt tên. Thiếu tên trống đó thì máy mới bị coi là máy cũ và hiện "Kenyawashed".
- `onBack` chỉ có khi người đã dùng app mở lại trang này, để họ quay lại chỗ đang đứng. Bản trình duyệt không tự mở trang này, vì đăng nhập và nối AI cần lõi Rust.
- Trang luôn tối (`always-dark`), giống Dashboard.

## Test

Chưa có test riêng. Xem bằng ảnh, theo `_ai/skills/chup-man-hinh/SKILL.md`.
