// Trang Dự án: tên và tiến độ của một nhánh, dưới là bảng 3 cột (chưa làm, đang làm, xong).
// Tab "Lưu trữ" ở cuối hàng tên nhánh giữ các project đã đóng (mọi task đã xong) của mọi nhánh.

import { useEffect, useMemo, useRef, useState, type FormEvent, type MouseEvent } from "react";
import Icon from "../../core/ui/Icon";
import { DueTag } from "../../core/ui/Due";
import { BranchMark, StatusMark, StrandFigure } from "../../core/ui/Marks";
import { useStore, newId } from "../../core/store";
import { archivedGroupIds, branchPercent, branchProgress, branchShape, leafKind } from "../../core/helpers";
import { t, typeLabel } from "../../core/i18n";
import type { BrainNode, LeafKind, NodeStatus } from "../../core/types";
import { CORE_SHAPE, STATUS_LABEL } from "../../core/types";
import "./en";
import "./projects.css";

interface Props {
  branchId: string;
  onSelectBranch: (id: string) => void;
  onOpenItem: (id: string) => void;
}

const COLUMN_MARK: LeafKind[] = ["todo", "doing", "done"];
const COLUMN_EMPTY = ["Chưa có task nào. Gõ vào ô phía trên để thêm.", "Chưa bắt đầu task nào.", "Chưa xong task nào."]; // chữ gốc, nơi hiện gọi t()

