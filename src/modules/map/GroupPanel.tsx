// Bảng cạnh bản đồ khi một nhóm đang mở: nhóm có gì, mỗi việc tóm tắt vài dòng.
// Chọn một việc (ở đây hoặc ngay trên bản đồ) thì nó mở ra đủ tóm tắt, thẻ, link và nút đổi trạng thái.

import { useEffect, useRef, useState, type Ref } from "react";
import Icon from "../../core/ui/Icon";
import DueField, { DueTag } from "../../core/ui/Due";
import { BranchMark, StatusMark } from "../../core/ui/Marks";
import { openExternal } from "../../core/backend";
import { dueNotice } from "../../core/dates";
import { leafKind, safeUrl } from "../../core/helpers";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import { STATUS_LABEL, type BrainNode, type LeafKind, type NewsItem, type NodeStatus } from "../../core/types";
import { useToday } from "../../core/useToday";
import { openOrder, type GraphFrame, type GraphGroup, type GraphLeaf } from "./scene/graph";

interface Props {
  ref: Ref<HTMLElement>;
  frame: GraphFrame;
  group: GraphGroup;
  picked: string | null; // việc đang chọn
  onPick: (id: string | null) => void;
  onClose: () => void;
  onOpenItem: (id: string) => void;
}

const COUNTED: [LeafKind, string][] = [["doing", "{0} đang làm"], ["todo", "{0} chưa làm"], ["idea", "{0} ý tưởng"]];

export default function GroupPanel({ ref, frame, group, picked, onPick, onClose, onOpenItem }: Props) {
  const { brain } = useStore();
  const order = useRef<string[]>([]);
  const leaves = openOrder(group.leaves, order.current); // cùng thứ tự với vòng việc trên bản đồ
  order.current = leaves.map((l) => l.id);
  const real = brain.groups.find((g) => g.id === group.itemId);

  // Việc đã xong không lên bản đồ nên không có dòng ở đây, chỉ có số đếm để người dùng biết chúng còn đó.
  const counts = COUNTED.map(([kind, label]) => [leaves.filter((l) => l.kind === kind).length, label] as const).filter(([n]) => n > 0).map(([n, label]) => t(label, n));
  if (group.done) counts.push(t("{0} đã xong đang ẩn", group.done));
  const sum = frame.kind === "news" ? t("{0} bài chưa đọc", leaves.length) : counts.join(", ");

  return (
    <aside className="map-side" ref={ref} aria-labelledby="map-side-title">
      <header className="map-side-head">
        <button type="button" className="map-side-back" onClick={onClose} title={t("Về {0}", frame.name)}><BranchMark shape={frame.shape} size={13} />{frame.name}</button>
        <button type="button" className="icon-btn" onClick={onClose} aria-label={t("Đóng project")} title={t("Đóng project")}><Icon name="x" className="h-[18px] w-[18px]" /></button>
        <h2 id="map-side-title">{group.name}</h2>
        <p>{[sum || t("Chưa có task nào đang hiện"), real?.deploy && t(real.deploy)].filter(Boolean).join(", ")}</p>
        <Link key={group.id} url={real?.url} />
      </header>
      {leaves.length > 0 && (
        <ul className="map-side-list">
          {leaves.map((leaf) => <Row key={leaf.id} leaf={leaf} open={leaf.id === picked} onPick={onPick} onOpenItem={onOpenItem} />)}
        </ul>
      )}
    </aside>
  );
}

interface RowProps {
  leaf: GraphLeaf;
  open: boolean;
  onPick: (id: string | null) => void;
  onOpenItem: (id: string) => void;
}

