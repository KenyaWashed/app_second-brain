# Thiết kế: Dashboard, gộp tab, hỏi bộ não, trợ lý và bộ não mẫu

Ngày: 2026-12-26. Trạng thái: chủ app đã duyệt ngày 2026-12-26. Hình đã duyệt ngày 2026-12-26, nằm trong `2026-12-26-dashboard-hinh/`.

Hình là mẫu về bố cục. Chỗ nào chữ trong file này khác hình thì theo chữ, các chỗ đó được ghi rõ.

## Vì sao

Lời chủ app:

- Top bar có quá nhiều tab. Cây và Sửa nên là phần nhỏ trong Dự án.
- Thanh ghi chú bên phải lưu thông tin tốt hơn ô ghi ở dưới đồ thị. Ô ghi ở dưới nên thành chỗ tra cứu đồ thị (RAG: app tìm mục liên quan trước, rồi AI trả lời dựa trên các mục đó).
- Bên còn lại cần một trợ lý tự nhắc: task đến hạn hôm nay, ngày mai, nhắc đặt vé.
- Trang AI thành Settings, có nút về trang đầu.
- Người khác dùng app thì được đặt tên bộ não của họ, và không thấy dữ liệu của chủ app.

## Xong thì được gì

- Top bar còn năm tab: Dashboard, Dự án, Tiến độ, News, Settings.
- Hỏi một câu ở Dashboard thì có câu trả lời kèm nguồn, và mục được dùng làm nguồn sáng lên trên đồ thị.
- Mở app là thấy ngay việc trễ, việc hôm nay, việc ngày mai và chuyến đi cần đặt vé, không tốn token.
- Bộ não mẫu ở máy cài mới không còn chữ nào từ dữ liệu của chủ app.
- Máy của chủ app: dữ liệu giữ nguyên, giữa đồ thị vẫn là Kenyawashed, không bị hỏi tên.

## Không làm

- App không tự mua vé, không đọc lịch Google hay email.
- Không dùng embedding (biến chữ thành dãy số để so nghĩa), không thêm bảng SQLite.
- Không đổi trang Tiến độ và News. News còn vài thứ theo chủ app: nút lọc SLM và Model merging, hướng nghiên cứu lấy từ nhánh Research. Ghi vào `_ai/PHAT-HANH.md`, làm trước khi đưa app cho người khác.
- Không đồng bộ tên bộ não, cài đặt trợ lý hay ghi chú nháp giữa các máy.
- Không nhắc khi app đang tắt.

## Điều sẽ làm hỏng việc này

- Mất hoặc trộn dữ liệu thật với dữ liệu mẫu.
- Bỏ ô ghi cũ mà thanh ghi chú không làm được việc của nó.
- Trợ lý nhắc sai nhiều tới mức chủ app không muốn nhìn.

## Các hướng đã cân nhắc

Chỗ đặt Bảng, Cây, Sửa (chủ app đã chọn B):

- A, thanh ngang dưới top bar: ít phải sửa hơn, nhưng có ba hàng tab chồng nhau.
- **B, cột bên thu gọn được:** danh sách nhánh vào luôn trong cột, Settings dùng cùng kiểu. Đổi lại mất 236px bề ngang, thu gọn còn 56px.

Cách tìm cho thanh hỏi (người thiết kế chọn, chủ app chưa nói):

- **Tìm theo chữ ngay trên máy:** nhanh, không tốn token, không thêm thư viện, chưa nối AI vẫn ra kết quả. Yếu ở từ đồng nghĩa và câu hỏi khác ngôn ngữ với dữ liệu.
- Embedding: hiểu nghĩa tốt hơn, nhưng phải tải model hoặc gọi dịch vụ có tính tiền, và phải tính lại mỗi khi sửa. Với vài trăm mục thì chưa đáng.
- Gửi cả bộ não như hiện nay: đơn giản nhất, nhưng tốn token, cắt ở 4000 ký tự, và không chỉ ra được nguồn.

Cách trợ lý biết phải nhắc gì (người thiết kế chọn):

