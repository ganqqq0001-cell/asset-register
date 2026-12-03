import "server-only";
import type { User } from "@supabase/supabase-js";
import { employeeIdFromClaims } from "./employee-auth";

export const ownerEmployeeId = "T0001";
type AdminUser = User & { banned_until?: string | null };

export function employeeEmail(id: string) {
  return `${id.toLowerCase()}@employees.asset-register.invalid`;
}

export function isOwner(user: User | null | undefined) {
  return employeeIdFromClaims(user ?? undefined) === ownerEmployeeId
    && user?.email?.toLowerCase() === employeeEmail(ownerEmployeeId);
}

function isLegacyServiceRole(key: string) {
  try {
    const parts = key.split(".");
    return parts.length === 3
      && JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")).role === "service_role";
  } catch {
    return false;
  }
}

export class EmployeeAdminError extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

async function adminRequest<T>(path = "", method = "GET", payload?: object): Promise<T> {
  const key = process.env.SUPABASE_SECRET_KEY?.trim();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!key || !url) throw new EmployeeAdminError("正式部署未讀取到 SUPABASE_SECRET_KEY。請在 Vercel 的 Production 環境設定後重新部署。");
  const legacy = isLegacyServiceRole(key);
  if (!key.startsWith("sb_secret_") && !legacy) {
    throw new EmployeeAdminError("員工開通金鑰類型不正確。請在 Vercel 使用此 Supabase 專案的 Secret key 或 service_role。");
  }

  let response: Response;
  try {
    response = await fetch(new URL("/auth/v1/admin/users" + path, url), {
      method,
      headers: {
        apikey: key,
        ...(legacy ? { Authorization: `Bearer ${key}` } : {}),
        "Content-Type": "application/json",
        "X-Supabase-Api-Version": "2024-01-01",
      },
      body: payload ? JSON.stringify(payload) : undefined,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new EmployeeAdminError("暫時無法連線到 Supabase 開通服務，請稍後再試。");
  }

  const result = await response.json().catch(() => null);
  if (response.ok && (result || response.status === 204)) return result;
  if (response.status === 401 || response.status === 403) {
    throw new EmployeeAdminError(`Supabase 拒絕員工管理金鑰（${response.status}）。請確認金鑰有效，且與清冊使用同一個 Supabase 專案。`);
  }
  const code = result?.code ?? result?.error_code;
  if (code === "weak_password") throw new EmployeeAdminError("這個密碼不符合安全規則，請改用其他密碼。", code);
  if (code === "email_exists" || code === "user_already_exists" || response.status === 409) {
    throw new EmployeeAdminError("這個員工代號已有帳號。", "existing_employee");
  }
  throw new EmployeeAdminError(`Supabase 無法完成員工帳號操作（${response.status}）。請稍後再試。`);
}

export async function createEmployee(employee: string, password: string) {
  return adminRequest<User>("", "POST", {
    email: employeeEmail(employee), password, email_confirm: true, app_metadata: { employee_id: employee },
  });
}

export const employeesPerPage = 50;
export async function listEmployees(page: number) {
  const { users } = await adminRequest<{ users: AdminUser[] }>(`?page=${page}&per_page=${employeesPerPage}`);
  return {
    nextPage: users.length === employeesPerPage,
    rows: users.flatMap((user) => {
      const employee = employeeIdFromClaims(user);
      if (!employee || user.email?.toLowerCase() !== employeeEmail(employee)) return [];
      const suspended = Boolean(user.banned_until && Date.parse(user.banned_until) > Date.now());
      return [{ id: user.id, employee, owner: isOwner(user), lastSignIn: user.last_sign_in_at, suspended }];
    }),
  };
}

async function findEmployee(id: string) {
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)) {
    throw new EmployeeAdminError("請選擇有效的員工帳號。");
  }
  const result = await adminRequest<AdminUser | { user: AdminUser }>(`/${id}`);
  const user = "user" in result ? result.user : result;
  const employee = employeeIdFromClaims(user);
  if (!employee || user.email?.toLowerCase() !== employeeEmail(employee)) {
    throw new EmployeeAdminError("找不到可管理的員工帳號。");
  }
  return employee;
}

export async function resetEmployeePassword(id: string, password: string) {
  const employee = await findEmployee(id);
  await adminRequest(`/${id}`, "PUT", { password });
  return employee;
}

export async function changeEmployeeAccess(id: string, action: "suspend" | "enable" | "delete", confirmation: FormDataEntryValue | null) {
  const employee = await findEmployee(id);
  if (employee === ownerEmployeeId) throw new EmployeeAdminError("網站擁有者的帳號受到保護。");
  if (action === "delete") {
    if (typeof confirmation !== "string" || confirmation.trim().toUpperCase() !== employee) {
      throw new EmployeeAdminError("請輸入該員工代號以確認刪除。");
    }
    await adminRequest(`/${id}`, "DELETE", { should_soft_delete: false });
  } else {
    await adminRequest(`/${id}`, "PUT", { ban_duration: action === "suspend" ? "876000h" : "none" });
  }
  return employee;
}
