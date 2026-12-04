"use client";

import { useState } from "react";

export function LoginLinkButton({ email }: { email: string }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [url, setUrl] = useState<string | null>(null);

  async function run() {
    setBusy(true);
    setMsg(null);
    try {
      const res = await fetch("/api/admin/login-link", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (res.ok && data.url) {
        setUrl(data.url);
        await navigator.clipboard.writeText(data.url).catch(() => {});
        setMsg("Copied — open in an incognito window to test");
      } else {
        setMsg(data.error ?? "Couldn't create link");
      }
    } catch {
      setMsg("Network error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <button
        type="button"
        onClick={run}
        disabled={busy}
        className="text-xs font-medium text-navy underline underline-offset-2 hover:text-lobster disabled:opacity-50"
      >
        {busy ? "Generating…" : "Copy login link"}
      </button>
      {msg && <span className="ml-2 text-xs text-text-light">{msg}</span>}
      {url && <p className="mt-1 break-all text-[10px] text-text-light">{url}</p>}
    </div>
  );
}
