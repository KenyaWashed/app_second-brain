// Kho dữ liệu dùng chung cho mọi màn hình.
// Giữ danh sách item trong bộ nhớ, mỗi lần đổi thì lưu xuống SQLite (hoặc localStorage)
// và nhớ bản trước đó để bấm "Hoàn tác".

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { deleteItems, loadItems, loadSettings, replaceAllItems, saveItems, saveSettings, secretStatus } from "./backend";
import { CONNECTIONS } from "./connections";
import { WindowBar } from "./layout/WindowButtons";
import { dayKey } from "./dates";
import { buildSeedItems, ownItems, shouldSeed } from "./seed";
import { setLang, t } from "./i18n";
import "./en";
import type { Brain, Item, Settings } from "./types";

interface StoreValue {
  ready: boolean;
  loadError: string;
  items: Item[];
  brain: Brain;
  settings: Settings;
  hasKey: Record<string, boolean>;
  upsert: (changed: Item[], undoLabel?: string, onUndo?: () => void) => Promise<void>;
  remove: (ids: string[], undoLabel?: string) => Promise<void>;
  replaceAll: (next: Item[], undoLabel?: string) => Promise<void>;
  rewrite: (change: (items: Item[]) => Item[], undoLabel?: string, onUndo?: () => void) => Promise<void>;
  reload: () => Promise<void>;
  undo: () => Promise<void>;
  dismissNotice: () => void;
  notice: Notice;
  updateSettings: (next: Settings) => Promise<void>;
  refreshKeys: () => Promise<void>;
}

/** Thông báo ở Toast sau mỗi lần sửa. `count` tăng mỗi lần, để hai lần "Đã thêm" liền nhau vẫn hiện hai lần. */
export interface Notice {
  kind: "none" | "undo" | "error";
  text: string;
  count: number;
}

const StoreContext = createContext<StoreValue | null>(null);

/** Tạo id ngẫu nhiên cho item mới, đủ khác nhau giữa các máy khi đồng bộ. */
export function newId(prefix: string): string {
  return prefix + "-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 8);
}

/** Tách danh sách item phẳng thành từng loại, sắp nhánh theo thứ tự. */
export function splitItems(items: Item[]): Brain {
  const brain: Brain = { branches: [], groups: [], nodes: [], news: [] };
  for (const it of items) {
    if (it.kind === "branch") brain.branches.push(it);
    else if (it.kind === "group") brain.groups.push(it);
    else if (it.kind === "node") brain.nodes.push(it);
    else if (it.kind === "news") brain.news.push(it);
  }
  brain.branches.sort((a, b) => a.order - b.order);
  return brain;
}

/** Tên các key bí mật mà app cần biết đã lưu hay chưa. */
function secretNames(settings: Settings): string[] {
  return ["claude", "sync_refresh", ...CONNECTIONS.map((c) => c.id), ...settings.models.map((m) => m.id)];
}

