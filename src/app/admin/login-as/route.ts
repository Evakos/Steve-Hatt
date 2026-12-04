import { NextResponse } from "next/server";
import {
  verifyLoginLink,
  findAdminUser,
  createSessionCookieValue,
  STAFF_COOKIE_NAME,
  STAFF_SESSION_TTL_MS,
} from "@/lib/staff-auth";
import { recordAdminLogin } from "@/lib/admin-stats";

/** Signs a known admin in from a super-admin-generated link (no password). */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const email = url.searchParams.get("e") ?? "";
  const exp = Number(url.searchParams.get("exp") ?? "0");
  const sig = url.searchParams.get("sig") ?? "";

  if (!email || !verifyLoginLink(email, exp, sig)) {
    return NextResponse.redirect(new URL("/admin/login", url.origin));
  }
  const user = findAdminUser(email);
  if (!user) return NextResponse.redirect(new URL("/admin/login", url.origin));

  await recordAdminLogin(user.email);
  const response = NextResponse.redirect(new URL("/admin/orders", url.origin));
  response.cookies.set(STAFF_COOKIE_NAME, createSessionCookieValue(user), {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    path: "/",
    maxAge: STAFF_SESSION_TTL_MS / 1000,
  });
  return response;
}
