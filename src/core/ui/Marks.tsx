// Dấu hiệu bằng hình dùng chung với bản đồ 3D:
//   BranchMark   - hình riêng của mỗi nhánh (tam giác, vuông, lục giác...), thay cho màu
//   StatusMark   - dấu trạng thái của một việc: đang làm, chưa làm, đã xong, ý tưởng
//   StrandFigure - khối nhiều sợi như khối vàng trên bản đồ, dùng làm hình minh hoạ
//   Ridge        - dãy núi lưới mờ phía sau tiêu đề trang

import { useMemo } from "react";
import type { LeafKind, Shape } from "../types";

type Point = [number, number];

/** Nối các góc thành đường khép kín: cạnh thẳng, hoặc cong mềm nếu smooth. */
function closedPath(points: Point[], smooth: boolean): string {
  const f = (n: number) => n.toFixed(2);
  if (!smooth) return "M" + points.map(([x, y]) => `${f(x)} ${f(y)}`).join("L") + "Z";
  const at = (i: number) => points[(i + points.length) % points.length];
  let d = `M${f(points[0][0])} ${f(points[0][1])}`;
  points.forEach((p1, i) => {
    const p0 = at(i - 1), p2 = at(i + 1), p3 = at(i + 2);
    d += `C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  });
  return d + "Z";
}

/** Hình của một nhánh, nét theo màu chữ hiện tại. */
export function BranchMark({ shape, size = 14, className }: { shape: Shape; size?: number; className?: string }) {
  const points = Array.from({ length: shape.corners }, (_, k): Point => {
    // Hình vuông đứng thẳng cạnh, các hình khác có một góc chỉ lên trên.
    const a = (k / shape.corners) * Math.PI * 2 - Math.PI / 2 + (shape.corners === 4 && !shape.round ? Math.PI / 4 : 0);
    return [Math.cos(a) * 6, Math.sin(a) * 6];
  });
  return (
    <svg width={size} height={size} viewBox="-7.5 -7.5 15 15" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" className={"shrink-0 " + (className ?? "")} aria-hidden="true">
      <path d={closedPath(points, shape.round)} />
    </svg>
  );
}

/** Dấu trạng thái, giống hệt dấu trên bản đồ 3D. Đang làm luôn màu vàng. */
export function StatusMark({ kind, size = 14 }: { kind: LeafKind; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="-7 -7 14 14" fill="none" stroke="currentColor" strokeWidth="1.3" className={"shrink-0" + (kind === "doing" ? " text-gold" : "")} aria-hidden="true">
      {kind === "doing" && <><circle r="3" fill="currentColor" stroke="none" /><circle r="6" strokeOpacity=".7" /></>}
      {kind === "todo" && <><circle r="4.5" /><circle r="1.4" fill="currentColor" stroke="none" /></>}
      {kind === "done" && <path d="M0-4.5 4.8 4H-4.8Z" fill="currentColor" stroke="none" opacity=".6" />}
      {kind === "idea" && <path d="M0-5 5 0 0 5-5 0Z" />}
    </svg>
  );
}

const hash = (n: number) => { const s = Math.sin(n * 127.1) * 43758.5453; return s - Math.floor(s); };
const wobble = (a: number, t: number) => Math.sin(t * (0.55 + 0.5 * hash(a)) + hash(a + 3) * 6.283) * 0.6 + Math.sin(t * (0.9 + 0.6 * hash(a + 7)) + hash(a + 9) * 6.283) * 0.4;

/** Khối nhiều sợi đứng yên: một đường viền vẽ lại nhiều lần, mỗi lần trễ một chút (cùng công thức với bản đồ 3D). */
export function StrandFigure({ shape, strands = 14, seed = 3.1, className }: { shape: Shape; strands?: number; seed?: number; className?: string }) {
  const paths = useMemo(() => Array.from({ length: strands }, (_, s) => {
    const t = 9 - s * 0.16, q = s / Math.max(1, strands - 1), turn = q * 0.16;
    const points = Array.from({ length: shape.corners }, (_, k): Point => {
      const id = seed * 17 + k, a = ((k + 0.22 * wobble(id, t)) / shape.corners) * Math.PI * 2 - Math.PI / 2 + turn, r = 78 * (0.8 + 0.22 * wobble(id + 50, t)) * (1 + 0.12 * q);
      return [Math.cos(a) * r, Math.sin(a) * r - q * 16];
    });
    return { d: closedPath(points, shape.round), o: Math.max(0.12, 1 - q ** 0.7 * 0.88), w: 1.8 - q };
  }), [shape, strands, seed]);
  return (
    <svg viewBox="-110 -112 220 220" fill="none" stroke="currentColor" strokeLinejoin="round" className={className} aria-hidden="true">
      {paths.map((p, i) => <path key={i} d={p.d} strokeOpacity={p.o} strokeWidth={p.w} />)}
    </svg>
  );
}

/** Dãy núi lưới tĩnh, vẽ một lần. Chỉ để trang trí nên ẩn với trình đọc màn hình. */
export function Ridge() {
  const d = useMemo(() => {
    const COLS = 46, ROWS = 8, out: string[] = [];
    const point = (i: number, j: number) => {
      const near = j / ROWS, x = (i / COLS - 0.5) * (1500 + near * 500) + 720 + (hash(i * 7 + j * 31) - 0.5) * 26;
      const height = (1 - near) * (0.25 + 0.75 * Math.abs(Math.sin(i * 0.41) * Math.cos(i * 0.17 + 1))) * 130 * (0.55 + 0.45 * hash(i * 13 + j * 5));
      return `${x.toFixed(0)} ${(150 + near ** 1.6 * 110 - height).toFixed(0)}`;
    };
    for (let j = 0; j < ROWS; j++) for (let i = 0; i < COLS; i++) out.push(`M${point(i, j)}L${point(i + 1, j)}M${point(i, j)}L${point(i, j + 1)}M${point(i + 1, j)}L${point(i, j + 1)}`);
    return out.join("");
  }, []);
  return (
    <svg className="ridge" viewBox="0 0 1440 260" preserveAspectRatio="xMidYMin slice" fill="none" stroke="currentColor" strokeWidth=".7" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
