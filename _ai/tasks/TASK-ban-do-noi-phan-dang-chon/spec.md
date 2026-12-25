# Bản đồ: phần đang chọn nổi lên

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app muốn: bấm vào một chỗ trên bản đồ thì mấy thứ phía sau mờ đi một chút, để phần đang chọn nổi lên và bản đồ đỡ rối.

Trước task này, đứng ở một khung thì hình ở giữa, các khung khác và tên của chúng vẫn sáng như thường và lộ xuyên qua khung đang xem. Chỉ lúc mở một nhóm mới có thứ mờ đi.

- Đứng ở một khung (bấm vào nó, dùng thanh tên nhánh hoặc phím mũi tên): khung đó cùng nhóm và việc của nó giữ nguyên độ sáng. Khung khác, hình ở giữa, vòng dưới đất, lưới núi và bụi mờ đi một phần nhưng vẫn nhìn ra.
- Tên của khung khác và chữ KENYAWASHED mờ đi. Tên nào nằm đè lên khung đang xem thì ẩn hẳn. Tên nhóm của khung khác ẩn.
- Rê chuột vào một khung đang mờ thì khung đó sáng lại như thường và hiện lại tên nhóm, để biết bấm vào là tới đó.
- Con trỏ nằm trong khung đang xem thì không chỉ trúng và không bấm trúng nhóm hay việc của khung ở phía sau. Muốn tới khung đó thì bấm vào nó ở ngoài khung đang xem, hoặc dùng thanh tên nhánh.
- Đi từ khung này sang khung khác: khung cũ mờ dần, khung mới sáng dần, không giật.
- Về toàn cảnh thì mọi thứ sáng lại như trước.
- Mở một nhóm thì vẫn như trước: mọi thứ ngoài nhóm đó mờ hẳn.
- Máy đặt giảm chuyển động thì đổi ngay, không có đoạn mờ dần.
- Hình nền trang giới thiệu không đổi khi chưa bấm vào khung nào. Bấm vào một khung ở đó thì cũng mờ như trang Bản đồ.
- Số lệnh vẽ của bản đồ không tăng.

## Target Files

- `src/modules/map/scene/spot.ts` (mới), `src/modules/map/scene/shaders.ts`, `src/modules/map/scene/BrainScene.ts`
- `src/modules/map/scene/strokes.ts`, `src/modules/map/scene/figures.ts`, `src/modules/map/scene/marks.ts`, `src/modules/map/scene/landscape.ts`
- `src/modules/map/scene/labels.ts`, `src/modules/map/scene/pick.ts`
- `tests/map-spot.test.ts` (mới)
- `_ai/arch/map.md`, `_ai/DECISIONS.md`

## Out of Scope

- Làm mờ các việc còn lại khi chọn một việc trong nhóm đang mở. Việc đang chọn đã có dấu to hơn và tên vàng.
- Đổi độ mờ lúc mở một nhóm.
- Đổi chỗ đứng của máy quay hay bố cục khung.
- Nút bật tắt hiệu ứng này trong Cài đặt.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
