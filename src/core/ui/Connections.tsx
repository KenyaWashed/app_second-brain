// Bốn cách nối AI bằng tài khoản. Dùng ở trang giới thiệu và trang AI, nên nằm trong core.
//   ChatGPT, OpenRouter: đăng nhập trên trình duyệt, app chờ kết quả.
//   Claude, Gemini: app dùng chương trình đã cài và đã đăng nhập trên máy.

import { t } from "../i18n";
import { useEffect, useRef, useState } from "react";
import { aiChat, aiCliLogin, aiConnect, aiConnectCancel, aiDisconnect, aiModels, aiStatus, isTauri, openExternal, type AiConnected, type AiStatus, type ModelChoice } from "../backend";
import { CHATGPT_USAGE, CONNECTIONS, modelOf, type Connection } from "../connections";
import { errorText } from "../routing";
import { useStore } from "../store";
import { useUsage } from "../usage";
import EffortSelect from "./Effort";
import { Message, type Note } from "./Form";
import Icon from "./Icon";
import "./connections.css";

/** Danh sách các cách nối mà bản này có. */
export default function Connections() {
  const { hasKey } = useStore();
  const [all, setAll] = useState<AiStatus[]>([]);

  // Hỏi lại mỗi khi có thứ vừa nối hay ngắt, kể cả từ trang khác.
  useEffect(() => {
    void aiStatus().then(setAll).catch((err) => console.warn("[ai] không đọc được tình trạng nối:", err));
  }, [hasKey]);

  return (
    <ul className="cx-list">
      {CONNECTIONS.map((c) => <Row key={c.id} connection={c} status={all.find((s) => s.id === c.id)} />)}
    </ul>
  );
}

/** "waiting" là chờ đăng nhập trên trình duyệt, "missing" là máy chưa cài chương trình. */
type Step = "idle" | "waiting" | "checking" | "missing" | "signed_out";

