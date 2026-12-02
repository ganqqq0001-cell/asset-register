"use server";

import { createClient } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { employeeIdFromClaims, employeeIdPattern, returnPath } from "@/lib/employee-auth";
import { validEmployeeInvite } from "@/lib/employee-invite.mjs";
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
  const email = `${employee.toLowerCase()}@employees.asset-register.invalid`;

  if (invite) {
    if (password.length < 8) return "首次設定請使用至少 8 個字元的密碼。";
    const secret = process.env.EMPLOYEE_INVITE_SECRET?.trim();
    if (!validEmployeeInvite(employee, invite, secret)) return "開通連結無效或已過期。請聯絡管理員。";
    const adminKey = process.env.SUPABASE_SECRET_KEY?.trim();
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    if (!adminKey || !url) return "員工開通尚未設定。請聯絡管理員。";
    const admin = createClient(url, adminKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { error } = await admin.auth.admin.createUser({
      email, password, email_confirm: true, app_metadata: { employee_id: employee },
    });
    if (error?.status === 401 || error?.status === 403) return "員工開通尚未設定。請聯絡管理員。";
    if (error?.code === "weak_password") return "這個密碼不符合安全規則，請改用其他密碼。";
  }

  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error || employeeIdFromClaims(data.user ?? undefined) !== employee) {
    if (!error) await client.auth.signOut({ scope: "local" });
    return error?.status === 429 ? "登入嘗試過多，請稍後再試。" : "員工代號或密碼不正確。首次登入請使用開通連結。";
  }
  redirect(returnPath(form.get("next")));
}

export async function signOut() {
  const client = await employeeSessionClient();
  await client?.auth.signOut({ scope: "local" });
  redirect("/login");
}
