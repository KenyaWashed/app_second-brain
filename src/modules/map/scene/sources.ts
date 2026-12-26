// Khung vuông vàng kèm số quanh các mục AI vừa dùng làm nguồn trả lời.
// Là thẻ HTML đi theo nút, như tên nhánh, nên không thêm lệnh vẽ 3D.

import { nodeRadius, type Screen } from "./pick";
import type { FrameNode, GroupNode, LeafNode, World } from "./world";

export interface Source {
  id: string; // id của mục trong bộ não
  number: number; // số trong câu trả lời
}

export class SourceMarks {
  private boxes: { id: string; el: HTMLElement; node: GroupNode | LeafNode | undefined }[] = [];

  constructor(private host: HTMLElement) {}

  show(sources: Source[], world: World): void {
    this.clear();
    this.boxes = sources.map(({ id, number }) => {
      const el = document.createElement("div"), tag = document.createElement("b");
      el.className = "map-source";
      el.hidden = true;
      tag.textContent = String(number);
      el.append(tag);
      this.host.append(el);
      return { id, el, node: undefined };
    });
    this.sync(world);
  }

  /** Dữ liệu vừa đổi: mục đã rời đồ thị thì khung của nó ẩn đi. */
  sync(world: World): void {
    for (const box of this.boxes) box.node = [...world.groups, ...world.leaves].find((n) => n.data.itemId === box.id);
  }

  /** Các khung nhánh đang chứa nguồn. Nguồn có thể chính là một nhánh. */
  frames(world: World): Set<FrameNode> {
    return new Set(this.boxes.flatMap((box) => box.node?.frame ?? world.frames.find((f) => f.data.itemId === box.id) ?? []));
  }

  place(world: World, screen: Screen, now: number): void {
    const { opened } = world;
    for (const { el, node } of this.boxes) {
      // Đang mở một nhóm thì nút của nhóm khác đã mờ đi.
      el.hidden = !node || node.depth < 4 || now < node.born || (!!opened && node !== opened && !(node.level === 3 && node.group === opened));
      if (!node || el.hidden) continue;
      const half = Math.max(12, nodeRadius(node, screen) + 8);
      el.style.width = el.style.height = `${(half * 2).toFixed(1)}px`;
      el.style.transform = `translate(${(node.sx - half).toFixed(1)}px, ${(node.sy - half).toFixed(1)}px)`;
    }
  }

  clear(): void {
    for (const { el } of this.boxes) el.remove();
    this.boxes = [];
  }
}