export default function ProjectsView({ branchId, onSelectBranch, onOpenItem }: Props) {
  const { brain, upsert } = useStore();
  const [newText, setNewText] = useState("");
  const [archive, setArchive] = useState(false);
  const closed = useMemo(() => archivedGroupIds(brain), [brain]);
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
          <h1>{t("Dự án")}</h1>
        </div>
        <div className="empty pj-none">
          <StrandFigure shape={CORE_SHAPE} className="pj-none-fig" />
          <p className="pj-none-title">{t("Chưa có nhánh nào")}</p>
          <p>{t("Mở trang Sửa để thêm nhánh đầu tiên, bảng task của nhánh sẽ hiện ở đây.")}</p>
        </div>
      </section>
    );
  }

  const mine = brain.nodes.filter((n) => n.branchId === branch.id);
  // Task của project đã đóng rời bảng, chúng nằm ở tab Lưu trữ. Con số ở đầu trang vẫn tính đủ.
  const nodes = mine.filter((n) => !(n.groupId && closed.has(n.groupId)));
  const closedGroups = brain.branches.flatMap((b) => brain.groups.filter((g) => g.branchId === b.id && closed.has(g.id)).map((g) => ({ group: g, branch: b })));
  const { done, total } = branchProgress(brain, branch.id);
  const percent = branchPercent(brain, branch.id);
  const ideas = mine.filter((n) => n.type === "Ý tưởng").length;
  const groupNames = new Map(brain.groups.map((g) => [g.id, g.name]));

  // Chuyển một việc sang cột trước hoặc sau. detail = 0 nghĩa là bấm bằng bàn phím.
  const move = (e: MouseEvent, node: BrainNode, step: -1 | 1) => {
    const status = Math.min(2, Math.max(0, node.status + step)) as NodeStatus;
    if (e.detail === 0) focusAfterMove.current = node.id;
    void upsert([{ ...node, status }], t("Đã chuyển \"{0}\" sang {1}", node.text, t(STATUS_LABEL[status])));
  };

  // Thêm nhanh một việc vào cột "Chưa làm" của nhánh đang xem.
  const addTask = (e: FormEvent) => {
    e.preventDefault();
    const text = newText.trim();
    if (!text) return;
    const node: BrainNode = { id: newId("n"), kind: "node", branchId: branch.id, groupId: null, text, type: "Việc", status: 0 };
    setNewText("");
    // Lưu hỏng thì trả chữ lại ô nhập, trừ khi đang gõ việc khác.
    upsert([node], t("Đã thêm \"{0}\"", text)).catch(() => setNewText((now) => now || text));
  };

  return (
    <section className="page">
      {archive ? (
        <div className="top">
          <div className="top-main">
            <h1>{t("Lưu trữ")}</h1>
            <p>{t("Project có mọi task đã xong thì tự đóng và nằm ở đây. Đổi một task về chưa xong, hoặc thêm task mới vào project, thì nó mở lại.")}</p>
          </div>
          <div className="figures">
            <b>{closedGroups.length}</b>
            <span>{t("project đã đóng")}</span>
          </div>
        </div>
      ) : (
        <div className="top">
          <div className="top-main">
            <div className="pj-title">
              <h1>{branch.name}</h1>
              <StrandFigure shape={branchShape(branch)} className="pj-fig" />
            </div>
            <p>{branch.meaning || t("Chưa có mô tả cho nhánh này.")}</p>
          </div>
          <div className="figures">
            <b>{percent}%</b>
            <span>
              {ideas > 0 && <>{t("{0} ý tưởng", ideas)}<br /></>}
              {total ? t("{0}/{1} task đã xong", done, total) : t("Chưa có task nào")}
            </span>
            <div className="pct-bar" style={{ ["--pct" as string]: percent + "%" }} aria-hidden="true" />
          </div>
        </div>
      )}

      <div className="tabs pj-tabs" role="group" aria-label={t("Chọn nhánh")} ref={tabsRef}>
        {brain.branches.map((b) => (
          <button key={b.id} type="button" aria-pressed={!archive && b.id === branch.id} onClick={() => { setArchive(false); onSelectBranch(b.id); }}>
            <BranchMark shape={branchShape(b)} />
            <span>{b.name}</span>
          </button>
        ))}
        <button type="button" aria-pressed={archive} onClick={() => setArchive(true)}>
          <span>{t("Lưu trữ")}</span>
          <span className="pj-count">{closedGroups.length}</span>
        </button>
      </div>

      {archive && (
        <div className="pj-archive">
          {closedGroups.length === 0 && <p className="pj-empty">{t("Chưa có project nào đóng.")}</p>}
          {closedGroups.map(({ group, branch: home }) => {
            const list = brain.nodes.filter((n) => n.groupId === group.id);
            return (
              <section className="pj-arch" key={group.id} aria-labelledby={"pj-arch-" + group.id}>
                <h2 id={"pj-arch-" + group.id}>
                  <BranchMark shape={branchShape(home)} />
                  <button type="button" className="pj-name" onClick={() => onOpenItem(group.id)}>{group.name}</button>
                  <span className="pj-count">{home.name}, {t("{0} task", list.length)}</span>
                </h2>
                <ul>
                  {list.map((n) => (
                    <li className="pj-task" key={n.id} data-kind="done">
                      <StatusMark kind="done" />
                      <button type="button" className="pj-name" onClick={() => onOpenItem(n.id)}>{n.text}</button>
                      <div className="pj-meta"><DueTag node={n} /></div>
                    </li>
                  ))}
                </ul>
              </section>
            );
          })}
        </div>
      )}

      <div className="pj-board" ref={boardRef} hidden={archive}>
        {STATUS_LABEL.map((label, status) => {
          const list = nodes.filter((n) => n.status === status);
          return (
            <section className="pj-col" key={label} aria-labelledby={"pj-col-" + status}>
              <h2 id={"pj-col-" + status}>
                <StatusMark kind={COLUMN_MARK[status]} />
                {t(label)}
                <span className="pj-count">{list.length}</span>
              </h2>
              {status === 0 && (
                <form className="pj-add" onSubmit={addTask}>
                  <Icon name="plus" />
                  <input value={newText} onChange={(e) => setNewText(e.target.value)} placeholder={t("Thêm task mới")} aria-label={t("Thêm task mới")} autoComplete="off" />
                  {newText.trim() && <button type="submit" className="ghost">{t("Thêm")}</button>}
                </form>
              )}
              {list.length === 0 && <p className="pj-empty">{t(COLUMN_EMPTY[status])}</p>}
              <ul>
                {list.map((n) => (
                  <li className="pj-task" key={n.id} data-task={n.id} data-kind={leafKind(n)}>
                    <StatusMark kind={leafKind(n)} />
                    <button type="button" className="pj-name" onClick={() => onOpenItem(n.id)}>{n.text}</button>
                    <div className="pj-meta">
                      <span className="tag">{(n.groupId && groupNames.get(n.groupId)) || t("Chưa vào project")}</span>
                      <DueTag node={n} />
                      {n.type === "Ý tưởng" && <span className="tag pj-idea">{typeLabel(n.type)}</span>}
                    </div>
                    <div className="pj-acts">
                      {status > 0 && <button type="button" className="icon-btn" onClick={(e) => move(e, n, -1)} aria-label={t("Lùi \"{0}\" về {1}", n.text, t(STATUS_LABEL[status - 1]))} title={t("Lùi về {0}", t(STATUS_LABEL[status - 1]))}><Icon name="arrowLeft" /></button>}
                      {status < 2 && <button type="button" className="icon-btn" onClick={(e) => move(e, n, 1)} aria-label={t("Chuyển \"{0}\" sang {1}", n.text, t(STATUS_LABEL[status + 1]))} title={t("Chuyển sang {0}", t(STATUS_LABEL[status + 1]))}><Icon name="arrowRight" /></button>}
                      <button type="button" className="icon-btn" onClick={() => onOpenItem(n.id)} aria-label={t("Mở \"{0}\"", n.text)} title={t("Mở chi tiết")}><Icon name="arrowUpRight" /></button>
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
