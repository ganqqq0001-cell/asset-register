"use server";

import { redirect } from "next/navigation";
import { employeeIdFromClaims, employeeIdPattern, returnPath } from "@/lib/employee-auth";
import { validEmployeeInvite } from "@/lib/employee-invite.mjs";
import { employeeSessionClient } from "@/lib/employee-session";

function isLegacyServiceRole(key: string) {
  try {
    const segments = key.split(".");
    return segments.length === 3
      && JSON.parse(Buffer.from(segments[1], "base64url").toString("utf8")).role === "service_role";
  } catch {
    return false;
  }
}

async function provisionEmployee(url: string, key: string, email: string, password: string, employee: string) {
  const legacy = isLegacyServiceRole(key);
  if (!key.startsWith("sb_secret_") && !legacy) {
    return "員工開通金鑰類型不正確。請在 Vercel 使用此 Supabase 專案的 Secret key 或 service_role。";
  }
  try {
    const response = await fetch(new URL("/auth/v1/admin/users", url), {
      method: "POST",
      headers: {
        apikey: key,
        ...(legacy ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
        "X-Supabase-Api-Version": "2024-01-01",
      },
      body: JSON.stringify({ email, password, email_confirm: true, app_metadata: { employee_id: employee } }),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
    if (response.ok) return null;
    if (response.status === 401 || response.status === 403) {
      return `Supabase 拒絕員工開通金鑰（${response.status}）。請確認金鑰有效，且與清冊使用同一個 Supabase 專案。`;
    }
    const error = await response.json().catch(() => null);
    const code = error?.code ?? error?.error_code;
    if (code === "weak_password") return "這個密碼不符合安全規則，請改用其他密碼。";
    if (code === "email_exists" || code === "user_already_exists" || response.status === 409) return null;
    return `Supabase 無法建立員工帳號（${response.status}）。請聯絡管理員。`;
  } catch {
    return "暫時無法連線到 Supabase 開通服務，請稍後再試。";
  }
}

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
    if (!adminKey || !url) return "正式部署未讀取到 SUPABASE_SECRET_KEY。請在 Vercel 的 Production 環境設定後重新部署。";
    const setupError = await provisionEmployee(url, adminKey, email, password, employee);
    if (setupError) return setupError;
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
