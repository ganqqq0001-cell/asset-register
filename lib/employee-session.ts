import "server-only";
import { cookies } from "next/headers";
import { createEmployeeServerClient, employeeIdFromClaims } from "./employee-auth";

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
  return id ? { id, client } : null;
}
