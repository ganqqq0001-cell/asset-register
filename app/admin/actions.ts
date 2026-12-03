"use server";

import { revalidatePath } from "next/cache";
import { employeeIdPattern } from "@/lib/employee-auth";
import { changeEmployeeAccess, createEmployee, EmployeeAdminError, resetEmployeePassword } from "@/lib/employee-admin";
import { signEmployeeInvite } from "@/lib/employee-invite.mjs";
import { authenticatedOwner, employeeLifecycleEnabled } from "@/lib/employee-session";

export type AccountAction = { message: string; ok: boolean; invite?: string };

function failure(message: string): AccountAction {
  return { ok: false, message };
}

function validPassword(value: string) {
  return value.length >= 8 && Buffer.byteLength(value) <= 72;
}

export async function addAccount(_previous: AccountAction, form: FormData): Promise<AccountAction> {
  if (!await authenticatedOwner()) return failure("只有網站擁有者可以建立帳號。");
  const id = form.get("employee");
  const password = form.get("password");
  const employee = typeof id === "string" ? id.trim().toUpperCase() : "";
  if (!employeeIdPattern.test(employee) || typeof password !== "string") return failure("請輸入有效的員工代號。");

  const mode = form.get("mode");
  if (mode === "invite") {
    const secret = process.env.EMPLOYEE_INVITE_SECRET?.trim();
    if (!secret || secret.length < 32) return failure("員工開通金鑰尚未設定。");
    const expires = Math.floor(Date.now() / 1000) + 48 * 60 * 60;
    const url = new URL("/login", "https://asset-register-virid.vercel.app");
    url.searchParams.set("employee", employee);
    url.searchParams.set("invite", `${expires}.${signEmployeeInvite(employee, expires, secret)}`);
    return { ok: true, message: `已產生 ${employee} 的開通連結，有效 48 小時。`, invite: url.toString() };
  }

  if (mode !== "password") return failure("請選擇開通方式。");
  if (!validPassword(password)) return failure("密碼須至少 8 個字元，且不超過 72 位元組。");
  try {
    await createEmployee(employee, password);
  } catch (error) {
    return failure(error instanceof EmployeeAdminError ? error.message : "暫時無法建立員工帳號。");
  }
  revalidatePath("/admin");
  return { ok: true, message: `已建立 ${employee}，現在可用你設定的密碼登入。` };
}

export async function changeAccountPassword(_previous: AccountAction, form: FormData): Promise<AccountAction> {
  if (!await authenticatedOwner()) return failure("只有網站擁有者可以重設密碼。");
  const id = form.get("id");
  const password = form.get("password");
  const confirm = form.get("confirm");
  if (typeof id !== "string" || typeof password !== "string" || !validPassword(password)) {
    return failure("密碼須至少 8 個字元，且不超過 72 位元組。");
  }
  if (password !== confirm) return failure("兩次輸入的密碼不同。");
  try {
    const employee = await resetEmployeePassword(id, password);
    return { ok: true, message: `已重設 ${employee} 的密碼。` };
  } catch (error) {
    return failure(error instanceof EmployeeAdminError ? error.message : "暫時無法重設密碼。");
  }
}

export async function manageAccountAccess(_previous: AccountAction, form: FormData): Promise<AccountAction> {
  if (!await authenticatedOwner()) return failure("只有網站擁有者可以變更員工帳號狀態。");
  if (!await employeeLifecycleEnabled()) return failure("請先執行員工帳號權限更新 SQL。");
  const id = form.get("id");
  const action = form.get("operation");
  if (typeof id !== "string" || (action !== "suspend" && action !== "enable" && action !== "delete")) {
    return failure("請選擇有效的員工帳號和操作。");
  }
  try {
    const employee = await changeEmployeeAccess(id, action, form.get("confirmation"));
    const verb = { suspend: "停用", enable: "重新啟用", delete: "刪除" }[action];
    revalidatePath("/admin");
    return { ok: true, message: `已${verb} ${employee}。` };
  } catch (error) {
    return failure(error instanceof EmployeeAdminError ? error.message : "暫時無法變更員工帳號狀態。");
  }
}
