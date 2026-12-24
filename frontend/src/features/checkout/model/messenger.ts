export type Messenger = "whatsapp" | "telegram";

export function createMessengerLink(channel: Messenger, contact: string, message: string): string | null {
  const clean = channel === "whatsapp" ? contact.replace(/[+\s()-]/g, "") : contact.trim().replace(/^@/, "");
  const valid = channel === "whatsapp" ? /^[1-9]\d{6,14}$/.test(clean) : /^[A-Za-z0-9_]{5,32}$/.test(clean);
  if (!valid || !message.trim()) return null;

  const base = channel === "whatsapp" ? `https://wa.me/${clean}` : `https://t.me/${clean}`;
  const link = `${base}?text=${encodeURIComponent(message)}`;
  return link.length <= 1800 ? link : null;
}
