import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/staff-auth";
import { markOrdersSeen } from "@/lib/admin-seen";

export async function POST() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  await markOrdersSeen(session.email ?? "shop@stevehattfishmongers.co.uk");
  return NextResponse.json({ ok: true });
}
