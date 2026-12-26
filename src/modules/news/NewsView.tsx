// Trang News. Phần chính là bảng tin paper tự cập nhật mỗi ngày: lọc theo mục, sắp xếp, mỗi paper có tóm tắt tiếng Việt.
// Hai phần còn lại là bài cần đọc và bài đã đọc của bộ não (ReadingList.tsx). Việc lấy paper nằm ở feed.ts.

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Icon from "../../core/ui/Icon";
import { StrandFigure } from "../../core/ui/Marks";
import { isTauri } from "../../core/backend";
import { longDay } from "../../core/dates";
import { getLang, t } from "../../core/i18n";
import { arxivUrl } from "../../core/paper";
import { errorText } from "../../core/routing";
import { newId, useStore } from "../../core/store";
import type { Paper, PaperPrefs } from "../../core/types";
import { NEWS_SHAPE } from "../../core/types";
import { digestFeed, digestProviders, digestReady, loadFeed, refreshFeed, stopFeed, useFeed, type FeedContext } from "./feed";
import {
  clockText, EVERY_MS, FILTERS, filtersOf, focusFromBrain, focusOf, groupByDay, groupsByDay, KEEP_DAYS, needDigest, newsFromPaper, nextRunShown,
  paperPrefs, shortDate, SORTS, sortPapers, TOKENS_PER_PAPER, waitLine, type PaperFilter, type PaperSort,
} from "./papers";
import PaperRow from "./PaperRow";
import ReadingList from "./ReadingList";
import "./en";
import "./news.css";

interface Props {
  onOpenItem: (id: string) => void;
  onOpenSettings: () => void;
}

type Part = "feed" | "todo" | "read";

const PAGE = 30; // số paper hiện mỗi lần, bấm "Hiện thêm" để xem tiếp
const EVERY_HOURS = EVERY_MS / (60 * 60 * 1000);
const STAND_WAIT = 2000; // chờ chỗ đứng mới của bàn phím hiện ra tối đa chừng này, quá thì thôi

/** Tìm thẻ mà bàn phím nên đứng tiếp theo. */
type Finder = (page: HTMLElement) => Element | null | undefined;

// Phần đang xem, mục lọc và cách sắp xếp nằm ngoài component, nên sang trang khác rồi quay lại vẫn còn.
const kept: { part: Part; filter: PaperFilter; sort: PaperSort } = { part: "feed", filter: "all", sort: "default" };

