export const cookieName = "harzha_session";
const tokenPattern = /^[0-9a-f]{64}$/;
export const unavailable = "Сервис входа временно недоступен. Попробуйте позже.";
export const migrationRequired = "Магазин уже существует. Для входа обратитесь к администратору для переноса учётной записи.";

type Credentials = { name: string; password: string };
type Owner = { name: string; ownerId: string };

export function readOwner(value: unknown): Owner | undefined {
  if (!value || typeof value !== "object") return;
  const {name,ownerId} = value as Partial<Owner>;
  if (typeof name !== "string" || !/^[a-z0-9_][a-z0-9_.]{0,29}$/.test(name)) return;
  if (typeof ownerId !== "string" || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(ownerId)) return;
  return {name,ownerId};
}

export function sessionCookie(headers: Headers) {
  const cookie = headers.getSetCookie().find(value=>value.startsWith(cookieName+"="));
  if (!cookie) return;
  const token = cookie.split(";",1)[0].slice(cookieName.length+1);
  if (!tokenPattern.test(token)) return;
  return {
    name:cookieName, value:token, httpOnly:true, sameSite:"lax" as const, path:"/",
    secure:process.env.NODE_ENV==="production" || /;\s*secure(?:;|$)/i.test(cookie),
    maxAge:14*24*60*60
  };
}

export function authRequest(action:"register"|"login"|"me"|"logout", token?:string, credentials?:Credentials, clientIp?:string) {
  const base = process.env.API_BASE_URL || "http://127.0.0.1:8080";
  const headers = new Headers();
  if (token && tokenPattern.test(token)) headers.set("Cookie",cookieName+"="+token);
  if (action !== "me") {
    headers.set("Content-Type","application/json");
    headers.set("X-Harzha","auth");
    if (clientIp) headers.set("X-Harzha-Client-IP",clientIp);
  }
  return fetch(base+"/api/v1/auth/"+action, {
    method:action==="me"?"GET":"POST", headers,
    body:action==="me"?undefined:JSON.stringify(credentials??{}),
    cache:"no-store", redirect:"error", signal:AbortSignal.timeout(10000)
  });
}
