"use server";

import { isIP } from "node:net";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { store, cookieName, authRequest, readOwner, sessionCookie } from "@/entities/seller";

import { messages, type Failure } from "./messages";

export async function authenticate(register: boolean, form: FormData) {
  const error = await attempt(register, form);
  if (!error) redirect("/dashboard");
  return messages[error];
}

// Submitting before hydration also needs a navigation on validation failure.
export async function authenticateNative(register: boolean, form: FormData) {
  const error = await attempt(register, form);
  if (!error) redirect("/dashboard");
  redirect((register ? "/register" : "/login") + "?error=" + error);
}

async function attempt(register:boolean,form:FormData):Promise<Failure | undefined> {
  const jar = await cookies();
  const ip = (await headers()).get("x-forwarded-for")?.split(",").at(-1)?.trim();
  const name = String(form.get("name")??"").trim().replace(/^@/,"").toLowerCase();
  const password = String(form.get("password")??"");
  try {
    if (store().needsMigration(name)) return "migration";
    if (register && store().hasSeller(name)) return "taken";
    const response = await authRequest(register?"register":"login",jar.get(cookieName)?.value,
      {name,password},ip && isIP(ip)?ip:undefined);
    const data = await response.json();
    if (!response.ok) {
      switch (response.status) {
        case 400: return "format";
        case 401: return "invalid";
        case 409: return "taken";
        case 429: return "limit";
        default: return "unavailable";
      }
    }
    const owner = readOwner(data);
    const session = sessionCookie(response.headers);
    if (!owner || !session) return "unavailable";
    if (!store().ensureOwner(owner.name,owner.ownerId)) {
      await authRequest("logout",session.value).catch(()=>undefined);
      return "migration";
    }
    jar.set(session);
  } catch {
    return "unavailable";
  }
}

export async function logout() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await authRequest("logout",token).catch(()=>undefined);
  jar.delete(cookieName);
  redirect("/login");
}
