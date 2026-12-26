// Trang Sửa: một bên là cây để chọn, bên kia là ô sửa của thứ đang chọn.
// Ô chữ lưu khi rời ô hoặc bấm Enter. Mọi thay đổi đều hoàn tác được.
// Màn hình hẹp chỉ hiện một bên: đang chọn gì thì hiện ô sửa, chưa chọn thì hiện cây.

import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type MouseEvent, type ReactNode } from "react";
import { flushSync } from "react-dom";
import { ask } from "../../core/ui/Confirm";
import Icon from "../../core/ui/Icon";
import DueField from "../../core/ui/Due";
import { BranchMark, StatusMark, StrandFigure } from "../../core/ui/Marks";
import { useStore, newId } from "../../core/store";
import { branchShape, itemPath, itemTitle, leafKind } from "../../core/helpers";
import { dayKey, dueNotice, readDay } from "../../core/dates";
import { t, typeLabel } from "../../core/i18n";
import { errorText } from "../../core/routing";
import { buildSeedItems } from "../../core/seed";
import type { Branch, Brain, BrainNode, Group, Item, LeafKind, NewsItem, NodeStatus, Shape, Topic } from "../../core/types";
import { BRANCH_SHAPES, CORE_SHAPE, NEWS_SHAPE, STATUS_LABEL, TOPICS } from "../../core/types";
import { useToday } from "../../core/useToday";
import "./en";
import "./editor.css";

interface Props {
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}

/** Nét nối của một dòng trong cây: đi thẳng, rẽ nhánh, rẽ ở dòng cuối, hoặc để trống. */
type Guide = "line" | "tee" | "end" | "blank";

interface Row {
  item: Item;
  level: 1 | 2 | 3;
  guides: Guide[];
  count?: number;
}

interface TreeRows {
  main: Row[];
  news: Row[];
  lost: Row[]; // nhóm và việc mà nhánh của nó không còn
}

// Các chữ dưới đây giữ tiếng Việt, tới lúc hiện mới qua t(), vì ngôn ngữ đổi được khi app đang chạy.
const NO_NAME = "Chưa có tên";
const LEAF_WORD: Record<LeafKind, string> = { doing: "đang làm", todo: "chưa làm", done: "đã xong", idea: "ý tưởng" };
const CORNER_WORD: Record<number, string> = { 3: "Tam giác", 4: "Vuông", 5: "Ngũ giác", 6: "Lục giác", 7: "Thất giác", 8: "Bát giác" };

/** Tên đọc được của một hình, ví dụ "Tam giác bo mềm". */
function shapeName(shape: Shape): string {
  const name = CORNER_WORD[shape.corners] ? t(CORNER_WORD[shape.corners]) : t("Hình {0} góc", shape.corners);
  return shape.round ? t("{0} bo mềm", name) : name;
}

/** Ô chữ lưu khi rời ô hoặc bấm Enter. Không gõ dở thì luôn hiện giá trị đang lưu, nên bấm Hoàn tác là ô đổi theo. */
function TextField({ label, value, onSave, multiline, placeholder, required, naming }: { label: string; value: string; onSave: (v: string) => Promise<void>; multiline?: boolean; placeholder?: string; required?: boolean; naming?: boolean }) {
  const [draft, setDraft] = useState<string | null>(null);
  const commit = () => {
    if (draft === null) return;
    const next = draft.trim();
    setDraft(null);
    // Tên để trống thì giữ tên cũ, vì dòng không có chữ rất khó tìm lại.
    if (next === value || (required && !next)) return;
    // Lưu hỏng thì trả chữ vừa gõ lại vào ô, trừ khi đã gõ thứ khác.
    onSave(next).catch(() => setDraft((now) => now ?? next));
  };
  return (
    <label className="ed-field">
      <span>{label}</span>
      {multiline ? (
        <textarea className="field" rows={3} value={draft ?? value} placeholder={placeholder} onChange={(e) => setDraft(e.target.value)} onBlur={commit} />
      ) : (
        <input
          className="field"
          value={draft ?? value}
          placeholder={placeholder}
          autoFocus={naming}
          onFocus={(e) => naming && e.currentTarget.select()}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commit}
          onKeyDown={(e) => e.key === "Enter" && !e.nativeEvent.isComposing && commit()}
        />
      )}
    </label>
  );
}

