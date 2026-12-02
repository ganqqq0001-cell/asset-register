import { createHmac, timingSafeEqual } from "node:crypto";

export function signEmployeeInvite(employeeId, expiresAt, secret) {
  return createHmac("sha256", secret).update(`asset-register:invite:${employeeId}.${expiresAt}`).digest("base64url");
}

export function validEmployeeInvite(employeeId, invite, secret) {
  if (!secret || secret.length < 32 || !/^\d{10,13}\.[A-Za-z0-9_-]{43}$/.test(invite)) return false;
  const [expiry, signature] = invite.split(".");
  if (Number(expiry) <= Math.floor(Date.now() / 1000)) return false;
  return timingSafeEqual(Buffer.from(signature), Buffer.from(signEmployeeInvite(employeeId, expiry, secret)));
}
