import type { NextRequest } from "next/server";
import { refreshEmployee } from "@/lib/employee-auth";

export function proxy(request: NextRequest) {
  return refreshEmployee(request);
}

export const config = { matcher: ["/", "/assets/:path*", "/admin"] };