/** Hai bảng "đã lưu key nào" có giống nhau không. */
const sameKeys = (a: Record<string, boolean>, b: Record<string, boolean>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(b).every((name) => a[name] === b[name]);

/** Chữ của một lỗi bất kỳ, để ghép vào câu báo. */
function errorText(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** Những gì phải ghi để đi từ `current` về `target`: item cần lưu lại và id cần xoá. */
export function changesBetween(current: Item[], target: Item[]): { save: Item[]; gone: string[] } {
  const now = new Map(current.map((it) => [it.id, it]));
  const same = (a: Item | undefined, b: Item) => a === b || (!!a && JSON.stringify(a) === JSON.stringify(b));
  const wanted = new Set(target.map((it) => it.id));
  return {
    save: target.filter((it) => !same(now.get(it.id), it)),
    gone: current.filter((it) => !wanted.has(it.id)).map((it) => it.id),
  };
}

/**
 * Ghi xuống ổ đĩa đúng những chỗ khác nhau giữa hai bản. Không ghi lại cả kho: làm vậy thì mọi item thành "vừa sửa" và đè lên
 * bản mới hơn ở máy khác, còn mục vừa đồng bộ về mà màn hình chưa thấy thì bị xoá.
 */
async function saveChanges(current: Item[], target: Item[]): Promise<void> {
  const { save, gone } = changesBetween(current, target);
  if (save.length) await saveItems(save, target);
  if (gone.length) await deleteItems(gone, target);
}

/** Hàng đợi: việc sau chờ việc trước xong mới chạy. Đang rảnh thì chạy ngay, không trễ nhịp nào. */
export function createQueue(): (job: () => Promise<void>) => Promise<void> {
  let last: Promise<void> | null = null;
  return (job) => {
    const run = last ? last.then(job) : job();
    const done: Promise<void> = run.catch(() => {}).then(() => { if (last === done) last = null; });
    last = done;
    return run;
  };
}

/** Bọc app để mọi màn hình dùng chung một kho dữ liệu. */
export function StoreProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [items, setItems] = useState<Item[]>([]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [hasKey, setHasKey] = useState<Record<string, boolean>>({});
  const [notice, setNotice] = useState<Notice>({ kind: "none", text: "", count: 0 });
  const undoRef = useRef<{ items: Item[]; onUndo?: () => void } | null>(null); // bản trước lần sửa gần nhất
  const itemsRef = useRef<Item[]>([]);
  const settingsRef = useRef<Settings | null>(null); // bản mới nhất, cho việc chờ lâu như đăng nhập
  const savedRef = useRef<Settings | null>(null); // bản đã lưu được gần nhất, để quay về khi lưu hỏng
  const readyRef = useRef(false);
  // Sửa, hoàn tác và đọc lại chạy lần lượt. Chồng lên nhau thì màn hình và ổ đĩa giữ hai bản khác nhau.
  const [inTurn] = useState(createQueue);

  // Đổi danh sách đang hiện. Ref đổi ngay, để hai lần sửa liền nhau không ghi đè nhau.
  const show = useCallback((next: Item[]) => {
    itemsRef.current = next;
    setItems(next);
  }, []);

  // Không đổi gì thì giữ object cũ, để bản đồ khỏi dựng lại.
  const showKeys = useCallback((next: Record<string, boolean>) => setHasKey((old) => (sameKeys(old, next) ? old : next)), []);

  const notify = useCallback((kind: Notice["kind"], text = "") => setNotice((old) => ({ kind, text, count: old.count + 1 })), []);

  // Hiện bản mới trước cho nhanh, rồi lưu. Lưu hỏng thì trả danh sách về như cũ,
  // báo ở Toast, rồi ném lỗi để nơi gọi biết mà giữ lại chữ đang gõ.
  // Chỉ gọi bên trong inTurn, nên không có thay đổi nào khác chen vào giữa.
  const commit = useCallback(async (next: Item[], save: () => Promise<void>, label?: string, onUndo?: () => void) => {
    const before = itemsRef.current;
    show(next);
    try {
      await save();
    } catch (err) {
      console.error("[store] không lưu được:", err);
      show(before);
      notify("error", t("Chưa lưu được nên thay đổi vừa rồi đã được bỏ. Lỗi: {0}", errorText(err)));
      throw err;
    }
    if (!label) return;
    undoRef.current = { items: before, onUndo };
    notify("undo", label);
  }, [show, notify]);

  // Đọc dữ liệu lúc mở app và sau khi đồng bộ kéo về thứ mới. Máy mới thì nạp bộ não mẫu.
  const reload = useCallback(() => inTurn(async () => {
    try {
      let s = await loadSettings();
      let saved = await loadItems();
      if (shouldSeed(saved, s)) {
        saved = buildSeedItems(dayKey(new Date()));
        await replaceAllItems(saved, true);
      }
      if (saved && !s.seeded) {
        s = { ...s, seeded: true };
        await saveSettings(s).catch((err) => console.warn("[store] không ghi được dấu đã nạp mẫu, lần mở sau thử lại:", err));
      }
      setSettings(s);
      show(saved ?? []);
      undoRef.current = null; // bản cũ chưa có thứ vừa đồng bộ về, hoàn tác lúc này sẽ xoá mất chúng
      setNotice((old) => (old.kind === "undo" ? { kind: "none", text: "", count: old.count + 1 } : old));
      settingsRef.current = s;
      savedRef.current = s;
      // Hỏi trước khi vào app, để trang đầu tiên biết ngay là đã đăng nhập hay chưa. Hỏi hỏng thì vẫn vào được app.
      showKeys(await secretStatus(secretNames(s)).catch((err) => { console.warn("[store] không đọc được trạng thái key:", err); return {}; }));
      readyRef.current = true;
      setReady(true);
    } catch (err) {
      console.error("[store] không đọc được dữ liệu:", err);
      // Đang dùng mà đọc lại hỏng thì giữ màn hình cũ và báo, không khoá app.
      if (readyRef.current) notify("error", t("Không đọc lại được dữ liệu. Lỗi: {0}", errorText(err)));
      else setLoadError(errorText(err));
    }
  }), [inTurn, show, showKeys, notify]);

  useEffect(() => {
    void reload();
  }, [reload]);

  // Thêm mới hoặc sửa item. Item trùng id thì thay, chưa có thì thêm vào cuối. Mục mẫu đã sửa là của người dùng.
  // `onUndo` chạy sau khi hoàn tác xong, để nơi gọi trả lại thứ nó đã bỏ đi (dòng ghi chú).
  const upsert = useCallback((edited: Item[], label?: string, onUndo?: () => void) => inTurn(async () => {
    const changed = ownItems(edited);
    const byId = new Map(changed.map((it) => [it.id, it]));
    const next = itemsRef.current.map((it) => byId.get(it.id) ?? it);
    for (const it of changed) if (!itemsRef.current.some((x) => x.id === it.id)) next.push(it);
    await commit(next, () => saveItems(changed, next), label, onUndo);
  }), [inTurn, commit]);

  // Xoá item theo id.
  const remove = useCallback((ids: string[], label?: string) => inTurn(async () => {
    const drop = new Set(ids);
    const next = itemsRef.current.filter((it) => !drop.has(it.id));
    await commit(next, () => deleteItems(ids, next), label);
  }), [inTurn, commit]);

  // Thay toàn bộ dữ liệu (nhập JSON, về dữ liệu mẫu).
  const replaceAll = useCallback((next: Item[], label?: string) => inTurn(() => commit(next, () => replaceAllItems(next), label)), [inTurn, commit]);

  // Sửa cả danh sách theo một luật (xoá mẫu, lệnh trong ghi chú). Luật nhận danh sách lúc tới lượt, không phải lúc bấm nút.
  const rewrite = useCallback((change: (items: Item[]) => Item[], label?: string, onUndo?: () => void) => inTurn(async () => {
    const now = itemsRef.current, next = change(now);
    await commit(next, () => saveChanges(now, next), label, onUndo);
  }), [inTurn, commit]);

  // Quay lại bản trước lần sửa gần nhất.
  const undo = useCallback(() => inTurn(async () => {
    const prev = undoRef.current;
    if (!prev) return;
    undoRef.current = null;
    notify("none");
    const now = itemsRef.current;
    await commit(prev.items, () => saveChanges(now, prev.items));
    prev.onUndo?.();
  }), [inTurn, commit, notify]);

  const dismissNotice = useCallback(() => notify("none"), [notify]);

  // Đổi màn hình trước rồi mới lưu. Lưu hỏng thì trả về như cũ, vì lõi Rust vẫn dùng cài đặt cũ.
  const updateSettings = useCallback(async (next: Settings) => {
    settingsRef.current = next;
    setSettings(next);
    try {
      await saveSettings(next);
      savedRef.current = next;
    } catch (err) {
      if (settingsRef.current === next && savedRef.current) {
        settingsRef.current = savedRef.current;
        setSettings(savedRef.current);
      }
      throw err;
    }
    document.documentElement.dataset.theme = next.theme;
  }, []);

  const refreshKeys = useCallback(async () => {
    if (settingsRef.current) showKeys(await secretStatus(secretNames(settingsRef.current)));
  }, [showKeys]);

  useEffect(() => {
    if (settings) document.documentElement.dataset.theme = settings.theme;
  }, [settings]);

  const brain = useMemo(() => splitItems(items), [items]);

  // Đặt ngay trong lúc vẽ, trước mọi trang con: chúng gọi t() khi vẽ và phải thấy ngôn ngữ mới.
  setLang(settings?.lang);

  // Chưa đọc được item thì dừng ở đây. Cho vào app với danh sách trống là dễ ghi đè mất dữ liệu.
  if (!settings || !ready) {
    return (
      <div className="boot">
        <WindowBar />
        <p>{loadError ? t("Không mở được dữ liệu: {0}", loadError) : t("Đang mở bộ não…")}</p>
      </div>
    );
  }

  const value: StoreValue = { ready, loadError, items, brain, settings, hasKey, upsert, remove, replaceAll, rewrite, reload, undo, notice, dismissNotice, updateSettings, refreshKeys };
  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

/** Lấy kho dữ liệu trong một component. */
export function useStore(): StoreValue {
  const value = useContext(StoreContext);
  if (!value) throw new Error("useStore phải nằm trong StoreProvider");
  return value;
}
