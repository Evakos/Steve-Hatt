import { PDFDocument, StandardFonts, rgb, type PDFFont } from "pdf-lib";
import type { BuyingRow, ChristmasBuyingList } from "./christmas-buying";

const NAVY = rgb(0.141, 0.18, 0.404);
const TEXT = rgb(0.2, 0.22, 0.25);
const MUTED = rgb(0.42, 0.45, 0.5);
const RULE = rgb(0.9, 0.9, 0.9);
const CREAM = rgb(0.98, 0.97, 0.96);
const WHITE = rgb(1, 1, 1);
const PAGE_W = 841.89;
const PAGE_H = 595.28;
const MARGIN = 36;
const BOTTOM_MARGIN = 44;
const FOOTER_Y = 22;

const money = (value: number) => `£${value.toFixed(2)}`;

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

const COLS = {
  product: { x: MARGIN + 4, w: 150 },
  prep: { x: MARGIN + 164, w: 205 },
  unitsRight: MARGIN + 410,
  kgRight: MARGIN + 470,
  valueRight: MARGIN + 530,
  orders: { x: MARGIN + 548, w: PAGE_W - MARGIN - (MARGIN + 548) - 4 },
};

/**
 * Builds the Christmas buying list as an A4 landscape PDF: the same grouping, figures and totals
 * as /admin/christmas-buying, so it can be downloaded and taken to suppliers.
 */
