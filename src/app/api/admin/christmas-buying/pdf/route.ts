import { NextResponse } from "next/server";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { loadChristmasBuyingList, parseYear } from "@/lib/christmas-buying";
import { buildChristmasBuyingPdf } from "@/lib/christmas-buying-pdf";

export const dynamic = "force-dynamic";

/** Downloads the Christmas buying list as a PDF. Staff-only. */
export async function GET(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const year = parseYear(new URL(request.url).searchParams.get("year") ?? undefined);
  const list = await loadChristmasBuyingList(year);
  if (list.loadError) {
    return NextResponse.json({ error: list.loadError }, { status: 502 });
  }
  const pdf = await buildChristmasBuyingPdf(list);
  return new NextResponse(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="christmas-buying-list-${year}.pdf"`,
      "Cache-Control": "no-store",
    },
  });
}
