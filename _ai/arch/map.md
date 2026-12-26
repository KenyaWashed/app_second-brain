# map: trang Dashboard (bản đồ 3D)

Thư mục `src/modules/map/`. Class CSS có tiền tố `map-`.

## File

- `MapView.tsx`: ghép cảnh 3D, chú thích, ô ghi, thanh tên nhánh. Tạo cảnh một lần, dọn khi rời trang.
- `Composer.tsx`: ô ghi. Ba chế độ: xếp vào bộ não, hỏi AI về bộ não, chat với một model. Có thẻ nháp để sửa trước khi lưu.
- `GroupPanel.tsx`: bảng của nhóm đang mở. Mỗi việc một dòng, việc đang chọn mở ra tóm tắt, thẻ, link, nút đổi trạng thái và ô deadline (News thì là nút đánh dấu đã đọc). Đổi sang Xong thì việc rời bản đồ và rời bảng, thông báo nói rõ điều đó.
- `MapBackdrop.tsx`: chỉ cảnh 3D, làm hình cho trang giới thiệu. Luôn vẽ một bộ não mẫu mới, không đọc dữ liệu trong máy.
- `SampleNotice.tsx`: dòng "Đây là bộ não mẫu" và nút xoá mẫu.
- `NotesPanel.tsx`: ô ghi chú bên phải. Mỗi dòng một ý, ngừng gõ thì AI (hoặc từ khoá) gợi ý chỗ xếp, bấm "Thêm" thì thành mục của bộ não. `notes.ts`: phần tính toán của nó, có test. `notesAi.ts`: dựng một câu hỏi cho cả loạt ghi chú và đọc câu trả lời (chỗ xếp, deadline, dòng bỏ qua).
- `UsageBox.tsx`: ô nhỏ ở góc dưới phải, số token các AI đã dùng tính theo M (class `map-tokens`, vì `map-usage` đã là link lượt dùng ChatGPT của ô ghi).
- `en.ts`: bản tiếng Anh cho chữ của Dashboard. `MapView.tsx` và `scene/graph.ts` nạp nó. Chữ trong cảnh 3D (tên khung, tên nhóm giả, dòng trạng thái) được dịch lúc `buildGraph` chạy.
- `useGraph.ts`: dựng bố cục từ dữ liệu và danh sách AI đang nối. Chỉ `MapView` dùng.
- `Ruler.tsx`: thanh tên nhánh ở đáy. Không đủ chỗ thì còn một tên với nút trước và nút sau.
- `map.css`: toàn bộ CSS của trang.
- `scene/`: cảnh 3D, không biết gì về React.

Trong `scene/`:

- `BrainScene.ts`: lớp chính, vòng lặp vẽ, tự hạ độ phân giải khi máy chậm.
- `graph.ts`: biến dữ liệu thành bố cục khung, nhóm, việc. `openSpots` và `openOrder` xếp việc của nhóm đang mở. Chỉ tính toán nên có test.
- `world.ts`: chỗ đứng hiện tại của từng thứ, trượt dần tới chỗ mới khi dữ liệu đổi.
- `camera.ts`: máy quay. `input.ts`: chuột, ngón tay, bàn phím. `pick.ts`: tìm thứ dưới con trỏ. `labels.ts`: chữ (thẻ HTML nằm trên canvas).
- `strokes.ts`, `figures.ts`, `marks.ts`, `landscape.ts`: nét, khối nhiều sợi, dấu trạng thái, mặt đất. `batch.ts`: gộp nhiều hình vào một lệnh vẽ. `shaders.ts`: màu và phần chung của shader (chương trình chạy trên card đồ hoạ). `math.ts`: phép tính nhỏ.
- `spot.ts`: khung đang xem nổi lên, khung đang rê chuột vào sáng lên. Giữ các mức mờ và độ sáng của từng khung (`Lights`), mỗi khung tự trượt dần tới đích. Chỉ tính toán nên có test.

## Dữ liệu đi thế nào

- `useGraph` gọi `buildGraph(brain, layers, aiNames)`, `MapView` đưa kết quả vào `scene.setGraph(graph)`. Cảnh báo lại qua `onFocus`, `onGroup`, `onOpen`, `onOpenAi`.
- Có ba mức xem: toàn cảnh, một khung, một nhóm. Cảnh giữ nhóm nào đang mở và báo `onGroup(nhóm, việc)`; `MapView` chỉ chép lại để vẽ bảng. Escape hoặc bấm chỗ trống thì lùi một mức.
- `MapView` đo bảng rồi gọi `setInsets(trên, dưới, đáy, phải)`, để máy quay đặt vòng việc vào phần còn trống.
- Khung gồm mỗi nhánh một khung, thêm News (chỉ bài chưa đọc) và Trạm AI (tên các model).
- Việc đã xong không lên bản đồ: `MAP_LAYERS` trong `scene/graph.ts` tắt lớp `done`, cả Dashboard lẫn hình nền trang giới thiệu dùng nó. Mỗi nhóm nhớ số việc đang ẩn (`GraphGroup.done`) để bảng của nhóm ghi "N đã xong đang ẩn". Phần trăm của nhánh vẫn tính cả việc đã xong.
- Việc không có nhóm, hoặc nhóm đã bị xoá, vào nhóm giả "Chưa vào project".
- Project đã lưu trữ (có nút và mọi nút đều xong, `archivedGroupIds` trong `src/core/helpers.ts`) không lên bản đồ, kể cả khi lớp `done` bật. Nút của nó không vào nhóm giả và không tính vào số đang ẩn. Phần trăm của nhánh vẫn tính chúng.

