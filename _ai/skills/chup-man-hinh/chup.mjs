// Mở app trong Chrome ẩn và chụp mỗi trang một ảnh PNG. Cách dùng và ví dụ nằm trong SKILL.md cạnh file này.
//
//   node _ai/skills/chup-man-hinh/chup.mjs <thư mục đã build | địa chỉ http> <thư mục ảnh> [rộngxcao] [dark|light] [trang,trang]
//
// Biến môi trường, đều không bắt buộc:
//   STEPS=file.json   chụp theo kịch bản thay cho danh sách trang: [{ "name", "view"?, "click"?, "type"?, "key"?, "js"?, "wait"? }]
//   SEED=file.js      chạy file này trước khi app mở, ví dụ để đặt sẵn dữ liệu vào localStorage
//   MOTION=1          giữ chuyển động và đoạn mở đầu (bình thường thì tắt để ảnh lần nào cũng giống nhau)
//   KW_TEMP=thư mục   chỗ để hồ sơ Chrome tạm (bình thường là thư mục temp cạnh thư mục dự án)
//   CHROME=file       đường dẫn chrome.exe khác
//
// Mã thoát là 1 khi có lỗi JavaScript, không tìm thấy trang, hoặc trang bị tràn ngang.

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import http from "node:http";
import path from "node:path";

const [source, outDir, size = "1440x900", theme = "dark", pages = "map,tree,proj,due,news,edit,ai"] = process.argv.slice(2);
if (!source || !outDir) {
  console.log("Cách dùng: node chup.mjs <thư mục đã build | địa chỉ http> <thư mục ảnh> [rộngxcao] [dark|light] [trang,trang]");
  process.exit(1);
}
const [width, height] = size.split("x").map(Number);
const CHROME = process.env.CHROME ?? "C:/Program Files/Google/Chrome/Application/chrome.exe";

// Tìm nút trang theo thứ tự (cùng thứ tự với NAV và PROJECT_PAGES trong src/core/nav.ts), vì chữ trên nút đổi theo ngôn ngữ.
const TABS = ["map", "proj", "due", "news", "ai"];
const PROJECT_PAGES = ["proj", "tree", "edit"]; // nằm ở cột bên của tab Dự án
const FILE_TYPE = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".webmanifest": "application/json" };

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
let failed = false;
const fail = (...parts) => {
  failed = true;
  console.log("LỖI", ...parts);
};

/** Phát thư mục đã build ở một cổng trống, chỉ máy này mở được. */
async function serve(folder) {
  const root = path.resolve(folder);
  if (!existsSync(path.join(root, "index.html"))) throw new Error(`Không thấy index.html trong ${root}. Hãy build trước.`);
  const server = http.createServer((request, response) => {
    let file = path.join(root, decodeURIComponent(request.url.split("?")[0]));
    if (!file.startsWith(root) || !existsSync(file) || statSync(file).isDirectory()) file = path.join(root, "index.html");
    response.setHeader("content-type", FILE_TYPE[path.extname(file)] ?? "application/octet-stream");
    response.end(readFileSync(file));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return { url: `http://127.0.0.1:${server.address().port}/`, stop: () => server.close() };
}

/** Mở Chrome ẩn với hồ sơ riêng nằm cùng ổ đĩa với dự án, rồi nối vào tab đầu tiên. */
async function openChrome() {
  const temp = process.env.KW_TEMP ?? path.resolve(import.meta.dirname, "../../../../temp");
  const port = 9300 + Math.floor(Math.random() * 600);
  const profile = path.join(temp, "chup-man-hinh", "chrome-" + port);
  mkdirSync(profile, { recursive: true });
  const chrome = spawn(CHROME, [
    "--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, `--window-size=${width},${height}`,
    "--use-angle=d3d11", "--ignore-gpu-blocklist", "--hide-scrollbars", "--no-first-run",
    "--disable-extensions", "--disable-component-update", "--disable-background-networking", "about:blank",
  ], { stdio: "ignore" });
  const exited = new Promise((done) => chrome.once("exit", done));
  let startError = null;
  chrome.once("error", (err) => { startError = err; });

  // Tắt Chrome rồi xoá hồ sơ tạm. Chrome có lúc tắt chậm: đợi tới 10 giây, vẫn còn thì tắt cả các tiến trình con
  // do nó mở ra, vì chỉ tắt tiến trình chính thì file trong hồ sơ vẫn bị giữ. Xoá thì thử lại tối đa khoảng 20 giây.
  const close = async (send) => {
    if (send) void send("Browser.close");
    await Promise.race([exited, sleep(send ? 10000 : 0)]);
    if (chrome.pid && chrome.exitCode === null) {
      if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(chrome.pid), "/T", "/F"], { stdio: "ignore" });
      else chrome.kill();
    }
    for (let i = 0; i < 40 && existsSync(profile); i++) {
      try {
        rmSync(profile, { recursive: true, force: true });
      } catch {
        await sleep(500);
      }
    }
    if (existsSync(profile)) console.log("Chưa xoá được hồ sơ Chrome tạm, bạn có thể tự xoá:", profile);
  };

  let page = null;
  for (let i = 0; i < 75 && !page && !startError; i++) {
    await sleep(200);
    page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((tabs) => tabs.find((t) => t.type === "page")).catch(() => null);
  }
  if (!page) {
    await close();
    throw new Error(`Không mở được Chrome ở ${CHROME}. ${startError ?? ""}`);
  }

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done) => { socket.onopen = done; });
  const waiting = new Map();
  let lastId = 0;
  socket.onmessage = (message) => {
    const data = JSON.parse(message.data);
    if (data.id) {
      waiting.get(data.id)?.(data.result ?? data);
      waiting.delete(data.id);
    } else if (data.method === "Runtime.exceptionThrown") {
      fail("JavaScript:", data.params.exceptionDetails.exception?.description ?? data.params.exceptionDetails.text);
    } else if (data.method === "Runtime.consoleAPICalled" && ["error", "warning"].includes(data.params.type)) {
      console.log("console." + data.params.type, data.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 900));
    }
  };
  const send = (method, params = {}) => new Promise((done) => {
    waiting.set(++lastId, done);
    socket.send(JSON.stringify({ id: lastId, method, params }));
  });
  return { send, close: () => close(send) };
}

