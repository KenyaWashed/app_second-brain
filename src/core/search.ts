// Tìm trong bộ não những mục hợp với một câu hỏi: task, project, nhánh, News, ghi chú nháp và paper.
// Chỉ so chữ, chạy trên máy, không tốn token. Có test: tests/brain-search.test.ts.

import { addDays, dueOf } from "./dates";
import { cut, itemPath } from "./helpers";
import { t, typeLabel } from "./i18n";
import { arxivUrl } from "./paper";
import type { Brain, BrainNode, Paper } from "./types";

export type Scope = "all" | "task" | "note" | "paper";

export interface Sources {
  brain: Brain;
  notes: string[]; // các dòng đang nằm trong thanh ghi chú
  papers: Paper[];
}

export interface Hit {
  id: string; // id của mục, mã arXiv của paper, hoặc chính dòng ghi chú
  kind: "item" | "note" | "paper";
  title: string;
  detail: string; // chỗ của nó, cho người đọc
  text: string; // cả mục viết gọn, cho AI đọc
  url?: string;
  score: number;
}

const MOST_HITS = 12;
const MOST_CHARS = 3000;
const MOST_KEPT = 6;
const HIT_CHARS = 400;

/* ---------- Chữ ---------- */

interface Word {
  raw: string; // chữ thường, còn dấu
  bare: string; // bỏ dấu
}

const strip = (text: string): string => text.normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");
const wordsOf = (text: string): Word[] => (text.normalize("NFC").toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).map((raw) => ({ raw, bare: strip(raw) }));

/** Người dùng có gõ chữ này không. Gõ không dấu thì cũng tính, còn gõ một dấu khác thì là chữ khác. */
const says = (word: Word, wanted: string): boolean => word.raw === wanted || (word.raw === word.bare && word.bare === strip(wanted));

// Chữ hay có trong câu hỏi mà không nói lên đang tìm gì.
const STOP = (
  "ai anh bao bạn bị bộ các cái cần cho chưa chứ có còn của cùng cũng đã đang đâu để đến đi được em gì hãy hay hỏi hơn khi không là làm lại lên mà mấy mình một muốn này nào não nên nếu ngày nhất nhiêu nhiều như những nhỉ ở phải ra rồi sao sau sẽ số tại task tất theo thế thì tìm tôi tới trên trong trước từ tui và vào về vậy vẫn việc với xem"
  + " a about all an and any are be brain can did do does for from have how i in is it me my not of on or should show tasks that the there this to was what when where which who why will with you"
).split(" ");

/* ---------- Chữ về thời gian và trạng thái ---------- */

type Fits = (node: BrainNode, today: string) => boolean;

/** Chủ nhật của tuần này, vì lịch trong app bắt đầu từ thứ Hai. */
const weekEnd = (today: string): string => addDays(today, (7 - new Date(today + "T00:00:00Z").getUTCDay()) % 7);

// Xét từ trên xuống, chữ đã dùng thì không xét lại: "chưa xong" phải đứng trước "xong".
const CLUES: [string[], Fits][] = [
  [["hôm nay", "today"], (n, today) => dueOf(n) === today],
  [["ngày mai", "mai", "tomorrow"], (n, today) => dueOf(n) === addDays(today, 1)],
  [["tuần này", "this week"], (n, today) => (dueOf(n) ?? "") >= today && dueOf(n)! <= weekEnd(today)],
  [["quá hạn", "trễ", "overdue", "late"], (n, today) => n.status !== 2 && (dueOf(n) ?? today) < today],
  [["chưa xong", "còn lại", "unfinished"], (n) => n.status !== 2],
  [["đang làm", "doing", "in progress"], (n) => n.status === 1],
  [["chưa làm", "to do", "todo", "not started"], (n) => n.status === 0],
  [["đã xong", "xong", "done", "finished"], (n) => n.status === 2],
];
const CLUE_SCORE = 4;

/** Tách câu hỏi thành các chữ cần tìm và các điều kiện về thời gian, trạng thái. */
function readQuestion(question: string): { words: Word[]; clues: Fits[] } {
  const words = wordsOf(question);
  const clues: Fits[] = [];
  for (const [phrases, fits] of CLUES) {
    for (const phrase of phrases) {
      const parts = phrase.split(" ");
      const at = words.findIndex((_, i) => parts.every((part, k) => words[i + k] && says(words[i + k], part)));
      if (at < 0) continue;
      words.splice(at, parts.length);
      clues.push(fits);
      break;
    }
  }
  const seen = new Set<string>();
  return { words: words.filter((w) => w.raw.length > 1 && !STOP.some((stop) => says(w, stop)) && !seen.has(w.raw) && seen.add(w.raw)), clues };
}

/* ---------- Các mục được tìm ---------- */

interface Doc extends Omit<Hit, "score"> {
  scope: Scope;
  fields: [Word[], number][]; // chữ và độ nặng: tên 3, project và nhánh 2, tóm tắt và thẻ 1
  node?: BrainNode;
}

const STATUS = ["todo", "doing", "done"];