export default function NewsView({ onOpenItem, onOpenSettings }: Props) {
  const { brain, settings, hasKey, upsert, updateSettings } = useStore();
  const feed = useFeed();
  const [part, setPart] = useState<Part>(kept.part);
  const [filter, setFilter] = useState<PaperFilter>(kept.filter);
  const [sort, setSort] = useState<PaperSort>(kept.sort);
  const [limit, setLimit] = useState(PAGE);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [optionsError, setOptionsError] = useState("");
  const [now, setNow] = useState(() => Date.now());
  const pageRef = useRef<HTMLElement>(null);
  const standNext = useRef<{ find: Finder; until: number } | null>(null);

  const prefs = paperPrefs(settings);
  // Một object sống suốt đời trang, mỗi lần vẽ chỉ thay ruột, để việc đang chạy dở thấy cài đặt mới nhất (xem PaperClock.tsx).
  const ctx = useRef<FeedContext>({ settings, hasKey, brain }).current;
  Object.assign(ctx, { settings, hasKey, brain });
  const canAsk = digestProviders(ctx).length > 0;
  const inApp = isTauri();

  useEffect(() => {
    void loadFeed();
    const timer = setInterval(() => setNow(Date.now()), 30 * 1000); // để "lần tới khoảng..." không đứng yên
    return () => clearInterval(timer);
  }, []);

  const choose = (next: Partial<typeof kept>) => {
    Object.assign(kept, next);
    setPart(kept.part);
    setFilter(kept.filter);
    setSort(kept.sort);
    setLimit(PAGE);
  };

  // Vài nút tự biến mất sau khi bấm (danh sách dài ra, mục lọc đổi, việc bắt đầu chạy). Bấm bằng bàn phím (detail = 0)
  // thì ghi lại chỗ nên đứng tiếp theo, rồi đưa bàn phím tới đó khi nó hiện ra, đừng để rơi về đầu trang.
  const standAt = (e: MouseEvent, find: Finder) => {
    if (e.detail === 0) standNext.current = { find, until: Date.now() + STAND_WAIT };
  };
  useEffect(() => {
    const wanted = standNext.current;
    if (!wanted || !pageRef.current) return;
    const target = Date.now() <= wanted.until ? wanted.find(pageRef.current) : null;
    if (target instanceof HTMLElement) target.focus();
    if (target || Date.now() > wanted.until) standNext.current = null;
  });

  // Mỗi paper thuộc những mục nào: tính một lần cho cả danh sách, vì phải dò chữ của từng paper.
  const filtersById = useMemo(() => new Map(feed.papers.map((p) => [p.id, filtersOf(p)])), [feed.papers]);
  const counts = useMemo(() => {
    const out = Object.fromEntries(FILTERS.map((f) => [f.id, 0])) as Record<PaperFilter, number>;
    for (const list of filtersById.values()) for (const f of list) out[f]++;
    return out;
  }, [filtersById]);
  const list = useMemo(() => sortPapers(feed.papers.filter((p) => filtersById.get(p.id)?.includes(filter)), sort, filter), [feed.papers, filtersById, filter, sort]);
  const perDay = useMemo(() => {
    const out = new Map<string, number>();
    for (const p of list) out.set(p.day, (out.get(p.day) ?? 0) + 1);
    return out;
  }, [list]);
  const waiting = useMemo(() => needDigest(feed.papers).length, [feed.papers]);
  // Dòng nhắc chỉ có trong app, lúc không có gì đang chạy và còn paper chưa có tóm tắt tiếng Việt.
  const wait = inApp && !feed.busy && waiting > 0 ? waitLine({ waiting, ready: digestReady(), canAsk, ai: prefs.ai, auto: prefs.auto, hold: feed.hold }) : null;
  const savedIds = useMemo(() => new Map(brain.news.flatMap((n) => (n.url ? [[n.url, n.id] as const] : []))), [brain.news]);

  const unread = brain.news.filter((n) => !n.read).length;
  const latest = feed.papers.reduce((max, p) => (p.sources.includes("daily") && p.day > max ? p.day : max), "");
  const latestCount = latest ? feed.papers.filter((p) => p.sources.includes("daily") && p.day === latest).length : 0;
  const shown = list.slice(0, limit);
  const about = FILTERS.find((f) => f.id === filter)!;

  const savePaper = useCallback((p: Paper) => {
    const item = newsFromPaper(p, newId("news"));
    void upsert([item], t("Đã lưu {0} vào bài cần đọc", `"${item.title}"`)).catch(() => {}); // lưu hỏng thì Toast đã báo
  }, [upsert]);

  // Trả về đã lưu được hay chưa, để ô đang sửa biết mà giữ lại chữ khi lưu hỏng.
  const savePrefs = (patch: Partial<PaperPrefs>): Promise<boolean> => {
    setOptionsError("");
    return updateSettings({ ...settings, papers: { ...prefs, ...patch } }).then(() => true, (err) => {
      setOptionsError(t("Chưa lưu được cài đặt: {0}", errorText(err)));
      return false;
    });
  };

  const status = feed.busy
    ? feed.busy === "digest" ? t("{0}, còn {1} paper", feed.step, waiting) : feed.step
    : !inApp ? t("Bản mở bằng trình duyệt không tự lấy paper được. Hãy dùng app cài trên máy.")
    : (feed.at ? t("Cập nhật lúc {0}.", clockText(feed.at, now)) : t("Chưa cập nhật lần nào.")) + " "
      + (prefs.auto ? t("Tự cập nhật {0} giờ một lần, lần tới khoảng {1}.", EVERY_HOURS, clockText(nextRunShown(feed.at, feed.tried, now), now)) : t("Lịch tự cập nhật đang tắt."));

  const partTab = (id: Part, label: string, n: number) => (
    <button type="button" aria-pressed={part === id} onClick={() => choose({ part: id })}>
      {label}
      <span className="nw-count">{n}</span>
    </button>
  );

  // PaperRow dùng memo, nên phải đưa ngôn ngữ vào thì đổi ngôn ngữ các dòng mới vẽ lại.
  const row = (p: Paper) => <PaperRow key={p.id} lang={getLang()} paper={p} savedId={savedIds.get(arxivUrl(p.id)) ?? null} showWhy={filter === "mine"} onSave={savePaper} onOpenItem={onOpenItem} />;

  return (
    <section className="page" ref={pageRef}>
      <div className="top">
        <div className="top-main">
          <h1>News</h1>
          <p>{t("Paper mới mỗi ngày từ Hugging Face Daily Papers và arXiv, có tóm tắt tiếng Việt. Bấm tên paper để đọc bản gốc.")}</p>
        </div>
        <div className="figures">
          <b>{latestCount}</b>
          <span>
            {latest ? t("paper ngày {0}", shortDate(latest)) : t("chưa có paper nào")}<br />
            {t("{0} paper đang giữ, {1} bài cần đọc", feed.papers.length, unread)}
          </span>
        </div>
      </div>

      <div className="tabs" role="group" aria-label={t("Các phần của trang News")}>
        {partTab("feed", t("Paper mới"), feed.papers.length)}
        {partTab("todo", t("Cần đọc"), unread)}
        {partTab("read", t("Đã đọc"), brain.news.length - unread)}
      </div>

      {part !== "feed" && <ReadingList key={part} read={part === "read"} onOpenItem={onOpenItem} />}

      {part === "feed" && (
        <>
          <div className="nw-sched">
            <p role="status" className={feed.busy ? "is-busy" : undefined}>{status}</p>
            <div className="nw-sched-acts">
              {/* Hai nút đứng cùng một chỗ, nên cú thứ hai của một lần bấm đúp bị bỏ qua ở cả hai chiều:
                  bấm đúp "Cập nhật ngay" không được thành bấm "Dừng", bấm đúp "Dừng" không được chạy lại cả lượt và tốn thêm token. */}
              {feed.busy
                ? <button type="button" onClick={(e) => { if (e.detail < 2) stopFeed(); }}>{t("Dừng")}</button>
                : <button type="button" disabled={!inApp} onClick={(e) => { if (e.detail < 2) void refreshFeed(ctx); }}><Icon name="refresh" />{t("Cập nhật ngay")}</button>}
              <button type="button" className="ghost" aria-expanded={optionsOpen} aria-controls="nw-options" onClick={() => setOptionsOpen((v) => !v)}><Icon name="calendar" />{t("Lịch")}</button>
            </div>
          </div>

          {optionsOpen && (
            <div className="nw-options" id="nw-options">
              <label className="nw-check"><input type="checkbox" checked={prefs.auto} onChange={(e) => void savePrefs({ auto: e.target.checked })} />{t("Tự cập nhật lúc mở app và {0} giờ một lần", EVERY_HOURS)}</label>
              <label className="nw-check"><input type="checkbox" checked={prefs.ai} onChange={(e) => void savePrefs({ ai: e.target.checked })} />{t("Tự nhờ AI đang nối tóm tắt bằng tiếng Việt, khoảng {0} token mỗi paper", TOKENS_PER_PAPER)}</label>
              <p className="note">{t("Nguồn: Hugging Face Daily Papers và arXiv. Paper đã quá {0} ngày không còn xuất hiện ở nguồn thì tự được dọn. Paper đã {1} thì ở lại trong bài cần đọc.", KEEP_DAYS, `"${t("Lưu để đọc")}"`)}</p>
            </div>
          )}
          {optionsError && <p className="msg is-error" role="alert"><Icon name="alert" /><span>{optionsError}</span></p>}

          {feed.error && <p className="msg is-error" role="alert"><Icon name="alert" /><span>{feed.error}</span></p>}
          {feed.notes.map((note) => <p key={note} className="msg"><Icon name="info" /><span>{note}</span></p>)}
          {wait && (
            <p className="nw-wait">
              <span>{wait.text}</span>
              {canAsk
                ? <button type="button" onClick={(e) => { standAt(e, (page) => page.querySelector(".nw-sched-acts button")); void digestFeed(ctx); }}>{wait.button}</button>
                : <button type="button" onClick={onOpenSettings}>{t("Nối AI")}</button>}
            </p>
          )}

          <div className="nw-bar">
            <div className="nw-chips" role="group" aria-label={t("Lọc paper theo mục")}>
              {/* Dòng nhắc phía trên có thể vừa biến mất và đẩy hàng nút này lên dưới con trỏ, nên cú thứ hai của bấm đúp bị bỏ qua. */}
              {FILTERS.map((f) => (
                <button key={f.id} type="button" aria-pressed={filter === f.id} onClick={(e) => { if (e.detail < 2) choose({ filter: f.id }); }}>
                  {t(f.label)}
                  <span className="nw-count">{counts[f.id]}</span>
                </button>
              ))}
            </div>
            <select className="field nw-sort" aria-label={t("Sắp xếp paper")} value={sort} onChange={(e) => choose({ sort: e.target.value as PaperSort })}>
              {SORTS.map((s) => <option key={s.id} value={s.id}>{t("Xếp: {0}", t(s.label))}</option>)}
            </select>
          </div>

          {about.about && <p className="nw-about">{t(about.about)}</p>}
          {filter === "mine" && <Focus prefs={prefs} guess={focusFromBrain(brain)} current={focusOf(prefs, brain)} onSave={(focus) => savePrefs({ focus })} />}

          {list.length === 0 && (
            <div className="empty">
              <StrandFigure shape={NEWS_SHAPE} className="nw-none-fig" />
              {!feed.loaded ? <p className="nw-none-title">{t("Đang mở danh sách paper…")}</p>
                : feed.papers.length === 0 ? (
                  <>
                    <p className="nw-none-title">{t("Chưa có paper nào")}</p>
                    <p>{feed.busy ? t("Đang lấy paper, chờ một chút.") : inApp ? t("Bấm {0} để lấy paper hôm nay.", `"${t("Cập nhật ngay")}"`) : t("Mở app cài trên máy để lấy paper.")}</p>
                  </>
                ) : (
                  <>
                    <p className="nw-none-title">{t("Chưa có paper nào trong mục {0}", t(about.label))}</p>
                    <p>{filter === "mine" ? (canAsk ? t("AI sẽ chọn dần khi tóm tắt các paper mới.") : t("Mục này cần một AI đang nối để chọn paper.")) : t("Lần cập nhật sau có thể có.")}</p>
                    <button type="button" className="nw-none-act" onClick={(e) => { standAt(e, (page) => page.querySelector('.nw-bar .nw-chips [aria-pressed="true"]')); choose({ filter: "all" }); }}>{t("Xem tất cả {0} paper", feed.papers.length)}</button>
                  </>
                )}
            </div>
          )}

          {groupsByDay(sort, filter)
            ? groupByDay(shown).map((g) => (
              <section key={g.day} className="nw-group" aria-labelledby={"nw-day-" + g.day}>
                <h2 className="nw-day" id={"nw-day-" + g.day}>{longDay(g.day)}<span>{perDay.get(g.day)} paper</span></h2>
                {g.papers.map(row)}
              </section>
            ))
            : shown.length > 0 && (
              <div className="nw-group is-flat">
                <h2 className="sr-only">{t("Danh sách paper")}</h2>
                {shown.map(row)}
              </div>
            )}

          {list.length > limit && (
            <button type="button" className="nw-more" onClick={(e) => { standAt(e, (page) => page.querySelectorAll(".nw-paper .nw-name")[limit]); setLimit((n) => n + PAGE); }}>
              {t("Hiện thêm {0} paper", Math.min(PAGE, list.length - limit))}<span>{t("còn {0}", list.length - limit)}</span>
            </button>
          )}
        </>
      )}
    </section>
  );
}

