import "server-only";
import { sendEmail } from "./send";
import { COLORS, SITE_URL, emailShell, emailHeading, emailButton } from "./layout";
import { getNotificationEmails } from "@/lib/site-settings";

const FROM_ADDRESS = "orders@stevehattfishmongers.co.uk";

export interface SummaryOrder {
  number: string;
  time: string;
  fulfilment: "delivery" | "collection";
  customer: string;
  phone?: string;
  total: string;
  items: number;
  isChristmas: boolean;
}

export interface SummaryGroup {
  label: string;
  orders: SummaryOrder[];
}

function rowHtml(o: SummaryOrder): string {
  return `
    <tr>
      <td style="padding:8px 6px;border-bottom:1px solid ${COLORS.border};vertical-align:top;">
        <strong style="color:${COLORS.navy};">#${o.number}</strong>${o.isChristmas ? ` <span style="background:${COLORS.teal};color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:999px;text-transform:uppercase;">Christmas</span>` : ""}
        <div style="font-size:12px;color:${COLORS.textLight};margin-top:2px;">${o.time}</div>
      </td>
      <td style="padding:8px 6px;border-bottom:1px solid ${COLORS.border};vertical-align:top;">
        <div style="font-weight:600;color:${COLORS.navy};">${o.customer}</div>
        <div style="font-size:12px;color:${COLORS.textLight};margin-top:2px;">${o.items} item${o.items === 1 ? "" : "s"}${o.phone ? ` &middot; ${o.phone}` : ""}</div>
      </td>
      <td style="padding:8px 6px;border-bottom:1px solid ${COLORS.border};vertical-align:top;text-align:right;white-space:nowrap;">
        <span style="background:${o.fulfilment === "delivery" ? COLORS.lobster : COLORS.ocean};color:#fff;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;text-transform:uppercase;">${o.fulfilment === "delivery" ? "Delivery" : "Collection"}</span>
        <div style="font-weight:600;color:${COLORS.navy};margin-top:4px;">&pound;${o.total}</div>
      </td>
    </tr>`;
}

/** Daily digest of orders due today / this week, for staff. `overdue` lists past-dated orders that
 * still aren't marked complete (a "was this delivered/collected?" prompt). `to` overrides the
 * saved notification addresses (used for a one-off test send). */
export async function sendDailyOrderSummary(input: { to?: string | string[]; groups: SummaryGroup[]; overdue?: SummaryOrder[]; dateLabel: string }): Promise<void> {
  const to = input.to ?? (await getNotificationEmails());
  const overdue = input.overdue ?? [];
  const total = input.groups.reduce((n, g) => n + g.orders.length, 0);

  const overdueSection =
    overdue.length > 0
      ? `
        <div style="background:${COLORS.lobsterLight};border:1px solid ${COLORS.lobster}55;border-radius:6px;padding:14px 16px;margin:0 0 20px;">
          <h2 style="margin:0 0 4px;font-family:Georgia, serif;font-size:16px;font-weight:700;color:${COLORS.navy};">Overdue — please confirm (${overdue.length})</h2>
          <p style="margin:0 0 8px;font-size:12px;color:${COLORS.navy};">These due dates have passed but the order isn't marked complete. Check each was delivered/collected, then mark it complete in the admin.</p>
          <table style="width:100%;border-collapse:collapse;font-size:13px;"><tbody>${overdue.map(rowHtml).join("")}</tbody></table>
        </div>`
      : "";

  const sections = input.groups
    .filter((g) => g.orders.length > 0)
    .map(
      (g) => `
        <h2 style="margin:24px 0 8px;font-family:Georgia, serif;font-size:16px;font-weight:700;color:${COLORS.navy};">${g.label} <span style="color:${COLORS.textLight};font-weight:500;">(${g.orders.length})</span></h2>
        <table style="width:100%;border-collapse:collapse;font-size:13px;"><tbody>${g.orders.map(rowHtml).join("")}</tbody></table>`
    )
    .join("");

  const empty = total === 0 && overdue.length === 0 ? `<p style="margin:0 0 16px;color:${COLORS.textLight};">No orders due in the next 7 days.</p>` : "";

  const html = await emailShell(
    `
    ${emailHeading("Daily order summary")}
    <p style="margin:0 0 4px;">${input.dateLabel}</p>
    <p style="margin:0 0 12px;color:${COLORS.textLight};">${total} order${total === 1 ? "" : "s"} due in the next 7 days${overdue.length ? ` &middot; ${overdue.length} overdue` : ""}.</p>
    ${overdueSection}
    ${empty}
    ${sections}
    ${emailButton(`${SITE_URL}/admin/orders`, "Open admin orders")}
  `,
    "staff"
  );

  await sendEmail({
    from: FROM_ADDRESS,
    to,
    subject: `Daily orders summary – ${input.dateLabel}`,
    html,
  });
}