## Cần nhớ

- Khi ChatGPT là AI trả lời, ô ghi hiện "Đang dùng gói ChatGPT" và link xem lượt dùng. OpenAI yêu cầu, đừng bỏ.
- Cả bản đồ vẽ trong 8 lệnh vẽ (số đo lúc làm). Thêm hình mới thì thêm vào lô có sẵn, đừng tạo vật thể riêng cho từng việc.
- Thứ tự nét trong `buildLines` phải khớp với `moveLinks`. Đổi một bên thì đổi cả bên kia.
- `GroupPanel` và `world.ts` phải cùng xếp việc bằng `openOrder`, nếu không thứ tự ở bảng lệch với vòng việc trên bản đồ.
- Thẻ trả lời và bảng nhóm không đủ chỗ đứng cạnh nhau (cửa sổ hẹp hơn 1432px) thì chỉ hiện cái vừa dùng sau cùng: `cardFirst` trong `MapView.tsx`, class `is-card-first`. Vào ô ghi là thẻ hiện lại, nên Escape ở ô ghi không bao giờ bỏ một thẻ đang ẩn.
- `MapView` đặt `--side` lên thẻ `html` khi bảng mở, để thông báo ở `core` né bảng ra. Rời trang hay đóng bảng thì phải bỏ đi.
- `<nav class="map-groups">` là danh sách nhóm chỉ hiện khi bấm Tab tới, để mở nhóm được bằng bàn phím. Nút bàn phím đang đứng bị gỡ khỏi bảng thì `standing` trong `MapView.tsx` đưa nó tới chỗ gần nhất.
- Cú bấm thứ hai của một lần bấm đúp bị bỏ qua trong `input.ts`, kể cả khi nó rơi vào bảng hoặc ngăn đọc vừa hiện ra dưới con trỏ. Bỏ điều này thì bấm đúp sẽ mở nhóm rồi đóng ngay.
- Hình dấu trong `marks.ts` phải giống `StatusMark` trong `src/core/ui/Marks.tsx`, vì chú thích dùng `StatusMark`.
- Chú thích không có nút "Đã xong". Cảnh vẫn biết vẽ dấu đã xong (`buildGraph` nhận lớp nào cũng được, test vẫn thử), nhưng không nơi nào trong app bật lớp đó. Muốn có lại nút bật thì thêm vào `LAYERS` trong `MapView.tsx`.
- Nhóm giả "Chưa vào project" chỉ có khi còn việc lẻ đang hiện. Việc lẻ đã xong không tự dựng ra một nhóm trống.
- Thanh ghi chú dính mép phải, đóng mở bằng tay nắm `.map-notes-tab` đứng cùng bên (tay nắm do `MapView` vẽ, nên thanh đóng thì nó vẫn còn). Thanh ghi chú và bảng của nhóm không bao giờ hiện cùng lúc. `MapView` đo cái đang hiện rồi báo `setInsets`, máy quay (`camera.ts`) xích cả vòng khung sang trái ở mọi mức xem. Cửa sổ hẹp hơn 1100px thì CSS ẩn ô ghi chú, bề rộng đo được là 0 nên bản đồ không xích.
- Ô ghi rộng tối đa 680px, cao 64px lúc thu gọn (`COMPOSER_REST` trong `MapView.tsx` phải khớp với CSS). Có cột bên phải (ô token, thanh ghi chú) thì `.map-hud` chừa phần đó ra bằng `padding-right`, ô ghi và thanh tên nhánh đứng giữa phần còn lại, ô token cao tới sát đáy. Mở bảng của nhóm thì ô ghi về 560px.
- Gợi ý và việc đọc của ô ghi chú nằm ngoài component (`hints`, `seen`, `scan` trong `NotesPanel.tsx`), nên mở nhóm hay sang trang khác rồi quay lại không hỏi AI lại, và mỗi lúc chỉ có một lượt đọc. Chữ đang ghi và các dòng đã đọc nằm ở localStorage, khoá `kw-map-notes-v1`. Thanh ghi chú hỏi AI bằng `planNotes` (một câu cho tối đa 6 dòng), chưa nối AI thì `planByKeywords`. Gợi ý xong được lưu vào localStorage cùng ghi chú.
- Thẻ nháp của ô ghi có ô deadline (`.map-due`). Lịch mở ra nằm trong thẻ, thẻ tự cuộn khi không đủ chỗ.
- Khi một nhóm mở, mọi thứ khác mờ đi trong shader: mỗi hình mang số thứ tự nhóm của nó (`own`), hàm `calm` trong `shaders.ts` so với `uOpen`. Thêm loại hình mới thì phải ghi `own`.
- Đứng ở một khung thì thứ của khung khác, hình ở giữa, vòng đất, bụi và núi mờ đi một phần, để khung đó nổi lên. Hàm `aside` trong `shaders.ts` so số khung (`cell`) của mỗi hình với `uFocus`, các mức mờ nằm ở `spot.ts`. `quiet(own, cell)` lấy mức mờ hơn giữa `calm` và `aside`, nên lúc mở nhóm vẫn như cũ. Thêm loại hình mới thì ghi cả `cell` lẫn `own` rồi nhân với `quiet`.
- Lúc đó tên của khung khác cũng mờ đi (`ASIDE_NAME`), tên nhóm của khung khác ẩn, tên nào đè lên khung đang xem thì ẩn (`frameBox` trong `pick.ts`, `overlaps` trong `spot.ts`). Rê chuột vào khung nào thì khung đó hiện lại như thường.
- Con trỏ ở trong khung đang xem thì `pick` không trả về nhóm hay việc của khung khác: chúng đã mờ, bấm nhầm là bị đưa sang nhóm của khung khác. Ở toàn cảnh thì vẫn chỉ được thứ nằm sau một khung, miễn là chỉ thật trúng.
- Độ sáng của từng khung nằm trong mảng `uCell` (mỗi khung hai số: độ sáng còn lại, mức sáng thêm vì đang được chỉ). Lớp `Lights` trong `spot.ts` tính mỗi khung hình và giữ số theo khung chứ không theo số thứ tự, nên thêm hay xoá nhánh không làm sáng nhầm khung. Shader chỉ đọc mảng, không còn `uHover`, `uPush`. `uCell` có chỗ cho 64 khung (`CELLS`).
- Thứ đang mờ mà ở xa thì mờ thêm (`farther` trong `shaders.ts`, mức `ASIDE_FAR`). Khung đang giữ sáng và lúc mở nhóm thì `farther` bằng 1.
- Tên đang nhường khung đang xem mờ hơn, nên ngưỡng "đủ đậm để bấm" trong `Labels.hit` nhân với `dim` của tên đó. Bỏ điều này thì bấm vào tên của khung ở xa không ăn.
- Việc của nhóm đang mở giữ nguyên chỗ khi đổi trạng thái (`openOrder` nhận thứ tự đang hiện). Đừng xếp lại lúc đang mở, dấu sẽ nhảy khỏi tay người dùng.
- Vòng ngoài của nhóm có tối đa 14 việc có tên, việc còn lại nằm trong và có tên ở bảng. Tên dài mấy dòng là do `labels.ts` tính theo chỗ trống rồi đặt `--leaf` và `--lines`. Đổi cỡ chữ trong `map.css` thì sửa cả `LINE` và `AROUND`.
- `.map-label` phải giữ `transition: none !important`. Khi giảm chuyển động, `base.css` đặt thời gian chuyển là 0,01 ms cho mọi thẻ, và `offsetWidth` đọc ngay sau khi đổi `--leaf` vẫn là số cũ.
- Bấm là xử lý ở sự kiện `click`, không phải `pointerup`. Dùng `pointerup` thì trên màn hình cảm ứng, ngăn đọc vừa mở đã bị đóng.
- Có ngăn đang mở, hoặc cửa sổ app không phải cửa sổ đang dùng, thì cảnh chỉ vẽ khoảng 20 hình mỗi giây để nhường máy.
- Chữ đang gõ, chế độ và thẻ của ô ghi nằm ngoài component (`kept` trong `Composer.tsx`), nên sang trang khác rồi quay lại vẫn còn. Tắt app thì mất.
- Nhánh trong thẻ nháp luôn được đối chiếu lại bằng `settleRoute`, vì máy khác có thể vừa xoá nhánh đó.
- Thẻ và ô ghi chia nhau chiều cao còn trống (`.map-composer` trong `map.css`). Đừng đặt chiều cao cố định cho thẻ.
- Khi giảm chuyển động, dữ liệu đổi thì phải gọi `world.settle()` trước khi đặt máy quay, nếu không khung nằm lệch.
- Thẻ nháp nhớ chữ đã gửi (`from`). Gửi lại đúng chữ đó thì bị chặn, để không mất phần vừa sửa trong thẻ.
- Đoạn mở đầu chạy một lần mỗi lần mở app. Máy đặt giảm chuyển động thì không có đoạn mở đầu và cảnh chỉ vẽ lại khi có gì đổi.
- `dispose()` phải trả lại WebGL, vì trình duyệt chỉ cho mở một số ít cảnh cùng lúc.
- Khi chạy dev, hoặc khi đặt `window.__KW_TEST__` trước lúc mở trang, có `window.__kwMap` với `focus`, `open(nhóm, việc)`, `overview`, `skipIntro`, `locate`, `stats` để điều khiển cảnh từ kịch bản chụp ảnh.

## Test

`tests/map-graph.test.ts` cho `graph.ts`, `tests/map-spot.test.ts` cho `spot.ts`, `tests/map-notes.test.ts` cho `notes.ts`. Phần vẽ thì xem bằng ảnh, theo `_ai/skills/chup-man-hinh/SKILL.md`.
