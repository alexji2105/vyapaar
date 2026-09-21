import fs from 'node:fs';
import PDFDocument from 'pdfkit';
import { amountInWords, formatIN } from '../util/format.js';

/**
 * Professional A4 quotation PDF, suitable for Indian businesses
 * (GSTIN, GST split-safe totals, T&C, payment details, amount in words).
 * DejaVu fonts are embedded when available so the ₹ symbol renders;
 * otherwise we fall back to Helvetica + "Rs.".
 */

const REGULAR_CANDIDATES = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf',
];
const BOLD_CANDIDATES = [
  '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
  '/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf',
];

const regularFont = REGULAR_CANDIDATES.find((f) => fs.existsSync(f)) ?? null;
const boldFont = BOLD_CANDIDATES.find((f) => fs.existsSync(f)) ?? null;
const supportsRupee = Boolean(regularFont && boldFont);

const BRAND = '#3941d1'; // brand-700
const INK = '#0f172a'; // slate-900
const MUTED = '#64748b'; // slate-500
const LINE = '#e2e8f0'; // slate-200

export interface QuotationPdfData {
  business: {
    name: string;
    address: string;
    phone: string;
    email: string;
    gstin: string;
    logo?: string | null;
  };
  quotation: {
    number: string;
    date: string;
    valid_until: string;
    terms: string;
    payment_details: string;
    notes: string;
    subtotal: number;
    discount_total: number;
    tax_total: number;
    grand_total: number;
  };
  customer: { name: string; phone?: string; email?: string; company?: string };
  items: Array<{
    name: string;
    description: string;
    quantity: number;
    unit_price: number;
    discount_pct: number;
    tax_rate: number;
    line_total: number;
  }>;
}

