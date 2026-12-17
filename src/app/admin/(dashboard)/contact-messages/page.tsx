import { getContactMessages } from "@/lib/contact-store";
import { Trash2, MailCheck, AlertCircle, ChevronDown } from "lucide-react";

async function getMessages() {
  try {
    return await getContactMessages();
  } catch (error) {
    console.error("Failed to fetch contact messages:", error);
    throw error;
  }
}

export default async function ContactMessagesPage() {
  let messages: Awaited<ReturnType<typeof getMessages>> = [];
  let error: Error | null = null;

  try {
    messages = await getMessages();
  } catch (e) {
    error = e instanceof Error ? e : new Error(String(e));
  }

  return (
    <div>
      <h1 className="font-serif text-2xl font-bold text-navy">Contact Messages</h1>
      <p className="mt-1 text-sm text-text-light">
        Messages submitted via the contact form. They are also emailed to the notification addresses. Click a row to open it.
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
        <div className="mt-4 divide-y divide-border overflow-hidden border border-border bg-white shadow-sm" style={{ borderRadius: "12px" }}>
          {messages.map((msg) => (
            <details key={msg.id} className="group">
              <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 transition-colors hover:bg-cream [&::-webkit-details-marker]:hidden">
                {!msg.read && <span className="h-2 w-2 shrink-0 rounded-full bg-lobster" aria-label="Unread" />}
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                    <span className="font-medium text-navy">{msg.name}</span>
                    {msg.email && <span className="break-all text-xs text-text-light">{msg.email}</span>}
                    {!msg.read && (
                      <span className="bg-lobster px-1.5 py-0.5 text-[10px] text-white" style={{ borderRadius: "999px" }}>
                        Unread
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-text-light">{msg.message}</span>
                </span>
                <span className="shrink-0 text-right text-xs text-text-light">
                  {new Date(msg.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })}
                </span>
                <ChevronDown className="h-4 w-4 shrink-0 text-text-light transition-transform group-open:rotate-180" />
              </summary>
              <div className="border-t border-border bg-cream px-4 py-4">
                <p className="whitespace-pre-wrap text-sm text-text">{msg.message}</p>
                <div className="mt-4 flex flex-wrap items-center gap-2">
                  {!msg.read && (
                    <form action="/admin/contact-messages/read" method="POST">
                      <input type="hidden" name="id" value={msg.id} />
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
                    <input type="hidden" name="id" value={msg.id} />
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
            </details>
          ))}
        </div>
      )}
    </div>
  );
}
