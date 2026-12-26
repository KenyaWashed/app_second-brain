// Thông báo mỗi sáng của máy: lúc nào thì báo và báo gì. Chỉ tính toán, có test: tests/assistant.test.ts.

import type { Agenda } from "./agenda";
import { dayKey } from "../../core/dates";
import { t } from "../../core/i18n";

const HOUR = 8;

/** `noticed` là ngày đã xét gần nhất. App mở sau 8 giờ thì báo ngay lúc mở. */
export const isMorningDue = (now: Date, noticed: string): boolean => now.getHours() >= HOUR && dayKey(now) !== noticed;

/** Chữ của thông báo, trống là không có gì để báo. `trips` là các nơi cần đặt vé. */
export function morningText({ late, today }: Pick<Agenda, "late" | "today">, trips: string[]): string {
  return [
    late.length > 0 && t("{0} task đang trễ.", late.length),
    today.length > 0 && t("Hôm nay có {0} task đến hạn.", today.length),
    trips.length > 0 && t("Cần đặt vé: {0}.", trips.join(", ")),
  ].filter(Boolean).join(" ");
}
