import { redirect } from "next/navigation";
import { getServerEnv } from "@/lib/env";
import { getAdminSession } from "@/lib/staff-auth";
import { LoginLinkButton } from "./login-link-button";
import { getAdminLastLogins } from "@/lib/admin-stats";
import { ShieldCheck, Users } from "lucide-react";

interface Row {
  email: string;
  name: string;
  role: string;
}

function adminUsers(): Row[] {
  const raw = getServerEnv().ADMIN_USERS;
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((u) => u && typeof (u as Row).email === "string")
      .map((u) => ({
        email: (u as Row).email,
        name: (u as Row).name || (u as Row).email,
        role: (u as Row).role === "owner" || (u as Row).role === "super_admin" ? (u as Row).role : "staff",
      }));
  } catch {
    return [];
  }
}

export default async function StaffRolesPage() {
  const session = await getAdminSession();
  if (session?.role !== "super_admin") redirect("/admin/orders");
  const users = adminUsers();
  const lastLogins = await getAdminLastLogins();
  const ssoOwners = (getServerEnv().SHOP_SSO_OWNER_USERS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  return (
    <div className="max-w-3xl">
      <div className="flex items-center gap-2">
        <Users className="h-6 w-6 text-navy" />
        <h1 className="font-serif text-2xl font-bold text-navy">Staff &amp; Roles</h1>
      </div>
      <p className="mt-1 text-sm text-text-light">
        <strong className="text-navy">Owner</strong> can issue refunds; <strong className="text-navy">Staff</strong> can do
        everything else but can&apos;t refund.
      </p>

      {session && (
        <div className="mt-4 flex items-center gap-2 rounded-lg border border-border bg-white p-4 shadow-sm">
          <ShieldCheck className="h-5 w-5 text-teal" />
          <p className="text-sm text-navy">
            Signed in as <strong>{session.name}</strong> ({session.email}), role{" "}
            <strong className="uppercase">{session.role}</strong>
          </p>
        </div>
      )}

      <h2 className="mt-6 text-xs font-semibold tracking-wider text-text-light uppercase">Admin logins</h2>
      <div className="mt-2 overflow-x-auto rounded-xl border border-border bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-[11px] tracking-wider text-text-light uppercase">
              <th className="px-3 py-2">Name</th>
              <th className="px-3 py-2">Email</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2">Last sign-in</th>
            </tr>
          </thead>
          <tbody>
            {users.length === 0 ? (
              <tr>
                <td className="px-3 py-3 text-text-light" colSpan={4}>
                  No individual admin logins configured. (Shared staff password still works as staff.)
                </td>
              </tr>
            ) : (
              users.map((u) => (
                <tr key={u.email} className="border-b border-border last:border-0">
                  <td className="px-3 py-2 text-navy">{u.name}</td>
                  <td className="px-3 py-2 break-all text-text-light">{u.email}</td>
                  <td className="px-3 py-2">
                    <span
                      className={`px-2 py-0.5 text-[10px] font-semibold uppercase ${u.role === "owner" ? "bg-teal text-white" : "bg-navy/80 text-white"}`}
                      style={{ borderRadius: "999px" }}
                    >
                      {u.role}
                    </span>
                    {session?.role === "super_admin" && (
                      <div className="mt-1">
                        <LoginLinkButton email={u.email} />
                      </div>
                    )}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-text-light">
                    {lastLogins[u.email.toLowerCase()]
                      ? new Date(lastLogins[u.email.toLowerCase()]).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" })
                      : "—"}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <h2 className="mt-6 text-xs font-semibold tracking-wider text-text-light uppercase">WordPress SSO owners</h2>
      <p className="mt-1 text-xs text-text-light">
        WordPress users (username or email) who are treated as <strong>owner</strong> when they sign in via the Shop
        Admin link in wp-admin.
      </p>
      <div className="mt-2 rounded-lg border border-border bg-white p-4 text-sm text-navy shadow-sm">
        {ssoOwners.length === 0 ? (
          <span className="text-text-light">None configured.</span>
        ) : (
          <ul className="list-disc space-y-1 pl-5">
            {ssoOwners.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ul>
        )}
      </div>

      <p className="mt-6 text-xs text-text-light">
        Roles are configured in the <code>ADMIN_USERS</code> and <code>SHOP_SSO_OWNER_USERS</code> settings. For live
        role sync straight from WordPress, we&apos;d read WP users (needs a WP application password) or have the SSO token
        include the WP role.
      </p>
    </div>
  );
}
