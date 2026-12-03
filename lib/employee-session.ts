import "server-only";
import { cookies } from "next/headers";
import { createEmployeeServerClient, employeeDataAccess, employeeIdFromClaims } from "./employee-auth";
import { isOwner } from "./employee-admin";

export async function employeeSessionClient() {
  const store = await cookies();
  return createEmployeeServerClient({
    getAll: () => store.getAll(),
    setAll(values) {
      for (const { name, value, options } of values) store.set(name, value, options);
    },
  });
}

export async function authenticatedEmployee() {
  const client = await employeeSessionClient();
  if (!client) return null;
  const { data, error } = await client.auth.getClaims();
  const id = !error && employeeIdFromClaims(data?.claims);
  return id && await employeeDataAccess(client) ? { id, client } : null;
}

export async function authenticatedOwner() {
  const client = await employeeSessionClient();
  if (!client) return false;
  const { data, error } = await client.auth.getUser();
  return !error && isOwner(data?.user) && await employeeDataAccess(client);
}

export async function employeeLifecycleEnabled() {
  const client = await employeeSessionClient();
  return Boolean(client && await employeeDataAccess(client, true));
}
