// Danh sách bài của bộ não: bài cần đọc (thêm bằng link hoặc tên, lọc theo chủ đề, đánh dấu đã đọc)
// và bài đã đọc (đưa về chưa đọc được). Bài cần đọc là thứ hiện trên bản đồ, khác với bảng tin paper tự cập nhật.

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Icon from "../../core/ui/Icon";
import { StrandFigure } from "../../core/ui/Marks";
import { useStore, newId } from "../../core/store";
import { findLink, guessFromLink } from "../../core/routing";
import { openExternal, readLink, isTauri } from "../../core/backend";
import { safeUrl } from "../../core/helpers";
import type { NewsItem, Topic } from "../../core/types";
import { NEWS_SHAPE, TOPICS } from "../../core/types";
import { cut } from "./papers";

interface Props {
  read: boolean; // đang xem bài đã đọc hay bài cần đọc
  onOpenItem: (id: string) => void;
}

/** Dựng bài mới từ chữ vừa dán: là link thì đoán chủ đề và (trong app) đọc tiêu đề trang. */
async function buildNews(text: string): Promise<NewsItem> {
  // Cắt bằng `cut` chứ không `slice`: tiêu đề có emoji nằm đúng chỗ cắt thì còn lại nửa ký tự, lõi Rust từ chối lưu cả bài.
  const item: NewsItem = { id: newId("news"), kind: "news", title: cut(text, 120), topic: "Khác", minutes: 10, source: "tự thêm", read: false };
  const url = /^https?:/i.test(text) ? findLink(text) : undefined;
  if (!url) return item;
  item.url = url;
  const note = text.slice(text.indexOf(url) + url.length).trim(); // chữ gõ thêm sau link
  const guess = guessFromLink(url);
  item.title = cut(guess.title, 120) || item.title;
  item.source = guess.source ?? "link";
  item.topic = guess.topic ?? "Khác";
  item.summary = guess.summary;
  if (isTauri()) {
    try {
      const page = await readLink(url);
      if (page.title) item.title = cut(page.title, 120);
      if (page.description) item.summary = cut(page.description, 400);
      // Ước lượng thời gian đọc từ độ dài đoạn chữ lấy được, tối thiểu 3 phút.
      item.minutes = Math.max(3, Math.round(page.snippet.split(/\s+/).length / 40));
    } catch (err) {
      console.warn("[news] không đọc được trang:", err);
    }
  }
  if (note) item.summary = [note, item.summary].filter(Boolean).join("\n");
  return item;
}

