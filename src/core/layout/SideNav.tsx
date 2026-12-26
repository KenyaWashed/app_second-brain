// Cột bên của Dự án và Settings: các mục để chọn ở bên trái, trang đang mở ở bên phải.
// Thu gọn được thành cột icon. Cửa sổ hẹp thì cột thành các hàng tab ngang ở đầu trang (sidenav.css).

import { t } from "../i18n";
import { useEffect, useRef, useState, type ReactNode } from "react";
import Icon from "../ui/Icon";
import "./sidenav.css";

export interface SideItem {
  id: string;
  label: string;
  mark: ReactNode;
  count?: number;
  active: boolean;
  quiet?: boolean; // đang chọn thì chỉ đậm chữ, vạch vàng để cho mục chính
  apart?: boolean; // cách mục phía trên một khoảng
  onPick: () => void;
}

export interface SideGroup {
  title?: string;
  items: SideItem[];
  wideOnly?: boolean; // không hiện khi cột thành hàng tab ngang
}

/** Cây cần khung rộng nên nhớ riêng, các trang còn lại dùng chung một lựa chọn. */
type SideMemory = Record<"tree" | "page", boolean>;

const SIDE_KEY = "kw-side-v1";
const USUAL: SideMemory = { tree: false, page: true };

function readSide(): SideMemory {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(SIDE_KEY) ?? "null");
    const { tree, page } = (saved ?? {}) as Partial<SideMemory>;
    return { tree: tree === true, page: page !== false };
  } catch {
    return USUAL;
  }
}

interface Props {
  label: string;
  groups: SideGroup[];
  foot?: SideItem;
  memory: keyof SideMemory;
  children: ReactNode;
}

export default function SideNav({ label, groups, foot, memory, children }: Props) {
  const [side, setSide] = useState(readSide);
  const open = side[memory];

  const toggle = () => {
    const next = { ...side, [memory]: !open };
    setSide(next);
    try {
      localStorage.setItem(SIDE_KEY, JSON.stringify(next));
    } catch (err) {
      console.warn("[sidenav] không nhớ được cột bên:", err);
    }
  };

  return (
    <div className={"sn" + (open ? " is-open" : "")}>
      <nav className="sn-side" aria-label={label}>
        {groups.map((group, i) => <Group key={group.title ?? i} group={group} open={open} />)}
        <div className="sn-foot">
          {foot && <Item item={foot} open={open} />}
          <button type="button" className="sn-item sn-fold" aria-expanded={open} aria-label={open ? t("Thu gọn cột bên") : t("Mở rộng cột bên")} title={open ? undefined : t("Mở rộng cột bên")} onClick={toggle}>
            <Icon name={open ? "chevronsLeft" : "chevronsRight"} />
            <span>{t("Thu gọn")}</span>
          </button>
        </div>
      </nav>
      <div className="sn-main">{children}</div>
    </div>
  );
}

function Group({ group, open }: { group: SideGroup; open: boolean }) {
  const rowRef = useRef<HTMLDivElement>(null);
  const activeId = group.items.find((item) => item.active)?.id;

  // Hàng tab ngang của cửa sổ hẹp: cuộn để mục đang chọn luôn nằm trong khung nhìn.
  useEffect(() => {
    const row = rowRef.current, on = row?.querySelector<HTMLElement>("[aria-current]");
    if (!row || !on) return;
    const left = on.offsetLeft - row.offsetLeft;
    if (left < row.scrollLeft || left + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = left - 24;
  }, [activeId]);

  return (
    <div className={"sn-group" + (group.wideOnly ? " is-wide-only" : "")} ref={rowRef} role="group" aria-label={group.title}>
      {group.title && <p className="sn-title">{group.title}</p>}
      {group.items.map((item) => <Item key={item.id} item={item} open={open} />)}
    </div>
  );
}

function Item({ item, open }: { item: SideItem; open: boolean }) {
  return (
    <button type="button" className={"sn-item" + (item.apart ? " is-apart" : "") + (item.quiet ? " is-quiet" : "")} aria-current={item.active || undefined} title={open ? undefined : item.label} onClick={item.onPick}>
      {item.mark}
      <span>{item.label}</span>
      {item.count !== undefined && <span className="sn-count">{item.count}</span>}
    </button>
  );
}
