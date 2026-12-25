/// <reference types="vite/client" />
// Luật kiến trúc: module không dùng module khác, core không dùng module, chỉ App.tsx và lib.rs được ghép module,
// và màu, góc bo của giao diện cũ không quay lại.
//
// Test đọc mã nguồn thật rồi báo đúng file và dòng sai. Mỗi hàm kiểm tra đều được thử trước
// với ví dụ sai viết ngay trong file này, và test còn đếm số file đã đọc, để không bao giờ xanh vì không đọc được gì.

import ts from "typescript";
import { describe, expect, it } from "vitest";

/** Mã nguồn: đường dẫn tính từ gốc dự án (ví dụ "src/App.tsx") và nội dung. */
type Sources = Record<string, string>;

interface Problem {
  file: string;
  line: number;
  text: string;
}

/* ---------- Đọc mã nguồn ---------- */

const scripts = fromRoot(import.meta.glob<string>("../src/**/*.{ts,tsx,js,jsx}", { query: "?raw", import: "default", eager: true }));
const rust = fromRoot(import.meta.glob<string>("../src-tauri/src/**/*.rs", { query: "?raw", import: "default", eager: true }));
const styles = readStyles(Object.keys(import.meta.glob("../src/**/*.css", { query: "?raw", import: "default" })));

/** Đổi đường dẫn tính từ thư mục tests thành đường dẫn tính từ gốc dự án. */
function fromRoot(files: Sources): Sources {
  return Object.fromEntries(Object.entries(files).map(([path, code]) => [path.replace("../", ""), code]));
}

/**
 * Đọc file CSS thẳng từ đĩa. Vitest thay mọi file .css bằng chuỗi rỗng (kể cả khi thêm ?raw),
 * nên đọc qua import.meta.glob thì luật về màu và góc bo sẽ luôn xanh dù CSS sai.
 */
function readStyles(paths: string[]): Sources {
  const { process } = globalThis as unknown as { process: { getBuiltinModule(name: "node:fs"): { readFileSync(path: URL, encoding: "utf8"): string } } };
  const { readFileSync } = process.getBuiltinModule("node:fs");
  return fromRoot(Object.fromEntries(paths.map((path) => [path, readFileSync(new URL(path, import.meta.url), "utf8")])));
}

/* ---------- Công cụ chung ---------- */

/** Số dòng (từ 1) của một vị trí trong file. */
function lineAt(code: string, index: number): number {
  return code.slice(0, index).split("\n").length;
}

/** Thay chú thích hoặc chuỗi bằng dấu cách, giữ nguyên vị trí và số dòng. */
function blank(text: string): string {
  return text.replace(/[^\n]/g, " ");
}

