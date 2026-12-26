// Ngăn đọc bên phải: bấm một nút trên bản đồ, cây hay danh sách thì hiện chi tiết ở đây.
// File này cũng giữ khung Drawer và dòng việc TaskRow mà ngăn mục lục dùng chung.

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Icon from "../../core/ui/Icon";
import DueField from "../../core/ui/Due";
import { StatusMark, StrandFigure } from "../../core/ui/Marks";
import { useStore } from "../../core/store";
import { openExternal } from "../../core/backend";
import { dueNotice, dueOf } from "../../core/dates";
import { branchPercent, branchProgress, branchShape, itemTitle, leafKind, safeUrl } from "../../core/helpers";
import { t, typeLabel } from "../../core/i18n";
import type { BrainNode, Item, LeafKind, NodeStatus } from "../../core/types";
import { STATUS_LABEL } from "../../core/types";
import { useToday } from "../../core/useToday";
import "./reader.css";
import "./en";

interface DrawerProps {
  id: string;
  open: boolean;
  titleId: string; // id của tiêu đề bên trong, để trình đọc màn hình gọi tên ngăn
  closeLabel: string;
  contentKey?: string | null; // đổi giá trị này thì ngăn cuộn về đầu
  heading?: ReactNode;
  onClose: () => void;
  children: ReactNode;
}

