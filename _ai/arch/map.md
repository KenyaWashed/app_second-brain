# map: trang Dashboard (bản đồ 3D)

Thư mục `src/modules/map/`. Class CSS có tiền tố `map-`.

## File

- `MapView.tsx`: ghép cảnh 3D, chú thích, hai cột bên, thanh hỏi, thanh tên nhánh. Tạo cảnh một lần, dọn khi rời trang. Trợ lý là module khác nên tới qua prop `assistant`.
- `useSides.ts`: hai cột bên mở hay đóng theo bề rộng cửa sổ.
- `AskBar.tsx`: thanh hỏi ở đáy và thẻ trả lời trên nó. Tìm bằng `searchBrain`, hỏi bằng `askBrain` (cả hai ở `src/core/`), báo nguồn cho cảnh 3D qua `onSources`.
- `GroupPanel.tsx`: bảng của nhóm đang mở. Mỗi việc một dòng, việc đang chọn mở ra tóm tắt, thẻ, link, nút đổi trạng thái và ô deadline (News thì là nút đánh dấu đã đọc). Đổi sang Xong thì việc rời bản đồ và rời bảng, thông báo nói rõ điều đó.
- `MapBackdrop.tsx`: chỉ cảnh 3D, làm hình cho trang giới thiệu. Luôn vẽ một bộ não mẫu mới, không đọc dữ liệu trong máy.
- `SampleNotice.tsx`: dòng "Đây là bộ não mẫu" và nút xoá mẫu.
- `NotesPanel.tsx`: thanh ghi chú bên phải, chỗ thêm mới duy nhất ở Dashboard. Mỗi dòng một ý, ngừng gõ thì AI (hoặc từ khoá) gợi ý chỗ xếp. `NoteHint.tsx`: một gợi ý, bấm "Sửa" thì đổi được tên, nhánh, project, loại, chủ đề, tóm tắt trước khi thêm. `notes.ts`: phần tính toán, có test. `notesAi.ts`: `planNotes` hỏi một câu cho cả loạt dòng thường, `planLink` đọc trang rồi hỏi riêng cho dòng có link. `noteJobs.ts`: lệnh sửa bộ não và nghĩ cùng. `noteEdits.ts`: áp dụng và hoàn tác lệnh. `NoteCards.tsx`: thẻ xem trước, thẻ kết quả, thẻ nghĩ cùng.
- `UsageBox.tsx`: ô nhỏ ở góc dưới phải, số token các AI đã dùng tính theo M (class `map-tokens`).
- `en.ts`: bản tiếng Anh cho chữ của Dashboard. `MapView.tsx` và `scene/graph.ts` nạp nó. Chữ trong cảnh 3D (tên khung, tên nhóm giả, dòng trạng thái) được dịch lúc `buildGraph` chạy.
- `useGraph.ts`: dựng bố cục từ dữ liệu và danh sách AI đang nối. Chỉ `MapView` dùng.
- `Ruler.tsx`: thanh tên nhánh ở đáy. Không đủ chỗ thì còn một tên với nút trước và nút sau.
- `map.css`: CSS của trang. `ask.css`: CSS của thanh hỏi, thẻ trả lời và khung nguồn.
- `scene/`: cảnh 3D, không biết gì về React.

Trong `scene/`:

- `BrainScene.ts`: lớp chính, vòng lặp vẽ, tự hạ độ phân giải khi máy chậm.
- `graph.ts`: biến dữ liệu thành bố cục khung, nhóm, việc. `openSpots` và `openOrder` xếp việc của nhóm đang mở. Chỉ tính toán nên có test.
- `world.ts`: chỗ đứng hiện tại của từng thứ, trượt dần tới chỗ mới khi dữ liệu đổi.
- `camera.ts`: máy quay. `input.ts`: chuột, ngón tay, bàn phím. `pick.ts`: tìm thứ dưới con trỏ. `labels.ts`: chữ (thẻ HTML nằm trên canvas). `sources.ts`: khung vàng kèm số quanh nguồn của câu trả lời.
- `strokes.ts`, `figures.ts`, `marks.ts`, `landscape.ts`: nét, khối nhiều sợi, dấu trạng thái, mặt đất. `batch.ts`: gộp nhiều hình vào một lệnh vẽ. `shaders.ts`: màu và phần chung của shader (chương trình chạy trên card đồ hoạ). `math.ts`: phép tính nhỏ.
- `spot.ts`: khung đang xem nổi lên, khung đang rê chuột vào sáng lên. Giữ các mức mờ và độ sáng của từng khung (`Lights`), mỗi khung tự trượt dần tới đích. Chỉ tính toán nên có test.

## Dữ liệu đi thế nào

