// Frame-by-frame capture through Chrome DevTools. Usage:
//   node record.mjs still <name> <query> <t,t,...>     PNG stills into shots/
//   node record.mjs frames <dir> <query> <seconds> <fps>   JPEG frames for the video
//   node record.mjs fps <query>                         real-time frame rate on this machine's GPU
import { spawn } from "node:child_process";
import { mkdirSync, writeFileSync, rmSync } from "node:fs";
const [mode, name, ...rest] = process.argv.slice(2);
const query = mode === "fps" ? name : rest[0], W = +(process.env.W || 1600), H = +(process.env.H || 1000);
const port = 9300 + Math.floor(Math.random() * 500), profile = `D:/kenyawashed/app_secondbrain/design/.chrome-rec-${port}`;
const chrome = spawn("C:/Program Files/Google/Chrome/Application/chrome.exe", ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, "--use-angle=d3d11", "--ignore-gpu-blocklist", "--hide-scrollbars", `--window-size=${W},${H}`, "about:blank"], { stdio: "ignore" });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let code = 0;
try {
  let page;
  for (let i = 0; i < 60 && !page; i++) { await sleep(250); page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((l) => l.find((x) => x.type === "page")).catch(() => null); }
  const ws = new WebSocket(page.webSocketDebuggerUrl); await new Promise((r) => (ws.onopen = r));
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data); if (d.id) { wait.get(d.id)(d.result ?? d); wait.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") console.log("EXC", d.params.exceptionDetails.exception?.description);
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") console.log("ERR", d.params.args.map((a) => a.value || a.description).join(" ").slice(0, 1500)); };
  const send = (method, params = {}) => new Promise((r) => { wait.set(++id, r); ws.send(JSON.stringify({ id, method, params })); });
  const ev = async (e) => (await send("Runtime.evaluate", { expression: e, awaitPromise: true, returnByValue: true })).result?.value;
  await send("Runtime.enable"); await send("Page.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: +(process.env.DSF || 1), mobile: false });
  await send("Page.navigate", { url: `http://127.0.0.1:8790/index.html?${query}${mode === "fps" ? "" : "&t=0"}` });
  for (let i = 0; i < 80 && !(await ev("!!window.__ready")); i++) await sleep(250);
  if (!(await ev("!!window.__ready"))) throw new Error("page not ready: " + (await ev("document.getElementById('cap').textContent")));
  if (mode === "fps") {
    await sleep(8000);
    console.log(await ev(`(async()=>{const g=document.createElement('canvas').getContext('webgl');const e=g.getExtension('WEBGL_debug_renderer_info');const d=[];let p=performance.now();for(let i=0;i<180;i++){await new Promise(requestAnimationFrame);const n=performance.now();d.push(n-p);p=n;}d.sort((a,b)=>a-b);return JSON.stringify({gpu:g.getParameter(e.UNMASKED_RENDERER_WEBGL),medianMs:d[90],p95Ms:d[171],...window.__info()})})()`));
  } else {
    await ev("document.head.append(Object.assign(document.createElement('style'),{textContent:'.l{transition:none!important}#btn{display:none!important}'}))");
    const times = mode === "still" ? rest[1].split(",").map(Number) : Array.from({ length: Math.round(rest[1] * rest[2]) }, (_, i) => i / rest[2]);
    mkdirSync(mode === "still" ? "shots" : name, { recursive: true });
    for (const [i, t] of times.entries()) {
      if (i % +(process.env.PARTS || 1) !== +(process.env.PART || 0)) continue; // PARTS processes can share one video
      // Stills draw a few spaced frames so eased values settle; drawing them in one burst can reset the GPU.
      await ev(`(async () => { for (let i = 0; i < ${mode === "still" ? 14 : 1}; i++) { window.__draw(${t}); await new Promise(requestAnimationFrame); } return document.getElementById("cv").getContext("webgl2")?.isContextLost() ? Promise.reject("lost") : 1; })()`);
      const s = await send("Page.captureScreenshot", mode === "still" ? { format: "png" } : { format: "jpeg", quality: 95 });
      writeFileSync(mode === "still" ? `shots/${name}${times.length > 1 ? "-t" + t : ""}.png` : `${name}/${String(i).padStart(4, "0")}.jpg`, Buffer.from(s.data, "base64"));
    }
    console.log(name, times.length, "ok", JSON.stringify(await ev("window.__info()")));
  }
} catch (e) { console.log("FAIL", e.message); code = 1; }
chrome.kill(); await sleep(800);
try { rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 400 }); } catch (e) { console.log("profile left:", profile); }
process.exit(code);
