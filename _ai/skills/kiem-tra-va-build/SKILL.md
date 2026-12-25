# Kiểm tra và build

Đặt các biến môi trường ở mục "Mọi thứ nặng nằm ở ổ D" trong `_ai/RULES.md` trước. Chạy từng lệnh một, không chạy song song `cargo`, build và Chrome.

## Kiểm tra trước khi báo xong

```
npx tsc --noEmit
npm test
cargo test --offline --manifest-path src-tauri/Cargo.toml
```

- Hai lệnh đầu mất chừng 10 giây. Lệnh thứ ba mất chừng 1 phút sau khi sửa Rust. Chỉ sửa giao diện thì bỏ qua lệnh thứ ba.
- `cargo test` báo thiếu gói thì bỏ `--offline` để nó tải về.
- Mọi file test cùng hỏng với `Cannot read properties of undefined (reading 'config')` là do thư mục đang đứng viết chữ `d:` thường. Chạy `cd "D:/kenyawashed/app_secondbrain"` (chữ D hoa) rồi chạy lại.

## Build giao diện để xem thử

```
npx vite build --outDir D:/kenyawashed/temp/<tên AI>/dist --emptyOutDir
```

Build vào thư mục tạm, không build vào `dist/` của dự án khi AI khác đang làm. Có bản này rồi thì chụp ảnh theo `_ai/skills/chup-man-hinh/SKILL.md`.

## Build file .exe

```
npx tauri build --no-bundle
```

- Lệnh này tự build lại `dist/`, rồi đặt file ở `D:\kenyawashed\cache\target\release\kenyawashed.exe`.
- `--no-bundle` là không làm file cài. Cần file cài thì dùng `setup.bat -Installer`.
- Chủ app cũng có thể bấm đúp `setup.bat`: script tự cài công cụ còn thiếu, build và chép file vào `KenyaWashed/`. Script xoá `D:\kenyawashed\temp` khi xong, nên đừng chạy khi AI khác đang làm.

## Chạy thử app thật

App lấy dữ liệu ở thư mục `data` cạnh file `.exe`. Khi thử thì luôn đổi sang thư mục tạm, để không đụng ghi chú thật.

```powershell
$env:KENYA_DATA_DIR = 'D:\kenyawashed\temp\<tên AI>\data-thu'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--remote-debugging-port=9222'
Start-Process 'D:\kenyawashed\cache\target\release\kenyawashed.exe'
```

- Biến thứ hai cho phép nối vào cửa sổ app qua `http://127.0.0.1:9222/json` để chụp ảnh hay đọc trang. Không cần thì bỏ.
- Xong thì đóng app mình đã mở, xoá thư mục tạm và bỏ hai biến trên.

## Thay file .exe chủ app đang dùng

- Chỉ làm khi mọi kiểm tra đã đạt và app thật đã chạy thử được.
- App phải đang tắt. App đang mở thì không tự đóng app của chủ app: chờ, hoặc nhờ chủ app đóng.
- Có hai file: `KenyaWashed/KenyaWashed.exe` và `kenyawashed.exe` ở thư mục gốc (bản cài). Mỗi file dùng thư mục `data` cạnh nó. Thay cả hai để chúng cùng phiên bản.
- Dùng script, đừng chép tay:

```powershell
powershell -File _ai/skills/kiem-tra-va-build/thay-exe.ps1 -Ten 2026-12-24-truoc-ten-viec
```

- Script chép hai file `.exe` cũ và cả hai thư mục `data` vào `D:\kenyawashed\backup\<tên>`, so mã băm, rồi mới thay. Chủ app dặn phải lưu lại dữ liệu trước khi thay app, xem `_ai/DECISIONS.md`. Bước nào không khớp thì script dừng, chưa thay gì.
- Ngoài script này thì vẫn không mở, không đọc, không chép hai thư mục `data`. Việc thay app không sửa gì trong đó, script tự kiểm điều này ở bước cuối.
- Mã thoát 0 là xong. In ra "dữ liệu còn nguyên: True" cho cả hai thư mục thì mới báo là đã thay.