/** Ô chọn một giá trị trong danh sách, lưu ngay khi chọn. */
function SelectField({ label, value, options, onSave }: { label: string; value: string; options: [string, string][]; onSave: (v: string) => unknown }) {
  return (
    <label className="ed-field">
      <span>{label}</span>
      <select className="field" value={value} onChange={(e) => onSave(e.target.value)}>
        {/* Giá trị đang lưu không có trong danh sách thì phải nói ra, nếu không ô sẽ hiện nhầm dòng đầu. */}
        {!options.some(([v]) => v === value) && <option value={value} disabled>{t("không còn, hãy chọn lại")}</option>}
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  );
}

/** Chọn hình của nhánh. Hình là thứ phân biệt các nhánh trên bản đồ nên báo khi trùng với nhánh khác. */
function ShapeField({ branch, branches, onSave }: { branch: Branch; branches: Branch[]; onSave: (index: number) => void }) {
  const current = BRANCH_SHAPES.indexOf(branchShape(branch));
  const twins = branches.filter((b) => b.id !== branch.id && branchShape(b) === BRANCH_SHAPES[current]).map((b) => b.name);
  return (
    <fieldset className="ed-shapes">
      <legend>{t("Hình")}</legend>
      <div>
        {BRANCH_SHAPES.map((shape, i) => (
          <label key={i} title={shapeName(shape)}>
            <input type="radio" name={"shape-" + branch.id} className="sr-only" checked={i === current} onChange={() => onSave(i)} aria-label={shapeName(shape)} />
            <BranchMark shape={shape} size={22} />
          </label>
        ))}
      </div>
      {twins.length > 0 && <p>{t("Nhánh {0} cũng đang dùng hình này.", twins.join(", "))}</p>}
    </fieldset>
  );
}

/** Tách chuỗi "a, b, c" thành mảng ["a","b","c"]. */
function splitList(text: string): string[] {
  return text.split(",").map((s) => s.trim()).filter(Boolean);
}

/** Dựng các dòng của cây, đã lọc theo chữ. Nhánh hiện ra khi chính nó hoặc thứ bên trong khớp. */
function buildRows(brain: Brain, filter: string): TreeRows {
  const q = filter.trim().toLowerCase();
  const match = (it: Item) => !q || itemTitle(it).toLowerCase().includes(q);
  const out: TreeRows = { main: [], news: [], lost: [] };

  for (const b of brain.branches) {
    const nodes = brain.nodes.filter((n) => n.branchId === b.id);
    const groups = brain.groups.filter((g) => g.branchId === b.id);
    const groupIds = new Set(groups.map((g) => g.id));
    // Mỗi khối là một nhóm kèm các việc của nó, hoặc một việc đứng riêng.
    const blocks: { items: Item[]; count?: number }[] = [];
    for (const g of groups) {
      const inside = nodes.filter((n) => n.groupId === g.id);
      const shown = inside.filter(match);
      if (match(g) || shown.length) blocks.push({ items: [g, ...shown], count: inside.length });
    }
    // Việc trỏ tới một nhóm không còn cũng tính là chưa vào nhóm, để không bị mất khỏi cây.
    for (const n of nodes) if ((!n.groupId || !groupIds.has(n.groupId)) && match(n)) blocks.push({ items: [n] });
    if (!match(b) && !blocks.length) continue;

    out.main.push({ item: b, level: 1, guides: [], count: nodes.length });
    blocks.forEach(({ items, count }, i) => {
      const lastBlock = i === blocks.length - 1;
      items.forEach((item, j) => {
        if (j === 0) out.main.push({ item, level: 2, guides: [lastBlock ? "end" : "tee"], count });
        else out.main.push({ item, level: 3, guides: [lastBlock ? "blank" : "line", j === items.length - 1 ? "end" : "tee"] });
      });
    });
  }

  const flat = (items: Item[]) => items.filter(match).map((item, i, all): Row => ({ item, level: 1, guides: [i === all.length - 1 ? "end" : "tee"] }));
  const branchIds = new Set(brain.branches.map((b) => b.id));
  out.news = flat(brain.news);
  out.lost = flat([...brain.groups, ...brain.nodes].filter((it) => !branchIds.has(it.branchId)));
  return out;
}

/**
 * Đọc JSON thành danh sách item. Thiếu id, loại, tên hoặc trùng id thì báo lỗi;
 * thiếu phần phụ thì điền giá trị thường dùng. Phải chặt ở đây vì một item hỏng đã lưu sẽ làm app không mở lại được.
 */