function docsOf({ brain, notes, papers }: Sources): Doc[] {
  const doc = (d: Omit<Doc, "text" | "fields">, near: string, body: string, facts: (string | undefined)[]): Doc => ({
    ...d, text: cut([d.title, ...facts, body].filter(Boolean).join(" | "), HIT_CHARS), fields: [[wordsOf(d.title), 3], [wordsOf(near), 2], [wordsOf(body), 1]],
  });
  const about = (it: { summary?: string; tags?: string[] }) => [it.summary, it.tags?.join(", ")].filter(Boolean).join(" ");
  const inNews = new Set(brain.news.map((n) => n.url));
  return [
    ...brain.nodes.map((n) => {
      const path = itemPath(n, brain), due = dueOf(n);
      return doc({ id: n.id, kind: "item", scope: "task", title: n.text, detail: `${typeLabel(n.type)} · ${path}`, node: n }, path, about(n), [n.type === "Việc" ? "task" : "idea", path, STATUS[n.status], due && `due ${due}`]);
    }),
    ...brain.groups.map((g) => {
      const tasks = brain.nodes.filter((n) => n.groupId === g.id), path = itemPath(g, brain);
      return doc({ id: g.id, kind: "item", scope: "task", title: g.name, detail: `Project · ${path}` }, path, "", ["project", path, `${tasks.filter((n) => n.status === 2).length} of ${tasks.length} done`]);
    }),
    ...brain.branches.map((b) => doc({ id: b.id, kind: "item", scope: "task", title: b.name, detail: t("Nhánh") }, "", b.meaning, ["branch"])),
    ...brain.news.map((n) => doc({ id: n.id, kind: "item", scope: "paper", title: n.title, detail: itemPath(n, brain) }, "", about(n), ["article to read", n.read ? "read" : "unread"])),
    ...notes.map((line) => doc({ id: line, kind: "note", scope: "note", title: line, detail: t("Ghi chú") }, "", "", ["draft note"])),
    // Paper đã lưu vào News thì mục trong News đại diện cho nó.
    ...papers.filter((p) => !inNews.has(arxivUrl(p.id))).map((p) => doc({ id: p.id, kind: "paper", scope: "paper", title: p.title, detail: "Paper", url: arxivUrl(p.id) }, "", [p.vi || p.summary || p.abstract, p.keywords.join(", ")].join(" "), ["paper", p.published])),
  ];
}

/* ---------- Tìm ---------- */

/** Một chữ khớp với một mục tới đâu: chữ ở tên nặng hơn, đúng dấu nặng hơn. "merg" khớp cả "merging". */
function matchOf(word: Word, doc: Doc): number {
  let best = 0;
  for (const [words, weight] of doc.fields) {
    for (const w of words) {
      if (w.bare !== word.bare && !(word.bare.length >= 4 && w.bare.startsWith(word.bare))) continue;
      best = Math.max(best, weight * (w.raw.startsWith(word.raw) ? 1 : 0.7));
    }
  }
  return best;
}

/** Các mục hợp với câu hỏi, hợp nhất trước. */
export function searchBrain(question: string, sources: Sources, scope: Scope, today: string): Hit[] {
  const { words, clues } = readQuestion(question);
  if (!words.length && !clues.length) return [];
  const docs = docsOf(sources).filter((d) => scope === "all" || d.scope === scope);
  const scores = docs.map(() => 0);
  for (const word of words) {
    const matches = docs.map((d) => matchOf(word, d));
    const rare = Math.log(1 + docs.length / Math.max(1, matches.filter(Boolean).length)); // chữ hiếm nặng hơn chữ hay gặp
    matches.forEach((m, i) => { scores[i] += m * rare; });
  }
  // Có chữ khớp thì điều kiện chỉ xếp lại các mục đã khớp, nếu không câu "E2D đã xong chưa" kéo theo mọi task đã xong.
  const named = scores.some(Boolean);
  docs.forEach(({ node }, i) => {
    if (node && (scores[i] || !named)) scores[i] += CLUE_SCORE * clues.filter((fits) => fits(node, today)).length;
  });
  const least = Math.max(...scores) / 4; // mục chỉ khớp một chữ vu vơ thì bỏ
  return docs
    .map(({ id, kind, title, detail, text, url }, i): Hit => ({ id, kind, title, detail, text, url, score: scores[i] }))
    .filter((h) => h.score > 0 && h.score >= least)
    .sort((a, b) => b.score - a.score);
}

/** Các mục được gửi cho AI: nguồn của câu trước đứng đầu, rồi mục mới tìm được, trong giới hạn số mục và số chữ. */
export function fitHits(found: Hit[], kept: Hit[] = []): Hit[] {
  const out = new Map<string, Hit>();
  let chars = 0;
  for (const hit of [...kept.slice(0, MOST_KEPT), ...found]) {
    const key = hit.kind + hit.id;
    if (out.size === MOST_HITS || out.has(key) || chars + hit.text.length > MOST_CHARS) continue;
    out.set(key, hit);
    chars += hit.text.length;
  }
  return [...out.values()];
}
