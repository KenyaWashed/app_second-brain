# Việc phải làm trước khi phát hành

App hiện làm cho một mình chủ app dùng. File này ghi những gì phải đổi khi đưa cho người khác. Làm xong mục nào thì xoá mục đó.
Quy định của các hãng ghi ở đây đọc từ trang chính thức ngày 2026-12-24. Đọc lại trước khi phát hành, vì chúng hay đổi.

## Sửa một file: edition.json

- `cloudUrl`, `cloudAnonKey`: địa chỉ và anon key của project Supabase chung. Có hai giá trị này thì người dùng chỉ thấy email và mật khẩu, không thấy ô nhập máy chủ.
- `connections`: bỏ `claude_code`. Các mục còn lại xem bên dưới.
- File này nằm trong app, ai cũng đọc được. Không để service key hay key AI ở đây.

## Quy định của từng hãng AI

- Claude: Anthropic không cho app của bên khác dùng gói Claude Pro hoặc Max của người dùng. Bản phát hành phải bỏ `claude_code`, người dùng dán key API.
- ChatGPT: "Sign in with ChatGPT" dành cho app mã nguồn mở và app chạy tại máy. App thu tiền hoặc chạy trên máy chủ phải điền đơn xin trước. App phải giữ: nút ghi đúng chữ "Continue with ChatGPT", lời xác nhận sau lần đăng nhập đầu, dòng "Đang dùng gói ChatGPT" gần thanh hỏi, link xem lượt dùng.
- Gemini: Google cấm app khác lấy phiên đăng nhập của Gemini CLI. App đang làm cách khác là chạy nguyên chương trình `agy` người dùng tự cài. Không biến nó thành máy chủ cho nhiều người dùng chung.
- OpenRouter: mỗi người đăng nhập tài khoản của mình, app nhận một key riêng. Dùng được cho bản phát hành.

## Tài khoản và đồng bộ

- Tạo project Supabase riêng cho bản phát hành, chạy `supabase/schema.sql`, kiểm tra RLS bằng hai tài khoản thử: người này không đọc được dòng của người kia.
- Thư xác nhận trỏ về "Site URL" trong Authentication, URL Configuration. Đặt thành một trang có thật, ghi "Đã xác nhận, mở lại app và đăng nhập". Để mặc định thì link trong thư mở ra trang lỗi.
- Dịch vụ gửi thư có sẵn của Supabase chỉ để thử. Phát hành thì gắn SMTP riêng.
- Làm thêm "Quên mật khẩu" và "Xoá tài khoản". Hiện app chưa có.
- Sửa lỗi đổi tài khoản: đăng nhập tài khoản khác thì mục cũ trên máy không được đẩy lên. Chỗ sửa: `src-tauri/src/modules/sync/service.rs`.

## An toàn

- Key và token đang nằm dạng chữ thường trong bảng `secrets` của `brain.sqlite`. Ai chép được file đó là dùng được. Chuyển sang kho bí mật của hệ điều hành (Windows Credential Manager, macOS Keychain).
- Ký file `.exe` bằng chứng chỉ, nếu không thì Windows hiện cảnh báo chặn.
- Viết trang chính sách riêng tư: app gửi gì cho hãng AI (chữ người dùng gõ, tên nhánh, nội dung link, và khi hỏi bộ não thì các task, ghi chú nháp, News, paper hợp với câu hỏi hoặc cả danh sách task), gửi gì lên máy chủ đồng bộ.

## File cài

- `KenyaWashed_0.1.2_x64-setup.exe` là bản cũ. Làm lại bằng `setup.bat -Installer`.
- Bản cài để dữ liệu trong thư mục `data` cạnh file `.exe`. Cài vào `Program Files` thì không ghi được vào đó, nên giữ `installMode` là `currentUser`.
- Thông báo Windows chỉ hiện ở máy đã cài app bằng file cài (có trong Start Menu). Chỉ chép file `.exe` thì Windows bỏ thông báo mà không báo lỗi.

## Trang News

- News còn vài thứ theo chủ app: nút lọc SLM và Model merging, hướng nghiên cứu lấy từ nhánh Research. Cho người dùng tự đặt chủ đề, hoặc lấy theo nhánh của họ.
