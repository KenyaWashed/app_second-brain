# Quyết định đang có hiệu lực

Mới nhất ở trên cùng. Mỗi mục ghi ngắn: chọn gì, vì sao, ngày nào. Quyết định bị thay thì sửa mục cũ thành "đã thay bằng ..." chứ không xoá.

## Ghi chú ra lệnh và nghĩ cùng

- Chọn: dòng ghi chú là lệnh thì AI sửa bộ não. Lệnh rõ thì làm luôn, có thẻ kết quả và nút Hoàn tác. Có xoá, có gộp, đổi hơn 10 mục, AI chưa chắc, hoặc còn mục chưa xét thì hiện bản xem trước và chờ bấm. Ý do AI tự nghĩ ra thì luôn chờ bấm.
- Vì sao: chủ app ghi "dời hết task hôm nay sang mai" mà app chỉ gợi ý thêm một task mang tên đó. Chủ app chọn mức này ngày 2026-12-27. Nó thay cho luật cũ "bấm Thêm mới vào bộ não" của mục "Ô ghi chú trên bản đồ", chỉ với dòng là lệnh.
- Token: câu hỏi đầu vẫn chung cho cả loạt và không gửi nội dung task. Dòng là lệnh hay ý nghĩ dở thì hỏi thêm một câu, chỉ kèm các mục liên quan (lệnh tối đa 40 mục và 10 project).
- Trường mới trong khoá `kw-map-notes-v1`: `cards` (lệnh chờ bấm và cuộc nghĩ dở của từng dòng). Bản lưu cũ không có thì coi như trống. Không đổi bảng SQLite hay lệnh Tauri.
- Lệnh không sửa nhánh, không sửa bài trong News, không xoá project.
- Ngày: 2026-12-27

## Một file app, một thư mục data

