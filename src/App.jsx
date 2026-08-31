import React, { useState, useEffect, useMemo, useRef, useCallback } from "react";
import { parseNotes, buildIndex, search } from "./search.js";
import { SEED } from "./seed.js";

const NOTES_KEY = "ic.notes.v1";
const CODE_KEY = "ic.code.v1";

function Bullets({ text }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const t = line.trim();
        if (!t) return null;
        const m = t.match(/^(?:[-*•]|\d+[.)])\s*(.*)$/);
        const content = m ? m[1] : t;
        const guess = /[（(](?:推测|不确定)[)）]\s*$/.test(content);
        return (
          <div className={`li ${guess ? "guess" : ""}`} key={i}>
            <span className="bullet" />
            <span>
              {content.replace(/[（(](?:推测|不确定)[)）]\s*$/, "")}
              {guess && <em className="tag">推测</em>}
            </span>
          </div>
        );
      })}
    </>
  );
}

export default function App() {
  const [raw, setRaw] = useState(SEED);
  const [draft, setDraft] = useState(SEED);
  const [code, setCode] = useState("");
  const [tab, setTab] = useState("live");
  const [lang, setLang] = useState("zh-CN");
  const [listening, setListening] = useState(false);
  const [heard, setHeard] = useState("");
  const [typed, setTyped] = useState("");
  const [autoRun, setAutoRun] = useState(true);
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState("");
  const [err, setErr] = useState("");
  const [hits, setHits] = useState([]);
  const [asked, setAsked] = useState("");
  const [saved, setSaved] = useState("");

  const recRef = useRef(null);
  const onRef = useRef(false);
  const timerRef = useRef(null);
  const reqRef = useRef(0);
  const abortRef = useRef(null);

  const cards = useMemo(() => parseNotes(raw), [raw]);
  const index = useMemo(() => buildIndex(cards), [cards]);

  useEffect(() => {
    try {
      const n = localStorage.getItem(NOTES_KEY);
      if (n) {
        setRaw(n);
        setDraft(n);
      }
      const c = localStorage.getItem(CODE_KEY);
      if (c) setCode(c);
    } catch (e) {
      /* 隐私模式下不可用，用默认值继续 */
    }
  }, []);

  const saveNotes = () => {
    setRaw(draft);
    try {
      localStorage.setItem(NOTES_KEY, draft);
      setSaved("已保存");
    } catch (e) {
      setSaved("这次生效了，但没存下来");
    }
    setTimeout(() => setSaved(""), 3000);
  };

  const saveCode = (v) => {
    setCode(v);
    try {
      localStorage.setItem(CODE_KEY, v);
    } catch (e) {}
  };

  /* ---------------- 生成（流式） ---------------- */
  const generate = useCallback(
    async (question) => {
      const q = (question || "").trim();
      if (!q) {
        setErr("还没听到问题");
        return;
      }
      if (abortRef.current) abortRef.current.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      const my = ++reqRef.current;

      const top = search(index, q, cards, 3);
      setHits(top);
      setAsked(q);
      setAnswer("");
      setErr("");
      setBusy(true);

      const context = top.map((r) => `【${r.card.title}】\n${r.card.body}`).join("\n\n");

      try {
        const resp = await fetch("/api/ask", {
          method: "POST",
          headers: { "content-type": "application/json", "x-access-code": code },
          body: JSON.stringify({ question: q, context }),
          signal: ctrl.signal,
        });

        if (resp.status === 401) {
          setErr("访问码不对，去笔记页改一下");
          setBusy(false);
          return;
        }
        if (!resp.ok || !resp.body) {
          setErr(`服务端返回 ${resp.status}，先看下面的笔记原文`);
          setBusy(false);
          return;
        }

        const reader = resp.body.getReader();
        const dec = new TextDecoder();
        let buf = "";
        let text = "";
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (my !== reqRef.current) return;
          buf += dec.decode(value, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            if (!line.startsWith("data:")) continue;
            const payload = line.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const ev = JSON.parse(payload);
              if (ev.type === "content_block_delta" && ev.delta?.type === "text_delta") {
                text += ev.delta.text;
                setAnswer(text);
              } else if (ev.type === "error") {
                setErr(ev.error?.message || "生成中断");
              }
            } catch (e) {
              /* 半行 JSON，等下一块 */
            }
          }
        }
        if (my === reqRef.current && !text) setAnswer("没拿到内容，再试一次");
      } catch (e) {
        if (e.name !== "AbortError" && my === reqRef.current) {
          setErr("网络请求失败，下面是笔记原文");
        }
      } finally {
        if (my === reqRef.current) setBusy(false);
      }
    },
    [index, cards, code]
  );

  /* ---------------- 语音 ---------------- */
  const stop = useCallback(() => {
    onRef.current = false;
    setListening(false);
    clearTimeout(timerRef.current);
    try {
      recRef.current && recRef.current.stop();
    } catch (e) {}
  }, []);

  const start = useCallback(() => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) {
      setErr("这个浏览器不支持语音，用下面的输入框");
      return;
    }
    const rec = new SR();
    rec.lang = lang;
    rec.continuous = true;
    rec.interimResults = true;
    let acc = "";
    rec.onresult = (e) => {
      let itm = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) acc = (acc + " " + r[0].transcript).trim().slice(-300);
        else itm += r[0].transcript;
      }
      const full = (acc + " " + itm).trim();
      setHeard(full);
      if (autoRun) {
        clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => {
          if (full.length > 4) generate(full.slice(-200));
        }, 1400);
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setErr("麦克风被拒绝了，在浏览器设置里允许后重试");
        onRef.current = false;
        setListening(false);
      }
    };
    rec.onend = () => {
      if (onRef.current) {
        try {
          rec.start();
        } catch (e) {}
      }
    };
    recRef.current = rec;
    onRef.current = true;
    setErr("");
    try {
      rec.start();
      setListening(true);
    } catch (e) {
      setErr("启动失败，刷新重试");
    }
  }, [lang, autoRun, generate]);

  useEffect(() => () => stop(), [stop]);

  return (
    <div className="root">
      {tab === "live" ? (
        <>
          <div className="scroll">
            {asked && <div className="asked">听到：{asked}</div>}

            {busy && !answer && (
              <div className="thinking">
                <span className="sp" />
                正在组织答案
              </div>
            )}

            {err && <div className="err">{err}</div>}

            {answer && (
              <div className="answer">
                <Bullets text={answer} />
                {busy && <span className="caret" />}
              </div>
            )}

            {hits.length > 0 && (
              <div className="notes-hit">
                <div className="nh-head">笔记原文</div>
                {hits.map((h, i) => (
                  <details key={h.card.id} open={!answer && i === 0}>
                    <summary>{h.card.title}</summary>
                    <div className="nh-body">{h.card.body}</div>
                  </details>
                ))}
              </div>
            )}

            {!asked && !busy && (
              <div className="blank">
                <p>点麦克风开始听，说完停顿一下自动出答案。</p>
                <p>也可以直接打字问。</p>
                <p className="dim">笔记里现在有 {cards.length} 条内容。</p>
              </div>
            )}
          </div>

          <div className="dock">
            <div className="heard">{heard || (listening ? "在听…" : "")}</div>
            <div className="row">
              <button
                className={`mic ${listening ? "on" : ""}`}
                onClick={() => (listening ? stop() : start())}
              >
                {listening ? "停" : "听"}
              </button>
              <input
                className="input"
                placeholder="或者直接打字"
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && typed.trim()) {
                    generate(typed);
                    setTyped("");
                    e.currentTarget.blur();
                  }
                }}
              />
              <button
                className="go"
                onClick={() => {
                  if (typed.trim()) {
                    generate(typed);
                    setTyped("");
                  } else if (heard) generate(heard);
                }}
              >
                答
              </button>
            </div>
            <div className="row2">
              <button className={`chip ${autoRun ? "on" : ""}`} onClick={() => setAutoRun((v) => !v)}>
                {autoRun ? "停顿后自动生成" : "手动点「答」"}
              </button>
              <button
                className={`chip ${lang === "en-US" ? "on" : ""}`}
                onClick={() => setLang((l) => (l === "zh-CN" ? "en-US" : "zh-CN"))}
              >
                {lang === "zh-CN" ? "中文" : "English"}
              </button>
              <button className="chip" onClick={() => setTab("notes")}>
                笔记
              </button>
            </div>
          </div>
        </>
      ) : (
        <>
          <div className="scroll">
            <div className="help">
              <p>
                <code>#</code> 开头一行是标题，下面写内容。<code>@</code> 开头那行放同义词，
                面试官不会用你的标题原话提问，这行决定能不能命中。
              </p>
              <p className="dim">Notion 导出的 Markdown 直接贴进来就行。</p>
            </div>
            <textarea
              className="editor"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              spellCheck={false}
            />
            <div className="codebox">
              <label htmlFor="ac">访问码</label>
              <input
                id="ac"
                className="input"
                type="password"
                value={code}
                onChange={(e) => saveCode(e.target.value)}
                placeholder="和 Vercel 里的 ACCESS_CODE 一致"
              />
            </div>
          </div>
          <div className="dock">
            <div className="row">
              <button className="save" onClick={saveNotes}>
                保存并使用
              </button>
              <button className="chip" onClick={() => setTab("live")}>
                回到面试
              </button>
            </div>
            <div className="row2 dim">{saved || `解析出 ${parseNotes(draft).length} 条`}</div>
          </div>
        </>
      )}
    </div>
  );
}
