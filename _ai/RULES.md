# Luật chung cho Claude, Gemini và ChatGPT

Ba AI làm chung một thư mục code, có lúc cùng một thời điểm. Luật này giúp không ai ghi đè lên việc của ai.
Vai riêng của từng AI nằm ở `CLAUDE.md`, `GEMINI.md`, `AGENTS.md`.

## Bắt đầu phiên

Đọc theo thứ tự, và chỉ đọc chừng này:

- `_ai/RULES.md` (file này), `_ai/HANDOFF.md`, `_ai/TASKS.md`.
- `spec.md` của task được giao, và các skill ghi trong mục Required Skills.
- File `_ai/arch/<module>.md` của đúng module sắp sửa. Cần nhìn cả app thì thêm `_ai/ARCHITECTURE.md`.

Không tự mở `_ai/archive/`. Đó là các task đã xong, chỉ đọc khi chủ app bảo.

## Kết thúc phiên

- Chạy các lệnh ở mục "Kiểm tra". Lệnh nào không chạy được thì ghi rõ, không coi như đã đạt.
- Ghi đè `_ai/HANDOFF.md`, tối đa 50 dòng. Đọc lại bản mới nhất ngay trước khi ghi, vì AI khác có thể vừa sửa. Phần còn đúng của AI khác thì giữ lại.
- Sửa trạng thái ở dòng của task mình trong `_ai/TASKS.md`. Chỉ Claude thêm và xoá dòng.
- Có quyết định dùng lâu dài thì thêm vào đầu `_ai/DECISIONS.md`.
- Thêm, xoá hay đổi việc của một file code thì sửa file `_ai/arch/` tương ứng.

## Một task, một AI

- Mỗi task chỉ có một AI viết code. Tên AI ghi trong `_ai/TASKS.md`.
- Chỉ sửa file nằm trong Target Files của task. Target Files của các task đang chạy không được trùng nhau.
- Cần sửa thêm file ngoài danh sách thì dừng ở chỗ đó, ghi vào `discuss.md` và chờ Claude sửa spec.
- `src/App.tsx`, `src-tauri/src/lib.rs` và mọi file trong `src/core/`, `src-tauri/src/platform/` là chỗ dùng chung. Task nào cần thì phải ghi rõ trong Target Files.
- `discuss.md`: mỗi AI tối đa một lượt. Sau đó Claude chốt.
- File nháp để trong `_ai/sandbox/<tên>/`. Không để file nháp trong `src/`, `tests/` hay thư mục gốc.
- Không tự thêm thư viện. Cần thì ghi lý do vào spec và `_ai/DECISIONS.md` trước.

## Ranh giới module

Module là một thư mục giữ trọn một tính năng, ví dụ `src/modules/tree/`.

- Module không dùng file của module khác. Cần dùng chung thì đưa vào `src/core/` (giao diện) hoặc `src-tauri/src/platform/` (Rust).
- `core` và `platform` không dùng module. Chỉ `src/App.tsx` và `src-tauri/src/lib.rs` ghép các module lại.
- Mỗi module giữ CSS của mình, tên class có tiền tố riêng (xem `_ai/arch/`).
- `tests/architecture.test.ts` kiểm tra các điều trên và báo đúng file, đúng dòng. Test đỏ thì sửa code, không nới luật trong test.

## Phong cách giao diện E6

- Nền đen, nét trắng mảnh, góc vuông. Không bo góc, không tím, không kính mờ, không bóng mờ.
- Vàng chỉ dành cho thứ đang chọn (kể cả ô đang gõ) và việc đang làm. Ngoài ra chỉ có vạch phần trăm đã xong và khối nhiều sợi được dùng vàng.
- Phân biệt nhánh và trạng thái bằng hình, không bằng màu: dùng `BranchMark` và `StatusMark` trong `src/core/ui/Marks.tsx`.
- Không đánh số khung, trang hay mục. Phần trăm và số lượng là dữ liệu nên vẫn hiện.
- Màu chỉ khai báo trong `src/core/styles/tokens.css`. Riêng cảnh 3D có màu trong `src/modules/map/scene/shaders.ts`, và `Topbar.tsx` chép lại hai màu nền cho thẻ `theme-color`.
- Mọi trang phải đọc được ở cả nền tối và nền sáng. Trang Bản đồ luôn tối.

## An toàn dữ liệu

- Không mở, không đọc, không chép thư mục `data/` và `KenyaWashed/data/`, nhất là `brain.sqlite`. Trong đó có ghi chú thật và key API của chủ app.
- Không mở file key hay file `.env`, ở trong hay ngoài thư mục dự án. Không in key ra màn hình, log hay tài liệu.
- Chạy thử app thật thì đặt `KENYA_DATA_DIR` sang thư mục tạm, xem `_ai/skills/kiem-tra-va-build/SKILL.md`.
- Không đổi các thứ sau khi chưa có mục trong `_ai/DECISIONS.md`: tên lệnh Tauri (lệnh mà giao diện gọi xuống Rust), bảng và cột SQLite, bảng Supabase, tên trường trong `src/core/types.ts`, tên khoá localStorage. Đổi sai là dữ liệu đang có không đọc được nữa.
- Không đưa `data/`, `KenyaWashed/`, file `.exe` hay key vào git. Trước lần `git add` đầu tiên phải chắc `.gitignore` đã chặn đủ.

