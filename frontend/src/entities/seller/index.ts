import "server-only";
import { cookies } from "next/headers";
import { store } from "./store";
import { authRequest, cookieName, readOwner } from "./auth";
export { store } from "./store";
export { staleProduct } from "./product-input";
export { authRequest, cookieName, readOwner, sessionCookie, unavailable, migrationRequired } from "./auth";
export type { Listing } from "./catalog";
export { staleCategory, staleFeatured, staleShop, stalePublication } from "./catalog";

export async function currentShop() {
  const token = (await cookies()).get(cookieName)?.value;
  if (!token) return;
  try {
    const response = await authRequest("me",token);
    if (!response.ok) return;
    const owner = readOwner(await response.json());
    if (owner && store().ensureOwner(owner.name,owner.ownerId)) return owner.name;
  } catch {
    // Public pages remain available; private routes require a live Go session.
    return;
  }
}
