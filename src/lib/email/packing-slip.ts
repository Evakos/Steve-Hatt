import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import { SLIP_LOGO_DATA_URL } from "./slip-logo";
import type { AdminNewOrderNotificationInput } from "./send-order-confirmation";

const NAVY = rgb(0.141, 0.18, 0.404);
const TEXT = rgb(0.067, 0.067, 0.067);
const MUTED = rgb(0.4, 0.4, 0.4);
const RULE = rgb(0.9, 0.9, 0.9);
const PAGE_W = 595.28;
const PAGE_H = 841.89;
const LEFT_MARGIN = 68; // leaves a punched-binding gutter on the left
const RIGHT_MARGIN = 40;
const TOP_MARGIN = 40;
const BOTTOM_MARGIN = 40;

function wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      line = candidate;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length ? lines : [""];
}

function dataUrlToBytes(dataUrl: string): Buffer {
  const base64 = dataUrl.split(",", 2)[1];
  return Buffer.from(base64, "base64");
}

/**
 * Builds the warehouse packing slip for a new order as a PDF (A4), attached to the staff
 * new-order notification. Mirrors the print slip on the admin orders page: customer, fulfilment,
 * slot, items with prep/weight, and totals.
 */
export async function buildPackingSlipPdf(input: AdminNewOrderNotificationInput): Promise<Buffer> {
  const { orderNumber, customerName, customerEmail, customerPhone, fulfilmentType, slotLabel, deliveryAddress, repriced, paidInFull, depositAmount } = input;
  const isPaidInFull = paidInFull === true;
  const deposit = depositAmount ?? 0;
  const hasDeposit = !isPaidInFull && deposit > 0;

  const doc = await PDFDocument.create();
  doc.setTitle(`Packing slip - order #${orderNumber}`);
  doc.setAuthor("Steve Hatt Fishmongers");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page: PDFPage = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - TOP_MARGIN;
  const contentW = PAGE_W - LEFT_MARGIN - RIGHT_MARGIN;
  const contentRight = PAGE_W - RIGHT_MARGIN;

  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_MARGIN) {
      page = doc.addPage([PAGE_W, PAGE_H]);
      y = PAGE_H - TOP_MARGIN;
    }
  };

  const text = (value: string, x: number, size: number, font: PDFFont, color = TEXT) => {
    page.drawText(value, { x, y: y - size, size, font, color });
  };

  const rightText = (value: string, right: number, size: number, font: PDFFont, color = TEXT) => {
    page.drawText(value, { x: right - font.widthOfTextAtSize(value, size), y: y - size, size, font, color });
  };

  const rule = (color = RULE, thickness = 1, gap = 12) => {
    page.drawLine({ start: { x: LEFT_MARGIN, y }, end: { x: contentRight, y }, thickness, color });
    y -= gap;
  };

  const sectionTitle = (title: string) => {
    ensureSpace(36);
    y -= 4;
    text(title.toUpperCase(), LEFT_MARGIN, 9, bold, MUTED);
    y -= 14;
    rule(RULE, 1, 14);
  };

  const paragraph = (value: string, size = 11, font = regular, color = TEXT, lineGap = 5) => {
    for (const line of wrap(value, font, size, contentW)) {
      ensureSpace(size + lineGap);
      text(line, LEFT_MARGIN, size, font, color);
      y -= size + lineGap;
    }
  };

  // Header: logo, tagline, address
  const center = (value: string, size: number, font: PDFFont, color = TEXT, gap = 4) => {
    const width = font.widthOfTextAtSize(value, size);
    page.drawText(value, { x: LEFT_MARGIN + (contentW - width) / 2, y: y - size, size, font, color });
    y -= size + gap;
  };

  try {
    const logo = await doc.embedPng(dataUrlToBytes(SLIP_LOGO_DATA_URL));
    const logoWidth = 118;
    const logoHeight = (logo.height / logo.width) * logoWidth;
    page.drawImage(logo, { x: LEFT_MARGIN + (contentW - logoWidth) / 2, y: y - logoHeight, width: logoWidth, height: logoHeight });
    y -= logoHeight + 10;
  } catch (err) {
    console.error("Could not embed logo on packing slip", err);
    center("Steve Hatt Fishmongers", 20, bold, NAVY, 6);
  }
  center("E S T .  1 8 9 5", 8, bold, MUTED, 9);
  center("88-89 Essex Road, Islington, London N1 8LU  |  Tel: 020 7226 3963", 9, regular, MUTED, 4);
  y -= 4;
  rule(NAVY, 2, 14);

  // Order summary
  const fulfilmentLabel = fulfilmentType === "delivery" ? "DELIVERY" : "COLLECTION";
  text(`Order #${orderNumber}`, LEFT_MARGIN, 16, bold, TEXT);
  rightText(fulfilmentLabel, contentRight, 12, bold, NAVY);
  y -= 18;
  if (repriced.isChristmas) {
    rightText("CHRISTMAS ORDER", contentRight, 9, bold, MUTED);
  }
  paragraph(`When: ${slotLabel}`, 12, bold);
  y -= 6;

  // Customer
  sectionTitle("Customer");
  paragraph(customerName, 11, bold, TEXT, 5);
  paragraph(customerEmail, 10, regular, TEXT, 5);
  if (customerPhone) paragraph(customerPhone, 10, regular, TEXT, 5);
  if (fulfilmentType === "delivery" && deliveryAddress) {
    y -= 3;
    paragraph("DELIVER TO", 9, bold, MUTED);
    for (const line of [...deliveryAddress.lines, deliveryAddress.postcode].filter(Boolean)) {
      paragraph(line, 10);
    }
  } else {
    paragraph("Click & collect", 10, regular, MUTED);
  }
  y -= 6;

  // Items
  sectionTitle(`Items (${repriced.lineItems.length})`);
  const qtyX = LEFT_MARGIN;
  const itemX = LEFT_MARGIN + 40;
  const totalRight = contentRight;
  const itemMaxW = contentW - 40 - 90;
  ensureSpace(18);
  text("QTY", qtyX, 8, bold, MUTED);
  text("ITEM", itemX, 8, bold, MUTED);
  rightText("TOTAL", totalRight, 8, bold, MUTED);
  y -= 16;

  for (const item of repriced.lineItems) {
    const nameLines = wrap(item.productName, bold, 11, itemMaxW);
    const detail = [
      item.preparation ? `Prep: ${item.preparation}` : "",
      item.weight ? `Weight: ${item.weight}kg` : "",
    ]
      .filter(Boolean)
      .join("  |  ");
    const detailLines = detail ? wrap(detail, regular, 9, itemMaxW) : [];
    ensureSpace(nameLines.length * 15 + detailLines.length * 12 + 12);
    text(`${item.quantity}x`, qtyX, 11, bold);
    rightText(`£${item.lineTotal.toFixed(2)}`, totalRight, 11, bold);
    for (const line of nameLines) {
      text(line, itemX, 11, bold);
      y -= 14;
    }
    y -= 1;
    for (const line of detailLines) {
      text(line, itemX, 9, regular, MUTED);
      y -= 11;
    }
    y -= 6;
    page.drawLine({ start: { x: LEFT_MARGIN, y: y + 3 }, end: { x: contentRight, y: y + 3 }, thickness: 0.5, color: RULE });
    y -= 8;
  }

  // Totals
  y -= 6;
  const totalRow = (label: string, value: string, font = regular, color = TEXT) => {
    ensureSpace(17);
    text(label, contentRight - 235, 10, font, color);
    rightText(value, totalRight, 10, font, color);
    y -= 17;
  };
  totalRow("Subtotal", `£${repriced.subtotal.toFixed(2)}`);
  totalRow("Delivery", `£${repriced.deliveryFee.toFixed(2)}`);
  if (isPaidInFull) {
    totalRow("PAID BY CARD IN FULL", `£${repriced.total.toFixed(2)}`, bold, NAVY);
    paragraph("Nothing to take from the customer.", 9, regular, MUTED);
  } else {
    if (hasDeposit) totalRow("Deposit captured at checkout", `£${deposit.toFixed(2)}`);
    totalRow(
      hasDeposit ? "Balance on collection (estimate)" : "Estimated total (not yet charged)",
      `£${(hasDeposit ? repriced.total - deposit : repriced.total).toFixed(2)}`,
      bold,
      NAVY
    );
  }

  return Buffer.from(await doc.save());
}
