export type Messenger = "whatsapp" | "telegram";

function chatAddress(channel: Messenger, contact: string): string | null {
  if (channel === "whatsapp") {
    const digits = contact.replace(/[+\s()-]/g, "");
    return /^[1-9]\d{6,14}$/.test(digits) ? `https://wa.me/${digits}` : null;
  }
  const name = contact.trim().replace(/^@/, "");
  return /^[A-Za-z0-9_]{5,32}$/.test(name) ? `https://t.me/${name}` : null;
}

export function createMessengerLink(channel: Messenger, contact: string, message: string): string | null {
  const base = chatAddress(channel, contact);
  if (!base || !message.trim()) return null;
  const link = `${base}?text=${encodeURIComponent(message)}`;
  return link.length <= 1800 ? link : null;
}

export function orderLinks(message: string, contacts: { whatsappPhone?: string; telegramUsername?: string }) {
  const links: Partial<Record<Messenger | "whatsappChat" | "telegramChat", string>> = {};
  for (const channel of ["whatsapp", "telegram"] as const) {
    const contact = channel === "whatsapp" ? contacts.whatsappPhone : contacts.telegramUsername;
    if (!contact) continue;
    const chat = chatAddress(channel, contact);
    if (!chat) continue;
    const link = createMessengerLink(channel, contact, message);
    if (link) links[channel] = link;
    else links[`${channel}Chat`] = chat;
  }
  return links;
}
