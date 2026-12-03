"use client";

import { useActionState, useState } from "react";
import { addAccount, changeAccountPassword, manageAccountAccess, type AccountAction } from "@/app/admin/actions";

const initial: AccountAction = { ok: false, message: "" };

function Feedback({ state }: { state: AccountAction }) {
  if (!state.message) return null;
  return <p className={state.ok ? "banner success mt-3" : "form-error mt-3"} role={state.ok ? "status" : "alert"}>{state.message}</p>;
}

export function AddAccountForm() {
  const [mode, setMode] = useState<"password" | "invite">("password");
  const [state, action, pending] = useActionState(addAccount, initial);
  const [copiedLink, setCopiedLink] = useState("");
  const { invite } = state;

  return <form action={action} className="panel-body">
    <fieldset disabled={pending} className="form-grid">
      <label>開通方式<select name="mode" className="field" value={mode}
        onChange={(event) => setMode(event.target.value === "invite" ? "invite" : "password")}>
        <option value="password">由擁有者設定初始密碼</option>
        <option value="invite">由員工首次登入設定密碼</option>
      </select></label>
      <label>員工代號<input name="employee" className="field" required maxLength={32} autoComplete="off" autoCapitalize="characters" /></label>
      {mode === "password" ? <label className="full">初始密碼<input name="password" className="field" type="password" required
        minLength={8} maxLength={72} autoComplete="new-password" /></label> : <input type="hidden" name="password" value="" />}
    </fieldset>
    <div className="form-actions mt-3">
      <button type="submit" className="btn primary" disabled={pending}>
        {pending ? "處理中…" : mode === "invite" ? "產生開通連結" : "建立帳號"}
      </button>
    </div>
    <Feedback state={state} />
    {!pending && invite && <div className="form-actions items-center">
      <input className="field max-w-lg" aria-label="員工開通連結" value={invite} readOnly />
      <button className="btn outline" type="button" onClick={async () => {
        try {
          await navigator.clipboard.writeText(invite);
          setCopiedLink(invite);
        } catch {
          setCopiedLink("");
        }
      }}>{copiedLink === invite ? "已複製" : "複製連結"}</button>
    </div>}
  </form>;
}

export function ResetPasswordForm({ id }: { id: string }) {
  const [state, action, pending] = useActionState(changeAccountPassword, initial);
  return <details className="mt-1">
    <summary className="cursor-pointer text-sm font-semibold">重設密碼</summary>
    <form action={action} className="mt-2">
      <input name="id" type="hidden" value={id} />
      <fieldset disabled={pending} className="form-grid">
        <label>新密碼<input className="field" name="password" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
        <label>確認新密碼<input className="field" name="confirm" type="password" required minLength={8} maxLength={72} autoComplete="new-password" /></label>
      </fieldset>
      <button className="btn outline mt-2" type="submit" disabled={pending}>{pending ? "處理中…" : "確認重設"}</button>
      <Feedback state={state} />
    </form>
  </details>;
}

export function AccountAccessForms({ id, employee, suspended }: { id: string; employee: string; suspended: boolean }) {
  const [status, statusAction, statusPending] = useActionState(manageAccountAccess, initial);
  const [deletion, deleteAction, deletePending] = useActionState(manageAccountAccess, initial);

  return <div className="mt-2 space-y-2">
    <form action={statusAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="operation" value={suspended ? "enable" : "suspend"} />
      <button type="submit" className="btn outline" disabled={statusPending || deletePending}>
        {statusPending ? "處理中…" : suspended ? "重新啟用帳號" : "停用帳號"}
      </button>
      <Feedback state={status} />
    </form>
    <details>
      <summary className="cursor-pointer text-sm font-semibold text-red-800">刪除帳號</summary>
      <p className="mt-1 text-sm">刪除後無法復原，員工代號會保留，財產和異動紀錄會保留。</p>
      <form action={deleteAction} className="mt-2 max-w-sm space-y-2">
        <input type="hidden" name="id" value={id} />
        <input type="hidden" name="operation" value="delete" />
        <label className="text-sm font-semibold">輸入 {employee} 確認
          <input className="field mt-1" name="confirmation" required maxLength={32} autoComplete="off" />
        </label>
        <button className="btn outline text-red-800" type="submit" disabled={deletePending || statusPending}>
          {deletePending ? "處理中…" : "永久刪除帳號"}
        </button>
        <Feedback state={deletion} />
      </form>
    </details>
  </div>;
}
