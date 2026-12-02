import { NextResponse } from "next/server";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getResendContacts } from "@/lib/resend-contacts";

function csvCell(value: string): string {
  const s = value ?? "";
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Downloads the Resend marketing audience as a CSV. Staff-only. */
export async function GET() {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contacts = await getResendContacts();
  const rows: string[][] = [
    ["email", "first_name", "last_name", "added", "unsubscribed"],
    ...contacts.map((c) => [c.email, c.firstName ?? "", c.lastName ?? "", c.createdAt ?? "", String(c.unsubscribed)]),
  ];
  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="marketing-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