/** Khung ngăn kéo bên phải. Giữ phím và focus ở trong khi mở, trả focus về chỗ cũ khi đóng. */
export function Drawer({ id, open, titleId, closeLabel, contentKey, heading, onClose, children }: DrawerProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // Ô tìm nhanh tự bỏ focus ngay trước khi ngăn mở, nên phải nhớ phần tử vừa mất focus trong cùng thao tác đó.
  const justLeft = useRef<HTMLElement | null>(null);
  useEffect(() => {
    let timer = 0;
    const onLeave = (e: FocusEvent) => {
      justLeft.current = e.target as HTMLElement;
      clearTimeout(timer);
      timer = window.setTimeout(() => { justLeft.current = null; });
    };
    document.addEventListener("focusout", onLeave);
    return () => { clearTimeout(timer); document.removeEventListener("focusout", onLeave); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const active = document.activeElement as HTMLElement | null;
    const opener = active && active !== document.body ? active : justLeft.current;

    // Khoá cuộn trang phía sau, chừa đúng bề rộng thanh cuộn để trang không bị giật ngang.
    const root = document.documentElement;
    root.style.paddingRight = window.innerWidth - root.clientWidth + "px";
    root.style.overflow = "hidden";

    const onKey = (e: KeyboardEvent) => {
      // Lịch chọn deadline đang mở trong ngăn cần mũi tên và Escape cho riêng nó, và tự chặn phím không cho lọt ra ngoài.
      const target = e.target as Element;
      if (e.key !== "Tab" && panelRef.current?.contains(target) && target.closest("[data-keys]")) return;
      e.stopPropagation(); // bản đồ và ô tìm phía sau không nhận phím khi ngăn đang mở
      if (e.key === "Escape") {
        e.preventDefault();
        closeRef.current();
      }
      if (e.key === "Tab") {
        e.preventDefault();
        // Nút "Hoàn tác" nằm ngoài ngăn nhưng vẫn phải tới được bằng bàn phím.
        const stops = [
          ...(panelRef.current?.querySelectorAll<HTMLElement>("button:not(:disabled), summary") ?? []),
          ...document.querySelectorAll<HTMLElement>(".toast.on button"),
        ].filter((el) => el.tabIndex >= 0 && el.checkVisibility());
        const at = stops.indexOf(document.activeElement as HTMLElement);
        const next = e.shiftKey ? (at <= 0 ? stops.length - 1 : at - 1) : (at + 1) % stops.length;
        stops[next]?.focus();
      }
    };
    window.addEventListener("keydown", onKey, true);

    return () => {
      window.removeEventListener("keydown", onKey, true);
      root.style.paddingRight = "";
      root.style.overflow = "";
      if (opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, [open]);

  // Đặt sau effect ở trên để nó kịp nhớ phần tử đã mở ngăn trước khi focus chuyển vào đây.
  useEffect(() => {
    if (!open || !panelRef.current) return;
    panelRef.current.scrollTop = 0;
    panelRef.current.focus({ preventScroll: true });
  }, [open, contentKey]);

  return (
    <>
      <div className={"rd-dim always-dark" + (open ? " on" : "")} onClick={onClose} aria-hidden="true" />
      <div ref={panelRef} id={id} className={"rd-panel" + (open ? " on" : "")} role="dialog" aria-modal="true" aria-labelledby={titleId} tabIndex={-1} inert={!open}>
        <div className="rd-head">
          {heading}
          <button type="button" className="icon-btn" onClick={onClose} aria-label={closeLabel} title={closeLabel}>
            <Icon name="x" className="h-[18px] w-[18px]" />
          </button>
        </div>
        <div className="rd-body">{children}</div>
      </div>
    </>
  );
}

const KIND_LABEL: Record<LeafKind, string> = { doing: "đang làm", todo: "chưa làm", done: "đã xong", idea: "ý tưởng" };

/** Một việc trong danh sách: dấu trạng thái và nội dung, bấm để đọc. */
export function TaskRow({ node, onOpen }: { node: BrainNode; onOpen: (id: string) => void }) {
  const kind = leafKind(node);
  return (
    <button type="button" className={"rd-row" + (kind === "done" ? " done" : "")} onClick={() => onOpen(node.id)}>
      <StatusMark kind={kind} />
      <span>{node.text}<span className="sr-only">, {t(KIND_LABEL[kind])}</span></span>
    </button>
  );
}

/** Link gốc của một mục. Link không phải http/https thì không hiện. */
function LinkRow({ url }: { url?: string }) {
  const [failed, setFailed] = useState(false);
  const link = safeUrl(url);
  if (!link) return null;
  const open = () => {
    setFailed(false);
    openExternal(link).catch((err) => {
      console.warn("[reader] không mở được link:", err);
      setFailed(true);
    });
  };
  return (
    <>
      <button type="button" className="rd-link" title={link} onClick={open}>
        <Icon name="external" className="h-4 w-4 shrink-0" />
        <span><span className="sr-only">{t("Mở link")} </span>{link.replace(/^https?:\/\//i, "")}</span>
      </button>
      {failed && <p className="note" role="alert">{t("Không mở được link này. Kiểm tra lại link ở trang Sửa.")}</p>}
    </>
  );
}

/** Tóm tắt, thẻ và link gốc, dùng chung cho việc và tin. */
function Summary({ summary, tags, url }: { summary?: string; tags?: string[]; url?: string }) {
  return (
    <>
      {summary && <p className="rd-text">{summary}</p>}
      {!!tags?.length && <div className="rd-tags">{tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>}
      <LinkRow key={url} url={url} />
    </>
  );
}

interface Props {
  itemId: string | null;
  onClose: () => void;
  onOpenItem: (id: string) => void;
  onEdit: (id: string) => void;
  onOpenBoard: (branchId: string) => void;
}

export default function Reader({ itemId, onClose, onOpenItem, onEdit, onOpenBoard }: Props) {
  const { items, brain, upsert, remove } = useStore();
  const today = useToday();
  const found = items.find((it) => it.id === itemId);

  // Giữ mục vừa đọc trong lúc ngăn trượt ra, để ngăn không trống giữa chừng.
  const lastRef = useRef<Item | undefined>(undefined);
  if (found) lastRef.current = found;
  const item = found ?? lastRef.current;

  // Mục đang đọc biến mất (hoàn tác, đồng bộ từ máy khác) thì báo cho App đóng ngăn, nếu không bản đồ vẫn đứng yên.
  const missing = !!itemId && !found;
  useEffect(() => {
    if (missing) onClose();
  }, [missing, onClose]);

  // Đổi trạng thái một việc. Bấm lại trạng thái đang chọn thì thôi, để không ghi đè bước hoàn tác trước đó.
  const setStatus = (node: BrainNode, status: NodeStatus) => {
    if (node.status !== status) void upsert([{ ...node, status }], t("Đã đổi \"{0}\" sang {1}", node.text, t(STATUS_LABEL[status])));
  };

  const rows = (nodes: BrainNode[]) => nodes.map((n) => <TaskRow key={n.id} node={n} onOpen={onOpenItem} />);

  /** Nút dẫn tới nhánh hoặc nhóm chứa mục đang đọc. */
  const crumb = (parent: Item | undefined) => parent && <button type="button" onClick={() => onOpenItem(parent.id)}>{itemTitle(parent)}</button>;

  const editButton = (id: string, label: string, main = false) => (
    <button type="button" className={main ? "pri" : undefined} onClick={() => onEdit(id)}><Icon name="edit" className="h-4 w-4" />{label}</button>
  );
  const boardButton = (branchId: string) => (
    <button type="button" className="pri" onClick={() => onOpenBoard(branchId)}><Icon name="board" className="h-4 w-4" />{t("Mở bảng task")}</button>
  );

  let body = null;
  if (item?.kind === "branch") {
    const { done, total } = branchProgress(brain, item.id);
    const pct = branchPercent(brain, item.id);
    const groups = brain.groups.filter((g) => g.branchId === item.id);
    const nodes = brain.nodes.filter((n) => n.branchId === item.id);
    const loose = nodes.filter((n) => !groups.some((g) => g.id === n.groupId));
    body = (
      <>
        {item.meaning && <p className="rd-lead">{item.meaning}</p>}
        <div className="rd-progress">
          <span>{total ? t("Xong {0} trên {1} task", done, total) : t("Chưa có task nào")}</span>
          {total > 0 && <span className="mono">{pct}%</span>}
          <div className="pct-bar" style={{ "--pct": pct + "%" } as CSSProperties} aria-hidden="true" />
        </div>
        <div className="rd-actions">
          {boardButton(item.id)}
          {editButton(item.id, t("Sửa nhánh"))}
        </div>
        {groups.map((g) => {
          const inside = nodes.filter((n) => n.groupId === g.id);
          return (
            <section key={g.id} className="rd-list">
              <h3><button type="button" onClick={() => onOpenItem(g.id)}>{g.name}<Icon name="chevronRight" className="h-3.5 w-3.5 shrink-0" /></button></h3>
              {inside.length ? rows(inside) : <p className="note">{t("Project này chưa có task nào.")}</p>}
            </section>
          );
        })}
        {loose.length > 0 && <section className="rd-list"><h3>{t("Chưa vào project")}</h3>{rows(loose)}</section>}
      </>
    );
  } else if (item?.kind === "group") {
    const inside = brain.nodes.filter((n) => n.groupId === item.id);
    body = (
      <>
        <p className="rd-path">{t("Project trong")} {crumb(brain.branches.find((b) => b.id === item.branchId)) ?? t("nhánh đã xoá")}{item.deploy && `, ${t(item.deploy)}`}</p>
        <LinkRow key={item.id} url={item.url} />
        <div className="rd-actions">
          {boardButton(item.branchId)}
          {editButton(item.id, t("Sửa project"))}
        </div>
        <section className="rd-list">
          <h3>{t("Task trong project")}</h3>
          {inside.length ? rows(inside) : <p className="note">{t("Project này chưa có task nào.")}</p>}
        </section>
      </>
    );
  } else if (item?.kind === "node") {
    const group = brain.groups.find((g) => g.id === item.groupId);
    const near = group ? brain.nodes.filter((n) => n.groupId === group.id && n.id !== item.id) : [];
    body = (
      <>
        <p className="rd-path">
          {t("{0} trong", typeLabel(item.type))} {crumb(brain.branches.find((b) => b.id === item.branchId)) ?? t("nhánh đã xoá")}
          {group && <> › {crumb(group)}</>}
        </p>
        <div className="rd-status" role="group" aria-label={t("Trạng thái")}>
          {STATUS_LABEL.map((label, i) => (
            <button key={label} type="button" aria-pressed={item.status === i} onClick={() => setStatus(item, i as NodeStatus)}>
              <StatusMark kind={leafKind({ type: item.type, status: i as NodeStatus })} />
              {t(label)}
            </button>
          ))}
        </div>
        <div className="rd-due">
          {dueOf(item) && <span>{t("Deadline")}</span>}
          {/* key đổi khi ngăn đóng, để lịch đang mở dở không còn mở sẵn ở lần mở ngăn sau. */}
          <DueField key={found ? item.id : "ngăn đóng"} due={item.due} name={item.text} done={item.status === 2} onSave={(due) => void upsert([{ ...item, due }], dueNotice(item.text, due, today)).catch(() => {})} />
        </div>
        <Summary summary={item.summary} tags={item.tags} url={item.url} />
        <div className="rd-actions">
          {editButton(item.id, t("Sửa"), true)}
          <button type="button" className="ghost" onClick={() => { void remove([item.id], t("Đã xoá \"{0}\"", item.text)); onClose(); }}><Icon name="trash" className="h-4 w-4" />{t("Xoá")}</button>
        </div>
        {near.length > 0 && <section className="rd-list"><h3>{t("Cùng project {0}", group?.name ?? "")}</h3>{rows(near)}</section>}
      </>
    );
  } else if (item?.kind === "news") {
    const near = brain.news.filter((n) => !n.read && n.topic === item.topic && n.id !== item.id);
    body = (
      <>
        <p className="rd-path">{t("{0} từ {1}, {2} phút đọc", t(item.topic), item.source, item.minutes)}{item.read && t(", đã đọc")}</p>
        <Summary summary={item.summary} tags={item.tags} url={item.url} />
        <div className="rd-actions">
          {!item.read && <button type="button" className="pri" onClick={() => { void upsert([{ ...item, read: true }], t("Đã đọc \"{0}\"", item.title)); onClose(); }}><Icon name="check" className="h-4 w-4" />{t("Đánh dấu đã đọc")}</button>}
          {editButton(item.id, t("Sửa"), item.read)}
        </div>
        {near.length > 0 && (
          <section className="rd-list">
            <h3>{t("Bài chưa đọc cùng chủ đề")}</h3>
            {near.map((n) => <NewsRow key={n.id} title={n.title} minutes={n.minutes} onOpen={() => onOpenItem(n.id)} />)}
          </section>
        )}
      </>
    );
  }

  const title = item ? itemTitle(item) : "";
  return (
    <Drawer id="reader" open={!!found} titleId="reader-title" closeLabel={t("Đóng ngăn đọc")} contentKey={itemId} onClose={onClose}>
      {item?.kind === "branch" && <StrandFigure shape={branchShape(item)} className="rd-figure" />}
      <h2 id="reader-title" className={"rd-title" + (title.length > 90 ? " long" : "")}>{title}</h2>
      {body}
    </Drawer>
  );
}

/** Một bài trong danh sách: tiêu đề và số phút đọc. */
export function NewsRow({ title, minutes, onOpen }: { title: string; minutes: number; onOpen: () => void }) {
  return (
    <button type="button" className="rd-row" onClick={onOpen}>
      <span>{title}</span>
      <span className="rd-num">{t("{0} phút", minutes)}</span>
    </button>
  );
}
