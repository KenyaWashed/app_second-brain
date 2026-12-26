// Tìm chuyến đi cần đặt vé trong task và trong ghi chú, bằng luật viết sẵn. Có test: tests/assistant.test.ts.

import { dateFromText, daysBetween, dueOf } from "../../core/dates";
import { cut } from "../../core/helpers";
import type { BrainNode } from "../../core/types";

const DAYS_AHEAD = 45;
const TITLE_CHARS = 120; // một dòng ghi chú có thể là cả đoạn văn

// JavaScript không hiểu \b cạnh chữ có dấu, nên tự chặn bằng "không đứng sát một chữ cái khác".
const TRIP_WORD = /(?<!\p{L})(?:vé|bay|chuyến|du lịch|khách sạn|đặt phòng|flight|trip|hotel)(?!\p{L})/iu;
const NAME = String.raw`(\p{Lu}[\p{L}.]*(?: +\p{Lu}[\p{L}.]*)*)`;
const GO_TO = new RegExp(String.raw`(?<!\p{L})[đĐ]i +${NAME}`, "u"); // "đi Đà Nẵng" là chuyến đi, "đi họp" thì không
const PLACE = new RegExp(String.raw`(?<!\p{L})(?:[đĐ]i|[bB]ay|[dD]u lịch|to) +${NAME}`, "u");

export interface Trip {
  key: string; // nơi đến và ngày, để dòng ghi chú đã thành task thì vẫn nhớ là đã đặt
  title: string;
  place: string; // trống là không rõ nơi đến
  day: string;
  nodeId?: string;
}

/** `title` là chữ hiện ra, `text` là toàn bộ chữ để dò, `source` là chữ gốc người dùng đã ghi. */
function readTrip(title: string, text: string, source: string, day: string | undefined, today: string): Trip | null {
  if (!day) return null;
  const left = daysBetween(today, day);
  if (left < 1 || left > DAYS_AHEAD) return null;
  const clean = text.normalize("NFC");
  if (!TRIP_WORD.test(clean) && !GO_TO.test(clean)) return null;
  const place = (clean.match(PLACE)?.[1] ?? "").replace(/\.+$/, ""); // dấu chấm hết câu không phải của tên, dấu trong "TP.HCM" thì phải
  return { key: `${(place || source.normalize("NFC")).toLowerCase()}|${day}`, title, place, day };
}

/** Các chuyến sắp tới, gần nhất trước. Mỗi chuyến một lần: task đứng trước, dòng ghi chú trùng thì bỏ. */
export function findTrips(nodes: BrainNode[], lines: string[], today: string): Trip[] {
  const trips = new Map<string, Trip>();
  const add = (trip: Trip | null, nodeId?: string) => {
    if (trip && !trips.has(trip.key)) trips.set(trip.key, nodeId ? { ...trip, nodeId } : trip);
  };
  for (const n of nodes) {
    // AI có thể đã viết lại tên task, chữ gốc của dòng ghi chú khi đó nằm ở tóm tắt.
    if (n.status !== 2) add(readTrip(n.text, `${n.text}\n${n.summary ?? ""}`, n.summary || n.text, dueOf(n), today), n.id);
  }
  for (const line of lines) add(readTrip(cut(line, TITLE_CHARS), line, line, dateFromText(line, today), today));
  return [...trips.values()].sort((a, b) => a.day.localeCompare(b.day));
}

export function tripSearchUrl(trip: Trip): string {
  const [year, month, day] = trip.day.split("-").map(Number);
  return "https://www.google.com/search?" + new URLSearchParams({ q: `vé đi ${trip.place || trip.title} ${day}/${month}/${year}` });
}
