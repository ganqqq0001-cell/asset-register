"use client";

import { useActionState, useState } from "react";
import { addAccount, changeAccountPassword, type AccountAction } from "@/app/admin/actions";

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