- **Luật viết sẵn, tính trên máy:** chạy khi chưa nối AI, không tốn token, lần nào cũng ra như nhau.
- Hỏi AI mỗi lần mở app: linh hoạt hơn, nhưng tốn token mỗi ngày và có thể bịa.

## Điều hướng

Hình: `so-do-gop-tab.png`.

- Tab: Dashboard, Dự án, Tiến độ, News, Settings. Hai tên Dashboard và Settings giữ tiếng Anh ở cả hai ngôn ngữ. Chữ "Bản đồ" và "Cài đặt" chỉ tên trang ở nơi khác (nút, câu hướng dẫn) đổi theo.
- Mã trang trong `ViewName` giữ nguyên: `map`, `tree`, `proj`, `due`, `news`, `edit`, `ai`. Chỉ danh sách `NAV` còn năm mục. Đang ở `tree` hoặc `edit` thì tab Dự án sáng.
- Bấm tab Dự án thì mở Bảng.
- Bấm Escape ở trang khác vẫn về Dashboard như hiện nay.
- Ngăn mục lục: dưới Dự án có thêm Cây và Sửa thụt vào. Nút "Xem lại trang giới thiệu" ở đó bỏ đi, vì Settings đã có.
- Ô "Tìm" trên top bar giữ nguyên: nó mở một mục theo tên. Thanh hỏi ở Dashboard trả lời câu hỏi.

## Cột bên

Hình: `du-an-B-cot-ben.png`, `du-an-B-cay.png`.

- Một thành phần dùng chung trong `src/core/layout/`, cho Dự án và Settings. Rộng 236px, thu gọn còn 56px chỉ có icon. Lúc thu gọn, mỗi icon có tên cho trình đọc màn hình và chú thích khi rê chuột.
- Dự án: Bảng, Cây, Sửa, rồi danh sách nhánh kèm số mục, rồi Lưu trữ. Hàng nút chọn nhánh ở trang Bảng bỏ đi.
- Bấm một nhánh: ở Bảng và Cây thì mở Bảng của nhánh đó, ở Sửa thì chọn nhánh đó để sửa. Bấm Lưu trữ thì mở danh sách lưu trữ như hiện nay.
- Icon của Bảng là "Khung ba cột" (`icon-bang.png`). Nút thu gọn là dấu `«`, lúc đang gọn là `»`.
- Cây mặc định thu gọn, vì cây cần khung rộng từ 1160px mới toả hai bên. Bảng, Sửa và Settings mặc định mở. App nhớ riêng hai lựa chọn này.
- Cửa sổ hẹp hơn 1000px: cột thành hàng tab ngang ở đầu trang. Danh sách nhánh thành hàng thứ hai, chỉ hiện ở Bảng.

## Dashboard

Hình: `dashboard.png`.

- Trợ lý bên trái, đồ thị ở giữa, ghi chú bên phải, thanh hỏi và thanh tên nhánh ở dưới. Chú thích trạng thái chuyển lên giữa, ngay dưới top bar, vẫn là nút bật tắt. Ô đếm token vẫn ở góc dưới phải.
- Đồ thị nằm giữa phần còn trống. `setInsets` hiện chỉ biết phần bị che bên phải, phải thêm bên trái.
- Từ 1360px (cỡ cửa sổ mặc định): hai bên cùng mở được. Trợ lý rộng 300px, ghi chú 340px. Từ 1440px là 320px và 360px.
- Từ 1100px tới 1359px: mỗi lúc chỉ mở một bên, mở bên này thì bên kia đóng.
- Dưới 1100px: cả hai thành ngăn đè lên đồ thị, mở bằng tay nắm ở hai mép. Hiện nay ghi chú bị ẩn hẳn ở cỡ này. Phải có lại, vì ô ghi cũ không còn.
- Mỗi bên có tay nắm để đóng mở, app nhớ trạng thái.
- Mở một project trên đồ thị thì bảng của project thay chỗ thanh ghi chú như hiện nay. Trợ lý không đổi.

## Thanh hỏi bộ não