- `useGraph` gọi `buildGraph(brain, layers, aiNames)`, `MapView` đưa kết quả vào `scene.setGraph(graph)`. Cảnh báo lại qua `onFocus`, `onGroup`, `onOpen`, `onOpenAi`.
- Có ba mức xem: toàn cảnh, một khung, một nhóm. Cảnh giữ nhóm nào đang mở và báo `onGroup(nhóm, việc)`; `MapView` chỉ chép lại để vẽ bảng. Escape hoặc bấm chỗ trống thì lùi một mức.
- `MapView` đo các phần đang che rồi gọi `setInsets(trên, dưới, đáy, phải, trái)`, để máy quay đặt vòng việc vào phần còn trống.
- Khung gồm mỗi nhánh một khung, thêm News (chỉ bài chưa đọc) và Trạm AI (tên các model).
- Việc đã xong không lên bản đồ: `MAP_LAYERS` trong `scene/graph.ts` tắt lớp `done`, cả Dashboard lẫn hình nền trang giới thiệu dùng nó. Mỗi nhóm nhớ số việc đang ẩn (`GraphGroup.done`) để bảng của nhóm ghi "N đã xong đang ẩn". Phần trăm của nhánh vẫn tính cả việc đã xong.
- Việc không có nhóm, hoặc nhóm đã bị xoá, vào nhóm giả "Chưa vào project".
- Project đã lưu trữ (có nút và mọi nút đều xong, `archivedGroupIds` trong `src/core/helpers.ts`) không lên bản đồ, kể cả khi lớp `done` bật. Nút của nó không vào nhóm giả và không tính vào số đang ẩn. Phần trăm của nhánh vẫn tính chúng.

## Cần nhớ