let site = null;
let chrome = null;
try {
  site = /^https?:/.test(source) ? { url: source, stop: () => {} } : await serve(source);
  chrome = await openChrome();
  const { send } = chrome;

  /** Chạy một biểu thức trong trang và lấy kết quả về. */
  const run = async (expression) => {
    const reply = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true });
    if (reply.exceptionDetails) fail("lệnh trong trang:", reply.exceptionDetails.exception?.description);
    return reply.result?.value;
  };

  await send("Runtime.enable");
  await send("Page.enable");
  await send("Emulation.setFocusEmulationEnabled", { enabled: true }); // Chrome ẩn không có cửa sổ đang chọn, nên ô nhập không nhận sự kiện focus
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  if (!process.env.MOTION) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  // __KW_TEST__ bật window.__kwMap để kịch bản điều khiển được bản đồ (xem src/modules/map/MapView.tsx).
  const seed = process.env.SEED ? readFileSync(process.env.SEED, "utf8") : "";
  const setTheme = `{ const k = "kw-settings-v1"; localStorage.setItem(k, JSON.stringify({ ...JSON.parse(localStorage.getItem(k) || "{}"), theme: ${JSON.stringify(theme)} })); }`;
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `window.__KW_TEST__ = true;\n${seed}\n;if (location.protocol.startsWith("http")) ${setTheme}` });
  await send("Page.navigate", { url: site.url });

  let ready = false;
  for (let i = 0; i < 75 && !ready; i++) {
    await sleep(200);
    ready = await run(`!!document.querySelector(".tb-nav, .wl")`);
  }
  if (!ready) throw new Error("App không hiện ra sau 15 giây.");
  await run("document.fonts.ready.then(() => true)");
  mkdirSync(outDir, { recursive: true });

  const steps = process.env.STEPS ? JSON.parse(readFileSync(process.env.STEPS, "utf8")) : pages.split(",").map((view) => ({ name: view, view }));
  for (const step of steps) {
    if (step.view) {
      const press = (selector, at) => at >= 0 && run(`(() => { const b = document.querySelectorAll(${JSON.stringify(selector)})[${at}]; b?.click(); return !!b; })()`);
      const inside = PROJECT_PAGES.indexOf(step.view);
      let found = await press(".tb-nav button", TABS.indexOf(inside >= 0 ? "proj" : step.view));
      if (found && inside > 0) {
        await sleep(200);
        found = await press(".sn-group:first-child button", inside);
      }
      if (!found) fail("không tìm thấy trang", step.view);
      await sleep(step.view === "map" ? 2500 : 500);
    }
    if (step.click) { // bấm bằng chuột thật, vì element.click() bỏ qua focus, blur và mousedown
      const spot = await run(`(() => { const e = ${step.click}; if (!e) return null; e.scrollIntoView({ block: "nearest" }); const r = e.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; })()`);
      if (!spot) fail("không thấy chỗ để bấm", step.name);
      else for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, x: spot[0], y: spot[1], button: "left", clickCount: 1 });
      await sleep(300);
    }
    if (step.type) await send("Input.insertText", { text: step.type });
    for (const name of step.key ? step.key.split(" ") : []) { // phím thật, để Enter và Tab làm đúng việc của trình duyệt
      const shift = name.startsWith("Shift+"), key = name.replace("Shift+", "");
      const code = { Tab: 9, Enter: 13, Escape: 27, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40 }[key];
      if (!code) fail("không biết phím", name);
      const event = { key, code: key, windowsVirtualKeyCode: code, modifiers: shift ? 8 : 0 };
      await send("Input.dispatchKeyEvent", { type: "keyDown", ...event, ...(key === "Enter" ? { text: "\r" } : {}) });
      await send("Input.dispatchKeyEvent", { type: "keyUp", ...event });
      await sleep(60);
    }
    if (step.js) {
      const value = await run(step.js);
      if (value !== undefined) console.log(step.name, JSON.stringify(value));
    }
    await sleep(step.wait ?? (step.js ? 500 : 0));
    const over = await run("document.documentElement.scrollWidth - innerWidth");
    if (over > 0) fail("tràn ngang", step.name, over + "px");
    const shot = await send("Page.captureScreenshot", { format: "png" });
    writeFileSync(path.join(outDir, step.name + ".png"), Buffer.from(shot.data, "base64"));
  }
  console.log("Đã chụp", steps.length, "ảnh vào", path.resolve(outDir));
} catch (err) {
  fail(err.message);
} finally {
  await chrome?.close();
  site?.stop();
}
process.exit(failed ? 1 : 0);
