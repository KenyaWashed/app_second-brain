// Khung chính của app: trang giới thiệu lần đầu, top bar, trang đang mở, ngăn đọc, ngăn mục lục và thông báo hoàn tác.
// Đây là chỗ duy nhất ghép các module với nhau; module không tự import module khác.

import { useCallback, useEffect, useRef, useState } from "react";
import Topbar from "./core/layout/Topbar";
import { ConfirmHost } from "./core/ui/Confirm";
import Toast from "./core/ui/Toast";
import { Ridge } from "./core/ui/Marks";
import { useStore } from "./core/store";
import { NAME_PLAIN } from "./core/brainName";
import { isTauri, syncNow } from "./core/backend";
import { tabOf, type ViewName } from "./core/nav";
import AssistantPanel from "./modules/assistant/AssistantPanel";
import { useMemory } from "./modules/assistant/memory";
import MorningNotice from "./modules/assistant/MorningNotice";
import MapBackdrop from "./modules/map/MapBackdrop";
import MapView from "./modules/map/MapView";
import { noteLines } from "./modules/map/notes";
import { loadNotes } from "./modules/map/NotesPanel";
import TreeView from "./modules/tree/TreeView";
import ProjectsShell from "./modules/projects/ProjectsShell";
import ProjectsView from "./modules/projects/ProjectsView";
import ProgressView from "./modules/progress/ProgressView";
import NewsView from "./modules/news/NewsView";
import PaperClock from "./modules/news/PaperClock";
import EditView from "./modules/editor/EditView";
import SettingsView, { type SettingsSection } from "./modules/settings/SettingsView";
import Reader from "./modules/reader/Reader";
import Contents from "./modules/reader/Contents";
import WelcomeView from "./modules/welcome/WelcomeView";

