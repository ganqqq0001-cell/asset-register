import { signEmployeeInvite } from "../lib/employee-invite.mjs";

const [inputId, origin = "https://asset-register-virid.vercel.app"] = process.argv.slice(2);
const id = inputId?.trim().toUpperCase();
const secret = process.env.EMPLOYEE_INVITE_SECRET?.trim();
if (!id || !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(id) || !secret || secret.length < 32) {
  console.error("請提供有效的員工代號，並在環境設定 EMPLOYEE_INVITE_SECRET。");
  process.exit(1);
}
const expiry = Math.floor(Date.now() / 1000) + 48 * 60 * 60;
const link = new URL("/login", origin);
link.searchParams.set("employee", id);
link.searchParams.set("invite", `${expiry}.${signEmployeeInvite(id, expiry, secret)}`);
console.log(link.href);
