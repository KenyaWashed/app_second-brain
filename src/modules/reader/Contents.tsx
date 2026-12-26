// Ngăn mục lục bên phải: danh sách trang (khi cửa sổ hẹp) và cả cây dạng danh sách gập mở được.

import { useState, type CSSProperties, type ReactNode } from "react";
import Icon from "../../core/ui/Icon";
import { BranchMark } from "../../core/ui/Marks";
import { useStore } from "../../core/store";
import { branchPercent, branchProgress, branchShape } from "../../core/helpers";
import { t } from "../../core/i18n";
import { NAV, PROJECT_PAGES, tabOf, type NavItem, type ViewName } from "../../core/nav";
import { NEWS_SHAPE, TOPICS, type Shape } from "../../core/types";
import { Drawer, NewsRow, TaskRow } from "./Reader";
import "./reader.css";
import "./en";

interface Props {
  open: boolean;
  view: ViewName;
  onView: (v: ViewName) => void;
  onClose: () => void;
  onOpenItem: (id: string) => void;
}

// Trang đầu tiên của tab Dự án là Bảng, bấm chính tab đó là tới. Hai trang còn lại đứng thụt vào bên dưới.
const NESTED = PROJECT_PAGES.filter((page) => page.id !== "proj");

/** Một nhánh gập mở được. Vạch dưới tên nhánh dài theo phần trăm đã xong. */
function BranchFold({ shape, name, note, pct = 0, children }: { shape: Shape; name: string; note: string; pct?: number; children: ReactNode }) {
  return (
    <details className="rd-branch" open>
      <summary>
        <BranchMark shape={shape} size={18} />
        <span className="rd-name">{name}</span>
        <span className="rd-num">{note}</span>
        <Icon name="chevronRight" className="h-4 w-4 shrink-0" />
        <span className="pct-bar" style={{ "--pct": pct + "%" } as CSSProperties} aria-hidden="true" />
      </summary>
      <div className="rd-inside">{children}</div>
    </details>
  );
}

/** Một nhóm hoặc một chủ đề, đóng sẵn để mục lục mở ra vẫn gọn. Chỉ dựng các dòng bên trong khi nhóm mở, nên có hàng trăm việc vẫn nhẹ. */
function GroupFold({ name, count, children }: { name: string; count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="rd-group" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>
        <span className="rd-name">{name}</span>
        <span className="rd-num">{count}</span>
        <Icon name="chevronRight" className="h-4 w-4 shrink-0" />
      </summary>
      {open && (count ? children : <p className="note">{t("Project này chưa có task nào.")}</p>)}
    </details>
  );
}

export default function Contents({ open, view, onView, onClose, onOpenItem }: Props) {
  const { brain } = useStore();
  const unread = brain.news.filter((n) => !n.read);

  const pageButton = (item: NavItem, nested: boolean) => (
    <button key={item.id} type="button" className={nested ? "is-nested" : undefined} aria-current={(nested || item.id !== "proj" ? view : tabOf(view)) === item.id ? "page" : undefined} onClick={() => onView(item.id)}>
      <span>{t(item.label)}</span>
      {item.id === "news" && unread.length > 0 && <span className="rd-num">{t("{0} bài mới", unread.length)}</span>}
    </button>
  );

  return (
    <Drawer id="contents" open={open} titleId="contents-title" closeLabel={t("Đóng mục lục")} heading={<h2 id="contents-title">{t("Mục lục")}</h2>} onClose={onClose}>
      <nav className="rd-pages" aria-label={t("Các trang trong mục lục")}>
        {NAV.flatMap((item) => [pageButton(item, false), ...(item.id === "proj" ? NESTED.map((page) => pageButton(page, true)) : [])])}
      </nav>

      {brain.branches.length === 0 && <p className="note">{t("Chưa có nhánh nào. Thêm nhánh đầu tiên ở trang Sửa.")}</p>}
      {brain.branches.map((b) => {
        const groups = brain.groups.filter((g) => g.branchId === b.id);
        const nodes = brain.nodes.filter((n) => n.branchId === b.id);
        const loose = nodes.filter((n) => !groups.some((g) => g.id === n.groupId));
        const pct = branchPercent(brain, b.id);
        const hasTasks = branchProgress(brain, b.id).total > 0;
        return (
          <BranchFold key={b.id} shape={branchShape(b)} name={b.name} note={hasTasks ? pct + "%" : t("chưa có task")} pct={pct}>
            {groups.map((g) => {
              const inside = nodes.filter((n) => n.groupId === g.id);
              return <GroupFold key={g.id} name={g.name} count={inside.length}>{inside.map((n) => <TaskRow key={n.id} node={n} onOpen={onOpenItem} />)}</GroupFold>;
            })}
            {loose.length > 0 && <GroupFold name={t("Chưa vào project")} count={loose.length}>{loose.map((n) => <TaskRow key={n.id} node={n} onOpen={onOpenItem} />)}</GroupFold>}
            {groups.length + loose.length === 0 && <p className="note">{t("Nhánh này chưa có project hay task nào.")}</p>}
          </BranchFold>
        );
      })}

      <BranchFold shape={NEWS_SHAPE} name="News" note={unread.length ? t("{0} bài mới", unread.length) : t("đã đọc hết")}>
        {TOPICS.map((topic) => {
          const inside = unread.filter((n) => n.topic === topic);
          return inside.length > 0 && <GroupFold key={topic} name={t(topic)} count={inside.length}>{inside.map((n) => <NewsRow key={n.id} title={n.title} minutes={n.minutes} onOpen={() => onOpenItem(n.id)} />)}</GroupFold>;
        })}
        {unread.length === 0 && <p className="note">{t("Không còn bài nào chưa đọc.")}</p>}
      </BranchFold>

      <p className="rd-total">{t("{0} nhánh, {1} task, {2} tin", brain.branches.length, brain.nodes.length, brain.news.length)}</p>
    </Drawer>
  );
}
