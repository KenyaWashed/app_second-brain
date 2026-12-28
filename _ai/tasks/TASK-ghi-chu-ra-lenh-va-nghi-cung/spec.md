# Ghi chú ra lệnh và nghĩ cùng

- Người viết code: Claude
- Người đánh giá: Gemini hoặc ChatGPT

## Yêu cầu

Chủ app ghi "Các task có deadline hôm nay hoặc hôm qua thì toàn bộ dời thêm 1 ngày là ngày mai" và app chỉ gợi ý thêm một task mang tên đó. Chủ app muốn ghi chú biết sửa bộ não và biết nghĩ cùng. Ngày 2026-12-27 chủ app chọn mức: lệnh rõ thì làm luôn, ý AI tự nghĩ ra thì hỏi.

- Dòng ra lệnh thì AI sửa mục đang có: deadline, tên, trạng thái, loại, nhánh, project, thêm vào tóm tắt, gộp, xoá, và thêm nhiều mục một lúc. Project thì đổi được tên và nhánh.
- Lệnh rõ thì làm ngay, dòng rời ô ghi chú, thẻ kết quả ghi từng mục đã đổi gì và có nút Hoàn tác.
- Có xoá, có gộp, đổi hơn 10 mục, AI chưa chắc, hoặc còn mục chưa xét tới thì hiện bản xem trước và chờ bấm "Làm".
- Hoàn tác trên thẻ chỉ trả lại các mục của lệnh đó. Mục đã bị sửa tiếp sau đó thì giữ nguyên và báo số lượng.
- Hoàn tác xong thì dòng về lại ô ghi chú kèm bản xem trước, không tự chạy lại.
- Dòng nghĩ dở hay câu hỏi thì AI nêu nhận xét, vài ý, và một câu hỏi lại. Bấm thêm ý nào thì ý đó mới vào bộ não. Trả lời được để nghĩ tiếp.
- Gợi ý thường có nút "Nghĩ thêm". Thẻ lệnh và thẻ nghĩ có nút "Lưu thành mục", để đổi lại khi AI hiểu sai ý.
- Chỉ gửi các mục liên quan cho AI, tối đa 40. Nhiều hơn thì nói rõ còn bao nhiêu mục chưa xét.
- Chưa nối AI thì mọi thứ như cũ.

## Target Files

- `src/modules/map/noteEdits.ts` (mới), `src/modules/map/noteJobs.ts` (mới), `src/modules/map/NoteCards.tsx` (mới)
- `src/modules/map/notes.ts`, `notesAi.ts`, `NotesPanel.tsx`, `NoteHint.tsx`, `map.css`, `en.ts`
- `src/core/store.tsx` (chỉ thêm `onUndo` cho `rewrite`)
- `tests/note-jobs.test.ts` (mới), `tests/map-notes.test.ts`
- `_ai/arch/map.md`, `_ai/DECISIONS.md`

## Out of Scope

- AI tự sắp xếp khi người dùng không viết gì.
- Lệnh sửa nhánh, sửa bài trong News, xoá project.
- Lệnh khi chưa nối AI.

## Required Skills

- `kiem-tra-va-build`
- `chup-man-hinh`
