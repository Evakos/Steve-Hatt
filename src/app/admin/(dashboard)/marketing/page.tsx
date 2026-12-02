import { getResendContacts, type ResendContactRow } from "@/lib/resend-contacts";
import { AlertCircle, Download } from "lucide-react";

export default async function MarketingPage() {
  let contacts: ResendContactRow[] = [];
  let error: Error | null = null;

  try {
    contacts = await getResendContacts();
  } catch (e) {
    error = e instanceof Error ? e : new Error(String(e));
  }

  const unsubscribed = contacts.filter((c) => c.unsubscribed).length;

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-serif text-2xl font-bold text-navy">Marketing List</h1>
          <p className="mt-1 text-sm text-text-light">
            Contacts in the Resend audience. Campaigns sent from Resend handle unsubscribe automatically.
          </p>
        </div>
        <a
          href="/api/admin/marketing/export"
          className="inline-flex items-center gap-2 bg-navy px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-navy/90"
          style={{ borderRadius: "6px" }}
        >
          <Download className="h-4 w-4" />
          Export CSV
        </a>
      </div>

      {error && (
        <div className="mt-4 flex items-start gap-3 border border-red-200 bg-red-50 p-4 text-sm text-red-800" style={{ borderRadius: "8px" }}>
          <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
          <div>
            <p className="font-medium">Failed to load the marketing list from Resend</p>
            <p className="mt-1 font-mono text-xs">{error.message}</p>
          </div>
        </div>
      )}

      {contacts.length === 0 && !error ? (
        <p className="mt-4 text-sm text-text-light">No contacts in the Resend audience yet.</p>
      ) : (
        <div className="mt-4 overflow-x-auto border border-border bg-white shadow-sm" style={{ borderRadius: "12px" }}>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-[11px] tracking-wider text-text-light uppercase">
                <th className="px-3 py-2">Email</th>
                <th className="px-3 py-2">Name</th>
                <th className="px-3 py-2">Added</th>
                <th className="px-3 py-2">Status</th>
              </tr>
            </thead>
            <tbody>
              {contacts.map((c) => (
                <tr key={c.email} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 break-all text-navy">{c.email}</td>
                  <td className="px-3 py-2 text-text-light">
                    {[c.firstName, c.lastName].filter(Boolean).join(" ") || "—"}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-text-light">
                    {c.createdAt ? new Date(c.createdAt).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—"}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    {c.unsubscribed ? (
                      <span className="bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-700 uppercase" style={{ borderRadius: "999px" }}>
                        Unsubscribed
                      </span>
                    ) : (
                      <span className="bg-teal/15 px-2 py-0.5 text-[10px] font-semibold text-teal uppercase" style={{ borderRadius: "999px" }}>
                        Subscribed
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-3 text-xs text-text-light">
        {contacts.length} contact{contacts.length === 1 ? "" : "s"}
        {unsubscribed > 0 ? ` · ${unsubscribed} unsubscribed` : ""}.
      </p>
    </div>
  );
}