function Row({ connection: c, status }: { connection: Connection; status: AiStatus | undefined }) {
  const { settings, updateSettings, hasKey, refreshKeys } = useStore();
  const [step, setStep] = useState<Step>("idle");
  const [note, setNote] = useState<Note>();
  const [greeting, setGreeting] = useState(false);
  const [models, setModels] = useState<ModelChoice[] | null>(null);
  const desktop = isTauri();
  const connected = !!hasKey[c.id];
  const chosen = modelOf(settings, c.id);
  // Gemini không cho biết tài khoản, thứ nhận được là tên model app sẽ tự chọn.
  const [account, auto] = c.id === "antigravity" ? ["", status?.account] : [status?.account, ""];
  // Claude cho biết tên gói và email, như "max · ten@vidu.com" (bản nối cũ chỉ có tên gói). Để trơ chữ "max" thì dễ tưởng là mức suy nghĩ.
  const [plan, email] = c.id === "claude_code" ? (account ?? "").split(" · ") : ["", ""];
  const accountLabel = plan ? t("gói {0}", plan[0].toUpperCase() + plan.slice(1)) : c.id === "claude_code" ? "" : account;
  // Model đã trả lời câu hỏi gần nhất, đúng tên nhà cung cấp báo: thứ chắc nhất để nói "đang dùng model nào".
  const lastModel = useUsage()[c.id]?.model ?? "";
  const modelNow = chosen ? `${models?.find((m) => m.id === chosen)?.name ?? chosen}` : auto ? t("tự chọn ({0})", auto) : t("tự chọn");
  const who = c.id === "claude_code" ? [email, accountLabel].filter(Boolean).join(", ") || t("tài khoản đang đăng nhập trong Claude Code")
    : c.id === "antigravity" ? t("tài khoản Google đang đăng nhập trong Antigravity CLI (chương trình này không cho app biết tên)")
    : c.id === "openrouter" ? t("key OpenRouter lưu trên máy này")
    : account || t("chưa rõ");

  // Bản nối Claude từ trước chỉ nhớ tên gói. Hỏi lại Claude Code một lần để có email, khỏi bắt người dùng ngắt rồi nối lại.
  const asked = useRef(false);
  useEffect(() => {
    if (!desktop || c.id !== "claude_code" || !connected || !status || email || asked.current) return;
    asked.current = true;
    void aiConnect(c.id).then(() => refreshKeys()).catch((err) => console.warn("[ai] chưa đọc được tài khoản Claude:", err));
  }, [desktop, c.id, connected, status, email, refreshKeys]);

  // Lỗi có thể là do phiên đã hết và Rust vừa xoá nó, nên hỏi lại tình trạng để nút Kết nối hiện ra.
  const fail = (err: unknown) => {
    setNote({ tone: "error", text: errorText(err) });
    void refreshKeys().catch((e) => console.warn("[ai] không đọc được trạng thái key:", e));
  };

  const connect = async (other = false) => {
    setNote(undefined);
    setStep(c.program ? "checking" : "waiting");
    let done: AiConnected;
    try {
      done = await aiConnect(c.id, other);
    } catch (err) {
      setStep("idle");
      return fail(err);
    }
    setStep(done.state === "connected" ? "idle" : done.state);
    if (done.state !== "connected") return;
    await refreshKeys().catch(fail);
    // OpenAI yêu cầu nói rõ ngay lần đầu là app đang dùng gói của người dùng.
    if (c.id === "chatgpt" && done.first) setGreeting(true);
    else setNote({ tone: "ok", text: t("Đã nối {0}.", c.title) });
  };

  const openLogin = async () => {
    try {
      await aiCliLogin(c.id);
      setNote({ tone: "hint", text: t("Đăng nhập xong trong cửa sổ vừa mở thì bấm Kiểm tra lại.") });
    } catch (err) {
      fail(err);
    }
  };

  const disconnect = async () => {
    try {
      const reminder = await aiDisconnect(c.id);
      setGreeting(false);
      setModels(null);
      await refreshKeys();
      setNote({ tone: "ok", text: reminder || t("Đã ngắt {0}.", c.title) });
    } catch (err) {
      fail(err);
    }
  };

  const test = async () => {
    setNote({ tone: "busy", text: t("Đang thử…") });
    try {
      const reply = await aiChat({ provider: c.id, system: "Trả lời đúng một từ.", prompt: "Nói 'ok'.", maxTokens: 200 });
      setNote({ tone: "ok", text: t("Chạy được ({0}): {1}", reply.model, reply.text.slice(0, 40)) });
    } catch (err) {
      fail(err);
    }
  };

  const loadModels = async () => {
    setNote({ tone: "busy", text: t("Đang lấy danh sách model…") });
    try {
      setModels(await aiModels(c.id));
      setNote(undefined);
    } catch (err) {
      fail(err);
    }
  };

  const chooseModel = (model: string) => updateSettings({ ...settings, connectionModels: { ...settings.connectionModels, [c.id]: model } }).catch(fail);

  return (
    <li className="cx-row">
      <div className="cx-what">
        <h3>{c.title}</h3>
        <p>{t(c.about)}</p>
      </div>

      <div className="cx-act">
        {connected ? (
          <>
            <span className="cx-on"><Icon name="check" />{t("đã nối")}</span>
            <button type="button" className="ghost" onClick={test} disabled={note?.tone === "busy"} aria-label={t("Thử {0}", c.title)}>{t("Thử")}</button>
            <button type="button" className="ghost" onClick={disconnect} aria-label={t("Ngắt {0}", c.title)}>{t("Ngắt")}</button>
          </>
        ) : step === "waiting" ? (
          <button type="button" onClick={() => aiConnectCancel().catch(fail)}>{t("Huỷ")}</button>
        ) : (
          <>
            {status?.remembered && c.id === "chatgpt" && <button type="button" className="ghost" onClick={() => connect(true)}>{t("Tài khoản khác")}</button>}
            {/* Nhãn tiếng Anh này do OpenAI quy định, không dịch. */}
            {step !== "missing" && step !== "signed_out" && <button type="button" disabled={!desktop || step === "checking"} onClick={() => connect()}>{c.id === "chatgpt" ? "Continue with ChatGPT" : step === "checking" ? t("Đang kiểm tra…") : t("Kết nối")}</button>}
          </>
        )}
      </div>

      {(connected || step !== "idle") && (
        <div className="cx-more">
          {step === "waiting" && <p className="cx-wait"><i aria-hidden="true" />{t("Đang chờ bạn đăng nhập trên trình duyệt.")}</p>}
          {step === "missing" && c.program && (
            <>
              <p>{t("Máy này chưa có {0}. Cài xong thì bấm Kiểm tra lại.", c.program.name)}</p>
              <div className="cx-line">
                <button type="button" onClick={() => openExternal(c.program!.install)}>{t("Cách cài")}<Icon name="external" /></button>
                <button type="button" onClick={() => connect()}>{t("Kiểm tra lại")}</button>
              </div>
            </>
          )}
          {step === "signed_out" && c.program && (
            <>
              <p>{t("{0} chưa đăng nhập.", c.program.name)}</p>
              <div className="cx-line">
                <button type="button" onClick={openLogin}>{t("Mở cửa sổ đăng nhập")}</button>
                <button type="button" onClick={() => connect()}>{t("Kiểm tra lại")}</button>
              </div>
            </>
          )}
          {connected && greeting && (
            <div className="cx-greet">
              <p><b>{t("App đang dùng gói ChatGPT của bạn.")}</b> {t("Các câu hỏi trong app tính vào gói đó. Bạn xem và chỉnh lượt dùng trong phần cài đặt của ChatGPT.")}</p>
              <button type="button" className="pri" onClick={() => setGreeting(false)}>{t("Đã hiểu")}</button>
            </div>
          )}
          {connected && (
            <dl className="cx-now">
              <div><dt>Model</dt><dd><span className="mono">{modelNow}</span>{lastModel ? <>{t(", câu hỏi gần nhất do")} <span className="mono">{lastModel}</span> {t("trả lời")}</> : t(", chưa hỏi lần nào nên chưa biết tên chính xác. Bấm Thử để biết.")}</dd></div>
              <div><dt>{t("Tài khoản")}</dt><dd>{who}</dd></div>
            </dl>
          )}
          {connected && (
            <div className="cx-line">
              {accountLabel && <span className="tag">{accountLabel}</span>}
              <ModelPicker title={c.title} list={models} value={chosen} auto={auto || ""} free={c.id === "openrouter"} onLoad={loadModels} onChoose={chooseModel} />
              <label className="cx-effort">{t("Suy nghĩ")}<EffortSelect provider={c.id} name={c.title} onError={fail} /></label>
              {c.id === "chatgpt" && <button type="button" className="cx-link" onClick={() => openExternal(CHATGPT_USAGE)}>{t("Xem lượt dùng")}<Icon name="external" /></button>}
            </div>
          )}
        </div>
      )}
      <Message note={note} />
    </li>
  );
}

