import { NextResponse } from "next/server";
import { getAdminSession, findAdminUser, createLoginLink } from "@/lib/staff-auth";

/** Super-admin only: generate a one-click sign-in link for a configured admin (e.g. Tony). */
export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session || session.role !== "super_admin") {
    return NextResponse.json({ error: "Only a super admin can create login links." }, { status: 403 });
  }
  const { email } = await request.json().catch(() => ({ email: "" }));
  const user = findAdminUser(String(email || ""));
  if (!user) return NextResponse.json({ error: "Unknown admin email" }, { status: 404 });
  const url = new URL(createLoginLink(user.email), new URL(request.url).origin).toString();
  return NextResponse.json({ url });
}
