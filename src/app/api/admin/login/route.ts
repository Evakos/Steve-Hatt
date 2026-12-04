import { NextResponse } from "next/server";
import { getServerEnv } from "@/lib/env";
import {
  verifyAdminCredentials,
  createSessionCookieValue,
  STAFF_COOKIE_NAME,
  STAFF_SESSION_TTL_MS,
  type AdminSession,
} from "@/lib/staff-auth";
import { recordAdminLogin } from "@/lib/admin-stats";

export async function POST(request: Request) {
  const { email, password } = await request.json().catch(() => ({ email: "", password: "" }));
  const pwd = typeof password === "string" ? password : "";
  const mail = typeof email === "string" ? email.trim() : "";

  let session: AdminSession | null = null;
  if (mail) {
    // Per-user login (owners/staff from ADMIN_USERS).
    session = verifyAdminCredentials(mail, pwd);
  } else if (pwd === getServerEnv().STAFF_PASSWORD) {
    // Legacy shop login (password only) - staff role, cannot refund.
    session = { email: "shop", name: "Shop", role: "staff" };
  }

  if (!session) {
    return NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
  }

  await recordAdminLogin(session.email);
  const response = NextResponse.json({ ok: true, role: session.role });
  response.cookies.set(STAFF_COOKIE_NAME, createSessionCookieValue(session), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: STAFF_SESSION_TTL_MS / 1000,
  });
  return response;
}
