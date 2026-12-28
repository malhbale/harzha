"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { authRequest, cookieName } from "@/entities/seller";

export async function logout() {
  const jar = await cookies();
  const token = jar.get(cookieName)?.value;
  if (token) await authRequest("logout",token).catch(()=>undefined);
  jar.delete(cookieName);
  redirect("/login");
}