export default function App() {
  const { brain, items, settings, updateSettings, hasKey, reload } = useStore();
  const syncOn = !!hasKey["sync_refresh"];
  const [view, setView] = useState<ViewName>("map");
  const [readerId, setReaderId] = useState<string | null>(null);
  const [contentsOpen, setContentsOpen] = useState(false);
  const [selectedBranch, setSelectedBranch] = useState<string>("research");
  const [archive, setArchive] = useState(false); // Bảng đang hiện mục Lưu trữ thay cho một nhánh
  const [editId, setEditId] = useState<string | null>(null);
  const [settingsAt, setSettingsAt] = useState<SettingsSection>("general");
  // Đăng nhập và nối AI chỉ chạy trong app cài trên máy, nên bản trình duyệt không tự mở trang giới thiệu.
  const [welcome, setWelcome] = useState(() => isTauri() && !settings.welcomed);
  const [assistant, setAssistant] = useMemory();
  const mainRef = useRef<HTMLElement>(null);

  // Nhánh đang chọn bị xoá thì chọn nhánh đầu tiên.
  useEffect(() => {
    if (!brain.branches.some((b) => b.id === selectedBranch) && brain.branches[0]) setSelectedBranch(brain.branches[0].id);
  }, [brain.branches, selectedBranch]);

  // Một lần đồng bộ vừa kéo về vừa đẩy lên. Có thứ kéo về thì phải đọc lại,
  // nếu không màn hình giữ bản cũ và lần sửa sau ghi đè lên bản mới.
  const sync = useCallback(
    () => syncNow()
      .then((report) => (report.pulled > 0 ? reload() : undefined))
      .catch((err) => console.warn("[sync] lỗi đồng bộ:", err)),
    [reload],
  );

  // Đã đăng nhập đồng bộ thì đồng bộ lúc mở app và mỗi 5 phút.
  useEffect(() => {
    if (!syncOn) return;
    void sync();
    const timer = setInterval(sync, 5 * 60 * 1000);
    return () => clearInterval(timer);
  }, [syncOn, sync]);

  // Vừa sửa gì thì 20 giây sau đẩy lên luôn (gõ liên tục thì chỉ đẩy một lần).
  useEffect(() => {
    if (!syncOn) return;
    const timer = setTimeout(sync, 20000);
    return () => clearTimeout(timer);
  }, [items, syncOn, sync]);

  // Mở một item trong ngăn đọc bên phải.
  const openItem = useCallback((id: string) => {
    setReaderId(id);
    setContentsOpen(false);
  }, []);

  // Chuyển trang thì đóng các ngăn đang mở, rời mục Lưu trữ và về đầu trang.
  const goTo = (next: ViewName) => {
    setView(next);
    setArchive(false);
    setReaderId(null);
    setContentsOpen(false);
    window.scrollTo(0, 0);
    mainRef.current?.scrollTo(0, 0); // trong cửa sổ tự vẽ thanh tiêu đề thì <main> mới là chỗ cuộn
  };

  // Đứng ở trang khác mà bấm Escape thì về Dashboard. Phím này nhường cho thứ đang cần nó trước:
  // ngăn đọc, ngăn mục lục, hộp hỏi, lịch (các thứ đó tự chặn phím hoặc đang mở), và ô đang gõ.
  const goToRef = useRef(goTo);
  goToRef.current = goTo;
  const busy = view === "map" || welcome || !!readerId || contentsOpen;
  useEffect(() => {
    if (busy) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey || e.shiftKey || e.isComposing) return;
      const target = e.target instanceof Element ? e.target : null;
      if (target?.closest("input, textarea, select, [contenteditable], dialog, [data-keys]") || document.querySelector("dialog[open]")) return;
      goToRef.current("map");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy]);

  // Xem xong trang giới thiệu thì nhớ lại để lần sau vào thẳng Dashboard.
  const leaveWelcome = () => {
    setWelcome(false);
    goTo("map");
    // Máy mới mà không đặt tên thì ghi tên trống, nếu không sẽ bị coi là máy cũ và hiện tên Kenyawashed.
    if (!settings.welcomed) void updateSettings({ ...settings, welcomed: true, brainName: settings.brainName ?? "" }).catch((err) => console.warn("[app] không lưu được cài đặt:", err));
  };

  // Chuyển sang trang Sửa và chọn sẵn item.
  const editItem = (id: string) => {
    setEditId(id);
    goTo("edit");
  };

  // Mở bảng Dự án của một nhánh.
  const openBranchBoard = (branchId: string) => {
    setSelectedBranch(branchId);
    goTo("proj");
  };

  const openArchive = () => {
    goTo("proj");
    setArchive(true);
  };

  // Mọi nơi mở Settings vì chuyện AI thì vào thẳng mục AI.
  const openAiSettings = () => {
    setSettingsAt("ai");
    goTo("ai");
  };

  if (welcome) return <WelcomeView picture={(name) => <MapBackdrop name={name || NAME_PLAIN} />} onDone={leaveWelcome} onBack={settings.welcomed ? () => setWelcome(false) : undefined} />;

  return (
    <div className={"shell relative min-h-screen bg-bg text-ink antialiased" + (view === "map" ? " is-map" : "")}>
      <Topbar view={view} menuOpen={contentsOpen} onView={goTo} onMenu={() => setContentsOpen((v) => !v)} onOpenItem={openItem} />
      <main ref={mainRef}>
        {view !== "map" && <Ridge />}
        {view === "map" && (
          <MapView
            selectedBranch={selectedBranch}
            onSelectBranch={setSelectedBranch}
            onOpenItem={openItem}
            onOpenSettings={openAiSettings}
            onEdit={() => goTo("edit")}
            assistant={(noteLines) => <AssistantPanel noteLines={noteLines} memory={assistant} onMemory={setAssistant} onOpenItem={openItem} />}
            assistantOpen={assistant.open}
            onAssistantOpen={(open) => setAssistant({ open })}
            paused={!!readerId || contentsOpen}
          />
        )}
        {tabOf(view) === "proj" && (
          <ProjectsShell view={view} branchId={view === "proj" ? selectedBranch : view === "edit" ? editId : null} archive={archive} onView={goTo} onBranch={view === "edit" ? setEditId : openBranchBoard} onArchive={openArchive}>
            {view === "proj" && <ProjectsView branchId={selectedBranch} archive={archive} onOpenItem={openItem} />}
            {view === "tree" && <TreeView onOpenItem={openItem} />}
            {view === "edit" && <EditView selectedId={editId} onSelect={setEditId} />}
          </ProjectsShell>
        )}
        {view === "due" && <ProgressView branchId={selectedBranch} onOpenItem={openItem} />}
        {view === "news" && <NewsView onOpenItem={openItem} onOpenSettings={openAiSettings} />}
        {view === "ai" && <SettingsView section={settingsAt} onSection={setSettingsAt} onWelcome={() => setWelcome(true)} onEdit={() => goTo("edit")} />}
      </main>

      <Contents open={contentsOpen} view={view} onView={goTo} onClose={() => setContentsOpen(false)} onOpenItem={openItem} />
      <Reader itemId={readerId} onClose={() => setReaderId(null)} onOpenItem={openItem} onEdit={editItem} onOpenBoard={openBranchBoard} />
      <Toast onMap={view === "map" && !readerId && !contentsOpen} />
      <ConfirmHost />
      <PaperClock />
      <MorningNotice noteLines={() => noteLines(loadNotes().text)} memory={assistant} onMemory={setAssistant} />
    </div>
  );
}