function readItems(text: string): Item[] {
  const parsed = JSON.parse(text) as unknown;
  const list = Array.isArray(parsed) ? parsed : (parsed as { items?: unknown } | null)?.items;
  if (!Array.isArray(list) || !list.every((it) => it && typeof it.id === "string" && ["branch", "group", "node", "news"].includes(it.kind))) {
    throw new Error(t("mỗi item cần có id và kind là branch, group, node hoặc news"));
  }
  const words = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
  const text_ = (v: unknown) => (typeof v === "string" ? v : undefined);
  const seen = new Set<string>();
  return list.map((raw, i): Item => {
    if (seen.has(raw.id)) throw new Error(t("id {0} bị trùng", `"${raw.id}"`));
    seen.add(raw.id);
    const nameKey = raw.kind === "node" ? "text" : raw.kind === "news" ? "title" : "name";
    if (typeof raw[nameKey] !== "string") throw new Error(t("item {0} thiếu {1}", `"${raw.id}"`, nameKey));
    if ((raw.kind === "group" || raw.kind === "node") && typeof raw.branchId !== "string") throw new Error(t("item {0} thiếu {1}", `"${raw.id}"`, "branchId"));
    if (raw.kind === "branch") return { ...raw, meaning: text_(raw.meaning) ?? "", color: Number.isInteger(raw.color) ? raw.color : 0, keywords: words(raw.keywords), order: Number.isFinite(raw.order) ? raw.order : i };
    if (raw.kind === "group") return { ...raw, keywords: words(raw.keywords), url: text_(raw.url) };
    const extra = { url: text_(raw.url), summary: text_(raw.summary), tags: raw.tags ? words(raw.tags) : undefined };
    if (raw.kind === "node") return { ...raw, ...extra, due: readDay(raw.due), groupId: text_(raw.groupId) ?? null, type: raw.type === "Ý tưởng" ? "Ý tưởng" : "Việc", status: [0, 1, 2].includes(raw.status) ? raw.status : 0 };
    return { ...raw, ...extra, topic: TOPICS.includes(raw.topic) ? raw.topic : "Khác", minutes: Number(raw.minutes) || 10, source: text_(raw.source) ?? "tự thêm", read: raw.read === true };
  });
}

