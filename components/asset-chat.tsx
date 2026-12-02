"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { ArrowUp, Sparkles } from "lucide-react";
import type { ChatTurn } from "@/lib/assets";
import { errorMessage, postJson } from "@/lib/browser";

const suggestions = ["目前有多少閒置設備？", "哪些設備正在維修？", "清冊的預估總價值是多少？"];

export function AssetChat({ configured }: { configured: boolean }) {
  const [turns, setTurns] = useState<ChatTurn[]>([]);
  const [question, setQuestion] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const thread = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (thread.current) thread.current.scrollTop = thread.current.scrollHeight;
  }, [turns, pending, error]);

  async function ask(text: string) {
    const clean = text.trim();
    if (!clean || pending || !configured) return;
    setQuestion("");
    setPending(true);
    setError("");
    const userTurn: ChatTurn = { role: "user", text: clean };
    setTurns([...turns, userTurn]);
    try {
      const history = turns.slice(-8).map((turn) => ({ ...turn, text: turn.text.slice(0, 4000) }));
      const result = await postJson<{ answer: string }>("/api/chat", { question: clean, history });
      setTurns([...turns, userTurn, { role: "assistant", text: result.answer }]);
    } catch (problem) {
      setTurns(turns);
      setQuestion(clean);
      setError(errorMessage(problem, "暫時無法完成查詢。"));
    } finally {
      setPending(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void ask(question);
  }

  return <section className="panel chat-panel">
    <div className="panel-heading chat-heading">
      <span className="metric-icon mint"><Sparkles size={21} /></span>
      <div><h2>財產查詢助理</h2><p>每次回答都會讀取最新的設備清冊。</p></div>
    </div>
    <div className="chat-thread" ref={thread} role="log" aria-label="查詢對話">
      <div className="message assistant">你好！可以問我設備放在哪裡、目前由誰保管，或有哪些設備可領用。</div>
      {!turns.length && <div className="suggestions">{suggestions.map((text) =>
        <button key={text} className="btn outline" disabled={!configured || pending} type="button" onClick={() => void ask(text)}>{text}</button>)}</div>}
      {turns.map((turn, index) => <div key={index} className={`message ${turn.role}`}>
        <span className="sr-only">{turn.role === "assistant" ? "助理：" : "你："}</span>{turn.text}
      </div>)}
      {pending && <div className="message assistant">正在查詢清冊…</div>}
    </div>
    <form className="chat-form" onSubmit={submit}>
      {!configured && <p className="muted">連接 Supabase 並設定 Gemini API Key 後即可使用智慧查詢。</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="chat-input">
        <input className="field" placeholder="輸入你的問題…" aria-label="輸入查詢問題" value={question} maxLength={1000}
          disabled={!configured || pending} onChange={(event) => setQuestion(event.target.value)} />
        <button className="btn primary" disabled={!configured || !question.trim() || pending}><ArrowUp size={18} /><span>送出</span></button>
      </div>
    </form>
  </section>;
}
