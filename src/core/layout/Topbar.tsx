// Top bar: tên app, các trang, ô tìm nhanh, nút đổi nền và nút mở mục lục.
// Trên Dashboard, top bar trong suốt và nằm đè lên khung 3D.
// Đây cũng là thanh tiêu đề của cửa sổ: kéo chỗ trống để dời cửa sổ, bấm đúp để phóng to.

import { t } from "../i18n";
import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import Brand from "../ui/Brand";
import Icon from "../ui/Icon";
import { useStore } from "../store";
import { itemPath, itemTitle } from "../helpers";
import { NAV, tabOf, type ViewName } from "../nav";
import WindowButtons from "./WindowButtons";
import "./topbar.css";

interface Props {
  view: ViewName;
  menuOpen: boolean;
  onView: (v: ViewName) => void;
  onMenu: () => void;
  onOpenItem: (id: string) => void;
}

export default function Topbar({ view, menuOpen, onView, onMenu, onOpenItem }: Props) {
  const { brain, settings, updateSettings } = useStore();
  const unread = brain.news.filter((n) => !n.read).length;
  const dark = settings.theme === "dark";

  // Đổi màu thanh tiêu đề của cửa sổ theo nền đang hiện.
  useEffect(() => {
    document.querySelector('meta[name="theme-color"]')?.setAttribute("content", dark || view === "map" ? "#09090a" : "#f3f1ec");
  }, [dark, view]);

  return (
    <header className={"topbar" + (view === "map" ? " over-map always-dark" : "")} data-tauri-drag-region="deep">
      <button type="button" className="tb-brand" onClick={() => onView("map")} aria-label={t("Kenyawashed, về Dashboard")}>
        <Brand />
      </button>

      <nav className="tb-nav" aria-label={t("Các trang")}>
        {NAV.map((item) => (
          <button key={item.id} type="button" aria-label={`${t(item.label)}: ${t(item.title)}` + (item.id === "news" && unread ? t(", {0} bài chưa đọc", unread) : "")} title={t(item.title)} aria-current={tabOf(view) === item.id ? "page" : undefined} onClick={() => onView(item.id)}>
            {t(item.label)}
            {item.id === "news" && unread > 0 && <i className="tb-dot" aria-hidden="true" />}
          </button>
        ))}
      </nav>

      <div className="tb-tools">
        <QuickSearch onOpenItem={onOpenItem} />
        <button type="button" className="icon-btn" onClick={() => updateSettings({ ...settings, theme: dark ? "light" : "dark" })} aria-label={dark ? t("Đổi sang nền sáng") : t("Đổi sang nền tối")} title={dark ? t("Đổi sang nền sáng") : t("Đổi sang nền tối")}>
          <Icon name={dark ? "sun" : "moon"} className="h-[18px] w-[18px]" />
        </button>
        <button type="button" className="icon-btn" onClick={onMenu} aria-label={t("Mục lục")} aria-expanded={menuOpen} aria-controls="contents" title={t("Mục lục")}>
          <Icon name="menu" className="h-[18px] w-[18px]" />
        </button>
      </div>
      <WindowButtons />
    </header>
  );
}

/** Ô tìm trong bộ não. Phím "/" để nhảy vào, mũi tên để chọn, Enter để mở, Escape để thoát. */
function QuickSearch({ onOpenItem }: { onOpenItem: (id: string) => void }) {
  const { items, brain } = useStore();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);

  // Tìm item có tên chứa chữ đang gõ, tối đa 12 kết quả.
  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return items.filter((it) => !(it.kind === "news" && it.read) && itemTitle(it).toLowerCase().includes(q)).slice(0, 12);
  }, [query, items]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target;
      const typing = el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement;
      if (e.key !== "/" || typing || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      inputRef.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const pick = (id: string) => {
    onOpenItem(id);
    setQuery("");
    inputRef.current?.blur();
  };

  const onKeyDown = (e: ReactKeyboardEvent) => {
    e.stopPropagation(); // phím mũi tên và Escape trong ô tìm không điều khiển bản đồ
    if (e.key === "Escape") { setQuery(""); inputRef.current?.blur(); }
    if (e.key === "Enter" && results[active]) pick(results[active].id);
    const step = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (step && results.length) {
      e.preventDefault();
      const next = (active + step + results.length) % results.length;
      setActive(next);
      document.getElementById("tb-r-" + next)?.scrollIntoView({ block: "nearest" });
    }
  };

  const showList = open && query.trim() !== "";
  return (
    <div className="tb-search">
      <Icon name="search" className="h-4 w-4" />
      <input
        ref={inputRef}
        value={query}
        onChange={(e) => { setQuery(e.target.value); setActive(0); }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        placeholder={t("Tìm")}
        role="combobox"
        aria-label={t("Tìm trong bộ não")}
        aria-expanded={showList}
        aria-controls="tb-results"
        aria-activedescendant={showList && results[active] ? "tb-r-" + active : undefined}
        autoComplete="off"
      />
      <kbd aria-hidden="true">/</kbd>
      {showList && (
        <div className="tb-results" id="tb-results" role="listbox" aria-label={t("Kết quả")} data-tauri-drag-region="false">
          {results.length === 0 && <p>{t("Không có mục nào tên như vậy.")}</p>}
          {results.map((it, i) => (
            // Dùng mousedown để kịp chạy trước khi ô nhập mất focus và đóng danh sách.
            <button key={it.id} id={"tb-r-" + i} type="button" role="option" tabIndex={-1} aria-selected={i === active} onMouseEnter={() => setActive(i)} onMouseDown={(e) => { e.preventDefault(); pick(it.id); }}>
              <span>{itemTitle(it)}</span>
              <em>{itemPath(it, brain)}</em>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