function Row({ leaf, open, onPick, onOpenItem }: RowProps) {
  const ref = useRef<HTMLLIElement>(null);
  const node = useStore().brain.nodes.find((n) => n.id === leaf.itemId);

  // Bấm dấu trên bản đồ thì dòng của nó có thể đang nằm ngoài phần nhìn thấy.
  useEffect(() => {
    if (open) ref.current?.scrollIntoView({ block: "nearest" });
  }, [open]);

  return (
    <li ref={ref} className={"map-side-row" + (open ? " is-open" : "") + (leaf.kind === "done" ? " is-done" : "")}>
      <button type="button" className="map-side-name" aria-expanded={open} onClick={() => onPick(open ? null : leaf.id)}>
        <StatusMark kind={leaf.kind} size={16} />
        <span>
          <b>{leaf.name}</b>
          <i className={leaf.kind === "doing" ? "is-doing" : undefined}>{leaf.note}</i>
          {!open && node && <DueTag node={node} />}
          {!open && leaf.brief && <em>{leaf.brief}</em>}
        </span>
      </button>
      {open && <Detail id={leaf.itemId} onOpenItem={onOpenItem} />}
    </li>
  );
}

/** Phần mở ra của việc đang chọn. */
function Detail({ id, onOpenItem }: { id: string; onOpenItem: (id: string) => void }) {
  const { brain, upsert } = useStore();
  const today = useToday();
  const item: BrainNode | NewsItem | undefined = brain.nodes.find((n) => n.id === id) ?? brain.news.find((n) => n.id === id);
  if (!item) return null;

  // Lưu hỏng thì Toast đã báo và dữ liệu đã trả về như cũ.
  const save = (next: BrainNode | NewsItem, label: string) => void upsert([next], label).catch(() => {});
  const setStatus = (node: BrainNode, status: NodeStatus) => {
    if (node.status === status) return;
    // Xong thì dòng này biến mất ngay dưới tay người dùng, nên thông báo phải nói nó đi đâu.
    // Ý đó đứng trước tên việc, vì thông báo cắt chữ ở dòng thứ hai và tên việc có thể dài.
    save({ ...node, status }, status === 2 ? t("Đã xong, rời bản đồ: \"{0}\"", node.text) : t("Đã đổi \"{0}\" sang {1}", node.text, t(STATUS_LABEL[status])));
  };

  return (
    <div className="map-side-more">
      {item.summary && <p>{item.summary}</p>}
      {!!item.tags?.length && <div className="map-side-tags">{item.tags.map((tag) => <span key={tag} className="tag">{tag}</span>)}</div>}
      <Link url={item.url} />
      {item.kind === "node" && (
        <div className="map-side-status" role="group" aria-label={t("Trạng thái")}>
          {STATUS_LABEL.map((label, i) => (
            <button key={label} type="button" aria-pressed={item.status === i} onClick={() => setStatus(item, i as NodeStatus)}>
              <StatusMark kind={leafKind({ type: item.type, status: i as NodeStatus })} />{t(label)}
            </button>
          ))}
        </div>
      )}
      {item.kind === "node" && (
        <div className="du-field">
          <DueField due={item.due} name={item.text} done={item.status === 2} onSave={(due) => save({ ...item, due }, dueNotice(item.text, due, today))} />
        </div>
      )}
      <div className="map-side-acts">
        {item.kind === "news" && <button type="button" onClick={() => save({ ...item, read: true }, t("Đã đọc \"{0}\"", item.title))}><Icon name="check" />{t("Đánh dấu đã đọc")}</button>}
        <button type="button" className="ghost" onClick={() => onOpenItem(id)}>{t("Mở đầy đủ")}<Icon name="arrowRight" /></button>
      </div>
    </div>
  );
}

/** Link gốc. Link không phải http/https thì không hiện. */
function Link({ url }: { url: string | undefined }) {
  const [failed, setFailed] = useState(false);
  const link = safeUrl(url);
  if (!link) return null;
  return (
    <>
      <button type="button" className="map-side-link" title={link} onClick={() => { setFailed(false); openExternal(link).catch((err) => { console.warn("[map] không mở được link:", err); setFailed(true); }); }}>
        <Icon name="external" /><span><span className="sr-only">{t("Mở link")} </span>{link.replace(/^https?:\/\/(www\.)?/i, "")}</span>
      </button>
      {failed && <p className="note" role="alert">{t("Không mở được link này.")}</p>}
    </>
  );
}
