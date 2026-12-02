import { NextResponse } from "next/server";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { getMarketingContacts } from "@/lib/marketing-list";

function csvCell(value: string): string {
  const s = value ?? "";
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** Downloads the opted-in marketing list as a CSV. Staff-only. */
export async function GET() {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const contacts = await getMarketingContacts();
  const rows: string[][] = [["email", "source", "opted_in_at"], ...contacts.map((c) => [c.email, c.source, c.optedInAt])];
  const csv = rows.map((r) => r.map(csvCell).join(",")).join("\r\n");

  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="marketing-contacts-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