const fmtDate = (iso: string) => {
  const d = new Date(`${iso.slice(0, 10)}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
};

export function buildQuotationPdf(data: QuotationPdfData): PDFKit.PDFDocument {
  const doc = new PDFDocument({ size: 'A4', margins: { top: 0, bottom: 0, left: 0, right: 0 }, bufferPages: true });
  const W = doc.page.width;
  const M = 46;
  const RIGHT = W - M;
  const BOTTOM = doc.page.height - 56;

  if (regularFont) doc.registerFont('body', regularFont);
  else doc.registerFont('body', 'Helvetica');
  if (boldFont) doc.registerFont('body-bold', boldFont);
  else doc.registerFont('body-bold', 'Helvetica-Bold');

  const money = (n: number) => (supportsRupee ? `₹${formatIN(n, 2)}` : `Rs. ${formatIN(n, 2)}`);
  let y = M;

  // ── Header ─────────────────────────────────────────────────────────────
  if (data.business.logo?.startsWith('data:image/')) {
    try {
      const b64 = data.business.logo.split(',')[1];
      if (b64) doc.image(Buffer.from(b64, 'base64'), M, y, { fit: [120, 44] });
    } catch {
      /* bad logo data — skip rendering it */
    }
  }

  const infoLeft = data.business.logo ? M + 132 : M;
  doc.font('body-bold').fontSize(16).fillColor(INK).text(data.business.name || 'Business', infoLeft, y, { width: 250 });
  let infoY = y + 22;
  doc.font('body').fontSize(8.5).fillColor(MUTED);
  const infoLines = [data.business.address, data.business.phone, data.business.email]
    .filter(Boolean)
    .join('  ·  ');
  doc.text(infoLines, infoLeft, infoY, { width: 260 });
  infoY += doc.heightOfString(infoLines, { width: 260 }) + 3;
  if (data.business.gstin) doc.text(`GSTIN: ${data.business.gstin}`, infoLeft, infoY);

  doc.font('body-bold').fontSize(20).fillColor(BRAND).text('QUOTATION', RIGHT - 140, y, { width: 140, align: 'right' });
  doc.font('body').fontSize(9).fillColor(MUTED);
  let ry = y + 30;
  const rightLine = (label: string, value: string) => {
    doc.text(`${label}: ${value}`, RIGHT - 190, ry, { width: 190, align: 'right' });
    ry += 13;
  };
  rightLine('Quotation No', data.quotation.number);
  rightLine('Date', fmtDate(data.quotation.date));
  rightLine('Valid Until', fmtDate(data.quotation.valid_until));

  y = Math.max(y + 64, infoY + 16, ry + 6);
  doc.rect(M, y, W - 2 * M, 3).fill(BRAND);
  y += 24;

  // ── Customer block ─────────────────────────────────────────────────────
  doc.font('body-bold').fontSize(7.5).fillColor(MUTED).text('QUOTATION FOR', M, y);
  y += 13;
  doc.font('body-bold').fontSize(11.5).fillColor(INK).text(data.customer.company || data.customer.name, M, y);
  y += 16;
  doc.font('body').fontSize(9).fillColor(MUTED);
  const custLines = [
    data.customer.company ? data.customer.name : null,
    data.customer.phone,
    data.customer.email,
  ].filter(Boolean);
  doc.text(custLines.join('\n'), M, y);
  y += Math.max(custLines.length * 12, 14) + 8;

  // ── Items table ────────────────────────────────────────────────────────
  const colX = { num: M, name: M + 26, qty: RIGHT - 306, rate: RIGHT - 254, disc: RIGHT - 184, tax: RIGHT - 134, amount: RIGHT };
  const colW = { name: colX.qty - colX.name - 10, amount: 82 };

  const tableHeader = (top: number) => {
    doc.rect(M, top, W - 2 * M, 22).fill('#eef2ff');
    doc.font('body-bold').fontSize(7.5).fillColor(BRAND);
    doc.text('#', colX.num + 6, top + 7);
    doc.text('ITEM & DESCRIPTION', colX.name, top + 7, { width: colW.name });
    doc.text('QTY', colX.qty, top + 7, { width: 44, align: 'right' });
    doc.text('RATE', colX.rate, top + 7, { width: 62, align: 'right' });
    doc.text('DISC', colX.disc, top + 7, { width: 42, align: 'right' });
    doc.text('GST', colX.tax, top + 7, { width: 42, align: 'right' });
    doc.text('AMOUNT', colX.amount - colW.amount, top + 7, { width: colW.amount, align: 'right' });
    return top + 22;
  };

  y = tableHeader(y);
  data.items.forEach((item, i) => {
    const nameH = doc.heightOfString(item.name, { width: colW.name });
    const descH = item.description ? doc.heightOfString(item.description, { width: colW.name }) : 0;
    const rowH = Math.max(nameH + descH + 14, 26);
    if (y + rowH > BOTTOM) {
      doc.addPage();
      y = M;
      y = tableHeader(y);
    }
    if (i % 2 === 1) doc.rect(M, y, W - 2 * M, rowH).fill('#f8fafc');

    doc.font('body').fontSize(9).fillColor(MUTED).text(String(i + 1), colX.num + 6, y + 7);
    doc.font('body-bold').fontSize(9.5).fillColor(INK).text(item.name, colX.name, y + 6, { width: colW.name });
    if (item.description) {
      doc.font('body').fontSize(8).fillColor(MUTED).text(item.description, colX.name, y + 6 + nameH + 3, { width: colW.name });
    }
    doc.font('body').fontSize(9).fillColor(INK);
    doc.text(String(item.quantity), colX.qty, y + 7, { width: 44, align: 'right' });
    doc.text(money(item.unit_price), colX.rate, y + 7, { width: 62, align: 'right' });
    doc.text(item.discount_pct ? `${item.discount_pct}%` : '—', colX.disc, y + 7, { width: 42, align: 'right' });
    doc.text(item.tax_rate ? `${item.tax_rate}%` : '—', colX.tax, y + 7, { width: 42, align: 'right' });
    doc.font('body-bold').text(money(item.line_total), colX.amount - colW.amount, y + 7, { width: colW.amount, align: 'right' });

    y += rowH;
    doc.moveTo(M, y).lineTo(RIGHT, y).lineWidth(0.6).strokeColor(LINE).stroke();
  });

  // ── Totals ─────────────────────────────────────────────────────────────
  y += 14;
  const totalsW = 240;
  const totalsX = RIGHT - totalsW;
  const totalRow = (label: string, value: string, opts?: { bold?: boolean }) => {
    doc.font(opts?.bold ? 'body-bold' : 'body').fontSize(opts?.bold ? 10.5 : 9.5).fillColor(INK);
    doc.text(label, totalsX, y, { width: totalsW - 100 });
    doc.text(value, totalsX, y, { width: totalsW, align: 'right' });
    y += opts?.bold ? 20 : 17;
  };
  if (y + 120 > BOTTOM) {
    doc.addPage();
    y = M;
  }
  totalRow('Subtotal', money(data.quotation.subtotal));
  if (data.quotation.discount_total > 0) totalRow('Discount', `- ${money(data.quotation.discount_total)}`);
  totalRow('GST', money(data.quotation.tax_total));
  doc.rect(totalsX, y, totalsW, 26).fill(BRAND);
  doc.font('body-bold').fontSize(11).fill('#ffffff');
  doc.text('Grand Total', totalsX + 10, y + 7, { width: totalsW - 110 });
  doc.text(money(data.quotation.grand_total), totalsX, y + 7, { width: totalsW - 10, align: 'right' });
  y += 40;

  doc.font('body').fontSize(8.5).fillColor(MUTED);
  const words = `Amount in words: ${amountInWords(data.quotation.grand_total)}`;
  doc.text(words, M, y, { width: W - 2 * M });
  y += doc.heightOfString(words, { width: W - 2 * M }) + 20;

  // ── Terms / payment / notes / signature ────────────────────────────────
  const section = (title: string, body: string) => {
    if (!body?.trim()) return;
    if (y + 60 > BOTTOM) {
      doc.addPage();
      y = M;
    }
    doc.font('body-bold').fontSize(9).fillColor(INK).text(title, M, y);
    y += 14;
    doc.font('body').fontSize(8.5).fillColor(MUTED).text(body, M, y, { width: W - 2 * M - 150 });
    y += doc.heightOfString(body, { width: W - 2 * M - 150 }) + 16;
  };
  section('Terms & Conditions', data.quotation.terms);
  section('Payment Details', data.quotation.payment_details);
  if (data.quotation.notes?.trim()) section('Notes', data.quotation.notes);

  if (y + 70 > BOTTOM) {
    doc.addPage();
    y = M;
  }
  y = Math.max(y + 10, BOTTOM - 70);
  const sigX = RIGHT - 180;
  doc.font('body').fontSize(9).fillColor(INK).text(`For ${data.business.name}`, sigX, y, { width: 180, align: 'right' });
  y += 34;
  doc.moveTo(sigX + 60, y).lineTo(RIGHT, y).lineWidth(0.8).strokeColor(MUTED).stroke();
  doc.fontSize(8).fillColor(MUTED).text('Authorised Signatory', sigX, y + 5, { width: 180, align: 'right' });

  // ── Footers ────────────────────────────────────────────────────────────
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.font('body').fontSize(7.5).fillColor(MUTED);
    doc.text('Generated with VyaparFollow', M, doc.page.height - 34, { lineBreak: false });
    doc.text(`Page ${i - range.start + 1} of ${range.count}`, M, doc.page.height - 34, {
      width: W - 2 * M,
      align: 'right',
      lineBreak: false,
    });
  }

  return doc;
}
