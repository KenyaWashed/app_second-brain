// Xếp task có deadline thành các mục của trợ lý. Chỉ tính toán, có test: tests/assistant.test.ts.

import { addDays, dueOf, groupByDue } from "../../core/dates";
import type { AssistantPrefs, BrainNode } from "../../core/types";

export interface Agenda {
  late: BrainNode[];
  today: BrainNode[];
  tomorrow: BrainNode[];
  soon: BrainNode[]; // 2 tới 7 ngày nữa
  first: BrainNode | null; // việc nên làm trước: trễ lâu nhất, không có thì việc của hôm nay
}

export function buildAgenda(nodes: BrainNode[], today: string, prefs: AssistantPrefs): Agenda {
  // groupByDue đã xếp sẵn: ngày gần nhất trước, cùng ngày thì việc đang làm lên trên.
  const due = groupByDue(nodes, today), next = addDays(today, 1);
  const late = prefs.late ? due.late : [];
  const now = prefs.days ? due.today : [];
  const week = prefs.days ? due.week : [];
  return {
    late,
    today: now,
    tomorrow: week.filter((n) => dueOf(n) === next),
    soon: week.filter((n) => dueOf(n) !== next),
    first: late[0] ?? now[0] ?? null,
  };
}
