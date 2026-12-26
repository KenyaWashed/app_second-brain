# Kế hoạch làm Dashboard

> **Cho AI làm việc:** làm lần lượt từng task bằng superpowers:executing-plans. Mỗi task xong thì đánh dấu `[x]` và commit.

**Mục tiêu:** năm tab, cột bên, trợ lý, hỏi bộ não có nguồn, tên và bộ não mẫu cho người mới.

**Cách dựng:** phần tính toán là hàm thuần, có test, không đụng React. Giao diện chỉ đọc kết quả của các hàm đó. Module không dùng nhau, `src/App.tsx` ghép.

**Bản thiết kế:** `docs/superpowers/specs/2026-12-26-dashboard-design.md`. Kế hoạch này không chép lại luật ở đó, người làm đọc cả hai.

## Ràng buộc chung

- Theo `_ai/RULES.md`. Không thêm thư viện, trừ `tauri-plugin-notification` ở task cuối.
- Mọi chữ mới đi qua `t()` và có bản tiếng Anh trong `en.ts` cạnh nơi dùng.
- Không đổi tên lệnh Tauri, bảng, cột, mã trang trong `ViewName`.
- Mỗi task kết thúc bằng `npx tsc --noEmit`, `npm test`, chụp ảnh các trang đã đổi. Sửa Rust thì thêm `cargo test`.
- Chạy `npm test` từ PowerShell. Từ Git Bash thì phải `cd D:/...` (chữ D hoa), nếu không vitest nạp hai bản và mọi file test đỏ.

## Điểm dễ sai cần soi khi đánh giá

- Máy đang dùng từ trước, chưa có `brainName` và `seeded`: tên là Kenyawashed, kho trống vẫn trống. Test ở `tests/brain-name.test.ts` và `tests/seed.test.ts`.
- Người dùng sửa một task mẫu rồi bấm "Xoá mẫu": task, project và nhánh của nó phải còn. Test ở `tests/seed.test.ts`.
- AI ghi số nguồn không có thật như `[99]`: bỏ số đó, không hỏng thẻ. Test ở `tests/brain-search.test.ts`.
- Tiếng Việt gõ dạng tách dấu (macOS): vẫn tìm ra. Test ở `tests/brain-search.test.ts`.
- Ngày đi qua năm sau ("10/1" viết hôm 26/12): đúng 15 ngày. Test ở `tests/assistant.test.ts`.

## Task: Khung mới

**File**
- Mới: `src/core/layout/SideNav.tsx`, `src/core/layout/sidenav.css`, `src/modules/projects/ProjectsShell.tsx`, trong `src/modules/settings/`: `Section.tsx`, `GeneralSection.tsx`, `AiSection.tsx`, `AccountSection.tsx`, `DataSection.tsx`.
- Sửa: `src/App.tsx`, `src/core/nav.ts`, `src/core/layout/Topbar.tsx`, `src/core/ui/Icon.tsx`, `src/modules/projects/ProjectsView.tsx`, `src/modules/settings/SettingsView.tsx`, `src/modules/reader/Contents.tsx`, `chup.mjs`, các `en.ts` và CSS cạnh đó.
- Test: `tests/nav.test.ts`.

**Giao diện giữa các phần**
- `nav.ts`: `NAV: NavItem[]` (5 mục), `PROJECT_PAGES: NavItem[]` (`proj`, `tree`, `edit`), `tabOf(view: ViewName): ViewName`.
- `SideNav`: `{ label: string; groups: SideGroup[]; memory: "tree" | "page"; foot?: ReactNode; children: ReactNode }`, `SideGroup = { title?: string; items: SideItem[] }`, `SideItem = { id: string; label: string; mark: ReactNode; count?: number; active: boolean; onPick: () => void }`.
- `ProjectsView` nhận `archive: boolean` thay cho trạng thái riêng.
- `SettingsSection = "general" | "ai" | "account" | "data"`, task Trợ lý thêm `"assistant"`.

- [ ] Test `tabOf("tree")` và `tabOf("edit")` ra `"proj"`, các trang khác ra chính nó, `NAV` đúng thứ tự `map, proj, due, news, ai`. Chạy thấy đỏ, viết code, chạy thấy xanh.
- [ ] Cột bên, ghép vào Dự án và Settings, nhớ đóng mở ở `kw-side-v1`.
- [ ] Tách Settings thành bốn mục, nút "Về trang đầu".
- [ ] Sửa script chụp, chụp ảnh, commit.

## Task: Tên và bộ não mẫu

**File**
- Mới: `src/core/brainName.ts`, `tests/fixtures/brain.ts` (dữ liệu cũ của `seed.ts`), `tests/seed.test.ts`, `tests/brain-name.test.ts`.
- Sửa: `src/core/{seed,store,types,routing}.ts*`, `src/modules/welcome/*`, `src/modules/map/{MapBackdrop,MapView}.tsx`, `scene/{BrainScene,labels}.ts`, `src/modules/tree/TreeView.tsx`, `src/modules/settings/GeneralSection.tsx`, `src-tauri/src/modules/sync/service.rs`, năm file test đang dùng `buildSeedItems`.

