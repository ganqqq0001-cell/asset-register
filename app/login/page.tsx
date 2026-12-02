import type { Metadata } from "next";
import { EmployeeLogin } from "@/components/employee-login";
import { employeeIdPattern, returnPath } from "@/lib/employee-auth";

export const metadata: Metadata = {
  title: "員工登入｜智慧財產清冊",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function LoginPage({ searchParams }: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { employee, invite, next } = await searchParams;
  const candidate = typeof employee === "string" ? employee.trim().toUpperCase() : "";
  const token = typeof invite === "string" && invite.length <= 57 ? invite : "";
  return <EmployeeLogin
    employee={employeeIdPattern.test(candidate) ? candidate : ""}
    invite={token}
    next={returnPath(next)}
  />;
}