interface PickerProps {
  title: string;
  list: ModelChoice[] | null; // null là chưa hỏi
  value: string;
  auto: string; // tên model app tự chọn, nếu biết
  free: boolean; // danh sách dài hàng trăm dòng: cho gõ để tìm thay vì mở ra chọn
  onLoad: () => void;
  onChoose: (model: string) => void;
}

/** Chọn model. Danh sách phải hỏi qua mạng nên chỉ hỏi khi người dùng muốn đổi. */
function ModelPicker({ title, list, value, auto, free, onLoad, onChoose }: PickerProps) {
  const [draft, setDraft] = useState<string | null>(null);
  if (!list) {
    const now = value || (auto ? t("tự chọn: {0}", auto) : t("tự chọn model"));
    return <button type="button" className="cx-link" onClick={onLoad} aria-label={t("Đổi model {0}, {1}", title, now)}><span className="mono">{now}</span>{t("Đổi")}</button>;
  }
  if (free) {
    const commit = () => { if (draft !== null && draft.trim() !== value) onChoose(draft.trim()); setDraft(null); };
    return (
      <>
        <input className="field cx-model" list="cx-models" value={draft ?? value} onChange={(e) => setDraft(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === "Enter" && commit()} placeholder={t("Để trống là tự chọn, gõ để tìm")} aria-label={"Model " + title} spellCheck={false} />
        <datalist id="cx-models">{list.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}</datalist>
      </>
    );
  }
  return (
    <select className="field cx-model" value={value} onChange={(e) => onChoose(e.target.value)} aria-label={"Model " + title}>
      <option value="">{t("Tự chọn")}</option>
      {value && !list.some((m) => m.id === value) && <option value={value}>{value}</option>}
      {list.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
    </select>
  );
}