interface FocusProps {
  prefs: PaperPrefs;
  guess: string; // hướng nghiên cứu đoán từ bộ não
  current: string; // hướng đang dùng
  onSave: (focus: string) => Promise<boolean>; // trả về đã lưu được hay chưa
}

/** Hướng nghiên cứu mà AI dùng để chọn paper cho mục "Cho nghiên cứu của mình". Xem được, sửa được ngay tại chỗ. */
function Focus({ prefs, guess, current, onSave }: FocusProps) {
  const [draft, setDraft] = useState<string | null>(null); // null là đang không sửa
  const editRef = useRef<HTMLButtonElement>(null);
  const wasEditing = useRef(false);

  // Ô sửa vừa đóng thì đưa bàn phím về nút "Sửa", đừng để rơi về đầu trang.
  useEffect(() => {
    if (wasEditing.current && draft === null) editRef.current?.focus();
    wasEditing.current = draft !== null;
  }, [draft]);

  const close = () => setDraft(null);
  // Lưu hỏng thì ô sửa ở lại, chữ vừa gõ còn nguyên. Lỗi đã hiện ngay phía trên hàng nút lọc.
  const saveAs = (text: string) => void onSave(text).then((saved) => { if (saved) close(); });
  const save = (e: FormEvent) => {
    e.preventDefault();
    saveAs((draft ?? "").trim());
  };

  if (draft === null) {
    return (
      <div className="nw-focus">
        <p>
          <span>{prefs.focus.trim() ? t("Hướng nghiên cứu") : t("Hướng nghiên cứu, lấy từ nhánh Research")}</span>
          {current || t("Chưa có. Ghi vài dòng để AI biết bạn đang làm gì.")}
        </p>
        <button ref={editRef} type="button" onClick={() => setDraft(current)}><Icon name="edit" />{t("Sửa")}</button>
      </div>
    );
  }
  return (
    <form className="nw-focus is-editing" onSubmit={save} onKeyDown={(e) => { if (e.key === "Escape") close(); }}>
      <label htmlFor="nw-focus-text">{t("Hướng nghiên cứu của bạn")}</label>
      <textarea id="nw-focus-text" className="field" rows={3} maxLength={400} value={draft} autoFocus onChange={(e) => setDraft(e.target.value)} placeholder={t("Ví dụ: gộp model nhỏ, suy luận trên model dưới 1 tỷ tham số, NLP tiếng Việt")} />
      <p className="note">{t("AI dùng mấy dòng này để chọn paper. Chỉ áp dụng cho paper được tóm tắt từ giờ trở đi.")}</p>
      <div className="nw-focus-acts">
        <button type="submit" className="pri">{t("Lưu")}</button>
        <button type="button" onClick={close}>{t("Thôi")}</button>
        {prefs.focus.trim() && guess && <button type="button" className="ghost" onClick={() => saveAs("")}>{t("Lấy lại từ nhánh Research")}</button>}
      </div>
    </form>
  );
}
