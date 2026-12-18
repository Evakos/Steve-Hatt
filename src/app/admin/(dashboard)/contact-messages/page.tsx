import Link from "next/link";
import { getContactMessages } from "@/lib/contact-store";
import { Trash2, MailCheck, AlertCircle } from "lucide-react";

async function getMessages() {
  try {
    return await getContactMessages();
  } catch (error) {
    console.error("Failed to fetch contact messages:", error);
    throw error;
  }
}

const formatDate = (iso: string) => new Date(iso).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });

export default async function ContactMessagesPage({ searchParams }: { searchParams: Promise<{ id?: string | string[] }> }) {
  let messages: Awaited<ReturnType<typeof getMessages>> = [];
  let error: Error | null = null;

  try {
    messages = await getMessages();
  } catch (e) {
    error = e instanceof Error ? e : new Error(String(e));
  }

  const params = await searchParams;
  const selectedId = Array.isArray(params.id) ? params.id[0] : params.id;
  const selected = messages.find((m) => m.id === selectedId) ?? messages[0] ?? null;

  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-navy">Contact Messages</h1>
      <p className="mt-1 text-sm text-text-light">
        Messages submitted via the contact form. They are also emailed to the notification addresses.
      </p>

      {error && (
        <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800" style={{ borderRadius: "8px" }}>
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Failed to load messages</p>
            <p className="mt-1 font-mono text-xs">{error.message}</p>
          </div>
        </div>
      )}

      {messages.length === 0 && !error ? (
        <p className="mt-4 text-sm text-text-light">No contact messages yet.</p>
      ) : (
        <div className="mt-4 grid items-start gap-4 lg:grid-cols-[minmax(280px,360px)_1fr]">
          <div className="overflow-hidden border border-border bg-white shadow-sm" style={{ borderRadius: "12px" }}>
            <div className="flex items-center justify-between border-b border-border bg-cream px-4 py-2.5">
              <span className="text-xs font-semibold tracking-wider text-text-light uppercase">Inbox</span>
              <span className="text-xs text-text-light">
                {messages.length} message{messages.length === 1 ? "" : "s"}
              </span>
            </div>
            <div className="divide-y divide-border">
              {messages.map((msg) => {
                const active = selected?.id === msg.id;
                return (
                  <Link
                    key={msg.id}
                    href={`/admin/contact-messages?id=${encodeURIComponent(msg.id)}`}
                    aria-current={active ? "true" : undefined}
                    className={`block border-l-4 px-4 py-3 transition-colors ${active ? "border-lobster bg-cream" : "border-transparent hover:bg-cream"}`}
                  >
                    <div className="flex items-baseline gap-2">
                      {!msg.read && <span className="h-2 w-2 shrink-0 self-center rounded-full bg-lobster" aria-label="Unread" />}
                      <span className={`min-w-0 flex-1 truncate text-sm ${msg.read ? "text-navy" : "font-semibold text-navy"}`}>{msg.name || msg.email || "(no name)"}</span>
                      <span className="shrink-0 text-[11px] text-text-light">{formatDate(msg.createdAt)}</span>
                    </div>
                    {msg.email && <p className="mt-0.5 truncate text-xs text-text-light">{msg.email}</p>}
                    <p className="mt-1 line-clamp-2 text-xs text-text-light">{msg.message}</p>
                  </Link>
                );
              })}
            </div>
          </div>

          <div className="min-h-[320px] overflow-hidden border border-border bg-white shadow-sm" style={{ borderRadius: "12px" }}>
            {selected ? (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-border px-5 py-4">
                  <div className="min-w-0">
                    <h2 className="font-serif text-lg font-bold text-navy">{selected.name || "(no name)"}</h2>
                    {selected.email ? (
                      <a href={`mailto:${selected.email}`} className="text-sm text-text-light transition-colors hover:text-navy">
                        {selected.email}
                      </a>
                    ) : (
                      <span className="text-xs text-text-light">No email address recorded</span>
                    )}
                    <p className="mt-1 text-xs text-text-light">
                      {formatDate(selected.createdAt)}
                      {selected.marketingOptIn && " · Opted in to marketing"}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {!selected.read && (
                      <form action="/admin/contact-messages/read" method="POST">
                        <input type="hidden" name="id" value={selected.id} />
                        <button
                          type="submit"
                          className="inline-flex items-center gap-1.5 border border-border bg-white px-3 py-1.5 text-xs font-medium text-navy transition-colors hover:bg-cream"
                          style={{ borderRadius: "6px" }}
                        >
                          <MailCheck className="h-4 w-4" />
                          Mark read
                        </button>
                      </form>
                    )}
                    <form action="/admin/contact-messages/delete" method="POST">
                      <input type="hidden" name="id" value={selected.id} />
                      <button
                        type="submit"
                        className="inline-flex items-center gap-1.5 border border-border bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition-colors hover:bg-red-50"
                        style={{ borderRadius: "6px" }}
                      >
                        <Trash2 className="h-4 w-4" />
                        Delete
                      </button>
                    </form>
                  </div>
                </div>
                <div className="px-5 py-5">
                  <p className="whitespace-pre-wrap text-sm leading-relaxed text-text">{selected.message}</p>
                </div>
              </>
            ) : (
              <p className="p-6 text-sm text-text-light">Select a message to read.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