/** Module chứa một file, ví dụ "src/modules/map/MapView.tsx" là "map". File ngoài modules thì là null. */
function moduleOf(path: string): string | null {
  return path.match(/^(?:src|src-tauri\/src)\/modules\/([^/]+)\//i)?.[1].toLowerCase() ?? null;
}

/** Báo lỗi kèm danh sách từng chỗ sai, mỗi chỗ một dòng "file:dòng  lý do". */
function expectNone(rule: string, problems: Problem[]): void {
  if (!problems.length) return;
  const list = problems.map((p) => `  ${p.file}:${p.line}  ${p.text}`).join("\n");
  expect.fail(`${rule}\nCó ${problems.length} chỗ sai:\n${list}`);
}

/** Rút gọn kết quả để so trong các ví dụ: chỉ giữ file và dòng. */
const places = (problems: Problem[]) => problems.map((p) => `${p.file}:${p.line}`);

/* ---------- Luật import của TypeScript và CSS ---------- */

interface ImportRef {
  spec: string;
  line: number;
}

/** Đi qua mọi nút của cây cú pháp. */
function walk(node: ts.Node, visit: (node: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

function parse(path: string, code: string): ts.SourceFile {
  return ts.createSourceFile(path, code, ts.ScriptTarget.Latest, true, /x$/.test(path) ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
}

/** Mọi đường dẫn mà một file script lấy vào: import thường, import type, export from, import(), require() và import.meta.glob(). */
function scriptImports(path: string, code: string): ImportRef[] {
  const file = parse(path, code);
  const refs: ImportRef[] = [];
  const add = (node: ts.Node | undefined) => {
    if (node && ts.isStringLiteralLike(node)) refs.push({ spec: node.text, line: lineAt(code, node.getStart(file)) });
  };
  walk(file, (node) => {
    if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) add(node.moduleSpecifier);
    else if (ts.isExternalModuleReference(node)) add(node.expression);
    else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) add(node.argument.literal);
    else if (ts.isCallExpression(node)) {
      const callee = node.expression.getText(file);
      if (node.expression.kind === ts.SyntaxKind.ImportKeyword || callee === "require") {
        const target = node.arguments[0];
        // import(`../tree/${tên}`): phần đầu của chuỗi đã đủ để biết nó trỏ vào đâu.
        if (target && ts.isTemplateExpression(target)) refs.push({ spec: target.head.text, line: lineAt(code, target.getStart(file)) });
        else add(target);
      } else if (callee === "import.meta.glob") {
        for (const arg of node.arguments) walk(arg, add);
      }
    }
  });
  return refs;
}

/** Mọi file mà một file CSS lấy vào bằng @import, @reference hoặc url(). */
function styleImports(code: string): ImportRef[] {
  const clean = code.replace(/\/\*[\s\S]*?\*\//g, blank);
  return [...clean.matchAll(/(?:@(?:import|reference)\s+(?:url\(\s*)?|url\(\s*)["']?([^"')\s;]+)/g)].map((m) => ({ spec: m[1], line: lineAt(clean, m.index) }));
}

/** Đổi đường dẫn trong câu import thành đường dẫn từ gốc dự án. Thư viện ngoài thì trả null. */
function resolveImport(from: string, spec: string): string | null {
  const clean = spec.replace(/[?#].*$/, "");
  if (/^[a-z]+:/i.test(clean) || !/^[./]/.test(clean)) return null;
  const parts = clean.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const part of clean.split("/")) {
    if (part === "..") parts.pop();
    else if (part && part !== ".") parts.push(part);
  }
  return parts.join("/");
}

/** Tìm import sai: module dùng thứ ngoài chính nó và core, hoặc file không phải App.tsx dùng module. */
function badImports(files: Sources): Problem[] {
  const problems: Problem[] = [];
  for (const [file, code] of Object.entries(files)) {
    if (file === "src/App.tsx") continue;
    const own = moduleOf(file);
    for (const { spec, line } of file.endsWith(".css") ? styleImports(code) : scriptImports(file, code)) {
      const target = resolveImport(file, spec);
      if (!target || !/^src(\/|$)/i.test(target)) continue;
      const other = moduleOf(target + "/");
      const inModules = /^src\/modules(\/|$)/i.test(target);
      if (own && other === own) continue;
      if (inModules) {
        const who = own ? `module "${own}"` : file.startsWith("src/core/") ? "core" : "file này";
        problems.push({ file, line, text: `${who} không được import ${other ? `module "${other}"` : "cả thư mục modules"} ("${spec}")` });
      } else if (own && !/^src\/core\//i.test(target)) {
        problems.push({ file, line, text: `module "${own}" chỉ được import từ src/core ("${spec}")` });
      } else if (file.startsWith("src/core/") && /^src\/App(\.tsx)?$/i.test(target)) {
        problems.push({ file, line, text: `core không được import khung app ("${spec}")` });
      }
    }
  }
  return problems;
}

/* ---------- Luật module của Rust ---------- */

interface RustPath {
  path: string[]; // đường dẫn đầy đủ, ví dụ ["crate", "modules", "ai", "service"]
  line: number;
}

/** Đường dẫn module Rust của một file: "src-tauri/src/modules/ai/commands.rs" là crate::modules::ai::commands. */
function rustModulePath(file: string): string[] {
  const parts = file.replace(/^src-tauri\/src\//, "").replace(/\.rs$/, "").split("/");
  if (["mod", "lib", "main"].includes(parts[parts.length - 1])) parts.pop();
  return ["crate", ...parts];
}

/** Bỏ chú thích và nội dung chuỗi trong Rust, vì nhắc tên module ở đó không phải là dùng nó. */
function rustCodeOnly(code: string): string {
  return code.replace(/\/\/[^\n]*|\/\*[\s\S]*?\*\/|\br(#*)"[\s\S]*?"\1|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[^\n]+?|[^\\'\n])'/g, blank);
}

/**
 * Mọi đường dẫn bắt đầu bằng crate, super hoặc self, đã đổi thành đường dẫn đầy đủ.
 * Hiểu được nhóm "crate::{modules::ai, platform}" và "mod tests { ... }" nằm trong file (thêm một tầng super).
 */
function rustPaths(file: string, source: string): RustPath[] {
  const code = rustCodeOnly(source);
  const tokens = [...code.matchAll(/::|[A-Za-z_]\w*|[^\s\w]/g)].map((m) => ({ text: m[0], at: m.index }));
  const here = rustModulePath(file);
  const openMods: number[] = []; // độ sâu ngoặc của từng "mod tên {" đang mở
  const found: RustPath[] = [];
  let depth = 0;
  let i = 0;
  const text = (k: number) => tokens[k]?.text;

  // Đọc một nhánh của đường dẫn, bắt đầu từ token i. prefix là null khi đang ở đầu đường dẫn.
  const readPath = (prefix: string[] | null): void => {
    const at = tokens[i]?.at ?? 0;
    const name = text(i);
    if (name === "{") {
      i++;
      while (i < tokens.length && text(i) !== "}") {
        const before = i;
        readPath(prefix);
        if (text(i) === "as") i += 2;
        if (text(i) === "," || i === before) i++;
      }
      i++;
      return;
    }
    let path: string[];
    if (name === "crate") path = ["crate"];
    else if (name === "super") path = (prefix ?? here).slice(0, -1);
    else if (name === "self") path = [...(prefix ?? here)];
    else path = [...(prefix ?? []), name ?? ""];
    i++;
    if (text(i) === "::" && /^[A-Za-z_{*]/.test(text(i + 1) ?? "")) {
      i++;
      readPath(path);
    } else {
      found.push({ path, line: lineAt(code, at) });
    }
  };

  while (i < tokens.length) {
    const t = text(i);
    if (t === "pub" && text(i + 1) === "(") {
      // pub(super), pub(in crate::modules::ai) chỉ nói ai được thấy, không phải dùng module.
      while (i < tokens.length && text(i) !== ")") i++;
    } else if (t === "mod" && text(i + 2) === "{") {
      here.push(text(i + 1) ?? "");
      openMods.push(++depth);
      i += 2;
    } else if (t === "{") depth++;
    else if (t === "}") {
      if (openMods[openMods.length - 1] === depth) {
        openMods.pop();
        here.pop();
      }
      depth--;
    } else if ((t === "crate" || t === "super" || t === "self") && text(i + 1) === "::" && text(i - 1) !== "::") {
      readPath(null);
      continue;
    }
    i++;
  }
  return found;
}

/** Tìm chỗ Rust dùng module sai: module dùng module khác, hoặc phần nền dùng module. */
function badRustPaths(files: Sources): Problem[] {
  const problems: Problem[] = [];
  for (const [file, code] of Object.entries(files)) {
    if (file === "src-tauri/src/lib.rs" || file === "src-tauri/src/modules/mod.rs") continue;
    const own = moduleOf(file.replace(/\.rs$/, "/"));
    for (const { path, line } of rustPaths(file, code)) {
      if (path[0] !== "crate" || path[1] !== "modules" || (own && path[2] === own)) continue;
      const who = own ? `module "${own}"` : file.includes("/platform/") ? "platform" : "file này";
      const what = !path[2] || path[2] === "*" ? "cả crate::modules" : `module "${path[2]}"`;
      problems.push({ file, line, text: `${who} không được dùng ${what} (${path.join("::")})` });
    }
  }
  return problems;
}

/* ---------- Luật giao diện cũ ---------- */

const OLD_TOKEN = /(?<![\w-])--(?:color-)?(?:(?:on-)?violet[\w-]*|glass[\w-]*|(?:lav|obsidian|sw|grid|shadow|ok|warn|bad)(?![\w-]))/g;
const OLD_COLOR_CLASS = /(?<![\w-])(?:text|bg|border|border-[xytrbl]|from|via|to|ring|outline|fill|stroke|shadow|accent|caret|divide|decoration|placeholder)-(?:on-violet|violet|lav|obsidian)(?!\w)/g;
const CSS_RADIUS = /(?<![\w-])border-(?:(?:top|bottom|start|end)-(?:left|right|start|end)-)?radius\s*:\s*([^;}"'`]+)/g;
const ROUNDED_CLASS = /(?<![\w-])rounded(?:-[^\s"'`]+)?(?![\w-])/g;
const SQUARE_OR_CIRCLE = /^(?:0(?:px|rem|em|%)?|50%|inherit|initial|unset|!important)$/;

/** Góc vuông (0) hoặc hình tròn thật (50%) thì được. */
function radiusAllowed(value: string): boolean {
  return value.trim().split(/[\s/]+/).every((part) => SQUARE_OR_CIRCLE.test(part));
}

/** Tìm token cũ, class màu cũ và góc bo trong một đoạn CSS hoặc một chuỗi. */
function oldStyleIn(code: string): { at: number; text: string }[] {
  const found: { at: number; text: string }[] = [];
  for (const m of code.matchAll(OLD_TOKEN)) found.push({ at: m.index, text: `token cũ ${m[0]} không còn nữa` });
  for (const m of code.matchAll(OLD_COLOR_CLASS)) found.push({ at: m.index, text: `class màu cũ ${m[0]} không còn nữa` });
  for (const m of code.matchAll(CSS_RADIUS)) {
    if (!radiusAllowed(m[1])) found.push({ at: m.index, text: `border-radius chỉ được là 0 hoặc 50%, không phải ${m[1].trim()}` });
  }
  return found;
}

const RAW_COLOR = /#[0-9a-fA-F]{3,8}(?![\w-])|(?<![\w-])(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch)\(/g;

/** Màu viết thẳng trong CSS, ngoài tokens.css. `#000` trong mask-image là độ che, không phải màu, nên cho qua. */
function rawColors(files: Sources): Problem[] {
  const problems: Problem[] = [];
  for (const [path, code] of Object.entries(files)) {
    if (path.endsWith("/tokens.css")) continue;
    const clean = code.replace(/\/\*[\s\S]*?\*\/|(?:-webkit-)?mask(?:-image)?\s*:[^;}]*/g, blank);
    for (const m of clean.matchAll(RAW_COLOR)) problems.push({ file: path, line: lineAt(code, m.index), text: `màu ${m[0]} viết thẳng, hãy dùng biến trong tokens.css` });
  }
  return problems;
}

/** Các giá trị có thể có của một biểu thức góc bo, gồm cả hai vế của "a ? b : c". */
function radiusValues(node: ts.Expression, file: ts.SourceFile): string[] {
  if (ts.isConditionalExpression(node)) return [...radiusValues(node.whenTrue, file), ...radiusValues(node.whenFalse, file)];
  if (ts.isParenthesizedExpression(node)) return radiusValues(node.expression, file);
  return [ts.isStringLiteralLike(node) || ts.isNumericLiteral(node) ? node.text : node.getText(file)];
}

/** Tìm dấu vết giao diện cũ trong CSS và trong script. Chú thích thì bỏ qua. */
function oldStyles(files: Sources): Problem[] {
  const problems: Problem[] = [];
  for (const [path, code] of Object.entries(files)) {
    const add = (at: number, text: string) => problems.push({ file: path, line: lineAt(code, at), text });
    if (path.endsWith(".css")) {
      for (const p of oldStyleIn(code.replace(/\/\*[\s\S]*?\*\//g, blank))) add(p.at, p.text);
      continue;
    }
    const file = parse(path, code);
    walk(file, (node) => {
      const isText = ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddleOrTemplateTail(node);
      if (isText || ts.isJsxText(node)) {
        const start = node.getStart(file);
        const raw = node.getText(file);
        for (const p of oldStyleIn(raw)) add(start + p.at, p.text);
        // Chỉ xét trong chuỗi, vì "rounded" cũng là tên biến bình thường.
        if (isText) {
          for (const m of raw.matchAll(ROUNDED_CLASS)) {
            if (!/^rounded-(?:none|\[(?:0|0px|50%)\])$/.test(m[0])) add(start + m.index, `class ${m[0]} bo góc; hình tròn thật thì đặt border-radius: 50% trong CSS của module`);
          }
        }
        return;
      }
      // style={{ borderRadius: 8 }} và el.style.borderRadius = "8px"
      let name = "";
      let value: ts.Expression | undefined;
      if (ts.isPropertyAssignment(node)) [name, value] = [node.name.getText(file), node.initializer];
      else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken && ts.isPropertyAccessExpression(node.left)) [name, value] = [node.left.name.text, node.right];
      if (!value || !/^["']?border(?:(?:Top|Bottom|Start|End)(?:Left|Right|Start|End))?Radius["']?$/.test(name)) return;
      for (const v of radiusValues(value, file)) if (!radiusAllowed(v)) add(node.getStart(file), `${name} chỉ được là 0 hoặc "50%", không phải ${v}`);
    });
  }
  return problems;
}

/* ---------- Test ---------- */

const MODULES = ["editor", "map", "news", "projects", "reader", "settings", "tree"];
const RUST_MODULES = ["ai", "items", "links", "settings", "sync"];
const modulesIn = (files: Sources) => [...new Set(Object.keys(files).map(moduleOf).filter((m) => m !== null))].sort();

describe("đọc được mã nguồn", () => {
  it("thấy đủ file script và CSS, không file CSS nào rỗng", () => {
    expect(Object.keys(scripts).length).toBeGreaterThanOrEqual(20);
    expect(Object.keys(styles).length).toBeGreaterThanOrEqual(10);
    expect(Object.entries(styles).filter(([, code]) => !code.trim()).map(([file]) => file)).toEqual([]);
    expect(scripts["src/core/store.tsx"]).toContain("StoreProvider");
    expect(styles["src/core/styles/tokens.css"]).toContain("--gold");
    expect(modulesIn(scripts)).toEqual(expect.arrayContaining(MODULES));
  });

  it("thấy đủ file Rust", () => {
    expect(Object.keys(rust).length).toBeGreaterThanOrEqual(15);
    expect(rust["src-tauri/src/lib.rs"]).toContain("generate_handler!");
    expect(Object.keys(rust).filter((file) => file.includes("/platform/")).length).toBeGreaterThan(1);
    expect(modulesIn(rust)).toEqual(expect.arrayContaining(RUST_MODULES));
  });
});

describe("module TypeScript", () => {
  it("nhận ra đúng nơi mà import thật trỏ tới", () => {
    const targets = (file: string) => scriptImports(file, scripts[file]).map((ref) => resolveImport(file, ref.spec));
    // App.tsx là chỗ duy nhất ghép module, nên từ nó phải thấy đủ mọi module.
    const fromApp = targets("src/App.tsx").map((path) => path && moduleOf(path));
    expect(fromApp).toEqual(expect.arrayContaining(MODULES));
    for (const name of MODULES) {
      const files = Object.keys(scripts).filter((file) => moduleOf(file) === name);
      expect(files.flatMap(targets).some((path) => path?.startsWith("src/core/")), `module "${name}" phải có import từ core`).toBe(true);
    }
  });

  it.each([
    ["import thường", `import X from "../tree/TreeView";`],
    ["import type", `import type { X } from "../tree/types";`],
    ["import chỉ để chạy", `import "../tree/tree.css";`],
    ["export from", `export * from "../tree/api";`],
    ["import()", `const x = () => import("../tree/TreeView");`],
    ["import() ghép chuỗi", "const x = (n: string) => import(`../tree/${n}`);"],
    ["kiểu import()", `type X = import("../tree/types").X;`],
    ["require", `const x = require("../tree/a");`],
    ["import.meta.glob", `const x = import.meta.glob(["./a/*.ts", "../tree/*.ts"]);`],
    ["đường dẫn vòng", `import X from "../../core/../modules/tree/a";`],
    ["đường dẫn từ gốc", `import X from "/src/modules/tree/a";`],
    ["viết hoa khác đi (Windows vẫn mở được)", `import X from "../Tree/TreeView";`],
    ["thêm ?raw", `import x from "../tree/tree.css?raw";`],
    ["cả thư mục modules", `import X from "..";`],
    ["App.tsx", `import App from "../../App";`],
  ])("bắt được module dùng thứ không được phép: %s", (_name, line) => {
    const code = `// dòng 1\nimport { a } from "../../core/helpers";\n${line}\n`;
    expect(places(badImports({ "src/modules/map/MapView.tsx": code }))).toEqual(["src/modules/map/MapView.tsx:3"]);
  });

  it("bắt được CSS của module lấy CSS hoặc ảnh của module khác", () => {
    const css = `/* @import "../tree/cu.css"; */\n@import "../tree/tree.css";\n.a { background: url(../news/a.svg); }\n@import url("../tree/tree.css");\n@import url("../../core/styles/tokens.css");\n`;
    expect(places(badImports({ "src/modules/map/map.css": css }))).toEqual([2, 3, 4].map((line) => `src/modules/map/map.css:${line}`));
  });

  it("bắt được core và main.tsx dùng module", () => {
    const files = {
      "src/core/layout/Topbar.tsx": `import type { X } from "../../modules/map/types";\nconst y = import("../../App");`,
      "src/core/styles/index.css": `@import "../../modules/map/map.css";`,
      "src/main.tsx": `import "./modules/map/map.css";`,
    };
    expect(places(badImports(files))).toEqual(["src/core/layout/Topbar.tsx:1", "src/core/layout/Topbar.tsx:2", "src/core/styles/index.css:1", "src/main.tsx:1"]);
  });

  it("không báo nhầm import đúng, thư viện, chú thích và chuỗi thường", () => {
    const code = [
      `// import X from "../tree/TreeView";`,
      `/* import("../tree/a") */`,
      `import { useMemo } from "react";`,
      `import * as THREE from "three";`,
      `import { useStore } from "../../core/store";`,
      `import { BrainScene } from "./scene/BrainScene";`,
      `import x from "../map/Composer";`,
      `const text = "../tree/TreeView";`,
      `export default () => <a href="../tree/">it's a link</a>;`,
    ].join("\n");
    const files = { "src/modules/map/MapView.tsx": code, "src/App.tsx": `import MapView from "./modules/map/MapView";`, "src/modules/map/scene/a.ts": `import { b } from "../graph";\nimport { c } from "../../../core/types";` };
    expect(badImports(files)).toEqual([]);
  });

  it("module chỉ import từ chính nó và src/core; core không import module", () => {
    expectNone("Chỉ App.tsx được ghép các module. Cần dùng chung thì đưa vào src/core.", badImports({ ...scripts, ...styles }));
  });
});

describe("module Rust", () => {
  it("đọc đúng đường dẫn thật trong mã nguồn", () => {
    const paths = Object.entries(rust).filter(([file]) => moduleOf(file)).flatMap(([file, code]) => rustPaths(file, code).map((p) => p.path.join("::")));
    expect(paths.filter((p) => p.startsWith("crate::platform::")).length).toBeGreaterThanOrEqual(5);
    expect(paths.some((p) => /^crate::modules::\w+::service/.test(p))).toBe(true);
  });

  it.each([
    ["crate::modules", "commands", "use crate::modules::links::service;"],
    ["nhóm trong ngoặc", "commands", "use crate::{platform::db, modules::{ai::service, links}};"],
    ["super::super", "commands", "use super::super::links::service::read;"],
    ["super trong nhóm", "commands", "use super::{service, super::links};"],
    ["super trong mod.rs", "mod", "use super::links;"],
    ["gọi thẳng trong hàm", "service", "fn a() { let x = crate::modules::links::service::read(); }"],
    ["test trong file, sâu thêm một tầng", "service", "mod tests { use super::super::super::links; }"],
    ["cả crate::modules", "service", "use crate::modules;"],
    ["mọi thứ trong modules", "service", "use super::super::*;"],
    ["đứng sau một chuỗi có //", "service", `fn a() { b("https://x", crate::modules::links::c()); }`],
  ])("bắt được module dùng module khác: %s", (_name, name, line) => {
    const file = `src-tauri/src/modules/ai/${name}.rs`;
    expect(places(badRustPaths({ [file]: `// dòng 1\n\n${line}\n` }))).toEqual([`${file}:3`]);
  });

  it("bắt được platform và file nền khác dùng module", () => {
    const files = {
      "src-tauri/src/platform/db.rs": "use std::fs;\nuse crate::modules::items::service;",
      "src-tauri/src/platform/config.rs": "use super::super::modules::settings;",
      "src-tauri/src/khac.rs": "use crate::modules::ai;",
    };
    expect(places(badRustPaths(files))).toEqual(["src-tauri/src/platform/db.rs:2", "src-tauri/src/platform/config.rs:1", "src-tauri/src/khac.rs:1"]);
  });

  it("không báo nhầm đường dẫn đúng, chú thích, chuỗi và pub(in ...)", () => {
    const code = [
      "// xem crate::modules::links",
      "/* use crate::modules::links; */",
      "use super::service::{self, AiReply as Reply};",
      "use crate::platform::{db, state::{to_text, AppState}};",
      "use crate::modules::ai::service::ask;",
      "use super::super::ai::service;",
      "pub(in crate::modules) fn a<'a>(x: &'a str) -> char { '\"' }",
      `const S: &str = "crate::modules::links";`,
      `const R: &str = r#"dùng "crate::modules::links""#;`,
      "mod tests { use super::*; use super::super::service::b; }",
      "impl X { fn c(&self) { self.d(); Self::e(); } }",
      "use super::service::f;",
    ].join("\n");
    const files = {
      "src-tauri/src/modules/ai/commands.rs": code,
      "src-tauri/src/modules/mod.rs": "pub mod ai;\npub use self::ai::commands;",
      "src-tauri/src/lib.rs": "use crate::modules::{ai, links};",
    };
    expect(badRustPaths(files)).toEqual([]);
  });

  it("module chỉ dùng chính nó và platform; platform không dùng module", () => {
    expectNone("Chỉ lib.rs được ghép các module. Cần dùng chung thì đưa vào src-tauri/src/platform.", badRustPaths(rust));
  });
});

describe("giao diện cũ không quay lại", () => {
  it.each([
    ["--violet", "color: var(--violet);"],
    ["--violet-soft", "background: var(--violet-soft);"],
    ["--on-violet", "color: var(--on-violet);"],
    ["--lav", "color: var(--lav);"],
    ["--obsidian", "--obsidian: #1a1a24;"],
    ["--glass", "background: var(--glass);"],
    ["--glass-border", "border: 1px solid var(--glass-border);"],
    ["--sw", "width: calc(100% - var(--sw));"],
    ["--shadow", "box-shadow: var(--shadow);"],
    ["góc bo px", "border-radius: 6px;"],
    ["góc bo viên thuốc", "border-radius: 99px;"],
    ["góc bo một phía", "border-radius: 0 4px 0 0;"],
    ["góc bo một góc", "border-top-left-radius: 2px;"],
    ["góc bo qua biến", "border-radius: var(--r)"],
  ])("bắt được trong CSS: %s", (_name, line) => {
    expect(places(oldStyles({ "src/modules/map/map.css": `/* dòng 1 */\n.a {\n  ${line}\n}\n` }))).toEqual(["src/modules/map/map.css:3"]);
  });

  it.each([
    ["biến cũ trong style", `<i style={{ color: "var(--lav)" }} />`],
    ["class màu cũ", `<i className="mono text-lav" />`],
    ["class màu cũ có độ trong", `<i className={"hover:bg-violet/10" + x} />`],
    ["class rounded", "<i className={`rounded ${x}`} />"],
    ["class rounded-md", `<i className="p-2 rounded-md" />`],
    ["borderRadius số", `<i style={{ borderRadius: 8 }} />`],
    ["borderRadius trong điều kiện", `<i style={{ borderRadius: x ? "50%" : "4px" }} />`],
    ["borderRadius gán thẳng", `el.style.borderRadius = "8px"`],
    ["CSS viết trong chuỗi", `<style>{"i { border-radius: 3px }"}</style>`],
  ])("bắt được trong TSX: %s", (_name, line) => {
    expect(places(oldStyles({ "src/modules/map/MapView.tsx": `// dòng 1\nexport default (x: any, el: any) =>\n  ${line};\n` }))).toEqual(["src/modules/map/MapView.tsx:3"]);
  });

  it("không báo nhầm góc vuông, hình tròn, tên gần giống và chú thích", () => {
    const css = `/* trước đây là var(--violet), border-radius: 8px */
.a { border-radius: 0; } .b { border-radius: 50%; } .c { border-radius: 0 0 0 0 !important; }
.d { --swatch: 1px; --grid-gap: 2px; --okay: 1; width: var(--swatch); } .khoi--ok { color: var(--gold); }`;
    const tsx = `// var(--violet) rounded-md
const rounded = Math.round(1.2);
export default () => <i className="rounded-none text-gold surrounded" style={{ borderRadius: rounded ? "50%" : 0 }}>{rounded--}</i>;`;
    expect(oldStyles({ "src/a.css": css, "src/a.tsx": tsx })).toEqual([]);
  });

  it("bắt được màu viết thẳng, bỏ qua tokens.css, mask và chú thích", () => {
    const css = "/* #fff */\n.a { color: #fff; }\n.b { background: rgba(0, 0, 0, 0.5); }\n.c { mask-image: linear-gradient(#000, transparent); fill: url(#hinh); }\n";
    expect(places(rawColors({ "src/a.css": css, "src/core/styles/tokens.css": css }))).toEqual(["src/a.css:2", "src/a.css:3"]);
  });

  it("CSS không viết màu thẳng ngoài tokens.css", () => {
    expectNone("Màu chỉ khai báo trong src/core/styles/tokens.css.", rawColors(styles));
  });

  it("không còn token tím, kính mờ và góc bo trong src", () => {
    expectNone("Giao diện E6 chỉ dùng màu trong src/core/styles/tokens.css và góc vuông.", oldStyles({ ...styles, ...scripts }));
  });
});
