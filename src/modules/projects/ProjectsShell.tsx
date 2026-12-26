// Khung của tab Dự án: cột bên có Bảng, Cây, Sửa, các nhánh và Lưu trữ. Trang con do App.tsx đưa vào,
// vì Cây và Sửa là module riêng.

import { useMemo, type ReactNode } from "react";
import SideNav, { type SideGroup } from "../../core/layout/SideNav";
import Icon, { type IconName } from "../../core/ui/Icon";
import { BranchMark } from "../../core/ui/Marks";
import { archivedGroupIds, branchShape } from "../../core/helpers";
import { t } from "../../core/i18n";
import { PROJECT_PAGES, type ViewName } from "../../core/nav";
import { useStore } from "../../core/store";
import "./en";

interface Props {
  view: ViewName;
  branchId: string | null; // nhánh đang mở, null là không có nhánh nào sáng
  archive: boolean;
  onView: (view: ViewName) => void;
  onBranch: (id: string) => void;
  onArchive: () => void;
  children: ReactNode;
}

const PAGE_ICON: Partial<Record<ViewName, IconName>> = { proj: "board", tree: "tree", edit: "edit" };

export default function ProjectsShell({ view, branchId, archive, onView, onBranch, onArchive, children }: Props) {
  const { brain } = useStore();
  const closed = useMemo(() => archivedGroupIds(brain).size, [brain]);

  const groups: SideGroup[] = [
    {
      items: PROJECT_PAGES.map((page) => ({
        id: page.id, label: t(page.label), mark: <Icon name={PAGE_ICON[page.id]!} />,
        active: view === page.id && !archive, onPick: () => onView(page.id),
      })),
    },
    {
      title: t("Nhánh"),
      wideOnly: view !== "proj",
      items: [
        ...brain.branches.map((b) => ({
          id: b.id, label: b.name, mark: <BranchMark shape={branchShape(b)} />, count: brain.nodes.filter((n) => n.branchId === b.id).length,
          active: b.id === branchId && !archive, quiet: true, onPick: () => onBranch(b.id),
        })),
        { id: "@archive", label: t("Lưu trữ"), mark: <Icon name="archive" />, count: closed, active: archive, apart: true, onPick: onArchive },
      ],
    },
  ];

  return <SideNav label={t("Các trang của Dự án")} groups={groups} memory={view === "tree" ? "tree" : "page"}>{children}</SideNav>;
}
