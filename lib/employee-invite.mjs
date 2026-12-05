import { createHmac, timingSafeEqual } from "node:crypto";

const defaultSiteUrl = "https://asset-register-virid.vercel.app";

export function createEmployeeInviteUrl(
  employeeId,
  secret,
  siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || defaultSiteUrl,
) {
  let url;
  try {
    url = new URL("/login", siteUrl);
  } catch {
    return null;
  }
  if ((url.protocol !== "https:" && url.protocol !== "http:") || url.username || url.password) {
    return null;
  }

  const expiresAt = Math.floor(Date.now() / 1000) + 48 * 60 * 60;
  url.searchParams.set("employee", employeeId);
  url.searchParams.set("invite", `${expiresAt}.${signEmployeeInvite(employeeId, expiresAt, secret)}`);
  return url.href;
}

export function signEmployeeInvite(employeeId, expiresAt, secret) {
  return createHmac("sha256", secret).update(`asset-register:invite:${employeeId}.${expiresAt}`).digest("base64url");
}

export function validEmployeeInvite(employeeId, invite, secret) {
  if (!secret || secret.length < 32 || !/^\d{10,13}\.[A-Za-z0-9_-]{43}$/.test(invite)) return false;
  const [expiry, signature] = invite.split(".");
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(signEmployeeInvite(employeeId, expiry, secret)));
}
