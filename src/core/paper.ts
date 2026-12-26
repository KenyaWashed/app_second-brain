// Đọc một paper đã lưu: kiểm từng trường trước khi dùng. Trang News và thanh hỏi bộ não dùng chung.

import { cut } from "./helpers";
import type { Paper, PaperLabel, PaperSource } from "./types";

const SOURCES: PaperSource[] = ["daily", "slm", "merge"];
export const LABELS: PaperLabel[] = ["slm", "merge", "mine"];
const ID_RE = /^\d{4}\.\d{4,5}$/;
const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export const text = (value: unknown, max: number): string => (typeof value === "string" ? cut(value, max) : "");
export const texts = (value: unknown, max: number, each: number): string[] => (Array.isArray(value) ? value.filter((v): v is string => typeof v === "string" && !!v.trim()).slice(0, max).map((v) => cut(v, each)) : []);
const count = (value: unknown): number => (typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : 0);

/**
 * Kiểm một paper lấy từ nơi lưu hoặc từ nguồn: thiếu mã, ngày hay tên thì bỏ, trường lạ thì về mặc định.
 * Dữ liệu đã lưu có thể do bản app khác ghi, nên không tin kiểu của nó.
 */
export function cleanPaper(raw: unknown): Paper | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const id = text(r.id, 12), day = text(r.day, 10), title = text(r.title, 300).trim();
  if (!ID_RE.test(id) || !DAY_RE.test(day) || !title) return null;
  const authors = texts(r.authors, 8, 80), published = text(r.published, 10), github = text(r.github, 200), seen = text(r.seen, 10);
  const paper: Paper = {
    id, title, day, authors,
    authorCount: Math.max(count(r.authorCount), authors.length),
    published: DAY_RE.test(published) ? published : day,
    summary: text(r.summary, 600), abstract: text(r.abstract, 900), keywords: texts(r.keywords, 10, 40),
    org: text(r.org, 80), upvotes: count(r.upvotes),
    github: /^https:\/\/github\.com\/\S+$/.test(github) ? github : "",
    note: text(r.note, 240),
    sources: SOURCES.filter((s) => Array.isArray(r.sources) && r.sources.includes(s)),
    hot: count(r.hot), noted: r.noted === true,
    seen: DAY_RE.test(seen) ? seen : day,
  };
  if (count(r.tries)) paper.tries = count(r.tries);
  const vi = text(r.vi, 700).trim();
  if (vi) {
    paper.vi = vi;
    paper.labels = Array.isArray(r.labels) ? LABELS.filter((l) => (r.labels as unknown[]).includes(l)) : [];
    paper.why = text(r.why, 160);
    paper.by = text(r.by, 40);
  }
  return paper;
}

export const arxivUrl = (id: string): string => `https://arxiv.org/abs/${id}`;