- Khi ChatGPT là AI trả lời, thanh hỏi hiện "Đang dùng gói ChatGPT" và link xem lượt dùng. OpenAI yêu cầu, đừng bỏ.
- Cả bản đồ vẽ trong 8 lệnh vẽ (số đo lúc làm). Thêm hình mới thì thêm vào lô có sẵn, đừng tạo vật thể riêng cho từng việc.
- Thứ tự nét trong `buildLines` phải khớp với `moveLinks`. Đổi một bên thì đổi cả bên kia.
- `GroupPanel` và `world.ts` phải cùng xếp việc bằng `openOrder`, nếu không thứ tự ở bảng lệch với vòng việc trên bản đồ.
- Thẻ trả lời và bảng nhóm không đủ chỗ đứng cạnh nhau (cửa sổ hẹp hơn 1100px) thì chỉ hiện cái vừa dùng sau cùng: `cardFirst` trong `MapView.tsx`, class `is-card-first`. Vào thanh hỏi là thẻ hiện lại, nên Escape ở đó không bao giờ bỏ một thẻ đang ẩn.
- `MapView` đặt `--side` và `--side-left` lên thẻ `html`, để thông báo ở `core` nằm giữa hai cột. Rời trang thì phải bỏ đi.
- `<nav class="map-groups">` là danh sách nhóm chỉ hiện khi bấm Tab tới, để mở nhóm được bằng bàn phím. Nút bàn phím đang đứng bị gỡ khỏi bảng thì `standing` trong `MapView.tsx` đưa nó tới chỗ gần nhất.
- Cú bấm thứ hai của một lần bấm đúp bị bỏ qua trong `input.ts`, kể cả khi nó rơi vào bảng hoặc ngăn đọc vừa hiện ra dưới con trỏ. Bỏ điều này thì bấm đúp sẽ mở nhóm rồi đóng ngay.
- Hình dấu trong `marks.ts` phải giống `StatusMark` trong `src/core/ui/Marks.tsx`, vì chú thích dùng `StatusMark`.
- Chú thích không có nút "Đã xong". Cảnh vẫn biết vẽ dấu đã xong (`buildGraph` nhận lớp nào cũng được, test vẫn thử), nhưng không nơi nào trong app bật lớp đó. Muốn có lại nút bật thì thêm vào `LAYERS` trong `MapView.tsx`.
- Nhóm giả "Chưa vào project" chỉ có khi còn việc lẻ đang hiện. Việc lẻ đã xong không tự dựng ra một nhóm trống.
- Hai cột bên: trợ lý ở trái, ghi chú ở phải, đóng mở bằng tay nắm `.map-tab`. Từ 1360px cùng mở được, từ 1100px mỗi lúc một bên, hẹp hơn thì là ngăn đè lên bản đồ và vào trang luôn đóng. Các mốc nằm ở cả `useSides.ts` lẫn `map.css`, đổi thì đổi cả hai. Bề rộng cột là `--left-w`, `--right-w`, phần chúng chiếm của bản đồ là `--at-left`, `--at-right`.
- Từ 1100px, mở một project thì bảng của nó thay chỗ ghi chú trong `.map-right`, ô token luôn ở đáy cột đó. Hẹp hơn thì `.map-right` là `display: contents`, bảng tự đứng trên bản đồ.
- Thanh hỏi rộng tối đa 700px, đứng giữa hai cột nhờ `padding` của `.map-hud`. Máy quay chừa chỗ theo chiều cao của thanh hỏi lúc không có thẻ (`rest` trong `MapView.tsx`).
- Gợi ý và việc đọc của ô ghi chú nằm ngoài component (`hints`, `seen`, `scan` trong `NotesPanel.tsx`), nên mở nhóm hay sang trang khác rồi quay lại không hỏi AI lại, và mỗi lúc chỉ có một lượt đọc. Chữ đang ghi và các dòng đã đọc nằm ở localStorage, khoá `kw-map-notes-v1`. Mỗi lượt đọc tối đa 6 dòng, chưa nối AI thì `planByKeywords`. Gợi ý xong được lưu vào localStorage cùng ghi chú.
- Dòng là lệnh hay ý nghĩ dở: `planNotes` chỉ nhận ra nó (`jobs`), rồi `follow` trong `NotesPanel.tsx` hỏi thêm một câu bằng `noteJobs.ts`. AI có thể trả nhiều điều kiện cho một lệnh ("hôm nay hoặc hôm qua"), `finds` giữ hết. `pickItems` chọn mục gửi đi: lệnh có nói ngày thì mọi mục đúng ngày đều có mặt, chữ chỉ xếp thứ tự. `readEdit` đòi câu "say" ở cuối, thiếu là câu trả lời bị cắt nên không tự làm.
- `noteEdits.ts` sửa bộ não (`applyOps`), quyết định có phải hỏi trước không (`whyAsk`) và hoàn tác (`revertChanges`). Nút Hoàn tác trên thẻ chỉ trả lại các mục của lệnh đó, khác với nút ở Toast là quay cả kho về trước lần sửa gần nhất. Lệnh chỉ tự chạy khi thanh ghi chú đang hiện và dòng còn nguyên trong ô.
- Lệnh chạy xong thì dòng bị quên khỏi `seen`, để hôm sau viết lại đúng câu đó vẫn chạy. Lệnh bị hoàn tác thì dòng về ô kèm bản xem trước và nằm trong `seen`, để không tự chạy lại.
- Dòng AI bỏ qua (tiêu đề, câu chào) nằm trong trường `skipped` của `kw-map-notes-v1`, hiện mờ với nút "Vẫn thêm". Khi thêm một dòng, chữ người dùng viết không được mất: `summaryOf` trong `notes.ts` giữ nó ở tóm tắt, đủ cả dòng dài (chỉ câu gửi AI mới cắt ở 300 chữ). Bấm Hoàn tác thì `putBack` đưa các dòng về lại ô ghi chú, dù đang ở trang nào.
- Khung vàng quanh nguồn là thẻ HTML (`scene/sources.ts`), không phải hình 3D. Chỉ mục AI nhắc tới bằng số mới có khung. Các nguồn chung một khung nhánh thì máy quay bay tới đó, khác nhau thì về toàn cảnh.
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
- Chữ đang gõ, phạm vi và thẻ của thanh hỏi nằm ngoài component (`kept` trong `AskBar.tsx`), nên sang trang khác rồi quay lại vẫn còn. Tắt app thì mất.
- Nhánh trong gợi ý luôn được đối chiếu lại bằng `settleRoute`, vì máy khác có thể vừa xoá nhánh đó.
- Thẻ và thanh hỏi chia nhau chiều cao còn trống (`.map-ask` trong `ask.css`). Đừng đặt chiều cao cố định cho thẻ.
- Khi giảm chuyển động, dữ liệu đổi thì phải gọi `world.settle()` trước khi đặt máy quay, nếu không khung nằm lệch.
- Đoạn mở đầu chạy một lần mỗi lần mở app. Máy đặt giảm chuyển động thì không có đoạn mở đầu và cảnh chỉ vẽ lại khi có gì đổi.
- `dispose()` phải trả lại WebGL, vì trình duyệt chỉ cho mở một số ít cảnh cùng lúc.
- Khi chạy dev, hoặc khi đặt `window.__KW_TEST__` trước lúc mở trang, có `window.__kwMap` với `focus`, `open(nhóm, việc)`, `overview`, `skipIntro`, `locate`, `stats` để điều khiển cảnh từ kịch bản chụp ảnh.

## Test

`tests/map-graph.test.ts` cho `graph.ts`, `tests/map-spot.test.ts` cho `spot.ts`, `tests/map-notes.test.ts` cho `notes.ts`, `tests/note-jobs.test.ts` cho `noteJobs.ts` và `noteEdits.ts`, `tests/brain-search.test.ts` cho phần tìm và hỏi ở `core`. Phần vẽ thì xem bằng ảnh, theo `_ai/skills/chup-man-hinh/SKILL.md`.
