import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export const employeeIdPattern = /^[A-Z0-9][A-Z0-9_-]{0,31}$/;

export function employeeIdFromClaims(claims?: { is_anonymous?: boolean; app_metadata?: unknown }) {
  if (!claims || claims.is_anonymous) return null;
  const metadata = claims.app_metadata;
  if (!metadata || typeof metadata !== "object" || !("employee_id" in metadata)) return null;
  const id = metadata.employee_id;
  return typeof id === "string" && employeeIdPattern.test(id) ? id : null;
}

export function returnPath(path: unknown) {
  if (path === "/admin") return path;
  return typeof path === "string" && /^\/assets\/[0-9a-f-]{36}(?:\/label)?$/i.test(path) ? path : "/";
}

export function createEmployeeServerClient(cookieStore: Parameters<typeof createServerClient>[2]["cookies"]) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) return null;
  return createServerClient(url, key, { cookies: cookieStore });
}

export async function refreshEmployee(request: NextRequest) {
  let response = NextResponse.next({ request });
  const client = createEmployeeServerClient({
    getAll: () => request.cookies.getAll(),
    setAll(values) {
      for (const { name, value } of values) request.cookies.set(name, value);
      response = NextResponse.next({ request });
      for (const { name, value, options } of values) response.cookies.set(name, value, options);
    },
  });
  const claims = await client?.auth.getClaims();
  if (employeeIdFromClaims(claims?.data?.claims)) {
    response.headers.set("Cache-Control", "private, no-store");
    return response;
  }

  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  const next = returnPath(request.nextUrl.pathname);
  if (next !== "/") url.searchParams.set("next", next);
  const redirect = NextResponse.redirect(url);
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  redirect.headers.set("Cache-Control", "private, no-store");
  return redirect;
}