Hình: `dashboard-dang-hoi.png`. Thay cho ô ghi (`Composer.tsx`). Ba chế độ cũ (xếp vào bộ não, hỏi, chat với một model) bỏ đi, chỉ còn hỏi.

### Tìm

- Phần tìm là hàm thuần trong `src/core/`, có test, không đụng React hay mạng.
- Tìm trong: task và ý tưởng (kể cả đã xong), project, nhánh, bài trong News, ghi chú nháp đang có ở thanh bên phải, và paper trong bảng `papers`.
- Bốn nút chọn phạm vi: Tất cả, Task (gồm ý tưởng và project), Ghi chú, Paper (gồm bài trong News).
- Bỏ dấu tiếng Việt khi so, nhưng khớp đúng dấu thì điểm cao hơn. Tên mục nặng hơn tóm tắt và thẻ. Khớp tên project hoặc nhánh thì các task bên trong cũng được tính. Từ hiếm nặng hơn từ hay gặp.
- Hiểu vài cách nói về thời gian và trạng thái: hôm nay, ngày mai, tuần này, quá hạn, trễ, đang làm, chưa làm, đã xong, và các chữ tiếng Anh tương ứng. Task hợp với các chữ này được cộng điểm. Chúng không lọc bỏ mục nào, vì câu "E2D đã xong chưa?" cần thấy cả task chưa xong. Ghi chú và paper không có deadline hay trạng thái nên không được cộng.
- Lấy tối đa 12 mục, tổng không quá 3000 ký tự.

### Trả lời

- Gửi cho AI: câu hỏi, ngày hôm nay, và các mục tìm được, mỗi mục có một số. Lời dặn AI: chỉ trả lời từ các mục này, ghi số nguồn dạng `[1]`, không thấy thì nói là không thấy.
- App đọc các số trong câu trả lời. Số không có trong danh sách thì bỏ. Dưới câu trả lời là danh sách nguồn được nhắc tới, bấm vào thì mở mục đó. Paper chưa lưu thì mở link, ghi chú nháp thì đưa con trỏ về dòng đó.
- AI không ghi nguồn nào thì hiện các mục đã gửi, với tiêu đề "Các mục AI đã đọc", và không làm sáng gì trên đồ thị.
- Tìm được ít hơn hai mục: gửi bản tóm tắt cả bộ não như cách hiện nay (`brainAsText`), kèm dòng "Không thấy mục nào khớp rõ, AI đọc tóm tắt cả bộ não." Nhờ vậy câu hỏi rộng như "hôm nay tôi nên làm gì" vẫn trả lời được, kể cả khi hôm nay không có gì đến hạn. Cách này chỉ dùng ở phạm vi Tất cả và Task. Ở Ghi chú và Paper thì báo không tìm thấy, không hỏi AI.
- "Hỏi tiếp" gửi kèm câu hỏi và câu trả lời ngay trước đó, tối đa 600 ký tự. Các nguồn của câu trước được giữ lại trong danh sách gửi đi, tối đa 6 mục, rồi thêm mục tìm được từ câu mới. Nhờ vậy "còn cái thứ hai thì sao" vẫn hiểu được. Đóng thẻ thì quên. Tắt app thì mất.
- Chưa nối AI, hoặc AI lỗi: vẫn hiện các mục tìm được, kèm một dòng nói rõ lý do và nút mở Settings, mục AI.
- Dòng "Đang dùng gói ChatGPT" và link xem lượt dùng phải giữ khi ChatGPT là AI trả lời, vì OpenAI yêu cầu.
- Có nút dừng khi đang chờ, như hiện nay.

### Trên đồ thị

- Mục được nhắc tới và đang có trên đồ thị thì có khung vuông vàng kèm số. Khung là thẻ HTML đi theo nút, như tên nhánh, không thêm lệnh vẽ 3D.
- Các nguồn cùng nằm trong một nhánh thì máy quay bay tới nhánh đó. Khác nhánh thì về toàn cảnh.
- Task đã xong và project đã lưu trữ không có trên đồ thị nên chỉ có trong danh sách nguồn.
- Đóng thẻ trả lời thì khung vàng mất.

## Thanh ghi chú nhận thêm việc