export default function EditView({ selectedId, onSelect }: Props) {
  const { items, brain, upsert, remove, replaceAll } = useStore();
  const today = useToday();
  const [filter, setFilter] = useState("");
  const [focusId, setFocusId] = useState(""); // dòng nhận phím Tab trong cây
  const [freshId, setFreshId] = useState(""); // thứ vừa thêm, để đưa con trỏ vào ô tên
  const [jsonOpen, setJsonOpen] = useState(false);
  const [jsonDraft, setJsonDraft] = useState<string | null>(null);
  const [jsonMsg, setJsonMsg] = useState<{ error: boolean; text: string } | null>(null);
  const deskRef = useRef<HTMLDivElement>(null);
  const treeRef = useRef<HTMLDivElement>(null);
  const selected = items.find((it) => it.id === selectedId);

  const rows = useMemo(() => buildRows(brain, filter), [brain, filter]);
  const allRows = useMemo(() => [...rows.main, ...rows.news, ...rows.lost], [rows]);
  const tabStop = [focusId, selectedId].find((id) => allRows.some((r) => r.item.id === id)) ?? allRows[0]?.item.id;

  // JSON luôn theo dữ liệu đang có, cho tới khi bạn tự gõ vào ô. Đóng rồi mở lại thì bỏ phần đã gõ.
  const toggleJson = (open: boolean) => {
    setJsonOpen(open);
    setJsonDraft(null);
    setJsonMsg(null);
  };
  const liveJson = useMemo(() => (jsonOpen ? JSON.stringify(items, null, 2) : ""), [jsonOpen, items]);
  const json = jsonDraft ?? liveJson;

  const rowOf = (id: string) => treeRef.current?.querySelector<HTMLElement>(`[data-id="${CSS.escape(id)}"]`) ?? null;

  // Chọn từ nơi khác (nút Sửa trong ngăn đọc, vừa thêm mới) thì cuộn cây tới dòng đó, không cuộn cả trang.
  useEffect(() => {
    const tree = treeRef.current, row = selectedId ? rowOf(selectedId) : null;
    if (!tree || !row) return;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < tree.scrollTop || bottom > tree.scrollTop + tree.clientHeight) tree.scrollTop = top - tree.clientHeight / 2;
  }, [selectedId]);

  // Toast đã báo lỗi lưu, nên ở đây chỉ cần không để lỗi trôi ra ngoài.
  const track = (job: Promise<void>) => void job.catch(() => {});

  // Lần lưu gần nhất và ô vừa gõ, để "Lưu và đóng" chỉ đóng khi đã lưu được.
  const lastSave = useRef<Promise<void> | null>(null);
  const lastField = useRef<HTMLElement | null>(null);
  const save = (item: Item, label: string) => {
    const job = upsert([item], label);
    lastSave.current = job;
    track(job);
    return job;
  };

  // Bấm nút trong ô sửa khi đang gõ dở. Ô chữ lưu khi mất con trỏ và tiêu đề có thể dài thêm một dòng,
  // đẩy nút đi ngay dưới ngón tay làm hụt cú bấm. Nên giữ con trỏ lúc nhấn xuống, tới lúc bấm xong mới lưu.
  const isButton = (e: MouseEvent) => !!(e.target as Element).closest("button");
  const keepField = (e: MouseEvent) => { if (isButton(e)) e.preventDefault(); };
  const saveField = (e: MouseEvent) => {
    const el = document.activeElement;
    if (!isButton(e) || !(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return;
    lastField.current = el;
    flushSync(() => el.blur()); // vẽ lại ngay để nút được bấm dùng tên mới, không ghi đè tên cũ lên
  };

  const pick = (id: string) => {
    onSelect(id);
    setFreshId("");
    // Màn hình hẹp: ô sửa thay chỗ cây, nên đưa đầu ô sửa vào tầm nhìn.
    requestAnimationFrame(() => {
      const desk = deskRef.current;
      if (desk && desk.getBoundingClientRect().top < 60) desk.scrollIntoView();
    });
  };

  // Ô đang gõ đã tự lưu khi mất con trỏ. Lưu hỏng thì ở lại, đưa con trỏ về ô đó để thử lần nữa.
  const close = async () => {
    const id = selectedId, job = lastSave.current, field = lastField.current;
    lastSave.current = lastField.current = null;
    try {
      await job;
    } catch {
      field?.focus();
      return;
    }
    onSelect(null);
    setFreshId("");
    if (id) requestAnimationFrame(() => rowOf(id)?.focus());
  };

  // Thêm một thứ mới, bỏ lọc để thấy nó trong cây, và chọn luôn để đặt tên.
  const add = (item: Item, label: string) => {
    track(upsert([item], label));
    setFilter("");
    pick(item.id);
    setFreshId(item.id);
  };

  // Nhánh mới nằm cuối và lấy hình chưa nhánh nào dùng, nếu còn.
  const addBranch = () => {
    const used = new Set(brain.branches.map(branchShape));
    const free = BRANCH_SHAPES.findIndex((s) => !used.has(s));
    const order = Math.max(-1, ...brain.branches.map((b) => b.order)) + 1;
    add({ id: newId("b"), kind: "branch", name: t("Nhánh mới"), meaning: "", color: free >= 0 ? free : brain.branches.length % BRANCH_SHAPES.length, keywords: [], order }, t("Đã thêm nhánh mới"));
  };

  const addGroup = (branch: Branch) => add({ id: newId("g"), kind: "group", branchId: branch.id, name: t("Project mới"), keywords: [] }, t("Đã thêm project"));
  const addNode = (branchId: string, groupId: string | null) => add({ id: newId("n"), kind: "node", branchId, groupId, text: t("Task mới"), type: "Việc", status: 0 }, t("Đã thêm task"));
  const addNews = () => add({ id: newId("news"), kind: "news", title: t("Bài mới"), topic: "Khác", minutes: 10, source: "tự thêm", read: false }, t("Đã thêm tin"));

  // Đổi chỗ nhánh với nhánh liền trước hoặc liền sau.
  const moveBranch = (branch: Branch, step: -1 | 1) => {
    const list = [...brain.branches];
    const i = list.findIndex((b) => b.id === branch.id);
    const j = i + step;
    if (j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    track(upsert(list.map((b, order) => ({ ...b, order })), t("Đã dời nhánh {0}", branch.name)));
  };

  // Xoá nhánh kèm toàn bộ nhóm và nút bên trong.
  const deleteBranch = async (branch: Branch) => {
    const ids = [branch.id, ...brain.groups.filter((g) => g.branchId === branch.id).map((g) => g.id), ...brain.nodes.filter((n) => n.branchId === branch.id).map((n) => n.id)];
    if (!(await ask({ title: t("Xoá nhánh {0}?", branch.name), detail: t("{0} thứ bên trong cũng bị xoá. Hoàn tác được ngay sau đó.", ids.length - 1), ok: t("Xoá nhánh") }))) return;
    track(remove(ids, t("Đã xoá nhánh {0}", branch.name)));
    onSelect(null);
  };

  // Xoá nhóm: các việc trong nhóm vẫn giữ, chỉ thành "chưa vào nhóm".
  const deleteGroup = (group: Group) => {
    const loose = brain.nodes.filter((n) => n.groupId === group.id).map((n) => ({ ...n, groupId: null }));
    track(upsert(loose, t("Đã xoá project {0}", group.name)).then(() => remove([group.id])));
    onSelect(null);
  };

  const deleteLeaf = (item: BrainNode | NewsItem) => {
    track(remove([item.id], t("Đã xoá {0}", `"${itemTitle(item)}"`)));
    onSelect(null);
  };

  // Chuyển nhóm sang nhánh khác, các việc trong nhóm đi theo.
  const moveGroup = (group: Group, branchId: string) => {
    const moved = brain.nodes.filter((n) => n.groupId === group.id).map((n) => ({ ...n, branchId }));
    track(upsert([{ ...group, branchId }, ...moved], t("Đã chuyển project {0}", group.name)));
  };

  const importJson = async () => {
    let list: Item[];
    try {
      list = readItems(json);
    } catch (err) {
      setJsonMsg({ error: true, text: t("JSON chưa đúng: {0}", errorText(err)) });
      return;
    }
    if (!(await ask({ title: t("Thay toàn bộ dữ liệu bằng JSON này?"), detail: t("{0} item đang có sẽ được thay bằng {1} item trong JSON.", items.length, list.length), ok: t("Thay toàn bộ") }))) return;
    try {
      await replaceAll(list, t("Đã nhập {0} item từ JSON", list.length));
      setJsonDraft(null);
      setJsonMsg({ error: false, text: t("Đã nhập {0} item.", list.length) });
    } catch (err) {
      setJsonMsg({ error: true, text: t("Chưa lưu được xuống máy: {0}", errorText(err)) });
    }
  };

  const copyJson = async () => {
    try {
      await navigator.clipboard.writeText(json);
      setJsonMsg({ error: false, text: t("Đã chép.") });
    } catch {
      setJsonMsg({ error: true, text: t("Không chép được. Hãy bấm vào ô rồi Ctrl+A, Ctrl+C.") });
    }
  };

  // Phím lên, xuống, Home, End đi trong cây; Enter chọn dòng đang đứng.
  const onTreeKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const list = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="treeitem"]')];
    const at = list.indexOf(document.activeElement as HTMLElement);
    const to = ({ ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: list.length - 1 } as Record<string, number>)[e.key];
    if (to === undefined) return;
    e.preventDefault();
    list[Math.max(0, Math.min(list.length - 1, to))]?.focus();
  };

  const renderRow = ({ item, level, guides, count }: Row) => {
    const name = itemTitle(item) || t(NO_NAME);
    const kind = item.kind === "node" ? leafKind(item) : item.kind === "news" ? (item.read ? "done" : "todo") : null;
    const word = item.kind === "news" ? (item.read ? t("đã đọc") : t("chưa đọc")) : kind && t(LEAF_WORD[kind]);
    return (
      <button
        key={item.id}
        type="button"
        role="treeitem"
        aria-level={level}
        aria-selected={item.id === selectedId}
        tabIndex={item.id === tabStop ? 0 : -1}
        data-id={item.id}
        title={name}
        className={"ed-row is-" + item.kind}
        onClick={() => pick(item.id)}
        onFocus={() => setFocusId(item.id)}
      >
        {guides.map((g, i) => <i key={i} className={"ed-guide is-" + g} />)}
        {item.kind === "branch" && <BranchMark shape={branchShape(item)} size={16} />}
        {kind && <StatusMark kind={kind} />}
        <span className="ed-row-name">{name}</span>
        {word && <span className="sr-only">, {word}</span>}
        {count !== undefined && <span className="ed-row-count">{count}<span className="sr-only"> task</span></span>}
      </button>
    );
  };

  // Chỗ nằm của một nhóm hoặc việc, nói rõ khi nhánh của nó không còn.
  const place = (word: string, item: Group | BrainNode) =>
    brain.branches.some((b) => b.id === item.branchId) ? t("{0} trong {1}", word, itemPath(item, brain)) : t("{0} không thuộc nhánh nào", word);

  const branchOptions: [string, string][] = brain.branches.map((b) => [b.id, b.name || t(NO_NAME)]);

  // Khung chung của ô sửa: tiêu đề, chỗ nằm trong cây, các ô, rồi hàng nút cuối.
  const pane = (item: Item, mark: ReactNode, where: string, removeLabel: string, onRemove: () => void, fields: ReactNode) => (
    <div key={item.id} className="card ed-pane" onMouseDown={keepField} onClickCapture={saveField}>
      <button type="button" className="ghost ed-back" onClick={close}><Icon name="arrowLeft" />{t("Về cây")}</button>
      <h2>{mark}<span>{itemTitle(item) || t(NO_NAME)}</span></h2>
      <p className="ed-where">{where}</p>
      {fields}
      <div className="ed-foot">
        <button type="button" className="ghost" onClick={onRemove}>{removeLabel}</button>
        <button type="button" className="pri" onClick={close}>{t("Lưu và đóng")}</button>
      </div>
    </div>
  );

  let form: ReactNode = (
    <div className="ed-empty">
      <StrandFigure shape={CORE_SHAPE} />
      <p>{t("Chọn một dòng trong cây để sửa.")}</p>
    </div>
  );

  if (selected?.kind === "branch") {
    const b = selected;
    const at = brain.branches.findIndex((x) => x.id === b.id);
    form = pane(b, <BranchMark shape={branchShape(b)} size={26} />, t("Nhánh"), t("Xoá nhánh"), () => deleteBranch(b), <>
      <TextField label={t("Tên")} required naming={freshId === b.id} value={b.name} onSave={(v) => save({ ...b, name: v }, t("Đã đổi tên nhánh"))} />
      <TextField label={t("Ý nghĩa")} value={b.meaning} onSave={(v) => save({ ...b, meaning: v }, t("Đã sửa ý nghĩa nhánh"))} />
      <TextField label={t("Từ khoá, cách nhau bằng dấu phẩy")} value={b.keywords.join(", ")} onSave={(v) => save({ ...b, keywords: splitList(v.toLowerCase()) }, t("Đã sửa từ khoá"))} />
      <ShapeField branch={b} branches={brain.branches} onSave={(color) => save({ ...b, color }, t("Đã đổi hình nhánh"))} />
      <div className="ed-tools">
        <button type="button" onClick={() => addGroup(b)}><Icon name="plus" />{t("Thêm project")}</button>
        <button type="button" onClick={() => addNode(b.id, null)}><Icon name="plus" />{t("Thêm task")}</button>
        <button type="button" disabled={at <= 0} aria-label={t("Dời nhánh lên")} onClick={() => moveBranch(b, -1)}><Icon name="arrowUp" />{t("Lên")}</button>
        <button type="button" disabled={at >= brain.branches.length - 1} aria-label={t("Dời nhánh xuống")} onClick={() => moveBranch(b, 1)}><Icon name="arrowUp" className="h-4 w-4 rotate-180" />{t("Xuống")}</button>
      </div>
    </>);
  } else if (selected?.kind === "group") {
    const g = selected;
    form = pane(g, null, place("Project", g), t("Xoá project"), () => deleteGroup(g), <>
      <TextField label={t("Tên")} required naming={freshId === g.id} value={g.name} onSave={(v) => save({ ...g, name: v }, t("Đã đổi tên project"))} />
      <div className="ed-pair">
        <SelectField label={t("Thuộc nhánh")} value={g.branchId} options={branchOptions} onSave={(v) => moveGroup(g, v)} />
        <SelectField label={t("Trạng thái deploy")} value={g.deploy ?? ""} options={[["", t("không áp dụng")], ["đã deploy", t("đã deploy")], ["chưa deploy", t("chưa deploy")]]} onSave={(v) => save({ ...g, deploy: (v || null) as Group["deploy"] }, t("Đã đổi trạng thái deploy"))} />
      </div>
      <TextField label="Link" value={g.url ?? ""} placeholder="https://..." onSave={(v) => save({ ...g, url: v || undefined }, t("Đã sửa link"))} />
      <TextField label={t("Từ khoá, cách nhau bằng dấu phẩy")} value={g.keywords.join(", ")} onSave={(v) => save({ ...g, keywords: splitList(v.toLowerCase()) }, t("Đã sửa từ khoá"))} />
      <div className="ed-tools">
        <button type="button" onClick={() => addNode(g.branchId, g.id)}><Icon name="plus" />{t("Thêm task trong project")}</button>
      </div>
    </>);
  } else if (selected?.kind === "node") {
    const n = selected;
    const groupOptions: [string, string][] = [["", t("chưa vào project")], ...brain.groups.filter((g) => g.branchId === n.branchId).map((g): [string, string] => [g.id, g.name || t(NO_NAME)])];
    form = pane(n, <StatusMark kind={leafKind(n)} size={22} />, place(typeLabel(n.type), n), t("Xoá"), () => deleteLeaf(n), <>
      <TextField label={t("Nội dung")} required naming={freshId === n.id} value={n.text} onSave={(v) => save({ ...n, text: v }, t("Đã sửa nội dung"))} />
      <div className="ed-pair">
        <SelectField label={t("Nhánh")} value={n.branchId} options={branchOptions} onSave={(v) => save({ ...n, branchId: v, groupId: null }, t("Đã chuyển nhánh"))} />
        <SelectField label="Project" value={n.groupId ?? ""} options={groupOptions} onSave={(v) => save({ ...n, groupId: v || null }, t("Đã chuyển project"))} />
      </div>
      <div className="ed-pair">
        <SelectField label={t("Loại")} value={n.type} options={[["Việc", typeLabel("Việc")], ["Ý tưởng", typeLabel("Ý tưởng")]]} onSave={(v) => save({ ...n, type: v as BrainNode["type"] }, t("Đã đổi loại"))} />
        <SelectField label={t("Trạng thái")} value={String(n.status)} options={STATUS_LABEL.map((l, i): [string, string] => [String(i), t(l)])} onSave={(v) => save({ ...n, status: Number(v) as NodeStatus }, t("Đã đổi trạng thái"))} />
      </div>
      <div className="ed-field du-field">
        <span>Deadline</span>
        <DueField due={n.due} name={n.text || t(NO_NAME)} done={n.status === 2} onSave={(due) => save({ ...n, due }, dueNotice(n.text || t(NO_NAME), due, today))} />
      </div>
      <TextField label="Link" value={n.url ?? ""} placeholder="https://..." onSave={(v) => save({ ...n, url: v || undefined }, t("Đã sửa link"))} />
      <TextField label={t("Tóm tắt")} multiline value={n.summary ?? ""} onSave={(v) => save({ ...n, summary: v || undefined }, t("Đã sửa tóm tắt"))} />
      <TextField label={t("Thẻ, cách nhau bằng dấu phẩy")} value={(n.tags ?? []).join(", ")} onSave={(v) => save({ ...n, tags: splitList(v) }, t("Đã sửa thẻ"))} />
    </>);
  } else if (selected?.kind === "news") {
    const n = selected;
    form = pane(n, <BranchMark shape={NEWS_SHAPE} size={26} />, t("Tin trong {0}", itemPath(n, brain)), t("Xoá"), () => deleteLeaf(n), <>
      <TextField label={t("Tiêu đề")} required naming={freshId === n.id} value={n.title} onSave={(v) => save({ ...n, title: v }, t("Đã sửa tiêu đề"))} />
      <div className="ed-pair">
        <SelectField label={t("Chủ đề")} value={n.topic} options={TOPICS.map((topic): [string, string] => [topic, t(topic)])} onSave={(v) => save({ ...n, topic: v as Topic }, t("Đã đổi chủ đề"))} />
        <SelectField label={t("Trạng thái")} value={n.read ? "1" : "0"} options={[["0", t("Chưa đọc")], ["1", t("Đã đọc")]]} onSave={(v) => save({ ...n, read: v === "1" }, t("Đã đổi trạng thái đọc"))} />
      </div>
      <div className="ed-pair">
        <TextField label={t("Nguồn")} value={n.source} onSave={(v) => save({ ...n, source: v }, t("Đã sửa nguồn"))} />
        <TextField label={t("Phút đọc")} value={String(n.minutes)} onSave={(v) => save({ ...n, minutes: Math.max(1, Math.min(240, Number(v) || 5)) }, t("Đã sửa phút đọc"))} />
      </div>
      <TextField label="Link" value={n.url ?? ""} placeholder="https://..." onSave={(v) => save({ ...n, url: v || undefined }, t("Đã sửa link"))} />
      <TextField label={t("Tóm tắt")} multiline value={n.summary ?? ""} onSave={(v) => save({ ...n, summary: v || undefined }, t("Đã sửa tóm tắt"))} />
    </>);
  }

  return (
    <section className="page ed" id="v-edit">
      <div className="top">
        <div>
          <h1>{t("Sửa")}</h1>
          <p>{t("Chọn một dòng trong cây để sửa. Bản đồ 3D và trang Cây đổi theo ngay.")}</p>
        </div>
        <div className="ed-add">
          <button type="button" onClick={addBranch}><Icon name="plus" />{t("Thêm nhánh")}</button>
          <button type="button" onClick={addNews}><Icon name="plus" />{t("Thêm tin")}</button>
        </div>
      </div>

      <div ref={deskRef} className={"ed-desk" + (selected ? " has-item" : "")}>
        <div className="ed-side">
          <div className="ed-filter">
            <Icon name="search" />
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={t("Lọc theo tên")} aria-label={t("Lọc theo tên")} />
            {filter && <button type="button" className="ghost" aria-label={t("Bỏ lọc")} onClick={() => setFilter("")}><Icon name="x" /></button>}
          </div>
          {allRows.length > 0 ? (
            <div ref={treeRef} className="ed-tree" role="tree" aria-label={t("Cây nhánh, project, task và tin")} onKeyDown={onTreeKey}>
              {rows.main.map(renderRow)}
              {rows.news.length > 0 && (
                <div role="group" aria-label="News">
                  <p className="ed-head"><BranchMark shape={NEWS_SHAPE} size={16} />News<span className="ed-row-count">{rows.news.length}</span></p>
                  {rows.news.map(renderRow)}
                </div>
              )}
              {rows.lost.length > 0 && (
                <div role="group" aria-label={t("Không thuộc nhánh nào")}>
                  <p className="ed-head"><Icon name="alert" />{t("Không thuộc nhánh nào")}<span className="ed-row-count">{rows.lost.length}</span></p>
                  {rows.lost.map(renderRow)}
                </div>
              )}
            </div>
          ) : (
            <p className="ed-none">{filter.trim() ? t("Không có dòng nào khớp {0}.", `"${filter.trim()}"`) : t("Chưa có gì. Bấm Thêm nhánh để bắt đầu.")}</p>
          )}
        </div>
        {form}
      </div>

      <details className="ed-json" onToggle={(e) => toggleJson(e.currentTarget.open)}>
        <summary>{t("Xuất hoặc nhập dữ liệu (JSON)")}</summary>
        <textarea className="field" value={json} onChange={(e) => setJsonDraft(e.target.value)} spellCheck={false} aria-label={t("Dữ liệu JSON")} />
        <div className="ed-tools">
          <button type="button" onClick={() => void copyJson()}><Icon name="copy" />{t("Chép JSON")}</button>
          <button type="button" onClick={() => void importJson()}><Icon name="arrowUp" />{t("Nhập JSON này")}</button>
          <button type="button" className="ghost" onClick={() => void ask({ title: t("Thay toàn bộ bằng dữ liệu mẫu?"), detail: t("{0} item đang có sẽ được thay bằng dữ liệu mẫu.", items.length), ok: t("Về dữ liệu mẫu") }).then((yes) => { if (yes) { setJsonDraft(null); track(replaceAll(buildSeedItems(dayKey(new Date())), t("Đã về dữ liệu mẫu"))); } })}><Icon name="reset" />{t("Về dữ liệu mẫu")}</button>
        </div>
        <div role="status">
          {jsonMsg && <p className={"msg" + (jsonMsg.error ? " is-error" : "")}><Icon name={jsonMsg.error ? "alert" : "check"} /><span>{jsonMsg.text}</span></p>}
        </div>
      </details>
    </section>
  );
}
