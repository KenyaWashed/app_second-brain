// Trang Dashboard: cảnh 3D phủ cả cửa sổ. Đè lên trên là trợ lý ở cột trái, ghi chú hoặc bảng của project ở cột phải,
// chú thích kiêm công tắc lớp dưới top bar, thanh hỏi và thanh tên nhánh ở đáy.

import { useEffect, useMemo, useRef, useState, type FocusEvent, type KeyboardEvent, type ReactNode } from "react";
import AskBar from "./AskBar";
import GroupPanel from "./GroupPanel";
import { lineRange, noteLines, NOTES_KEY, readNotes } from "./notes";
import NotesPanel, { restoreNotes, saveNotes } from "./NotesPanel";
import Ruler, { type Stop } from "./Ruler";
import SampleNotice from "./SampleNotice";
import { BrainScene, type SceneStats } from "./scene/BrainScene";
import { MAP_LAYERS, type Layers } from "./scene/graph";
import type { Source } from "./scene/sources";
import UsageBox from "./UsageBox";
import { useGraph } from "./useGraph";
import { useSides } from "./useSides";
import Icon from "../../core/ui/Icon";
import { BranchMark, StatusMark } from "../../core/ui/Marks";
import { brainNameOf } from "../../core/brainName";
import { readyProviders } from "../../core/connections";
import { t } from "../../core/i18n";
import { useStore } from "../../core/store";
import { NEWS_SHAPE } from "../../core/types";
import "./map.css";
import "./en";

interface Props {
  selectedBranch: string;
  onSelectBranch: (id: string) => void;
  onOpenItem: (id: string) => void;
  onOpenSettings: () => void;
  onEdit: () => void;
  assistant: (noteLines: string[]) => ReactNode; // App ghép vào, vì trợ lý là module khác
  assistantOpen: boolean;
  onAssistantOpen: (open: boolean) => void;
  paused: boolean; // có ngăn đang mở đè lên bản đồ
}

/** Cửa sổ nhỏ để test điều khiển cảnh. Chỉ có khi chạy dev hoặc khi test đặt __KW_TEST__ trước lúc mở trang. */
interface TestHook {
  focus: (id: string) => void;
  open: (groupId: string, leafId?: string) => void;
  overview: () => void;
  skipIntro: () => void;
  locate: (id: string) => { x: number; y: number } | null;
  stats: () => SceneStats;
}
declare global {
  interface Window {
    __KW_TEST__?: boolean;
    __kwMap?: TestHook;
  }
}

// Không có "Đã xong": việc đã xong không lên bản đồ, xem MAP_LAYERS trong scene/graph.ts.
const LAYERS: [keyof Layers, string][] = [
  ["doing", "Đang làm"],
  ["todo", "Chưa làm"],
  ["idea", "Ý tưởng"],
  ["news", "News"],
];