Bỏ ô ghi cũ thì thanh ghi chú là chỗ thêm mới duy nhất ở Dashboard, nên phải làm được những việc ô cũ đang làm:

- **Dán link:** hiện chỉ ô ghi cũ mở trang, đọc và tóm tắt. Dòng có link trong ghi chú phải đi qua `routeWithAi`, để có tên, tóm tắt và thẻ. Dòng thường vẫn đi chung một câu hỏi qua `planNotes`.
- **Sửa trước khi thêm:** mỗi gợi ý sửa được tên, nhánh, project, loại (task hay ý tưởng) và deadline. Bài News thì sửa được chủ đề, dòng có link thì sửa được tóm tắt. Các ô này gập lại, bấm "Sửa" mới mở.
- **Dòng AI bỏ qua vẫn thêm được:** hiện nay dòng AI coi là tiêu đề hay câu chào thì không có nút nào. Phải có một dòng mờ "AI bỏ qua dòng này" với nút "Vẫn thêm", chỗ xếp đoán bằng từ khoá.
- **Máy không vẽ được 3D:** hiện nay thanh ghi chú không hiện khi không có WebGL. Trợ lý, ghi chú và thanh hỏi phải dùng được cả lúc đó, và câu báo lỗi phải chỉ sang thanh ghi chú.

## Trợ lý

Module mới `src/modules/assistant/`. `src/App.tsx` đưa nó vào trang Dashboard, vì hai module không được dùng thẳng của nhau. Mọi thứ tính trên máy, không gọi AI.

Thứ tự từ trên xuống:

- **Câu tóm tắt,** theo mẫu có sẵn: hôm nay mấy task đến hạn, mấy task trễ, nên làm gì trước. Việc nên làm trước là task trễ lâu nhất, không có thì là task hôm nay đang làm. Không có gì thì ghi "Hôm nay chưa có gì đến hạn."
- **Quá hạn:** có nút "Xong" và "Dời sang hôm nay".
- **Hôm nay** và **Ngày mai.**
- **Nhắc nhở:** chuyến đi cần đặt vé, rồi task đến hạn trong 2 tới 7 ngày tới, tối đa 5 mục.

Quy tắc:

- Mục nào trống thì ẩn cả tiêu đề. Bấm tên thì mở ngăn đọc. Bấm dấu trạng thái ở đầu dòng thì đánh dấu xong. Thay đổi trên task có nút Hoàn tác chung của app.
- Qua nửa đêm thì danh sách tự đổi theo ngày mới.
- "Để sau" ẩn lời nhắc tới ngày hôm sau.
- Lời nhắc đã bấm "Đã đặt" hoặc "Để sau" nằm trong dòng gập "Đang ẩn" ở cuối mục Nhắc nhở, có nút "Nhắc lại". Bấm nhầm thì lấy lại được cho tới ngày đi.

Nhắc đặt vé:

- Nguồn là task chưa xong có deadline (đọc cả tên lẫn tóm tắt, vì lúc thêm từ ghi chú AI có thể viết lại tên và chữ gốc nằm ở tóm tắt), và dòng ghi chú có ghi ngày dạng 10/1. Dòng chỉ ghi "mai" hay "ngày kia" thì không tính, vì ghi chú không lưu ngày viết. Ngày đi cách hôm nay từ 1 tới 45 ngày.
- Nhận ra chuyến đi khi có chữ: vé, bay, chuyến, du lịch, khách sạn, đặt phòng, flight, trip, hotel. Hoặc khi có "đi" đứng ngay trước một tên viết hoa chữ đầu, ví dụ "đi Đà Nẵng". "đi họp" thì không tính. Các chữ "ra", "vào", "về", "tới" không dùng, vì chúng bắt nhầm câu như "Đọc paper về LLM".
- Nút: "Mở trang đặt vé" mở trình duyệt với một trang tìm kiếm Google, chữ tìm gồm "vé đi", nơi đến và ngày. Không rõ nơi đến thì dùng tên task hoặc dòng ghi chú. Chỉ mở khi người dùng bấm, và lúc đó Google nhận được nơi đến với ngày đi. "Đã đặt" thì không nhắc chuyến đó nữa. "Để sau" như trên.
- Chuyến đi được nhớ theo nơi đến và ngày, không theo id. Không rõ nơi đến thì theo chữ của dòng và ngày. Nhờ vậy dòng ghi chú được thêm vào bộ não thì vẫn nhớ là đã đặt.

