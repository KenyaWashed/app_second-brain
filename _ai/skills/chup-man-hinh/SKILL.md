# Chụp màn hình

`chup.mjs` mở bản đã build trong Chrome ẩn và lưu mỗi trang một ảnh PNG. Dùng sau khi sửa thứ nhìn thấy được. Chụp xong phải mở ảnh ra xem, script không biết đẹp hay xấu.

## Chụp mọi trang

Build giao diện vào thư mục tạm trước, theo `_ai/skills/kiem-tra-va-build/SKILL.md`. Rồi:

```
node _ai/skills/chup-man-hinh/chup.mjs <thư mục đã build> <thư mục ảnh> 1440x900 dark
```

- Các cỡ nên chụp: `1440x900`, `1100x800`, `390x844` (điện thoại). Dashboard thêm `720x450`.
- Chụp cả `dark` và `light`.
- Chỉ cần vài trang thì thêm tên trang ở cuối: `map,proj,tree,edit,due,news,ai`. Cây và Sửa nằm trong tab Dự án, script tự bấm vào đó.
- Script báo lỗi khi trang có lỗi JavaScript hoặc bị tràn ngang.

## Bấm thử theo kịch bản

Đặt `STEPS` trỏ tới một file JSON. Mỗi bước có `name` là tên ảnh, còn lại chỉ ghi khi cần:

- `view`: mở trang nào.
- `click`: biểu thức JavaScript trả về nút cần bấm. Script bấm bằng chuột thật.
- `type`: chữ gõ vào ô đang chọn.
- `key`: các phím bấm lần lượt, cách nhau bằng dấu cách, ví dụ `"Tab Shift+Tab ArrowDown Enter Escape"`.
- `js`: biểu thức chạy trong trang, kết quả được in ra. Dùng để đo hay đọc chữ.
- `wait`: đợi thêm bao nhiêu mili giây trước khi chụp.

```json
[
  { "name": "mo-viec", "view": "edit", "click": "document.querySelector('.ed-row.is-node')" },
  { "name": "doi-ten", "click": "document.querySelector('.ed-pane .field')", "type": " thêm chữ" },
  { "name": "dong", "click": "document.querySelector('.ed-foot .pri')", "js": "document.querySelector('.toast-msg').textContent" }
]
```

Trên Dashboard, `window.__kwMap` có `focus(id)`, `overview()`, `locate(id)` và `stats()` để bay tới một nhánh hay đo tốc độ.

## Đặt sẵn dữ liệu

Đặt `SEED` trỏ tới một file JS, chạy trước khi app mở. Ví dụ bộ não trống:

```js
localStorage.setItem("kw-items-v1", "[]");
```

Bảng tin paper của trang News đọc khoá `kw-papers-v1`, dạng `{ papers: [...], at: mốc thời gian }`. Bản trình duyệt không lấy paper từ mạng, nên muốn chụp trang News có paper thì đặt sẵn khoá này. Mỗi paper theo kiểu `Paper` trong `src/core/types.ts`.

Chụp bản tiếng Anh thì thêm vào file `SEED`: `localStorage.setItem("kw-settings-v1", JSON.stringify({ lang: "en", welcomed: true }));`

Không lấy dữ liệu thật trong `data/` ra để chụp.

## Giữ máy nhẹ

Mỗi lúc chỉ chạy một lần chụp. Script tự tắt Chrome và xoá hồ sơ tạm của nó trong `D:\kenyawashed\temp\chup-man-hinh`.
