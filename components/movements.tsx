"use client";

import { useRef, useState, type FormEvent } from "react";
import { Check, ClipboardList } from "lucide-react";
import { ACTIONS, ACTION_STATUS, timestamp, type Action, type Asset, type AssetLog, type Movement } from "@/lib/assets";
import { errorMessage } from "@/lib/browser";
import { StatusBadge } from "./inventory";

export function Movements({ assets, logs, onSave }: {
  assets: Asset[];
  logs: AssetLog[];
  onSave: (movement: Movement) => Promise<void>;
}) {
  const [code, setCode] = useState("");
  const [action, setAction] = useState<Action>("領用");
  const [operator, setOperator] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ error: boolean; text: string }>();
  const requestId = useRef<string | null>(null);
  const selected = assets.find((asset) => asset.asset_code === code);
  const clearPending = () => { requestId.current = null; setFeedback(undefined); };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selected) return;
    if (!operator.trim()) {
      setFeedback({ error: true, text: "請輸入操作人姓名。" });
      return;
    }
    setBusy(true);
    setFeedback(undefined);
    requestId.current ??= crypto.randomUUID();
    try {
      await onSave({
        id: requestId.current, asset_code: code, action_type: action, user_name: operator.trim(), note: notes.trim(),
      });
      setFeedback({ error: false, text: `已登記 ${code} 的${action}，設備狀態為「${ACTION_STATUS[action]}」。` });
      setNotes("");
      requestId.current = null;
    } catch (problem) {
      setFeedback({ error: true, text: errorMessage(problem, "登記失敗。") });
    } finally {
      setBusy(false);
    }
  }

  return <div className="two-columns movement-grid">
    <section className="panel">
      <div className="panel-heading"><div><h2>新增異動登記</h2><p>送出後會同步更新設備狀態與異動紀錄。</p></div></div>
      <form className="panel-body" onSubmit={submit}>
        <fieldset disabled={busy} className="form-grid single">
          <label>選擇設備 <span className="required">*</span>
            <select className="field" required value={code} onChange={(event) => { clearPending(); setCode(event.target.value); }}>
              <option value="">{assets.length ? "請選擇財產" : "清冊目前沒有設備"}</option>
              {assets.map((asset) => <option key={asset.id} value={asset.asset_code}>{asset.asset_code} · {asset.name}</option>)}
            </select>
          </label>
          {selected && <div className="selected-asset"><span>目前狀態</span><StatusBadge status={selected.status} /></div>}
          <fieldset>
            <legend>異動類型</legend>
            <div className="action-options">{ACTIONS.map((item) => <label key={item}>
              <input type="radio" className="sr-only peer" name="action" checked={action === item} value={item}
                onChange={() => { clearPending(); setAction(item); }} />
              <span className={`btn ${action === item ? "primary" : "outline"}`}>{item}</span>
            </label>)}</div>
          </fieldset>
          <label>操作人 <span className="required">*</span>
            <input className="field" required maxLength={100} value={operator} placeholder="輸入姓名"
              onChange={(event) => { clearPending(); setOperator(event.target.value); }} />
          </label>
          <label>備註<textarea className="field" rows={3} value={notes} maxLength={2000} placeholder="例如借用用途或故障情況"
            onChange={(event) => { clearPending(); setNotes(event.target.value); }} /></label>
        </fieldset>
        {feedback && <p className={feedback.error ? "form-error" : "banner success mt-4"} role={feedback.error ? "alert" : "status"}>{feedback.text}</p>}
        <div className="form-actions justify-end"><button className="btn primary" disabled={busy || !selected}><Check size={17} />{busy ? "登記中…" : "登記異動"}</button></div>
      </form>
    </section>
    <section className="panel">
      <div className="panel-heading"><div><h2>異動紀錄</h2><p>顯示最新 50 筆登記。</p></div></div>
      {logs.length ? <ol className="log-list">
        {logs.map((log) => <li key={log.id}>
          <div className="log-line"><strong>{log.action_type}</strong><span className="asset-code">{log.asset_code}</span><time dateTime={log.created_at}>{timestamp(log.created_at)}</time></div>
          <p>{log.user_name}{log.note && ` · ${log.note}`}</p>
        </li>)}
      </ol> : <div className="empty"><ClipboardList size={24} /><strong>目前沒有異動紀錄</strong></div>}
    </section>
  </div>;
}