Thông báo của Windows:

- Mặc định tắt. Bật thì mỗi ngày một thông báo, vào lúc 8 giờ sáng hoặc lần đầu mở app sau 8 giờ, ghi số task trễ, hôm nay và chuyến đi. Không có gì thì không báo.
- Chỉ báo khi app đang mở.
- Cần thêm thư viện chính thức `tauri-plugin-notification`. Làm sau cùng, tách thành một task riêng.
- Rủi ro: tài liệu Tauri ghi rằng trên Windows, thông báo chỉ chạy với app đã cài, còn chủ app đang chạy file `.exe` chép tay. Bước đầu của task này là thử trên đúng file đó. Không hiện được thì dừng, báo chủ app, và công tắc không được đưa vào app.

## Settings

Hình: `settings-chung.png`, `settings-tai-khoan.png`.

- **Chung:** tên bộ não, ngôn ngữ, nền.
- **AI:** nối AI, thứ tự hỏi, phần nâng cao. Giữ nguyên nội dung hiện có.
- **Tài khoản:** đăng nhập và đồng bộ hiện có, phần "Trang đầu".
- **Trợ lý:** bốn công tắc: task hôm nay và ngày mai, task quá hạn, đặt vé, thông báo Windows. Khác hình: các công tắc chỉ nằm ở đây, không nằm ở mục Chung, để một thứ không có hai chỗ chỉnh.
- **Dữ liệu:** thư mục đang lưu, và nút sang trang Sửa để xuất, nhập JSON.
- Nút "Về trang đầu" nằm cuối cột bên và ở mục Tài khoản. Bấm vào không đăng xuất, không xoá gì.
- Nơi khác mở Settings vì chuyện AI (bấm Trạm AI, News, thanh hỏi) thì vào thẳng mục AI.

## Trang đầu và tên bộ não

Hình: `trang-dau.png`, `dat-ten-bo-nao.png`.

- Ba bước: tài khoản, đặt tên, nối AI. Đăng nhập xong, tạo tài khoản xong hoặc bấm "Dùng không cần tài khoản" thì tới bước đặt tên.
- Tên dài tối đa 20 ký tự, bỏ khoảng trắng thừa ở hai đầu. Gõ tới đâu, tên giữa hình đổi tới đó. "Để sau" ở máy mới thì lưu tên trống và dùng tên chung. Ở máy đã dùng app (`welcomed` đúng) thì "Để sau" không lưu gì, tên đang có giữ nguyên.
- Người đã dùng app mà bấm "Về trang đầu" thì tên hiện sẵn trong ô, và có thêm nút "Quay lại app" ở mọi bước.
- Tên hiện ở giữa đồ thị, giữa trang Cây, và trong ô ở Settings. Logo và chữ KENYAWASHED trên top bar là tên app, không đổi.

Lưu ở trường mới `Settings.brainName`, đọc theo luật:

| `brainName` | `welcomed` | Tên hiện ra |
|---|---|---|
| có chữ | bất kỳ | chữ đó |
| trống (máy mới bấm "Để sau", hoặc xoá tên trong Settings) | bất kỳ | Your brain |
| chưa có trường này | đúng | Kenyawashed (máy đang dùng app từ trước) |
| chưa có trường này | sai | Your brain |

## Bộ não mẫu

Hình: `trang-dau.png`, `bo-nao-mau-ngau-nhien.png`.

- Tên lấy từ danh sách tiếng Anh cố định. Không dịch theo ngôn ngữ.

| Nhánh | Project |
|---|---|
| Work | Meetings, Reports, Clients, Planning |
| Study | Courses, Reading, Languages, Exams |
| Health | Workout, Meals, Sleep |
| Finance | Budget, Savings, Bills |
| Ideas | Writing, Side projects, Sketches |
| Travel | Trips, Bookings, Packing |
| Home | Repairs, Groceries, Garden |
| Hobbies | Music, Photography, Games |
| People | Family, Friends, Events |