export default function MapView({ selectedBranch, onSelectBranch, onOpenItem, onOpenSettings, onEdit, assistant, assistantOpen, onAssistantOpen, paused }: Props) {
  const { brain, settings, hasKey } = useStore();
  const pageRef = useRef<HTMLElement>(null);
  const hostRef = useRef<HTMLDivElement>(null);
  const legendRef = useRef<HTMLDivElement>(null);
  const assistantRef = useRef<HTMLElement>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const askRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const notesRef = useRef<HTMLElement>(null);
  const sceneRef = useRef<BrainScene | null>(null);
  const standing = useRef<{ el: Element; row: number; group: string } | null>(null); // nút trong bảng mà bàn phím đang đứng
  const [layers, setLayers] = useState<Layers>(MAP_LAYERS);
  const [focus, setFocus] = useState<string | null>(null);
  const [opened, setOpened] = useState<{ group: string; leaf: string | null } | null>(null); // nhóm đang mở trên bản đồ
  const [cardFirst, setCardFirst] = useState(false); // thẻ trả lời hay bảng của nhóm được hiện khi không đủ chỗ cho cả hai: thứ vừa dùng sau cùng
  const [sources, setSources] = useState<Source[]>([]); // các nguồn của câu trả lời, để đánh dấu trên đồ thị
  const [webglError, setWebglError] = useState("");
  // Ô ghi chú bên phải: chữ đang ghi và trạng thái mở, thu gọn nằm ở localStorage của máy này.
  const [notes, setNotes] = useState(() => {
    let saved = readNotes(null);
    try {
      saved = readNotes(localStorage.getItem(NOTES_KEY));
    } catch {
      // trình duyệt chặn localStorage thì ô ghi chú vẫn dùng được, chỉ không nhớ
    }
    restoreNotes(saved);
    return { text: saved.text, open: saved.open };
  });
  useEffect(() => saveNotes(notes.text, notes.open), [notes]);
  const lines = useMemo(() => noteLines(notes.text), [notes.text]);
  const sides = useSides({ assistant: assistantOpen, notes: notes.open }, (side, open) => (side === "notes" ? setNotes((n) => ({ ...n, open })) : onAssistantOpen(open)));
  // Mở bằng tay nắm thì con trỏ đi theo vào trong. Đóng thì con trỏ vẫn ở tay nắm.
  const toggleSide = (side: "assistant" | "notes") => {
    const open = !sides.shown[side];
    sides.toggle(side, open);
    if (open) requestAnimationFrame(() => pageRef.current?.querySelector<HTMLElement>(side === "notes" ? ".map-notes-text" : ".map-assistant > *")?.focus());
  };
  // Cửa sổ hẹp thì hai cột là ngăn đè lên bản đồ, Escape đóng ngăn trước khi lùi trên bản đồ.
  const closeDrawer = (e: KeyboardEvent, side: "assistant" | "notes") => {
    if (e.key !== "Escape" || !sides.over) return;
    e.stopPropagation();
    sides.toggle(side, false);
    pageRef.current?.querySelector<HTMLElement>(`[aria-controls="map-${side}"]`)?.focus();
  };

  // Nguồn của câu trả lời là một dòng ghi chú: mở cột ghi chú rồi bôi chọn dòng đó.
  const showNote = (line: string) => {
    if (openFrame) sceneRef.current?.goTo(openFrame.id);
    if (!sides.shown.notes) sides.toggle("notes", true);
    requestAnimationFrame(() => {
      const area = pageRef.current?.querySelector<HTMLTextAreaElement>(".map-notes-text"), range = area && lineRange(area.value, line);
      if (range) area.setSelectionRange(...range);
      area?.focus();
    });
  };

  const graph = useGraph(layers);
  const openFrame = opened ? graph.frames.find((f) => f.groups.some((g) => g.id === opened.group)) : undefined;
  const openGroup = openFrame?.groups.find((g) => g.id === opened?.group);
  const panel = openGroup?.id; // đổi nhóm là bảng mới, phải đo lại

  // Cảnh 3D sống lâu hơn một lần vẽ của React, nên nó luôn gọi bản mới nhất của các hàm này.
  const live = useRef({ graph, onSelectBranch, onOpenItem, onOpenSettings });
  live.current = { graph, onSelectBranch, onOpenItem, onOpenSettings };

  // Tạo cảnh một lần khi vào trang, dọn khi rời trang.
  useEffect(() => {
    if (!hostRef.current) return;
    let scene: BrainScene;
    try {
      scene = new BrainScene(hostRef.current, {
        onFocus: (id) => {
          setFocus(id);
          if (live.current.graph.frames.some((f) => f.id === id && f.kind === "branch")) live.current.onSelectBranch(id!);
        },
        onGroup: (group, leaf) => {
          setOpened(group === null ? null : { group, leaf });
          setCardFirst(false);
        },
        onOpen: (id) => live.current.onOpenItem(id),
        onOpenAi: () => live.current.onOpenSettings(),
      });
    } catch (err) {
      console.error("[map] không tạo được WebGL:", err);
      setWebglError(t("Máy này không vẽ được 3D (WebGL). Bạn vẫn thêm được ở thanh ghi chú, hỏi được ở thanh bên dưới, và xem mọi task ở trang Cây."));
      return;
    }
    sceneRef.current = scene;
    if (import.meta.env.DEV || window.__KW_TEST__) {
      window.__kwMap = {
        focus: (id) => scene.goTo(id),
        open: (groupId, leafId) => scene.openGroup(groupId, leafId),
        overview: () => scene.goTo(null),
        skipIntro: () => void scene.skipIntro(),
        locate: (id) => scene.locate(id),
        stats: () => scene.stats(),
      };
    }
    return () => {
      scene.dispose();
      sceneRef.current = null;
      setFocus(null);
      setOpened(null);
      delete window.__kwMap;
    };
  }, []);

  useEffect(() => sceneRef.current?.setGraph(graph), [graph]);
  useEffect(() => sceneRef.current?.markSources(sources), [sources]);
  const name = brainNameOf(settings);
  useEffect(() => sceneRef.current?.setName(name), [name]);
  useEffect(() => sceneRef.current?.setPaused(paused), [paused]);

  // Báo cho cảnh biết bốn phía bị che bao nhiêu, để hình luôn nằm giữa phần còn trống.
  useEffect(() => {
    // Bảng của nhóm và ô ghi chú không bao giờ hiện cùng lúc. Ngăn đè của cửa sổ hẹp thì bản đồ không né.
    const page = pageRef.current, dock = dockRef.current, ask = askRef.current;
    const side = panelRef.current ?? (sides.over ? null : notesRef.current), helper = sides.over ? null : assistantRef.current;
    if (!page || !dock || !ask) return;
    const measure = () => {
      const area = page.getBoundingClientRect(), dockTop = dock.getBoundingClientRect().top;
      // Điện thoại: bảng của nhóm nằm trên thanh hỏi thay vì đứng bên phải.
      const beside = side !== null && getComputedStyle(side).position !== "static";
      const covered = area.bottom - (side && !beside ? side.getBoundingClientRect().top : dockTop);
      const rest = covered - ask.offsetHeight + ask.querySelector("form")!.offsetHeight; // như lúc không có thẻ trả lời
      const top = (legendRef.current?.getBoundingClientRect().bottom ?? area.top + 60) - area.top;
      const right = beside && side.offsetWidth ? area.right - side.getBoundingClientRect().left : 0, left = helper?.offsetWidth ?? 0;
      page.style.setProperty("--map-rest", covered + "px"); // cửa sổ hẹp: bảng của nhóm dừng lại trên thanh hỏi
      // Thông báo nằm giữa phần còn trống, xem toast.css.
      document.documentElement.style.setProperty("--side", right + "px");
      document.documentElement.style.setProperty("--side-left", left + "px");
      sceneRef.current?.setInsets(top, covered, rest, right, left);
    };
    const observer = new ResizeObserver(measure);
    for (const el of [page, dock, ask, side, helper]) if (el) observer.observe(el);
    measure();
    return () => {
      observer.disconnect();
      document.documentElement.style.removeProperty("--side");
      document.documentElement.style.removeProperty("--side-left");
    };
  }, [webglError, panel, sides.over, sides.shown.notes, sides.shown.assistant]);

  // Ghi lại nút đang đứng. Bấm chuột thì không cần: chỉ người dùng bàn phím mới lạc khi nút đó biến mất.
  const onFocusIn = (e: FocusEvent<HTMLElement>) => {
    const side = e.target.closest(".map-side"), row = e.target.closest(".map-side-row");
    standing.current = side && panel && e.target.matches(":focus-visible") ? { el: e.target, row: row ? [...side.querySelectorAll(".map-side-row")].indexOf(row) : -1, group: panel } : null;
  };

  // Nút đó vừa bị gỡ (bảng khép lại, bài vừa đọc rời danh sách) thì đưa bàn phím tới chỗ gần nhất, đừng để rơi về đầu trang.
  useEffect(() => {
    const was = standing.current;
    if (!was || was.el.isConnected) return;
    standing.current = null;
    const rows = panelRef.current?.querySelectorAll<HTMLElement>(".map-side-name");
    const next = rows?.[Math.min(was.row, rows.length - 1)]
      ?? panelRef.current?.querySelector("button")
      ?? pageRef.current?.querySelector<HTMLElement>(`.map-groups [data-group="${CSS.escape(was.group)}"]`)
      ?? pageRef.current?.querySelector<HTMLElement>(".map-stop[aria-current]");
    next?.focus();
  });

  const stops: Stop[] = [
    { id: null, name: t("Toàn cảnh"), label: t("Toàn cảnh"), percent: null },
    ...graph.frames.map((f): Stop => {
      const count = f.kind === "ai" ? readyProviders(settings, hasKey).length : f.groups.reduce((n, g) => n + g.leaves.length, 0);
      const detail = f.kind === "branch" ? t("xong {0}%", f.percent ?? 0) : f.kind === "news" ? t("{0} bài chưa đọc", count) : t("{0} mô hình", count);
      return { id: f.id, name: f.name, label: `${f.name}, ${detail}`, percent: f.percent };
    }),
  ];

  // Bấm lần nữa vào chỗ đang đứng thì mở nó ra, giống như bấm lần nữa vào khung trên bản đồ. Đang mở một nhóm thì về khung trước.
  const goTo = (id: string | null) => {
    const frame = id !== null && id === focus && !opened ? graph.frames.find((f) => f.id === id) : undefined;
    if (frame?.kind === "ai") onOpenSettings();
    else if (frame?.itemId) onOpenItem(frame.itemId);
    else sceneRef.current?.goTo(id);
  };

  // Bản đồ chỉ bấm được bằng chuột, nên các nhóm của khung đang đứng có thêm một hàng nút cho người dùng bàn phím.
  const here = openGroup ? undefined : graph.frames.find((f) => f.id === focus && f.kind !== "ai");
  const openByKey = (id: string) => {
    sceneRef.current?.openGroup(id);
    requestAnimationFrame(() => panelRef.current?.querySelector("button")?.focus());
  };

  return (
    <section className="map-page always-dark" ref={pageRef}>
      <h1 className="sr-only">Dashboard</h1>
      <div className="map-scene" ref={hostRef} role="img" aria-label={t("Bản đồ 3D của bộ não, {0} nhánh. Dùng các nút ở cuối trang hoặc phím mũi tên trái, phải để đi tới từng nhánh.", brain.branches.length)} />
      <div className="map-shade" aria-hidden="true" />

      {webglError && <p className="map-error" role="alert"><Icon name="alert" className="h-5 w-5 shrink-0" />{webglError}</p>}

      <div className={"map-hud" + (cardFirst ? " is-card-first" : "")} onFocus={onFocusIn} onBlur={() => { standing.current = null; }}>
        {!webglError && (
          <div className="map-legend" ref={legendRef} role="group" aria-label={t("Loại đang hiện trên bản đồ")}>
            {LAYERS.map(([key, label]) => (
              <button key={key} type="button" aria-pressed={layers[key]} aria-label={t(label)} title={layers[key] ? t("Ẩn: {0}", t(label)) : t("Hiện: {0}", t(label))} onClick={() => setLayers((l) => ({ ...l, [key]: !l[key] }))}>
                <i>{key === "news" ? <BranchMark shape={NEWS_SHAPE} size={15} /> : <StatusMark kind={key} size={15} />}</i>
                <span>{t(label)}</span>
              </button>
            ))}
          </div>
        )}
        {/* Mỗi cột dính một mép cửa sổ. Tay nắm đứng cùng bên, bấm để kéo ra hay đẩy vào. */}
        <button type="button" className={"map-tab is-left" + (sides.shown.assistant ? " is-open" : "")} aria-expanded={sides.shown.assistant} aria-controls="map-assistant" onClick={() => toggleSide("assistant")} title={sides.shown.assistant ? t("Đóng trợ lý") : t("Mở trợ lý")}>
          <Icon name={sides.shown.assistant ? "arrowLeft" : "arrowRight"} /><span>{t("Trợ lý")}</span>
        </button>
        {sides.shown.assistant && <aside className="map-assistant" id="map-assistant" ref={assistantRef} aria-label={t("Trợ lý")} onKeyDown={(e) => closeDrawer(e, "assistant")}>{assistant(lines)}</aside>}
        {!openGroup && (
          <button type="button" className={"map-tab is-right" + (sides.shown.notes ? " is-open" : "")} aria-expanded={sides.shown.notes} aria-controls="map-notes" onClick={() => toggleSide("notes")} title={sides.shown.notes ? t("Đóng thanh ghi chú") : t("Mở thanh ghi chú")}>
            <Icon name={sides.shown.notes ? "arrowRight" : "arrowLeft"} /><span>{t("Ghi chú")}</span>
          </button>
        )}
        {/* Mở một project thì bảng của nó thay chỗ ghi chú. */}
        <div className="map-right">
          {openFrame && openGroup ? (
            <GroupPanel key={openGroup.id} ref={panelRef} frame={openFrame} group={openGroup} picked={opened?.leaf ?? null} onPick={(id) => sceneRef.current?.select(id)} onClose={() => sceneRef.current?.goTo(openFrame.id)} onOpenItem={onOpenItem} />
          ) : sides.shown.notes && (
            <NotesPanel ref={notesRef} text={notes.text} onText={(text) => setNotes((n) => ({ ...n, text }))} onKeyDown={(e) => closeDrawer(e, "notes")} fallbackBranchId={selectedBranch} />
          )}
          <UsageBox />
        </div>
        <div className="map-dock" ref={dockRef}>
          <SampleNotice />
          {brain.branches.length === 0 && <p className="map-empty">{t("Chưa có nhánh nào.")} <button type="button" onClick={onEdit}><Icon name="plus" />{t("Tạo nhánh đầu tiên")}</button></p>}
          <div className="map-ask" ref={askRef}>
            <AskBar noteLines={lines} onOpenItem={onOpenItem} onOpenNote={showNote} onOpenSettings={onOpenSettings} onSources={setSources} onUse={() => setCardFirst(true)} />
          </div>
          {!webglError && <Ruler stops={stops} current={focus} onGo={goTo} />}
        </div>
        {!!here?.groups.length && (
          <nav className="map-groups" aria-label={t("Các project trong {0}", here.name)}>
            {here.groups.map((g) => <button key={g.id} type="button" data-group={g.id} onClick={() => openByKey(g.id)}>{g.name}</button>)}
          </nav>
        )}
      </div>
    </section>
  );
}