export default function ReadingList({ read, onOpenItem }: Props) {
  const { brain, upsert } = useStore();
  const [topic, setTopic] = useState<Topic | "">(""); // "" là mọi chủ đề
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const emptyRef = useRef<HTMLDivElement>(null);
  const focusRow = useRef<number | null>(null);

  const unread = brain.news.filter((n) => !n.read);
  const done = brain.news.filter((n) => n.read);
  const shown = read ? done : unread.filter((n) => !topic || n.topic === topic);
  const count = (t: Topic) => unread.filter((n) => n.topic === t).length;
  const topics = TOPICS.filter((t) => count(t) > 0 || topic === t);

  // Bài vừa đánh dấu rời khỏi danh sách, nên đưa con trỏ bàn phím sang bài kế tiếp.
  // Hết bài thì về ô thêm bài. Phần "Đã đọc" không có ô đó, nên về khối báo danh sách trống.
  useEffect(() => {
    if (focusRow.current === null) return;
    const names = listRef.current?.querySelectorAll<HTMLElement>(".nw-name") ?? [];
    (names[Math.min(focusRow.current, names.length - 1)] ?? inputRef.current ?? emptyRef.current)?.focus();
    focusRow.current = null;
  }, [brain.news, topic]);

  const addNews = async (e: FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setBusy(true);
    try {
      const item = await buildNews(text);
      await upsert([item], `Đã thêm "${item.title}" vào bài cần đọc`);
      setInput("");
      // Đang lọc chủ đề khác thì về "Tất cả" để thấy bài vừa thêm.
      setTopic((t) => (t === "" || t === item.topic ? t : ""));
    } catch {
      // Toast đã báo lỗi lưu, chữ vẫn nằm trong ô để thử lại.
    } finally {
      setBusy(false);
    }
  };

  // Đổi đã đọc / chưa đọc. detail = 0 nghĩa là bấm bằng bàn phím.
  const setRead = (e: MouseEvent, n: NewsItem, value: boolean, row: number) => {
    if (e.detail === 0) focusRow.current = row;
    void upsert([{ ...n, read: value }], value ? `Đã đọc "${n.title}"` : `Đã đưa "${n.title}" về chưa đọc`).catch(() => {});
  };

  return (
    <>
      {!read && (
        <form className="nw-add" onSubmit={addNews}>
          <Icon name="plus" />
          <input ref={inputRef} value={input} onChange={(e) => setInput(e.target.value)} readOnly={busy} placeholder="Dán link hoặc tên bài" aria-label="Link hoặc tên bài cần đọc" autoComplete="off" />
          <button className="pri" type="submit" disabled={busy}>{busy ? "Đang đọc trang…" : "Thêm bài"}</button>
        </form>
      )}

      {!read && topics.length > 1 && (
        <div className="nw-chips" role="group" aria-label="Lọc bài cần đọc theo chủ đề">
          <button type="button" aria-pressed={topic === ""} onClick={() => setTopic("")}>Mọi chủ đề<span className="nw-count">{unread.length}</span></button>
          {topics.map((t) => <button key={t} type="button" aria-pressed={topic === t} onClick={() => setTopic(t)}>{t}<span className="nw-count">{count(t)}</span></button>)}
        </div>
      )}

      {shown.length === 0 && (
        <div className="empty nw-none" ref={emptyRef} tabIndex={-1}>
          <StrandFigure shape={NEWS_SHAPE} className="nw-none-fig" />
          {read ? (
            <>
              <p className="nw-none-title">Chưa đọc xong bài nào</p>
              <p>Bài bạn bấm "Đã đọc" sẽ nằm ở đây.</p>
            </>
          ) : unread.length > 0 ? (
            <>
              <p className="nw-none-title">Đã đọc hết mục {topic}</p>
              <button type="button" className="nw-none-act" onClick={(e) => { if (e.detail === 0) focusRow.current = 0; setTopic(""); }}>Xem {unread.length} bài còn lại</button>
            </>
          ) : (
            <>
              <p className="nw-none-title">{done.length ? "Đã đọc hết" : "Chưa có bài cần đọc"}</p>
              <p>Bấm "Lưu để đọc" ở một paper, hoặc dán link vào ô phía trên.</p>
            </>
          )}
        </div>
      )}

      <div ref={listRef}>
        {shown.map((n, row) => (
          <article className="nw-row" key={n.id} data-read={n.read || undefined}>
            <div className="nw-main">
              <h2>
                <button type="button" className="nw-name" onClick={() => onOpenItem(n.id)}>{n.title}</button>
              </h2>
              <p className="nw-meta">
                <span>{n.source}</span>
                {n.minutes > 0 && <span>{n.minutes} phút</span>}
                <span>{n.topic}</span>
              </p>
              {n.summary && <p className="nw-text">{n.summary}</p>}
            </div>
            <div className="nw-acts">
              {safeUrl(n.url) && (
                <button type="button" className="ghost" aria-label={"Mở link: " + n.title} onClick={() => void openExternal(n.url!).catch((err) => console.warn("[news] không mở được link:", err))}>
                  <Icon name="external" />Mở link
                </button>
              )}
              <button type="button" className="ghost" aria-label={"Chi tiết: " + n.title} onClick={() => onOpenItem(n.id)}>Chi tiết</button>
              {n.read ? (
                <button type="button" aria-label={"Đưa về chưa đọc: " + n.title} onClick={(e) => setRead(e, n, false, row)}>Đưa về chưa đọc</button>
              ) : (
                <button type="button" aria-label={"Đã đọc: " + n.title} onClick={(e) => setRead(e, n, true, row)}><Icon name="check" />Đã đọc</button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