- Mỗi lần dựng: 4 tới 7 nhánh, mỗi nhánh 2 tới 3 project, mỗi project 1 tới 4 task, hình và trạng thái ngẫu nhiên. Ít nhất một task đang làm. Thêm 3 tới 5 bài News mẫu. Mỗi nhánh và project có từ khoá tiếng Việt lẫn tiếng Anh, để đoán chỗ bằng từ khoá vẫn chạy.
- Trong bộ mẫu lưu vào app có vài task đến hạn hôm nay, ngày mai và tuần này, để trợ lý không trống ở lần mở đầu.
- **Hình trang đầu** luôn là một bộ mẫu dựng mới mỗi lần mở, có News và AI Stations, không bao giờ là dữ liệu trong máy. Chữ trong hình luôn là tiếng Anh.
- **Dashboard của máy mới** có một bộ mẫu được lưu thật, bấm và sửa được. Nó không cần giống hình ở trang đầu.
- Mục mẫu mang trường mới `sample: true` trong dữ liệu của nó. Người dùng sửa mục nào thì trường đó bị bỏ, mục ấy thành dữ liệu của họ. Việc này làm ở một chỗ là `upsert` trong `src/core/store.tsx`.
- Khi còn mục mang dấu mẫu, trên thanh hỏi có một dòng "Đây là bộ não mẫu" và nút "Xoá mẫu, bắt đầu trống". Bấm thì hỏi lại, rồi xoá, và hoàn tác được. Chỉ xoá mục còn dấu mẫu. Nhánh hay project mẫu đang chứa mục của người dùng (thêm mới hoặc đã sửa) thì giữ lại và bỏ dấu mẫu, để dòng này không hiện mãi.
- Id của mục mẫu có đoạn ngẫu nhiên, để hai máy không trùng nhau.
- Sau khi xoá mẫu, Dashboard trống có tên ở giữa và nút tạo nhánh đầu tiên.
- `src/core/seed.ts` bỏ hết dữ liệu của chủ app. Nút "Về dữ liệu mẫu" ở trang Sửa cũng ra bộ mẫu mới này.

### Ba lỗi phải tránh

- **Mẫu quay lại sau khi xoá.** Hiện nay app thấy kho trống là nạp mẫu. Cần trường `Settings.seeded`, bật khi vừa nạp mẫu hoặc khi đọc thấy có dữ liệu. Chỉ tự nạp mẫu khi kho trống, `seeded` chưa bật và `welcomed` cũng chưa bật. Kho trống ở máy đã dùng từ trước thì để trống.
- **Mẫu trộn vào dữ liệu thật ở máy thứ hai.** Mẫu cũ có id cố định trùng với dữ liệu thật nên bị đè, mẫu mới thì không trùng. Trong lần đồng bộ đầu tiên sau khi đăng nhập (`sync_since` đang trống), nếu tài khoản đã có mục chưa xoá thì trước khi đẩy lên phải bỏ các mục còn dấu mẫu và chưa từng đẩy (`dirty` bằng 1). Bỏ là xoá hẳn dòng ở máy này. Nhánh, project mẫu đang chứa mục của người dùng thì giữ và bỏ dấu mẫu. Các lần đồng bộ sau không bỏ gì, để không đụng mẫu người dùng tự nạp lại ở trang Sửa. Có test Rust.
- **Đoán link theo nhánh của chủ app.** `guessFromLink` ghi sẵn nhánh `comp`, `personal`, `research`, `learn`, `notice`. Bộ não không có nhánh đó thì hiện nay app để tạm vào nhánh đang mở. Phải đoán bằng từ khoá của các nhánh đang có trước, không khớp mới để tạm.

## Dữ liệu thay đổi

Mọi thứ dưới đây là thêm mới và không bắt buộc, bản app cũ bỏ qua được. Ghi vào `_ai/DECISIONS.md` trước khi code. Không đổi bảng, cột, tên lệnh Tauri hay bảng Supabase.