## Giữ máy nhẹ

Máy chỉ có 7,4 GB RAM. Chạy nhiều thứ cùng lúc là treo máy.

- Tối đa 2 agent chạy nền cùng lúc, tính chung cho cả dự án. Việc còn lại xếp hàng, xong một agent mới mở agent tiếp theo.
- Việc tự làm được bằng vài lệnh thì tự làm, không mở agent.
- Mỗi lúc chỉ chạy một việc nặng: Chrome ẩn để chụp ảnh, `cargo`, `vite build` hoặc `tauri build`.
- Trước khi chạy `cargo` hay `tauri build` thì đặt `CARGO_BUILD_JOBS=2`, nếu không nó dùng hết nhân CPU và RAM.
- Chạy xong thì tắt những gì mình đã mở. Không tắt chương trình của người khác.
- Với Claude Code, trần 2 agent đặt trong `.claude/settings.json`. Đừng nâng lên khi chủ app chưa đồng ý.

## Mọi thứ nặng nằm ở ổ D

Đặt các biến này trước khi chạy npm, npx hay cargo. Không có chúng thì cache và file tạm rơi vào ổ C.

PowerShell:

```powershell
$env:TEMP = 'D:\kenyawashed\temp'
$env:TMP = 'D:\kenyawashed\temp'
$env:npm_config_cache = 'D:\kenyawashed\cache\npm'
$env:RUSTUP_HOME = 'D:\kenyawashed\tools\rustup'
$env:CARGO_HOME = 'D:\kenyawashed\tools\cargo'
$env:CARGO_TARGET_DIR = 'D:\kenyawashed\cache\target'
$env:PATH = "D:\kenyawashed\tools\cargo\bin;$env:PATH"
```

Git Bash:

```bash
export TEMP='D:\kenyawashed\temp' TMP='D:\kenyawashed\temp'
export npm_config_cache='D:\kenyawashed\cache\npm'
export RUSTUP_HOME='D:\kenyawashed\tools\rustup' CARGO_HOME='D:\kenyawashed\tools\cargo'
export CARGO_TARGET_DIR='D:\kenyawashed\cache\target'
export PATH="/d/kenyawashed/tools/cargo/bin:$PATH"
```

- Bản build thử và file tạm lớn: `D:\kenyawashed\temp\<tên AI>\`. Đừng để thứ cần giữ ở đó, vì `setup.bat` xoá sạch `D:\kenyawashed\temp` khi build xong.
- Không chạy `npm install`, `npm ci` hay `setup.bat` khi AI khác đang làm: chúng dựng lại `node_modules` hoặc xoá file tạm của người khác.

## Kiểm tra

Chạy ở thư mục gốc, sau khi đặt biến ở trên:

```
npx tsc --noEmit
npm test
cargo test --manifest-path src-tauri/Cargo.toml
```

- Chỉ sửa giao diện thì không cần lệnh thứ ba. Sửa Rust thì chạy đủ ba.
- Sửa thứ nhìn thấy được thì chụp ảnh và mở ảnh ra xem: `_ai/skills/chup-man-hinh/SKILL.md`.
- Mọi test phải đạt. Gặp lỗi mà task này không sửa thì viết test bằng `it.fails` và ghi lỗi đó vào `_ai/HANDOFF.md`. Ai sửa xong thì đổi `it.fails` thành `it`.

## Đánh giá code

Người đánh giá không phải người viết. Ghi vào `review.md` của task, mỗi nhận xét một dòng:

```
[BLOCKER] src/core/store.tsx:100: lưu lỗi mà màn hình vẫn báo đã thêm. Cách sửa: trả danh sách về như cũ khi lưu hỏng.
```

- `[BLOCKER]`: sai kết quả, mất dữ liệu, lộ key, vỡ luật trong file này. Phải sửa mới được đóng task.
- `[WARN]`: có thể gây lỗi hoặc khó sửa về sau. Sửa, hoặc ghi lý do vì sao để lại.
- `[NIT]`: chuyện nhỏ về cách viết. Sửa hay không tuỳ người viết.
- Không có gì để nói thì ghi "Không thấy lỗi", kèm những gì đã kiểm tra.

## Cách viết

- Chữ trên giao diện, chú thích và tài liệu viết tiếng Việt, câu ngắn, từ dễ hiểu. Tên hàm, tên biến viết tiếng Anh.
- Đầu mỗi file code có vài dòng nói file làm gì. Chú thích nói vì sao, không kể lại code.
- Tài liệu không dùng biểu tượng cảm xúc, không dùng gạch ngang dài, không đánh số tiêu đề.
- Chỉ ghi "đã chạy" khi thật sự đã chạy.

## Đồ thị code graphify

Có thư mục `graphify-out/` và luật dùng ở `.agents/rules/graphify.md`. Đồ thị có thể cũ hơn code. Khi hai bên khác nhau thì tin code thật và `_ai/ARCHITECTURE.md`.
