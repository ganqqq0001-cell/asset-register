import { createEmployeeInviteUrl } from "../lib/employee-invite.mjs";

const [inputId, origin] = process.argv.slice(2);
const id = inputId?.trim().toUpperCase();
const secret = process.env.EMPLOYEE_INVITE_SECRET?.trim();
if (!id || !/^[A-Z0-9][A-Z0-9_-]{0,31}$/.test(id) || !secret || secret.length < 32) {
  console.error("請提供有效的員工代號，並在環境設定 EMPLOYEE_INVITE_SECRET。");
  process.exit(1);
}
const link = createEmployeeInviteUrl(id, secret, origin);
if (!link) {
  console.error("請在 NEXT_PUBLIC_SITE_URL 或第二個命令列參數填入完整的 HTTP 或 HTTPS 網址。");
  process.exit(1);
}
console.log(link);
