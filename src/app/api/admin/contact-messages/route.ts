import { NextResponse } from "next/server";
import { z } from "zod";
import { isStaffAuthenticated } from "@/lib/staff-auth";
import { saveContactMessage, updateContactMessageEmail } from "@/lib/contact-store";

const addSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.union([z.email(), z.literal("")]).optional(),
  message: z.string().trim().min(1).max(10000),
});

const patchSchema = z.object({
  id: z.string().min(1),
  email: z.union([z.email(), z.literal("")]),
});

/** Staff-only: add a message that arrived another way (e.g. by email to hello@) to the contact messages list. */
export async function POST(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = addSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const saved = await saveContactMessage({
      name: parsed.data.name,
      email: parsed.data.email ?? "",
      message: parsed.data.message,
      marketingOptIn: false,
    });
    return NextResponse.json({ status: "ok", id: saved.id });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not save the message" }, { status: 502 });
  }
}

/** Staff-only: correct a saved contact message's sender email address. */
export async function PATCH(request: Request) {
  if (!(await isStaffAuthenticated())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const parsed = patchSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request", issues: parsed.error.issues }, { status: 400 });
  }
  try {
    const ok = await updateContactMessageEmail(parsed.data.id, parsed.data.email);
    if (!ok) return NextResponse.json({ error: "Message not found" }, { status: 404 });
    return NextResponse.json({ status: "ok" });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : "Could not update the message" }, { status: 502 });
  }
}
