// Thanh tên nhánh ở đáy bản đồ: mỗi tên là một nút bay tới nhánh đó, vạch vàng trượt theo máy quay.
// Không đủ chỗ cho mọi tên thì chỉ còn tên đang đứng, với nút trước và nút sau.

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { t } from "../../core/i18n";
import Icon from "../../core/ui/Icon";

export interface Stop {
  id: string | null; // null là toàn cảnh
  name: string;
  label: string; // tên đọc được, kèm phần trăm hoặc số lượng
  percent: number | null;
}

interface Props {
  stops: Stop[];
  current: string | null;
  onGo: (id: string | null) => void;
}

const MIN_STOP = 72; // hẹp hơn chừng này cho mỗi tên thì dùng dạng gọn
const MAX_STOP = 116;

export default function Ruler({ stops, current, onGo }: Props) {
  const ref = useRef<HTMLElement>(null);
  const [room, setRoom] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setRoom(el.clientWidth));
    observer.observe(el);
    setRoom(el.clientWidth);
    return () => observer.disconnect();
  }, []);

  const count = stops.length;
  const at = Math.max(0, stops.findIndex((s) => s.id === current));
  const compact = room / count < MIN_STOP;
  // Vạch chia chạy từ giữa tên đầu tới giữa tên cuối, và tên nào cũng rơi đúng vào một vạch.
  const length = compact ? Math.min(room, 420) - 88 : (Math.min(room, count * MAX_STOP) * (count - 1)) / count;
  const marks = (count - 1) * Math.max(1, Math.round(length / (count - 1) / 14));
  const go = (step: number) => onGo(stops[(at + step + count) % count].id);

  return (
    <nav className="map-ruler" ref={ref} aria-label={t("Các nhánh trên bản đồ")}>
      <span className="sr-only" aria-live="polite">{stops[at].name}</span>
      {compact ? (
        <div className="map-stops is-compact">
          <button type="button" onClick={() => go(-1)} aria-label={t("Trước: {0}", stops[(at - 1 + count) % count].name)}><Icon name="arrowLeft" className="h-4 w-4" /></button>
          <button type="button" className="map-stop" aria-current="true" aria-label={stops[at].label} onClick={() => onGo(current)}>
            <span>{stops[at].name}</span>
            {stops[at].percent !== null && <em>{stops[at].percent}%</em>}
          </button>
          <button type="button" onClick={() => go(1)} aria-label={t("Sau: {0}", stops[(at + 1) % count].name)}><Icon name="arrowRight" className="h-4 w-4" /></button>
        </div>
      ) : (
        <div className="map-stops" style={{ width: Math.min(room, count * MAX_STOP) }}>
          {stops.map((s) => (
            <button key={s.id ?? "overview"} type="button" className="map-stop" aria-current={s.id === current ? "true" : undefined} aria-label={s.label} title={s.label} onClick={() => onGo(s.id)}>
              <span>{s.name}</span>
            </button>
          ))}
        </div>
      )}
      <div className="map-ticks" aria-hidden="true" style={{ width: length, "--marks": marks } as CSSProperties}>
        <i style={{ left: `${(at / Math.max(1, count - 1)) * 100}%` }} />
      </div>
    </nav>
  );
}