export async function buildChristmasBuyingPdf(list: ChristmasBuyingList): Promise<Buffer> {
  const doc = await PDFDocument.create();
  doc.setTitle(`Christmas buying list - ${list.year}`);
  doc.setAuthor("Steve Hatt Fishmongers");
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const regular = await doc.embedFont(StandardFonts.Helvetica);

  let page = doc.addPage([PAGE_W, PAGE_H]);
  let y = PAGE_H - MARGIN;
  const contentW = PAGE_W - MARGIN * 2;
  const contentRight = PAGE_W - MARGIN;

  const newPage = () => {
    page = doc.addPage([PAGE_W, PAGE_H]);
    y = PAGE_H - MARGIN;
  };
  const ensureSpace = (needed: number) => {
    if (y - needed < BOTTOM_MARGIN) newPage();
  };
  const drawLine = (text: string, x: number, top: number, size: number, font: PDFFont, color = TEXT) => {
    page.drawText(text, { x, y: top - size, size, font, color });
  };
  const drawRight = (text: string, right: number, baseline: number, size: number, font: PDFFont, color = TEXT) => {
    page.drawText(text, { x: right - font.widthOfTextAtSize(text, size), y: baseline, size, font, color });
  };

  // Header
  page.drawText("STEVE HATT FISHMONGERS", { x: MARGIN, y: y - 8, size: 8, font: bold, color: NAVY });
  y -= 16;
  page.drawText(`Christmas buying list ${list.year}`, { x: MARGIN, y: y - 17, size: 18, font: bold, color: NAVY });
  const generatedAt = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date());
  const generated = `Generated ${generatedAt}`;
  drawRight(generated, contentRight, y - 15, 8, regular, MUTED);
  y -= 24;
  const subtitle = list.current
    ? "Unfulfilled paid Christmas orders grouped by product, preparation and size. Use this to speak to suppliers and set aside stock; it does not alter inventory."
    : `Completed Christmas orders from ${list.year}. Kept for reference and comparison; these orders have already been fulfilled.`;
  for (const line of wrap(subtitle, regular, 9, contentW)) {
    drawLine(line, MARGIN, y, 9, regular, MUTED);
    y -= 12;
  }
  y -= 6;
  page.drawLine({ start: { x: MARGIN, y }, end: { x: contentRight, y }, thickness: 2, color: NAVY });
  y -= 16;

  // Summary tiles
  const stats: [string, string][] = [
    ["Christmas orders", list.orderCount.toLocaleString("en-GB")],
    ["Total units", list.totalUnits.toLocaleString("en-GB")],
    ["Estimated weight", list.totalEstimatedKg > 0 ? `${list.totalEstimatedKg.toFixed(1)} kg` : "-"],
    ["Ordered value", money(list.totalValue)],
  ];
  const gap = 10;
  const tileW = (contentW - gap * 3) / 4;
  const tileH = 44;
  stats.forEach(([label, value], index) => {
    const x = MARGIN + index * (tileW + gap);
    page.drawRectangle({ x, y: y - tileH, width: tileW, height: tileH, color: WHITE, borderColor: RULE, borderWidth: 0.75 });
    page.drawText(label.toUpperCase(), { x: x + 10, y: y - 14, size: 6.5, font: bold, color: MUTED });
    page.drawText(value, { x: x + 10, y: y - 33, size: 13, font: bold, color: NAVY });
  });
  y -= tileH + 10;

  const note = list.current
    ? "Includes paid Christmas orders currently awaiting capture or being prepared. Completed orders are excluded."
    : `Completed Christmas orders from ${list.year}. Refunded orders are excluded.`;
  const weightNote = "Weight is the customer's selected estimated weight multiplied by quantity where supplied; quantities are the reliable figure.";
  for (const line of wrap(`${note} ${weightNote}`, regular, 7.5, contentW)) {
    drawLine(line, MARGIN, y, 7.5, regular, MUTED);
    y -= 10;
  }
  y -= 10;

  const drawTableHead = () => {
    const headH = 18;
    page.drawRectangle({ x: MARGIN, y: y - headH, width: contentW, height: headH, color: CREAM });
    const baseline = y - 12;
    page.drawText("PRODUCT", { x: COLS.product.x, y: baseline, size: 7, font: bold, color: MUTED });
    page.drawText("PREPARATION / SIZE", { x: COLS.prep.x, y: baseline, size: 7, font: bold, color: MUTED });
    drawRight("UNITS", COLS.unitsRight, baseline, 7, bold, MUTED);
    drawRight("EST. KG", COLS.kgRight, baseline, 7, bold, MUTED);
    drawRight("VALUE", COLS.valueRight, baseline, 7, bold, MUTED);
    page.drawText("ORDERS", { x: COLS.orders.x, y: baseline, size: 7, font: bold, color: MUTED });
    y -= headH;
  };

  ensureSpace(60);
  drawTableHead();

  const drawRow = (row: BuyingRow) => {
    const productLines = wrap(row.product, bold, 8.5, COLS.product.w);
    const prepLines: { text: string; size: number; color: ReturnType<typeof rgb> }[] = [];
    if (row.preparation) {
      for (const line of wrap(row.preparation, regular, 8.2, COLS.prep.w)) prepLines.push({ text: line, size: 8.2, color: TEXT });
    }
    if (row.specification) {
      for (const line of wrap(row.specification, regular, 7.2, COLS.prep.w)) prepLines.push({ text: line, size: 7.2, color: MUTED });
    }
    if (prepLines.length === 0) prepLines.push({ text: "-", size: 8.2, color: MUTED });
    const ordersText = [...row.orders]
      .sort((a, b) => Number(a) - Number(b))
      .map((order) => `#${order}`)
      .join(", ");
    const orderLines = wrap(ordersText, regular, 7.2, COLS.orders.w);

    const productH = productLines.length * 11;
    const prepH = prepLines.reduce((sum, line) => sum + line.size + 3, 0);
    const ordersH = orderLines.length * 9.5;
    const rowH = Math.max(productH, prepH, ordersH, 10) + 12;

    if (y - rowH < BOTTOM_MARGIN) {
      newPage();
      drawTableHead();
    }

    const top = y - 6;
    let cursor = top;
    for (const line of productLines) {
      drawLine(line, COLS.product.x, cursor, 8.5, bold, NAVY);
      cursor -= 11;
    }
    cursor = top;
    for (const line of prepLines) {
      drawLine(line.text, COLS.prep.x, cursor, line.size, regular, line.color);
      cursor -= line.size + 3;
    }
    drawRight(String(row.quantity), COLS.unitsRight, top - 8.5, 8.5, bold, NAVY);
    drawRight(row.weightLines > 0 ? row.estimatedKg.toFixed(2) : "-", COLS.kgRight, top - 8.5, 8.5, regular, TEXT);
    drawRight(money(row.value), COLS.valueRight, top - 8.5, 8.5, regular, TEXT);
    cursor = top;
    for (const line of orderLines) {
      drawLine(line, COLS.orders.x, cursor, 7.2, regular, MUTED);
      cursor -= 9.5;
    }

    y -= rowH;
    page.drawLine({ start: { x: MARGIN, y }, end: { x: contentRight, y }, thickness: 0.5, color: RULE });
  };

  if (list.rows.length === 0) {
    const message = list.current
      ? "No unfinished Christmas orders at the moment."
      : `No completed Christmas orders recorded for ${list.year}.`;
    page.drawText(message, { x: MARGIN + (contentW - regular.widthOfTextAtSize(message, 9)) / 2, y: y - 24, size: 9, font: regular, color: MUTED });
    y -= 36;
  } else {
    for (const row of list.rows) drawRow(row);

    const totalsH = 22;
    if (y - totalsH < BOTTOM_MARGIN) {
      newPage();
      drawTableHead();
    }
    page.drawRectangle({ x: MARGIN, y: y - totalsH, width: contentW, height: totalsH, color: CREAM });
    const baseline = y - 14;
    page.drawText("Total", { x: COLS.product.x, y: baseline, size: 8.5, font: bold, color: NAVY });
    drawRight(String(list.totalUnits), COLS.unitsRight, baseline, 8.5, bold, NAVY);
    drawRight(list.totalEstimatedKg > 0 ? list.totalEstimatedKg.toFixed(2) : "-", COLS.kgRight, baseline, 8.5, bold, NAVY);
    drawRight(money(list.totalValue), COLS.valueRight, baseline, 8.5, bold, NAVY);
    y -= totalsH;
  }

  // Footer on every page
  const pages = doc.getPages();
  pages.forEach((p, index) => {
    const left = `Steve Hatt Fishmongers - Christmas buying list ${list.year}`;
    p.drawText(left, { x: MARGIN, y: FOOTER_Y, size: 7, font: regular, color: MUTED });
    const right = `Page ${index + 1} of ${pages.length}`;
    p.drawText(right, { x: contentRight - regular.widthOfTextAtSize(right, 7), y: FOOTER_Y, size: 7, font: regular, color: MUTED });
  });

  return Buffer.from(await doc.save());
}
