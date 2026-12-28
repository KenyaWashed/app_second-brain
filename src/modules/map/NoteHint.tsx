// Một gợi ý trong thanh ghi chú: dòng này sẽ thành mục gì, nằm ở đâu. Bấm "Sửa" thì mở các ô để đổi trước khi thêm.

import { useId, useState } from "react";
import { placeOf } from "./notes";
import { t, typeLabel } from "../../core/i18n";
import { useStore } from "../../core/store";
import { TOPICS, type RouteResult, type Topic } from "../../core/types";
import DueField from "../../core/ui/Due";

interface Props {
  route: RouteResult; // nhánh trong này phải có thật, xem settleRoute
  onChange: (route: RouteResult) => void;
  onAdd: () => void;
  onSkip: () => void;
  onThink?: () => void; // thiếu khi chưa nối AI hoặc AI đang bận
}

export default function NoteHint({ route, onChange, onAdd, onSkip, onThink }: Props) {
  const { brain } = useStore();
  const [editing, setEditing] = useState(false);
  const isNews = route.target === "news", isTask = !isNews && route.type === "Việc";

  return (
    <>
      {editing ? <Fields route={route} onChange={onChange} /> : (
        <>
          <b>{route.title}</b>
          <span>{t("Vào {0} · {1} · {2} gợi ý", placeOf(route, brain), isNews ? t("Bài đọc") : typeLabel(route.type), t(route.by))}</span>
        </>
      )}
      {isTask && (
        <div className="map-notes-due">
          {route.due && <span>{t("DL gợi ý")}</span>}
          <DueField due={route.due} name={route.title} onSave={(due) => onChange({ ...route, due })} />
        </div>
      )}
      <div className="map-notes-acts">
        <button type="button" className="pri" disabled={!route.title.trim()} onClick={onAdd}>{t("Thêm")}</button>
        <button type="button" aria-expanded={editing} onClick={() => setEditing(!editing)}>{editing ? t("Thu gọn") : t("Sửa")}</button>
        {onThink && <button type="button" onClick={onThink}>{t("Nghĩ thêm")}</button>}
        <button type="button" onClick={onSkip}>{t("Bỏ")}</button>
      </div>
    </>
  );
}

const NEWS = "@news"; // giá trị trong ô chọn nhánh, không trùng được với id của một nhánh

function Fields({ route, onChange }: Pick<Props, "route" | "onChange">) {
  const { brain } = useStore();
  const groupsId = useId();
  const edit = (patch: Partial<RouteResult>) => onChange({ ...route, ...patch });
  const move = (to: string) => edit(to === NEWS ? { target: "news", topic: "Khác", branchId: undefined, groupName: null, due: undefined } : { target: "node", branchId: to, groupName: null });

  return (
    <div className="map-notes-fields">
      <p>{route.why}</p>
      <label className="is-wide">{t("Tên")}<input className="field" value={route.title} onChange={(e) => edit({ title: e.target.value })} /></label>
      <label>{t("Nhánh")}
        <select className="field" value={route.target === "news" ? NEWS : route.branchId} onChange={(e) => move(e.target.value)}>
          {brain.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
          <option value={NEWS}>News</option>
        </select>
      </label>
      {route.target === "news" ? (
        <label>{t("Chủ đề")}
          <select className="field" value={route.topic} onChange={(e) => edit({ topic: e.target.value as Topic })}>
            {TOPICS.map((topic) => <option key={topic} value={topic}>{t(topic)}</option>)}
          </select>
        </label>
      ) : (
        <>
          <label>{t("Loại")}
            <select className="field" value={route.type} onChange={(e) => edit({ type: e.target.value as RouteResult["type"], due: undefined })}>
              <option value="Việc">{typeLabel("Việc")}</option>
              <option value="Ý tưởng">{typeLabel("Ý tưởng")}</option>
            </select>
          </label>
          <label className="is-wide">{t("Project")}
            <input className="field" list={groupsId} placeholder={t("Chưa vào project")} value={route.groupName ?? ""} onChange={(e) => edit({ groupName: e.target.value })} />
            <datalist id={groupsId}>{brain.groups.filter((g) => g.branchId === route.branchId).map((g) => <option key={g.id} value={g.name} />)}</datalist>
          </label>
        </>
      )}
      {route.url && <label className="is-wide">{t("Tóm tắt")}<textarea className="field" rows={3} value={route.summary ?? ""} onChange={(e) => edit({ summary: e.target.value })} /></label>}
    </div>
  );
}