| Chỗ | Nội dung |
|---|---|
| `Settings.brainName` | tên bộ não |
| `Settings.seeded` | đã nạp mẫu hoặc đã từng có dữ liệu |
| `Item.sample` | mục mẫu chưa ai sửa, nằm trong JSON của mục nên đồng bộ mang theo |
| `Settings.assistant` | bốn công tắc, thiếu thì ba cái đầu bật, thông báo Windows tắt |
| localStorage `kw-side-v1` | cột bên đang mở hay thu gọn, riêng cho Cây và cho các trang khác |
| localStorage `kw-assistant-v1` | trợ lý đang mở hay đóng, chuyến đã đặt kèm ngày đi (qua ngày thì xoá), lời nhắc để sau, ngày đã báo gần nhất |

## Ràng buộc

- Theo phong cách E6 trong `_ai/RULES.md`. Khung vàng quanh nguồn tính là "thứ đang chọn", ghi thêm điều này vào `_ai/DECISIONS.md`. Số nguồn là dữ liệu, không phải đánh số mục.
- Mọi chữ mới có bản tiếng Anh. Mọi trang trừ Dashboard và trang đầu đọc được ở nền sáng.
- Dùng được bằng bàn phím: cột bên, tay nắm, danh sách nguồn, nút của trợ lý.
- Script chụp ảnh tìm trang theo thứ tự nút trên top bar, nên phải sửa theo năm tab và cột bên.

## Chia việc

Năm task làm lần lượt, vì chúng cùng sửa `src/App.tsx`, trang Dashboard và Settings. Mỗi task xong là app vẫn dùng được.

- **Khung mới:** năm tab, cột bên cho Dự án và Settings, icon, nút về trang đầu.
- **Tên và bộ não mẫu:** bước đặt tên, bộ mẫu mới, ba lỗi phải tránh.
- **Trợ lý:** thanh bên trái, bố cục hai bên của Dashboard, luật nhắc.
- **Thanh hỏi bộ não:** tìm, trả lời có nguồn, khung vàng trên đồ thị, thanh ghi chú nhận thêm việc.
- **Thông báo Windows.**

Code hiện có nhiều thay đổi chưa commit và mười task chờ đánh giá. Nên commit phần đang có trước khi bắt đầu, để tách được cái cũ với cái mới.

## Kiểm tra

- `npx tsc --noEmit`, `npm test`, và `cargo test` cho phần đồng bộ.
- Test đơn vị: tìm và chấm điểm, đọc số nguồn, luật trợ lý và chuyến đi, luật tên bộ não, bộ mẫu (đúng số lượng, không còn tên nào từ dữ liệu cũ), không nạp mẫu lần hai, sửa một mục mẫu rồi xoá mẫu thì mục đó còn.
- Năm file test đang dựa vào `buildSeedItems`: `routing`, `papers`, `paper-feed`, `tree-layout`, `usage`. Chuyển chúng sang một bộ dữ liệu cố định nằm trong `tests/`.
- Ảnh: năm tab ở 1440, 1360, 1100 và 390px, nền tối và nền sáng, hai ngôn ngữ.
- App thật với `KENYA_DATA_DIR` ở thư mục tạm: máy mới từ trang đầu tới Dashboard, xoá mẫu rồi mở lại, hỏi một câu qua AI đang nối. Không dùng dữ liệu thật của chủ app.
- Máy đang dùng từ trước: giả lập bằng dữ liệu tạm có `welcomed` đúng và không có `brainName`, tên phải là Kenyawashed và dữ liệu không đổi.

## Để người làm tự quyết

- Tên file, tên hàm, cách chia thành phần, tên class CSS theo tiền tố của module.
- Công thức chấm điểm cụ thể khi tìm, miễn đạt các luật ở trên.
- Tên các task mẫu bằng tiếng Anh, miễn chung chung và không giống dữ liệu của chủ app.
- Chuyển động khi mở, đóng hai thanh bên, miễn tắt được khi máy đặt giảm chuyển động.
