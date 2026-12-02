"use client";

import { useActionState } from "react";
import { Box } from "lucide-react";
import { signIn } from "@/app/login/actions";

export function EmployeeLogin({ employee, invite, next }: { employee: string; invite: string; next: string }) {
  const [error, action, pending] = useActionState(signIn, "");
  return <main className="grid min-h-dvh place-items-center px-4 py-8">
    <section className="panel w-full max-w-md" aria-labelledby="employee-login-title">
      <div className="panel-heading flex items-center gap-3">
        <span className="brand-icon" aria-hidden="true"><Box size={23} /></span>
        <div>
          <h1 className="text-xl font-bold" id="employee-login-title">智慧財產清冊</h1>
          <p>{invite ? "首次登入請設定你的密碼。" : "員工登入"}</p>
        </div>
      </div>
      <form className="panel-body space-y-4" action={action}>
        <input type="hidden" name="next" value={next} />
        {invite && <input type="hidden" name="invite" value={invite} />}
        <fieldset className="form-grid single" disabled={pending}>
          <label>帳號（員工代號）
            <input className="field" name="employee" required maxLength={32} defaultValue={employee}
              readOnly={Boolean(invite && employee)} autoComplete="username" autoCapitalize="characters" spellCheck={false} />
          </label>
          <label>密碼
            <input className="field" type="password" name="password" required minLength={invite ? 8 : undefined} maxLength={72}
              autoComplete={invite ? "new-password" : "current-password"} />
          </label>
        </fieldset>
        {invite && <p className="text-xs text-[#59675b]">請使用至少 8 個字元的密碼。</p>}
        {error && <p role="alert" className="form-error">{error}</p>}
        <button className="btn primary w-full" type="submit" disabled={pending}>
          {pending ? "處理中…" : invite ? "設定密碼並登入" : "登入"}
        </button>
        {!invite && <p className="text-xs text-[#59675b]">首次登入會以輸入的員工代號與密碼建立帳號。新密碼至少 8 個字元。</p>}
      </form>
    </section>
  </main>;
}