- Chọn: app của chủ app chỉ còn `kenyawashed.exe` và `data/` ở thư mục gốc. `setup.ps1` và `thay-exe.ps1` không còn ghi vào `KenyaWashed/`.
- Vì sao: mỗi file `.exe` dùng thư mục `data` cạnh nó, nên hai file là hai bộ ghi chú không đồng bộ với nhau. Chủ app đồng ý ngày 2026-12-27.
- `KenyaWashed/` vẫn còn trên máy, có thể có ghi chú thật và key. Chờ chủ app xem rồi mới chuyển vào `D:\kenyawashed\backup\`. AI không tự chuyển, không tự xoá. `.gitignore` và `_ai/RULES.md` vẫn chặn thư mục này.
- Ngày: 2026-12-27

## Thông báo Windows

- Chọn: thêm thư viện Rust chính thức `tauri-plugin-notification`. Giao diện gọi thẳng lệnh `plugin:notification|notify` của nó, không thêm gói npm và không thêm lệnh Tauri riêng.
- Trường mới, không bắt buộc: `Settings.assistant.toast` (thiếu là tắt), `noticed` trong khoá `kw-assistant-v1` (ngày đã xét báo gần nhất).
- Đã đo ngày 2026-12-26 trên máy chủ app: Windows chỉ hiện thông báo của app có trong Start Menu, tên lạ thì bị bỏ im lặng và không báo lỗi. Máy này hiện được vì bản cài đã đặt app vào Start Menu. Máy chỉ chép tay file `.exe` thì không hiện, nên Settings ghi rõ điều này. App thật với dữ liệu tạm: bật công tắc thì thông báo hiện sau 2 giây, mở lại app không báo lần hai.
- Ngày: 2026-12-26

## Dashboard, cột bên, trợ lý, hỏi bộ não và bộ não mẫu

- Chọn: top bar còn năm tab (Dashboard, Dự án, Tiến độ, News, Settings). Cây và Sửa nằm trong cột bên của Dự án. Mã trang trong `ViewName` không đổi. Bản thiết kế: `docs/superpowers/specs/2026-12-26-dashboard-design.md`, chủ app duyệt ngày 2026-12-26.
- Trường mới, đều không bắt buộc, bản app cũ bỏ qua được: `Settings.brainName` (tên bộ não), `Settings.seeded` (đã nạp mẫu hoặc đã từng có dữ liệu), `Settings.assistant` (công tắc của trợ lý), `Item.sample` (mục mẫu chưa ai sửa).
- Khoá localStorage mới: `kw-side-v1` (cột bên mở hay thu gọn), `kw-assistant-v1` (trợ lý mở hay đóng, chuyến đã đặt, lời nhắc để sau).
- Khoá `kw-map-notes-v1` thêm trường `skipped` (các dòng AI bỏ qua), để mở lại app vẫn thêm được chúng. Bản lưu cũ không có trường này thì coi như trống.
- Tìm trong bộ não bằng chữ, trên máy, không dùng embedding. AI chỉ nhận các mục tìm được. Vì sao: vài trăm mục thì tìm theo chữ đã đủ, không tốn token, chưa nối AI vẫn chạy.
- Trợ lý tính bằng luật viết sẵn, không gọi AI. Vì sao: không tốn token mỗi ngày và không bịa.
- Khung vàng quanh mục được dùng làm nguồn trả lời tính là "thứ đang chọn", nên được dùng màu vàng.
- Bỏ chế độ chat tự do với một model ở Dashboard. Ô đó giờ chỉ để hỏi bộ não.
- Ngày: 2026-12-26

## Project, Task, lưu trữ, trang Cài đặt và tiếng Anh

- Chọn: trên giao diện, nhóm gọi là "project" và việc gọi là "task". Dữ liệu không đổi: `kind: "group"`, loại `"Việc"`, không đổi bảng, cột hay lệnh Tauri nào.
- Lưu trữ: project có ít nhất một nút và mọi nút đã xong thì tự đóng. Đây là trạng thái tính ra (`archivedGroupIds` trong `src/core/helpers.ts`), không có trường mới. Project đã đóng rời bảng của trang Dự án và rời bản đồ, hiện ở tab "Lưu trữ" của trang Dự án. Trang Cây, Tiến độ và Sửa vẫn hiện, để còn chỗ mở lại.
- Trang "AI" đổi tên thành "Cài đặt", mã trang vẫn là `ai`.
- Ngôn ngữ: thêm trường `Settings.lang` (`"vi"` hoặc `"en"`, thiếu là `"vi"`). Cài đặt lưu thành một khối JSON nên lõi Rust không phải sửa, bản app cũ bỏ qua trường này.
- Cách dịch: chữ tiếng Việt là khoá của `t()` trong `src/core/i18n.ts`, bản tiếng Anh ở `src/core/en.ts` và `src/modules/<tên>/en.ts`. Không thêm thư viện.
- Không dịch: nội dung người dùng ghi, dữ liệu mẫu, lời dặn AI, câu AI trả lời, tóm tắt paper, lỗi từ lõi Rust.
- Vì sao: ngày 2026-12-25 chủ app muốn gọi Nhóm là Project, Việc là Task, project xong hết thì tự đóng và được lưu trữ, trang AI thành Cài đặt và chuyển được giữa tiếng Việt và tiếng Anh.
- Ngày: 2026-12-25

## Trang AI ghi rõ model và tài khoản

- Chọn: mỗi AI đã nối có dòng "Model" (model đang chọn, kèm tên model đã trả lời câu hỏi gần nhất) và dòng "Tài khoản". Dấu "đã nối" của Claude Code trong bảng `secrets` nay giữ thêm email: `đã nối|max · ten@vidu.com` (trước chỉ có tên gói). Sổ `kw-ai-usage-v1` thêm trường `model`.
- Vì sao: ngày 2026-12-25 chủ app muốn thấy rõ đang dùng model nào, của tài khoản nào.
- Giới hạn: Antigravity CLI không cho biết tài khoản Google đang đăng nhập, nên dòng đó chỉ nói vậy. Email chỉ hiện trên máy của người dùng, không gửi đi đâu.
- Bản nối cũ chỉ có tên gói: trang AI tự hỏi lại Claude Code một lần để có email.
- Ngày: 2026-12-25

## Ghi chú: một câu hỏi cho cả loạt, gợi ý deadline, sổ đếm token

- Chọn: thanh ghi chú gửi cả loạt dòng mới trong một câu hỏi AI (`src/modules/map/notesAi.ts`), AI xếp chỗ và gợi ý deadline cho từng dòng. AI không đọc cả bộ não: chỉ nhận tên nhánh, tên nhóm, và số việc tới hạn của từng ngày trong hai tuần tới.
- Bộ nhớ: gợi ý đã có được lưu cùng ghi chú (khoá `kw-map-notes-v1` thêm trường `hints`), nên một dòng chỉ tốn token một lần, mở lại app không hỏi lại.
- Sổ đếm token: khoá localStorage mới `kw-ai-usage-v1`, dạng `{ mã AI: { tokens, calls, guessed } }`. Lệnh `ai_chat` trả thêm trường `tokens` (có thể thiếu) khi nhà cung cấp báo số token: Claude Code, key Claude, OpenRouter và model tự thêm. ChatGPT và Gemini qua Antigravity không báo, giao diện ước chừng 3 ký tự một token và đánh dấu `~`.
- Vì sao: ngày 2026-12-25 chủ app muốn AI tự gợi ý deadline từ ghi chú và bộ não, không đốt token đọc lại mọi thứ mỗi lần, và thấy được số token các AI đã dùng trong app, tính theo M.
- Tên lệnh Tauri không đổi, chỉ thêm một trường trả về. Bản giao diện cũ bỏ qua trường đó.
- Ngày: 2026-12-25

## Ô ghi chú trên bản đồ: khoá `kw-map-notes-v1`

- Chọn: trang Bản đồ có ô ghi chú bên phải, bản đồ xích sang trái. Mỗi dòng là một ý. Ngừng gõ 4 giây thì AI đang nối (chưa nối thì từ khoá) gợi ý chỗ xếp, người dùng bấm "Thêm" mới vào bộ não. Chữ đang ghi và trạng thái mở, thu gọn nằm ở localStorage, khoá mới `kw-map-notes-v1`, dạng `{ text, open, seen }` (`seen` là các dòng đã đọc, để mở lại app không hỏi AI lại).
- Vì sao: ngày 2026-12-25 chủ app gửi ảnh và muốn có chỗ ghi nhanh cạnh bộ não, AI tự đọc và đề xuất cách bỏ vào bộ não.
- Ghi chú không vào SQLite và không đồng bộ: nó là giấy nháp, thứ đáng giữ thì bấm "Thêm" thành mục thật. Không thêm lệnh Tauri hay bảng nào.
- Token: mỗi dòng một câu hỏi xếp chỗ như ở ô ghi, mỗi lần tối đa 6 dòng, dòng đã đọc không hỏi lại trừ khi bấm "Gợi ý ngay".
- Ngày: 2026-12-25

## Bản đồ: đứng ở một khung thì thứ phía sau mờ đi

- Chọn: đang xem một khung thì mọi thứ không thuộc khung đó mất 62% độ sáng (núi 60%, thứ ở xa mờ thêm). Tên khung khác nhạt còn một nửa và vẫn bấm được, tên nhóm của khung khác ẩn, tên nào đè lên khung đang xem thì ẩn. Rê chuột vào khung đang mờ thì nó sáng lại. Con trỏ ở trong khung đang xem thì không bấm trúng nhóm hay việc của khung phía sau.
- Vì sao: ngày 2026-12-24 chủ app nói bấm vào bản đồ thì mấy thứ phía sau nên mờ đi một chút, để phần đang chọn nổi lên và đỡ rối. Nét trên bản đồ cộng sáng lên nhau, nên hình ở giữa và các khung khác lộ xuyên qua khung đang xem.
- Lúc mở một nhóm thì không đổi: mọi thứ ngoài nhóm vẫn mờ hẳn như trước.
- Các mức mờ nằm ở `src/modules/map/scene/spot.ts`.
- Ngày: 2026-12-24

## Tóm tắt paper: ngắn, và chạy tới khi hết

- Chọn: tóm tắt tiếng Việt chỉ một hai câu, tối đa 45 từ. Mỗi lượt vẫn 48 paper, nhưng còn paper chưa có tóm tắt thì một phút sau app tự chạy lượt kế, tới khi hết. Bấm "Dừng" thì việc tự tóm tắt đứng yên tới lần cập nhật sau, hoặc tới khi bấm "Tóm tắt tiếp".
- Vì lượt kế tới nhanh nên thêm ba điều giữ token: paper vừa gửi mà không có tóm tắt thì 2 giờ sau mới gửi lại. AI trả lời hỏng hai lô liền mà cả lượt không được gì thì lượt tự động nghỉ 12 giờ. Số lần thử ghi xuống máy chỉ tăng khi có cớ để nghĩ là tại paper, không tăng khi AI viết sai dạng cho cả lô.
- Vì sao: ngày 2026-12-24 chủ app mở app và thấy phần lớn paper còn tóm tắt tiếng Anh, vì mỗi 3 giờ mới được 48 paper. Chủ app muốn tóm tắt ngắn bằng tiếng Việt.
- Thay cho phần "tối đa 48 paper một lần cập nhật" của mục "AI tóm tắt paper bằng tiếng Việt" bên dưới. Các giới hạn khác của mục đó giữ nguyên: paper AI bỏ qua 3 lần thì thôi, AI hỏng thì việc tự tóm tắt nghỉ.
- Token: ước chừng 350 token mỗi paper, chưa đo lại sau khi rút ngắn. Lần đầu có khoảng 200 paper, mỗi ngày thêm chừng 50 tới 100 paper.
- Ngày: 2026-12-24

## Chép dự phòng dữ liệu trước khi thay file .exe

- Từ ngày 2026-12-27 chỉ còn một file `.exe` và một thư mục `data`, xem "Một file app, một thư mục data".
- Chọn: mỗi lần thay file `.exe` chủ app đang dùng, chép thư mục `data` vào `D:\kenyawashed\backup\<tên>\du-lieu` trước, bằng `_ai/skills/kiem-tra-va-build/thay-exe.ps1`. Script chỉ chép, đếm file và so mã băm, không mở nội dung.
- Vì sao: ngày 2026-12-24 chủ app dặn phải lưu lại dữ liệu đã viết trước khi cập nhật app.
- Đây là ngoại lệ duy nhất của luật "không chép thư mục `data`" trong `_ai/RULES.md`. Ngoài việc này, luật đó giữ nguyên: không mở, không đọc, không chép đi nơi khác, không đưa vào git.
- Bản chép có ghi chú thật và key. Nó chỉ nằm ở `D:\kenyawashed\backup\`. Bản cũ thì chủ app tự xoá khi không cần, AI không tự xoá.
- Ngày: 2026-12-24

## Bảng tin paper: bảng `papers`, ba lệnh Tauri, khoá `kw-papers-v1`

- Chọn: paper của trang News nằm ở bảng SQLite mới `papers` (`id` là mã arXiv, `day`, `data` là JSON, `updated_at`), không phải item của bộ não. Ba lệnh Tauri mới: `papers_list`, `papers_fetch`, `papers_save`. Bảng `settings` có thêm khoá `papers_at`. Bản trình duyệt dùng khoá localStorage `kw-papers-v1`. Cài đặt có thêm trường `papers` (`auto`, `ai`, `focus`), thiếu thì coi như bật hết.
- Vì sao: mỗi ngày có 50 tới 100 paper mới. Để chúng làm item thì bản đồ ngập, và mỗi paper lại bị đẩy lên Supabase. Paper chỉ là bản chép của thứ có sẵn trên mạng, mất thì lấy lại được.
- Hệ quả: bảng `papers` không đồng bộ. Paper đã quá 30 ngày không nguồn nào còn trả về thì bị xoá hẳn, và chỉ xoá sau một lần cập nhật trọn vẹn. Paper người dùng bấm "Lưu để đọc" thành một `NewsItem` bình thường, lên bản đồ và đồng bộ như mọi bài khác. Bản app cũ hơn mở cùng file SQLite thì chỉ không đụng tới bảng này.
- Ngày: 2026-12-24

## Nguồn paper và lịch tự cập nhật

- Chọn: lấy Daily Papers và danh sách đang hot từ `huggingface.co/api/daily_papers`, lấy paper mới theo chủ đề (SLM, model merging) và ghi chú của tác giả từ `export.arxiv.org/api/query`. App đang mở thì 3 giờ cập nhật một lần, lần hỏng thì 20 phút sau thử lại. Không có tác vụ nền của Windows: app tắt thì không cập nhật.
- `papers_fetch` chỉ nhận bốn kiểu câu hỏi cố định và tự ghép địa chỉ. Giao diện không đưa được địa chỉ tuỳ ý xuống Rust.
- Cửa sổ app không tải ảnh thu nhỏ của paper, để `csp` trong `tauri.conf.json` vẫn không cho nội dung từ máy chủ ngoài vào.
- Vì sao: hai nguồn này công khai, không cần key, và đủ cho các mục lọc chủ app muốn. Lịch nằm trong app thì không phải cài thêm gì vào Windows.
- Giới hạn: mục "Hội nghị lớn" dựa vào ghi chú tác giả tự ghi trên arXiv, không phải danh sách bài đã nhận hay giải thưởng.
- Ngày: 2026-12-24

## AI tóm tắt paper bằng tiếng Việt

- Chọn: sau mỗi lần cập nhật, app gửi paper chưa có tóm tắt cho AI đang nối, mỗi câu hỏi 8 paper, tối đa 48 paper một lần cập nhật (phần "tối đa 48 paper" đã thay bằng mục "Tóm tắt paper: ngắn, và chạy tới khi hết" ở trên). AI trả về tóm tắt tiếng Việt, nhãn `slm`, `merge`, `mine`, và từ khoá cho paper chưa có. Tắt được ở nút "Lịch" trên trang News.
- Vì sao: chủ app muốn mỗi paper có tóm tắt tiếng Việt. Gộp nhiều paper vào một câu hỏi thì lời dặn chỉ tốn một lần, khoảng 500 token mỗi paper (đo ngày 2026-12-24 qua Claude Code).
- Giữ token: paper AI bỏ qua 3 lần thì không gửi nữa. Hai lô liền không được gì thì dừng cả lượt. Lượt tự động hỏng hẳn (hai lô liền không được gì, cả lượt không được paper nào) thì việc tự tóm tắt nghỉ 12 giờ, hoặc tới khi người dùng bấm "Tóm tắt tiếp". Chưa nối AI thì hiện tóm tắt tiếng Anh của nguồn.
- Hướng nghiên cứu gửi kèm để chọn mục "Cho nghiên cứu của mình" lấy từ tên và từ khoá các nhóm của nhánh Research, hoặc từ mấy dòng người dùng tự ghi. Không gửi nội dung việc hay ghi chú.
- Ngày: 2026-12-24

## Việc đã xong không lên bản đồ

- Chọn: bản đồ và hình nền trang giới thiệu không vẽ việc có trạng thái Xong (`MAP_LAYERS` trong `src/modules/map/scene/graph.ts`). Chú thích bỏ nút "Đã xong". Bảng của nhóm ghi số việc đã xong đang ẩn.
- Vì sao: chủ app muốn bản đồ chỉ còn thứ phải làm, giống bài đã đọc rời khỏi bản đồ.
- Hệ quả: việc đã xong vẫn ở trang Cây, Dự án, Tiến độ, Sửa và vẫn tính vào phần trăm của nhánh. Nhóm xong hết vẫn đứng trên bản đồ để thêm việc mới.
- Ngày: 2026-12-24

## Deadline của việc

- Chọn: thêm trường `due` vào `BrainNode` và `RouteResult`. Giá trị là ngày theo lịch của máy, dạng `2026-12-30`, không có giờ. Không có trường này là chưa có deadline.
- Vì sao: chủ app muốn theo dõi việc theo lịch. Chỉ lưu ngày thì hai máy khác múi giờ vẫn thấy cùng một ngày.
- Hệ quả: item lưu thành JSON nên không đổi bảng SQLite hay Supabase, dữ liệu cũ vẫn đọc được. Đọc deadline phải qua `dueOf` trong `src/core/dates.ts`, vì giá trị từ máy khác hay từ JSON nhập vào có thể hỏng. Bản app cũ hơn vẫn giữ nguyên trường này khi sửa việc.
- Ngày: 2026-12-24

## Lịch tự vẽ, không dùng ô chọn ngày của trình duyệt

- Chọn: `src/core/ui/Month.tsx` vẽ lịch tháng, dùng cho cả trang Tiến độ và ô chọn deadline.
- Vì sao: ô có sẵn hiện theo ngôn ngữ của Windows, nên có máy ra tháng trước ngày sau và chữ tiếng Anh. Không cần thêm thư viện.
- Ngày: 2026-12-24

## Mức suy nghĩ của AI

- Chọn: ba mức Low, Medium, High cho từng AI, chưa chọn thì là Medium. Thêm trường cài đặt `efforts` (tên cách nối, `claude`, hoặc id của model tự gắn). Bản cài đặt cũ thiếu trường này vẫn đọc được.
- Nơi nào không nhận mức suy nghĩ thì app gửi lại câu hỏi không kèm nó, vẫn bị từ chối thì hạ trần token, và nhớ cách chạy được tới khi tắt app.
- Vì sao: chủ app muốn tự chỉnh, không chỉnh thì Medium. Chỉ lấy ba mức vì hãng nào cũng có.
- Hệ quả: mã model Gemini lưu không kèm đuôi mức suy nghĩ. Đuôi do bản cũ lưu được bỏ khi đọc.
- Ngày: 2026-12-24

## Mỗi câu hỏi gửi ít token nhất có thể

- Chọn: lời dặn AI viết bằng tiếng Anh, rất ngắn, câu trả lời vẫn là tiếng Việt và cũng ngắn. Gemini chạy với agent riêng `kenyawashed-answer`, không kèm hướng dẫn, công cụ hay plugin nào.
- Vì sao: đo ngày 2026-12-24, Antigravity gửi kèm hơn 31 nghìn token cho mỗi câu, nay còn khoảng 700. Lời dặn của app cũng bớt từ 12 đến 27 phần trăm token gửi đi qua Claude Code.
- Giới hạn: Claude Code luôn gửi kèm khoảng 950 token của nó, app không bỏ được.
- Ngày: 2026-12-24

## Lệnh `ai_stop`

- Chọn: thêm lệnh Tauri `ai_stop`, tắt chương trình trên máy (Claude Code, Antigravity) đang trả lời câu hỏi.
- Vì sao: bấm "Thôi chờ" trước đây chỉ ẩn câu hỏi đi, chương trình vẫn chạy tiếp và vẫn tính vào gói trả tháng.
- Giới hạn: câu hỏi gửi thẳng qua mạng (ChatGPT, OpenRouter, key) thì không rút lại được.
- Ngày: 2026-12-24

## Bản đồ có thêm mức xem một nhóm

- Chọn: bấm vào nhóm hay việc thì máy quay tới gần nhóm đó, tên việc hiện cạnh dấu, bảng bên cạnh có tóm tắt và nút đổi trạng thái. Bấm lần nữa vào việc đang chọn mới mở ngăn đọc.
- Vì sao: chủ app muốn bấm một cái là thấy ngay nội dung của mục đó.
- Ngày: 2026-12-24

## Dữ liệu mẫu nhường mọi bản đồng bộ

- Chọn: `items_replace_all` có thêm tham số `sample`. Lần mở đầu, dữ liệu mẫu được ghi với `updated_at` là 1.
- Vì sao: trước đây dữ liệu mẫu mang giờ hiện tại, nên đăng nhập đồng bộ trên máy mới thì dữ liệu mẫu thắng và ghi đè ghi chú thật.
- Ngày: 2026-12-24

## Thứ tự hỏi AI

- Chọn: gói trả tháng trước (ChatGPT, Claude Code, Gemini), rồi key Claude, OpenRouter, cuối cùng là model đánh dấu dự phòng. Chủ app chọn được một AI "hỏi trước".
- Vì sao: gói trả tháng hỏi thêm không mất thêm tiền, key và OpenRouter thì tính theo lượt.
- Hệ quả: người chỉ có key Claude vẫn giữ thứ tự như cũ.
- Ngày: 2026-12-24

## Trang giới thiệu luôn tối

- Chọn: trang giới thiệu dùng `always-dark` như trang Bản đồ.
- Vì sao: nửa bên phải là cảnh 3D, chỉ vẽ được trên nền đen.
- Ngày: 2026-12-24

## Nối AI bằng tài khoản, không chỉ bằng key

- Chọn: bốn cách nối, tên cố định là `chatgpt`, `claude_code`, `antigravity`, `openrouter`. Dấu "đã nối" nằm trong bảng `secrets` dưới đúng tên đó, nên giao diện hỏi bằng `secret_status` như hỏi key. Key dán tay vẫn dùng như cũ.
- Thêm lệnh Tauri: `ai_status`, `ai_connect`, `ai_connect_cancel`, `ai_cli_login`, `ai_disconnect`, `ai_models`, `sync_sign_up`, `sync_sign_out`. Lệnh cũ không đổi.
- Thêm trường cài đặt: `connectionModels` (model chọn cho từng cách nối), `aiFirst` (AI trả lời trước, trống là tự chọn), `welcomed` (đã xem trang giới thiệu). Bản cài đặt cũ thiếu trường thì lấy mặc định.
- Thêm trong bảng `settings`: `chatgpt_host` (mã của máy này), `chatgpt_account` (tài khoản đã đăng ký, không có token).
- Vì sao: chủ app muốn đăng nhập thay vì dán key. Mỗi hãng cho phép một kiểu khác nhau, chi tiết trong `_ai/PHAT-HANH.md`.
- Ngày: 2026-12-24

## Thêm thư viện Rust: ring và base64

- Chọn: `ring` để băm SHA-256, sinh số ngẫu nhiên và kiểm chữ ký lúc đăng nhập. `base64` để đổi các giá trị đó thành chữ.
- Vì sao: đăng nhập qua trình duyệt cần cả ba việc, tự viết thì dễ sai. Cả hai đã có sẵn trong app qua `reqwest`, nên file `.exe` gần như không to thêm.
- Ngày: 2026-12-24

## Một công tắc cho bản phát hành

- Chọn: `edition.json` ở thư mục gốc, cả giao diện và Rust cùng đọc lúc build. `cloudUrl` và `cloudAnonKey` có giá trị thì mọi người dùng chung máy chủ đó và không thấy ô nhập máy chủ. `connections` là các cách nối AI được bật.
- Vì sao: hiện chỉ chủ app dùng, sau này sẽ phát hành. Đổi một file là đủ, không phải tách code thành hai bản.
- File này đi kèm app nên chỉ chứa thứ công khai. Không để key bí mật ở đây.
- Ngày: 2026-12-24

## Cửa sổ tự vẽ thanh tiêu đề

- Chọn: trên Windows và Linux, cửa sổ không có thanh tiêu đề của hệ điều hành. Top bar là chỗ kéo cửa sổ, `src/core/layout/WindowButtons.tsx` vẽ ba nút. Trên macOS giữ thanh gốc.
- Vì sao: thanh trắng của Windows lệch hẳn với nền đen, chủ app thấy xấu.
- Hệ quả: màn hình nào phủ cả cửa sổ cũng phải có ba nút đó và một chỗ để kéo.
- Ngày: 2026-12-24

## Chỗ kéo tay ở trang Cây có tiền tố riêng cho từng bố cục

- Chọn: trong khoá `kw-tree-offsets`, tên nút có `wide:` đứng trước ở sơ đồ hai bên, `narrow:` ở bố cục một cột. Tên không có tiền tố là chỗ kéo từ sơ đồ cũ, app bỏ qua.
- Vì sao: sơ đồ mới xếp nút ở chỗ khác hẳn, cộng độ lệch cũ vào thì nút bay lung tung.
- Hệ quả: người dùng phải kéo lại những nút đã dời ở bản cũ. Tên khoá localStorage không đổi.
- Ngày: 2026-12-24

## Tối đa 2 agent chạy nền

- Chọn: cả dự án chỉ có tối đa 2 agent chạy nền cùng lúc, việc còn lại xếp hàng. Mỗi lúc một việc nặng (Chrome ẩn, cargo, build).
- Vì sao: máy có 7,4 GB RAM, năm agent cùng lúc làm máy lag và đầy RAM. Chủ app yêu cầu.
- Cách làm: mục "Giữ máy nhẹ" trong `_ai/RULES.md`, và các biến trong `.claude/settings.json` cho Claude Code.
- Ngày: 2026-12-24

## Bản đồ luôn tối

- Chọn: trang Bản đồ và top bar nằm trên nó luôn nền đen, kể cả khi app ở nền sáng. Làm bằng class `always-dark` trong `src/core/styles/tokens.css`.
- Vì sao: cảnh 3D vẽ bằng cách cộng ánh sáng lên nền đen, trên nền sáng thì không còn thấy nét.
- Ngày: 2026-12-23

## Top bar thay thanh bên

- Chọn: các trang nằm trên một thanh ở đầu cửa sổ. Hẹp hơn 1000px thì các trang chuyển vào ngăn mục lục bên phải.
- Vì sao: chủ app chọn cùng lúc với phong cách E6.
- Ngày: 2026-12-23

## Không đánh số

- Chọn: không đánh số khung, trang, mục trên giao diện. Phần trăm và số lượng việc vẫn hiện.
- Vì sao: chủ app yêu cầu khi duyệt thiết kế. Phần trăm và số lượng là dữ liệu nên giữ lại.
- Ngày: 2026-12-23

## Một repo, chia core và modules

- Chọn: giữ một thư mục code. Giao diện chia `src/core` và `src/modules`, Rust chia `platform` và `modules`. Module không dùng module khác.
- Vì sao: ba AI làm song song mà không đụng file của nhau. Tách nhiều repo chỉ thêm việc, vì app nhỏ và không có máy chủ riêng.
- Ranh giới do `tests/architecture.test.ts` giữ.
- Ngày: 2026-12-23

## Nhánh phân biệt bằng hình, không bằng màu

- Chọn: mỗi nhánh có một hình trong `BRANCH_SHAPES` (`src/core/types.ts`). Trường dữ liệu vẫn tên là `color`, nay là số thứ tự của hình trong bảng đó.
- Vì sao: màu vàng chỉ để dành cho thứ đang chọn và việc đang làm. Giữ tên `color` để dữ liệu đã lưu và đã đồng bộ vẫn đọc được.
- Hệ quả: không đổi thứ tự các hình trong `BRANCH_SHAPES`, thêm hình mới thì thêm vào cuối. Đổi thứ tự là nhánh cũ đổi hình.
- Ngày: 2026-12-23

## Giao diện theo bản vẽ E6

- Chọn: cả app theo bản E6: nền đen, nét trắng mảnh, góc vuông, vàng dùng rất ít. Bản vẽ gốc: `design/brain3d/styles/e6.js`, phim `design/brain3d/shots/e6.mp4`.
- Vì sao: bản đồ 3D cũ không đẹp, chủ app chọn E6 sau nhiều bản vẽ thử.
- Bản thiết kế đầy đủ: `docs/superpowers/specs/2026-12-23-giao-dien-e6-design.md`
- Ngày: 2026-12-23

## Mọi thứ nặng nằm ở ổ D

- Chọn: công cụ, cache, thư mục build và file tạm đều ở `D:\kenyawashed`. Dữ liệu app nằm cạnh file `.exe`.
- Vì sao: chủ app yêu cầu, để không tốn chỗ trên ổ C.
- Cách làm: các biến môi trường trong `_ai/RULES.md`, và `setup.ps1`.
- Ngày: có từ trước 2026-12-23, không rõ ngày chính xác
