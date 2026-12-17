import { kv } from "@vercel/kv";

const KEY = "contact:messages";

export interface ContactMessage {
  id: string;
  name: string;
  email: string;
  message: string;
  marketingOptIn: boolean;
  createdAt: string;
  read: boolean;
}

export async function saveContactMessage(message: Omit<ContactMessage, "id" | "createdAt" | "read">): Promise<ContactMessage> {
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const fullMessage: ContactMessage = { 
    ...message, 
    marketingOptIn: message.marketingOptIn ?? false,
    id, 
    createdAt, 
    read: false 
  };

  const existing = (await kv.get<ContactMessage[]>(KEY)) ?? [];
  existing.unshift(fullMessage);
  await kv.set(KEY, existing.slice(0, 500));
  return fullMessage;
}

export async function getContactMessages(): Promise<ContactMessage[]> {
  return (await kv.get<ContactMessage[]>(KEY)) ?? [];
}

export async function markContactRead(id: string): Promise<void> {
  const messages = await getContactMessages();
  const updated = messages.map((m) => (m.id === id ? { ...m, read: true } : m));
  await kv.set(KEY, updated);
}

export async function deleteContactMessage(id: string): Promise<void> {
  const messages = await getContactMessages();
  const updated = messages.filter((m) => m.id !== id);
  await kv.set(KEY, updated);
}
/** Set or correct the sender's email address on a saved contact message. */
export async function updateContactMessageEmail(id: string, email: string): Promise<boolean> {
  const messages = await getContactMessages();
  let found = false;
  const updated = messages.map((m) => {
    if (m.id !== id) return m;
    found = true;
    return { ...m, email };
  });
  if (found) await kv.set(KEY, updated);
  return found;
}
