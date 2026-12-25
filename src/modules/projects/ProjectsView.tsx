// Trang Dự án: tên và tiến độ của một nhánh, dưới là bảng 3 cột (chưa làm, đang làm, xong).

import { useEffect, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Icon from "../../core/ui/Icon";
import { DueTag } from "../../core/ui/Due";
import { BranchMark, StatusMark, StrandFigure } from "../../core/ui/Marks";
import { useStore, newId } from "../../core/store";
import { branchPercent, branchProgress, branchShape, leafKind } from "../../core/helpers";
import type { BrainNode, LeafKind, NodeStatus } from "../../core/types";
import { CORE_SHAPE, STATUS_LABEL } from "../../core/types";
import "./projects.css";

interface Props {
  branchId: string;
  onSelectBranch: (id: string) => void;
  onOpenItem: (id: string) => void;
}

const COLUMN_MARK: LeafKind[] = ["todo", "doing", "done"];
const COLUMN_EMPTY = ["Chưa có việc nào. Gõ vào ô phía trên để thêm.", "Chưa bắt đầu việc nào.", "Chưa xong việc nào."];

export default function ProjectsView({ branchId, onSelectBranch, onOpenItem }: Props) {
  const { brain, upsert } = useStore();
  const [newText, setNewText] = useState("");
  const tabsRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  const focusAfterMove = useRef<string | null>(null);
  const branch = brain.branches.find((b) => b.id === branchId) ?? brain.branches[0];
  const shownId = branch?.id;

  // Màn hình hẹp: cuộn hàng tên nhánh để nhánh đang chọn luôn nằm trong khung nhìn.
  useEffect(() => {
    const tabs = tabsRef.current;
    const on = tabs?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (!tabs || !on) return;
    const left = on.offsetLeft - tabs.offsetLeft;
    if (left < tabs.scrollLeft || left + on.offsetWidth > tabs.scrollLeft + tabs.clientWidth) tabs.scrollLeft = left - 24;
  }, [shownId]);

  // Chuyển cột làm dòng cũ biến mất, nên đưa con trỏ bàn phím theo việc đó sang cột mới.
  useEffect(() => {
    const id = focusAfterMove.current;
    if (!id) return;
    focusAfterMove.current = null;
    boardRef.current?.querySelector<HTMLElement>(`[data-task="${CSS.escape(id)}"] .pj-name`)?.focus();
  }, [brain.nodes]);

  if (!branch) {
    return (
      <section className="page">
        <div className="top">
          <h1>Dự án</h1>
        </div>
        <div className="empty pj-none">
          <StrandFigure shape={CORE_SHAPE} className="pj-none-fig" />
          <p className="pj-none-title">Chưa có nhánh nào</p>
          <p>Mở trang Sửa để thêm nhánh đầu tiên, bảng việc của nhánh sẽ hiện ở đây.</p>
        </div>
      </section>
    );
  }

  const nodes = brain.nodes.filter((n) => n.branchId === branch.id);
  const { done, total } = branchProgress(brain, branch.id);
  const percent = branchPercent(brain, branch.id);
  const ideas = nodes.filter((n) => n.type === "Ý tưởng").length;
  const groupNames = new Map(brain.groups.map((g) => [g.id, g.name]));

  // Chuyển một việc sang cột trước hoặc sau. detail = 0 nghĩa là bấm bằng bàn phím.
  const move = (e: MouseEvent, node: BrainNode, step: -1 | 1) => {
    const status = Math.min(2, Math.max(0, node.status + step)) as NodeStatus;
    if (e.detail === 0) focusAfterMove.current = node.id;
    void upsert([{ ...node, status }], `Đã chuyển "${node.text}" sang ${STATUS_LABEL[status]}`);
  };

  // Thêm nhanh một việc vào cột "Chưa làm" của nhánh đang xem.
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const node: BrainNode = { id: newId("n"), kind: "node", branchId: branch.id, groupId: null, text, type: "Việc", status: 0 };
    setNewText("");
    // Lưu hỏng thì trả chữ lại ô nhập, trừ khi đang gõ việc khác.
    upsert([node], `Đã thêm "${text}"`).catch(() => setNewText((now) => now || text));
  };

  return (
    <section className="page">
      <div className="top">
        <div className="top-main">
          <div className="pj-title">
            <h1>{branch.name}</h1>
            <StrandFigure shape={branchShape(branch)} className="pj-fig" />
          </div>
          <p>{branch.meaning || "Chưa có mô tả cho nhánh này."}</p>
        </div>
        <div className="figures">
          <b>{percent}%</b>
          <span>
            {ideas > 0 && <>{ideas} ý tưởng<br /></>}
            {total ? `${done}/${total} việc đã xong` : "Chưa có việc nào"}
          </span>
          <div className="pct-bar" style={{ ["--pct" as string]: percent + "%" }} aria-hidden="true" />
        </div>
      </div>

      <div className="tabs pj-tabs" role="group" aria-label="Chọn nhánh" ref={tabsRef}>
        {brain.branches.map((b) => (
          <button key={b.id} type="button" aria-pressed={b.id === branch.id} onClick={() => onSelectBranch(b.id)}>
            <BranchMark shape={branchShape(b)} />
            <span>{b.name}</span>
          </button>
        ))}
      </div>

      <div className="pj-board" ref={boardRef}>
        {STATUS_LABEL.map((label, status) => {
          const list = nodes.filter((n) => n.status === status);
          return (
            <section className="pj-col" key={label} aria-labelledby={"pj-col-" + status}>
              <h2 id={"pj-col-" + status}>
                <StatusMark kind={COLUMN_MARK[status]} />
                {label}
                <span className="pj-count">{list.length}</span>
              </h2>
              {status === 0 && (
                <form className="pj-add" onSubmit={addTask}>
                  <Icon name="plus" />
                  <input value={newText} onChange={(e) => setNewText(e.target.value)} placeholder="Thêm việc mới" aria-label="Thêm việc mới" autoComplete="off" />
                  {newText.trim() && <button type="submit" className="ghost">Thêm</button>}
                </form>
              )}
              {list.length === 0 && <p className="pj-empty">{COLUMN_EMPTY[status]}</p>}
              <ul>
                {list.map((n) => (
                  <li className="pj-task" key={n.id} data-task={n.id} data-kind={leafKind(n)}>
                    <StatusMark kind={leafKind(n)} />
                    <button type="button" className="pj-name" onClick={() => onOpenItem(n.id)}>{n.text}</button>
                    <div className="pj-meta">
                      <span className="tag">{(n.groupId && groupNames.get(n.groupId)) || "Chưa vào nhóm"}</span>
                      <DueTag node={n} />
                      {n.type === "Ý tưởng" && <span className="tag pj-idea">Ý tưởng</span>}
                    </div>
                    <div className="pj-acts">
                      {status > 0 && <button type="button" className="icon-btn" onClick={(e) => move(e, n, -1)} aria-label={`Lùi "${n.text}" về ${STATUS_LABEL[status - 1]}`} title={"Lùi về " + STATUS_LABEL[status - 1]}><Icon name="arrowLeft" /></button>}
                      {status < 2 && <button type="button" className="icon-btn" onClick={(e) => move(e, n, 1)} aria-label={`Chuyển "${n.text}" sang ${STATUS_LABEL[status + 1]}`} title={"Chuyển sang " + STATUS_LABEL[status + 1]}><Icon name="arrowRight" /></button>}
                      <button type="button" className="icon-btn" onClick={() => onOpenItem(n.id)} aria-label={`Mở "${n.text}"`} title="Mở chi tiết"><Icon name="arrowUpRight" /></button>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}
