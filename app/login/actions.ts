"use server";

import { redirect } from "next/navigation";
import { employeeIdFromClaims, employeeIdPattern, returnPath } from "@/lib/employee-auth";
import { validEmployeeInvite } from "@/lib/employee-invite.mjs";
import { createEmployee, employeeEmail, EmployeeAdminError, ownerEmployeeId } from "@/lib/employee-admin";
import { employeeSessionClient } from "@/lib/employee-session";

export async function signIn(_previous: string, form: FormData): Promise<string> {
  const submittedId = form.get("employee");
  const password = form.get("password");
  const rawInvite = form.get("invite");
  const invite = typeof rawInvite === "string" ? rawInvite : "";
  const employee = typeof submittedId === "string" ? submittedId.trim().toUpperCase() : "";
  if (!employeeIdPattern.test(employee) || typeof password !== "string" || !password || Buffer.byteLength(password) > 72) {
    return "請輸入有效的員工代號與密碼。";
  }
  const client = await employeeSessionClient();
  if (!client) return "登入服務尚未設定。請聯絡管理員。";
  const email = employeeEmail(employee);

  if (invite) {
    const secret = process.env.EMPLOYEE_INVITE_SECRET?.trim();
    if (!validEmployeeInvite(employee, invite, secret)) return "開通連結無效或已過期。請聯絡管理員。";
  }

  let login = await client.auth.signInWithPassword({ email, password });
  const canCreate = employee !== ownerEmployeeId || Boolean(invite);

  if (canCreate && login.error?.code === "invalid_credentials") {
    if (password.length < 8) return "登入失敗。首次建立帳號請使用至少 8 個字元的密碼。";
    try {
      await createEmployee(employee, password);
    } catch (error) {
      if (!(error instanceof EmployeeAdminError)) return "暫時無法建立員工帳號，請稍後再試。";
      // Supabase enforces a unique email, so concurrent first logins cannot replace a password.
      if (error.code !== "existing_employee") return error.message;
    }
    login = await client.auth.signInWithPassword({ email, password });
  }

  const { data, error } = login;
  if (error || employeeIdFromClaims(data.user ?? undefined) !== employee) {
    if (!error) await client.auth.signOut({ scope: "local" });
    if (error?.code === "user_banned") return "這個員工帳號目前已停用，請聯絡網站擁有者。";
    return error?.status === 429 ? "登入嘗試過多，請稍後再試。" : "員工代號或密碼不正確。";
  }
  redirect(returnPath(form.get("next")));
}

export async function signOut() {
  const client = await employeeSessionClient();
  await client?.auth.signOut({ scope: "local" });
  redirect("/login");
}