**Giao diện giữa các phần**
- `brainNameOf(settings: Pick<Settings, "brainName" | "welcomed">): string`, `cleanBrainName(text: string): string`, `NAME_MAX = 20`.
- `buildSeedItems(today?: string, random?: () => number): Item[]`. Mọi mục có `sample: true`. Có `today` thì vài task có deadline.
- `ownItems(items: Item[]): Item[]` bỏ dấu mẫu. `clearSamples(items: Item[]): Item[]` trả về kho sau khi xoá mẫu, giữ nhánh và project đang chứa mục của người dùng.
- `shouldSeed(stored: Item[] | null, settings: Settings): boolean`.
- `BrainScene.setName(name: string)`.
- Rust: `drop_untouched_samples(conn, remote: &[SyncRow])`, chỉ gọi khi `since` trống.

- [ ] Test trước cho từng hàm trên, theo bảng tên và mục "Ba lỗi phải tránh" của bản thiết kế.
- [ ] Nối vào store, trang đầu ba bước, Settings, Cây, đồ thị.
- [ ] Test Rust: tài khoản đã có dữ liệu thì mẫu chưa sửa biến mất, mẫu chứa mục thật thì còn; tài khoản trống thì không bỏ gì.
- [ ] Chụp ảnh, chạy ba lệnh kiểm tra, commit.

## Task: Trợ lý

**File**
- Mới: `src/modules/assistant/{AssistantPanel.tsx,agenda.ts,trips.ts,memory.ts,assistant.css,en.ts}`, `src/core/noteLines.ts` (đọc ghi chú đang nháp, dùng chung), `src/modules/settings/AssistantSection.tsx`, `tests/assistant.test.ts`.
- Sửa: `src/App.tsx`, `src/modules/map/{MapView.tsx,map.css}`, `scene/BrainScene.ts`, `src/core/types.ts`, `src/core/dates.ts` (nhận `dueFromText`).

**Giao diện giữa các phần**
- `buildAgenda(nodes: BrainNode[], today: string): Agenda`, `Agenda = { late; today; tomorrow; soon: BrainNode[]; first: BrainNode | null }`.
- `findTrips(nodes: BrainNode[], lines: string[], today: string): Trip[]`, `Trip = { key: string; title: string; place: string; day: string; nodeId?: string }`.
- `tripSearchUrl(trip: Trip): string`.
- `readMemory(raw: string | null, today: string): Memory` bỏ thứ đã qua ngày.
- `assistantPrefs(settings): AssistantPrefs`, nằm trong `src/core/helpers.ts`.
- `MapView` nhận `assistant: ReactNode`. `setInsets(top, bottom, rest, right, left)`.

- [ ] Test trước cho `buildAgenda`, `findTrips`, `readMemory`.
- [ ] Panel, bố cục hai bên theo ba khoảng bề rộng, mục Settings.
- [ ] Chụp ở 1440, 1360, 1100, 390px, commit.

## Task: Thanh hỏi bộ não

**File**
- Mới: `src/core/search.ts` (tìm và chấm điểm), `src/core/askBrain.ts` (câu gửi, đọc số nguồn), `src/modules/map/AskBar.tsx`, `src/modules/map/ask.css`, `src/modules/map/NoteHint.tsx`, `tests/brain-search.test.ts`.
- Sửa: `src/modules/map/{MapView,NotesPanel}.tsx`, `notes.ts`, `notesAi.ts`, `scene/{BrainScene,labels}.ts`, `map.css`.
- Xoá: `src/modules/map/Composer.tsx`. `settleRoute` chuyển sang `src/core/routing.ts`.

**Giao diện giữa các phần**
- `searchBrain(question: string, sources: Sources, scope: Scope, today: string): Hit[]`, `Scope = "all" | "task" | "note" | "paper"`, `Hit = { id; kind: "item" | "note" | "paper"; title; detail; text; url?; score }`.
- `fitHits(hits: Hit[], kept?: Hit[]): Hit[]` tối đa 12 mục, 3000 ký tự, giữ tối đa 6 mục cũ.
- `citedNumbers(answer: string, count: number): number[]`.
- `askWithSources(...)` trả `{ text, by, hits, cited, wholeBrain }`.
- `BrainScene.markSources(ids: string[])`.

- [ ] Test trước cho `searchBrain`, `fitHits`, `citedNumbers`.
- [ ] Thanh hỏi, khung vàng, thanh ghi chú nhận bốn việc của ô cũ, xoá ô cũ.
- [ ] Chụp ảnh, chạy app thật bằng dữ liệu tạm, commit.

## Task: Thông báo Windows

- [ ] Thử `tauri-plugin-notification` trên file .exe chép tay, dữ liệu tạm. Không hiện thì dừng, gỡ ra, ghi vào `_ai/DECISIONS.md` và báo chủ app.
- [ ] Hiện được thì thêm công tắc, báo mỗi ngày một lần theo bản thiết kế, test cho hàm quyết định giờ báo.
