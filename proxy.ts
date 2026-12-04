import type { NextRequest } from "next/server";
import { refreshEmployee } from "@/lib/employee-auth";

export function proxy(request: NextRequest) {
  return refreshEmployee(request);
}

export const config = { matcher: ["/", "/inventory", "/assets/:path*", "/admin", "/media-monitoring/:path*", "/market-research/:path*"] };
