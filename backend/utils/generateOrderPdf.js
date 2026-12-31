import PDFDocument from "pdfkit";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
// Same as assets/logo.png but without the ® mark — on the invoice the ® is
// printed beside the company name instead of on the logo.
const LOGO_PATH = path.join(__dirname, "..", "assets", "logo-invoice.png");
// Helvetica (base-14 PDF font) has no glyph for ₹ — Inter does, so it's
// embedded and used everywhere instead of Helvetica/Helvetica-Bold.
const FONT_REGULAR_PATH = path.join(__dirname, "..", "assets", "Inter-Regular.ttf");
const FONT_BOLD_PATH = path.join(__dirname, "..", "assets", "Inter-SemiBold.ttf");
// Italic serif close to the lettering of "MSS" in the logo, used only for
// the company name in the header (SIL OFL — see assets/EBGaramond-OFL.txt).
const FONT_BRAND_PATH = path.join(__dirname, "..", "assets", "EBGaramond-SemiBoldItalic.ttf");
// Upright cut of the same family, used only for the "&" in the name so it
// matches the plain serif ampersand on the company's signage.
const FONT_BRAND_AMP_PATH = path.join(__dirname, "..", "assets", "EBGaramond-SemiBold.ttf");

// Static business details printed on every invoice.
const COMPANY = {
  name: "Medical & Surgical Solutions",
  addressLine: "402, Ground Floor, Near Bagga Link, Patparganj Industrial Area, Delhi-110092",
  phone: "+91 9643344588",
  email: "care@medicalsurgical.org",
  website: "www.medicalsurgicalsolutions.com",
  state: "Delhi",
  gstNo: "07BHQPS7148F1ZR",
  drugLicenseNos: [
    "WLF21B2026DL001884",
    "RLF20DL2026003651",
    "RLF21DL2026003578",
    "WLF20B2026DL001897",
  ],
  udyamNo: "UDYAM-DL-02-0004615",
  foscosNo: "20260730108903594",
};

const COLORS = {
  text: "#111827",
  muted: "#6B7280",
  border: "#E5E7EB",
  accent: "#A8262B", // MSS logo red
  soft: "#F9FAFB",
  softAccent: "#FBEFEF",
  white: "#FFFFFF",
};

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

const formatDate = (value) => {
  const d = new Date(value);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};

const INR = new Intl.NumberFormat("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => `₹${INR.format(Number(n || 0))}`;

// Deterministic, order-specific 5-digit invoice number derived from the
// Mongo ObjectId — no separate counter/schema needed, stable per order.
const deriveInvoiceNo = (id) => {
  const num = (parseInt(id.toString().slice(-6), 16) % 90000) + 10000;
  return `#${num}`;
};

// ---- Number to words (Indian numbering system), e.g. 608 -> "Six hundred eight Only"
const ONES = [
  "", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
  "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen",
  "eighteen", "nineteen",
];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];

const twoDigitWords = (n) => {
  if (n < 20) return ONES[n];
  return TENS[Math.floor(n / 10)] + (n % 10 ? ` ${ONES[n % 10]}` : "");
};

const threeDigitWords = (n) => {
  if (n < 100) return twoDigitWords(n);
  return `${ONES[Math.floor(n / 100)]} hundred${n % 100 ? ` ${twoDigitWords(n % 100)}` : ""}`;
};

const numberToWords = (num) => {
  num = Math.round(num);
  if (num === 0) return "zero";

  const crore = Math.floor(num / 10000000);
  num %= 10000000;
  const lakh = Math.floor(num / 100000);
  num %= 100000;
  const thousand = Math.floor(num / 1000);
  num %= 1000;
  const hundred = num;

  let words = "";
  if (crore) words += `${threeDigitWords(crore)} crore `;
  if (lakh) words += `${threeDigitWords(lakh)} lakh `;
  if (thousand) words += `${threeDigitWords(thousand)} thousand `;
  if (hundred) words += threeDigitWords(hundred);

  return words.trim();
};

// 579.65 -> "Rupees Five hundred seventy nine and sixty five Paise Only"
const amountInWords = (amount) => {
  const totalPaise = Math.round(Number(amount || 0) * 100);
  const rupees = Math.floor(totalPaise / 100);
  const paise = totalPaise % 100;
  let words = numberToWords(rupees);
  if (paise > 0) words += ` and ${numberToWords(paise)} Paise`;
  return `Rupees ${words.charAt(0).toUpperCase()}${words.slice(1)} Only`;
};

const paymentMethodLabel = (method) =>
  method === "razorpay" ? "Online (Razorpay)" : "Cash on Delivery";

const paymentStatusLabel = (status) => {
  const s = String(status || "pending").toLowerCase();
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const generateOrderPdf = (order) => {
  return new Promise((resolve, reject) => {
    const invoicesDir = path.join("uploads", "invoices");

    if (!fs.existsSync(invoicesDir)) {
      fs.mkdirSync(invoicesDir, { recursive: true });
    }

    const fileName = `ORDER-${order._id}.pdf`;
    const filePath = path.join(invoicesDir, fileName);

    // Portrait A4 with buffered pages so "Page X of Y" footers can be
    // written once the item table has decided how many pages it needs.
    const doc = new PDFDocument({ size: "A4", margin: 36, bufferPages: true });
    const stream = fs.createWriteStream(filePath);
    doc.pipe(stream);

    doc.registerFont("Inter", FONT_REGULAR_PATH);
    doc.registerFont("Inter-Bold", FONT_BOLD_PATH);
    doc.registerFont("Brand", FONT_BRAND_PATH);
    doc.registerFont("BrandAmp", FONT_BRAND_AMP_PATH);

    const M = 36;
    const pageW = doc.page.width;
    const pageH = doc.page.height;
    const W = pageW - M * 2;
    const FOOTER_H = 34; // reserved at the bottom of every page
    const bottomLimit = pageH - M - FOOTER_H;

    const text = (str, x, y, opts = {}) => {
      const { font = "Inter", size = 9, color = COLORS.text, ...rest } = opts;
      doc.font(font).fontSize(size).fillColor(color).text(str, x, y, rest);
      return doc.y;
    };
    const hLine = (y, color = COLORS.border, width = 0.75) =>
      doc.moveTo(M, y).lineTo(M + W, y).lineWidth(width).strokeColor(color).stroke();

    const invoiceNo = deriveInvoiceNo(order._id);
    const customerState = order.shippingAddress?.state || "";
    // Same-state supply → CGST + SGST (half each); other states → IGST.
    const intraState = /delhi/i.test(customerState);

    // ================= HEADER =================
    let y = M;
    const LOGO_W = 64;
    const LOGO_H = Math.round((LOGO_W * 294) / 419); // logo is 419×294
    const hasLogo = fs.existsSync(LOGO_PATH);
    if (hasLogo) doc.image(LOGO_PATH, M, y, { width: LOGO_W });

    // Company name beside the logo, ® superscript at its top right.
    const NAME_SIZE = 20;
    const nameX = hasLogo ? M + LOGO_W + 10 : M;
    const nameY = y + (LOGO_H - NAME_SIZE) / 2 - 2;
    // Drawn in pieces so the "&" can use the upright font while the rest of
    // the name stays italic.
    const nameParts = COMPANY.name.split(/(&)/).filter(Boolean);
    let partX = nameX;
    nameParts.forEach((part) => {
      doc.font(part === "&" ? "BrandAmp" : "Brand").fontSize(NAME_SIZE).fillColor(COLORS.text);
      doc.text(part, partX, nameY, { lineBreak: false });
      partX += doc.widthOfString(part);
    });
    text("®", partX + 2, nameY - 1, { size: 7.5, lineBreak: false });

    // Right: document title + invoice meta.
    const metaW = 200;
    const metaX = M + W - metaW;
    text("TAX INVOICE", metaX, y + 2, { font: "Inter-Bold", size: 20, color: COLORS.accent, width: metaW, align: "right" });
    text("Original for Recipient", metaX, doc.y, { size: 7.5, color: COLORS.muted, width: metaW, align: "right" });

    // Company contact block under the logo.
    y += LOGO_H + 8;
    text(COMPANY.addressLine, M, y, { size: 8, color: COLORS.muted, width: 300 });
    text(`Phone: ${COMPANY.phone}   |   Email: ${COMPANY.email}`, M, doc.y + 2, { size: 8, color: COLORS.muted, width: 320 });
    text(`Website: ${COMPANY.website}`, M, doc.y + 2, { size: 8, color: COLORS.muted, width: 320 });
    const companyBottom = doc.y;

    // Invoice meta rows (label left, value right) in the right column.
    let my = M + 44;
    const metaRows = [
      ["Invoice No", invoiceNo],
      ["Invoice Date", formatDate(order.createdAt)],
      ["Order ID", `#${order._id.toString().slice(-8).toUpperCase()}`],
    ];
    metaRows.forEach(([label, value]) => {
      text(label, metaX + 40, my, { size: 8.5, color: COLORS.muted, width: 70 });
      text(value, metaX + 110, my, { font: "Inter-Bold", size: 8.5, width: metaW - 110, align: "right" });
      my += 14;
    });

    y = Math.max(companyBottom, my) + 10;
    hLine(y, COLORS.accent, 1.5);
    y += 10;

    // ================= REGISTRATION DETAILS =================
    const regH = 58;
    doc.rect(M, y, W, regH).fillColor(COLORS.soft).fill();
    doc.rect(M, y, W, regH).lineWidth(0.75).strokeColor(COLORS.border).stroke();

    const regLabel = (label, x, ry, w) => text(label, x, ry, { font: "Inter-Bold", size: 7, color: COLORS.muted, width: w, characterSpacing: 0.3 });
    const regValue = (value, x, ry, w) => text(value, x, ry, { font: "Inter-Bold", size: 8.5, width: w });

    const regColW = W / 3;
    const r1 = y + 8;
    [
      ["GST NO", COMPANY.gstNo],
      ["UDYAM REGISTRATION NO", COMPANY.udyamNo],
      ["FOOD SAFETY (FoSCoS) LICENCE NO", COMPANY.foscosNo],
    ].forEach(([label, value], i) => {
      const x = M + 10 + i * regColW;
      regLabel(label, x, r1, regColW - 16);
      regValue(value, x, r1 + 10, regColW - 16);
    });
    const r2 = y + 34;
    regLabel("DRUG LICENCE NO", M + 10, r2, W - 20);
    regValue(COMPANY.drugLicenseNos.join("   •   "), M + 10, r2 + 10, W - 20);

    y += regH + 12;

    // ================= BILL TO / ORDER DETAILS =================
    const boxGap = 12;
    const boxW = (W - boxGap) / 2;
    const boxPad = 10;

    const addr = order.shippingAddress || {};
    const cust = order.customerInfo || {};
    const billLines = [
      addr.address,
      addr.landmark ? `Landmark: ${addr.landmark}` : null,
      [addr.city, addr.state].filter(Boolean).join(", ") + (addr.pincode ? ` - ${addr.pincode}` : ""),
      "India",
      cust.phone ? `Phone: ${cust.phone}` : null,
      cust.email ? `Email: ${cust.email}` : null,
    ].filter(Boolean);

    const detailRows = [
      ["Payment Method", paymentMethodLabel(order.paymentMethod)],
      ["Payment Status", paymentStatusLabel(order.paymentStatus)],
      ["Place of Supply", customerState || "—"],
      ["Order Date", formatDate(order.createdAt)],
    ];

    // Measure the bill-to box so both boxes share the taller height.
    doc.font("Inter").fontSize(8.5);
    const billTextH = billLines.reduce((h, l) => h + doc.heightOfString(l, { width: boxW - boxPad * 2 }) + 2, 0);
    const boxH = Math.max(28 + 14 + billTextH, 28 + detailRows.length * 15) + boxPad;

    const drawBoxHeader = (label, x) => {
      doc.rect(x, y, boxW, 20).fillColor(COLORS.softAccent).fill();
      text(label, x + boxPad, y + 6, { font: "Inter-Bold", size: 8, color: COLORS.accent, characterSpacing: 0.4 });
    };

    doc.rect(M, y, boxW, boxH).lineWidth(0.75).strokeColor(COLORS.border).stroke();
    drawBoxHeader("BILL TO / SHIP TO", M);
    let by = y + 28;
    text(cust.fullName || "—", M + boxPad, by, { font: "Inter-Bold", size: 10, width: boxW - boxPad * 2 });
    by = doc.y + 3;
    billLines.forEach((l) => {
      by = text(l, M + boxPad, by, { size: 8.5, color: COLORS.muted, width: boxW - boxPad * 2 }) + 2;
    });

    const dx = M + boxW + boxGap;
    doc.rect(dx, y, boxW, boxH).lineWidth(0.75).strokeColor(COLORS.border).stroke();
    drawBoxHeader("ORDER DETAILS", dx);
    let dy = y + 28;
    detailRows.forEach(([label, value]) => {
      text(label, dx + boxPad, dy, { size: 8.5, color: COLORS.muted, width: 100 });
      text(value, dx + 110, dy, { font: "Inter-Bold", size: 8.5, width: boxW - 110 - boxPad, align: "right" });
      dy += 15;
    });

    y += boxH + 16;

    // ================= ITEMS TABLE =================
    const cols = [
      { label: "#", w: 22, align: "center" },
      { label: "ITEM DESCRIPTION", w: 150, align: "left" },
      { label: "HSN", w: 48, align: "center" },
      { label: "QTY", w: 32, align: "center" },
      { label: "RATE", w: 58, align: "right" },
      { label: "TAXABLE", w: 64, align: "right" },
      { label: "GST %", w: 36, align: "center" },
      { label: "GST AMT", w: 50, align: "right" },
      { label: "AMOUNT", w: 63, align: "right" },
    ];
    let cx = M;
    cols.forEach((c) => {
      c.x = cx;
      cx += c.w;
    });
    const CELL_PAD = 5;

    const items = order.orderItems.map((item, idx) => {
      const product = item.product && typeof item.product === "object" ? item.product : null;
      const gstPct = product ? Number(product.gst) || 0 : null;
      const taxable = Number(item.price) * Number(item.quantity);
      const gstAmt = gstPct ? (taxable * gstPct) / 100 : 0;
      const sub = [
        item.variant?.name,
        (item.variant?.sku || product?.referenceNo) ? `Ref: ${item.variant?.sku || product.referenceNo}` : null,
      ].filter(Boolean).join("  ·  ");

      return {
        sr: String(idx + 1),
        name: item.name,
        sub,
        hsn: product?.hsn ? String(product.hsn) : "—",
        qty: String(item.quantity),
        rate: money(item.price),
        taxable: money(taxable),
        gstPct: gstPct == null ? "—" : `${gstPct}%`,
        gstAmt: money(gstAmt),
        amount: money(taxable + gstAmt),
        gstAmtRaw: gstAmt,
      };
    });

    const HEADER_H = 22;
    const drawTableHeader = () => {
      doc.rect(M, y, W, HEADER_H).fillColor(COLORS.accent).fill();
      cols.forEach((c) => {
        text(c.label, c.x + CELL_PAD, y + 7.5, {
          font: "Inter-Bold", size: 7, color: COLORS.white, width: c.w - CELL_PAD * 2, align: c.align, lineBreak: false,
        });
      });
      y += HEADER_H;
    };

    const rowHeight = (it) => {
      const w = cols[1].w - CELL_PAD * 2;
      let h = doc.font("Inter-Bold").fontSize(8.5).heightOfString(it.name, { width: w });
      if (it.sub) h += 2 + doc.font("Inter").fontSize(7).heightOfString(it.sub, { width: w });
      return Math.max(h, 10) + 14;
    };

    drawTableHeader();
    items.forEach((it, i) => {
      const h = rowHeight(it);
      if (y + h > bottomLimit) {
        doc.addPage();
        y = M;
        drawTableHeader();
      }
      if (i % 2 === 1) doc.rect(M, y, W, h).fillColor(COLORS.soft).fill();

      const ty = y + 7;
      const cell = (val, c, opts = {}) =>
        text(val, c.x + CELL_PAD, ty, { size: 8.5, width: c.w - CELL_PAD * 2, align: c.align, ...opts });

      cell(it.sr, cols[0], { color: COLORS.muted });
      cell(it.name, cols[1], { font: "Inter-Bold" });
      if (it.sub) text(it.sub, cols[1].x + CELL_PAD, doc.y + 2, { size: 7, color: COLORS.muted, width: cols[1].w - CELL_PAD * 2 });
      cell(it.hsn, cols[2]);
      cell(it.qty, cols[3]);
      cell(it.rate, cols[4]);
      cell(it.taxable, cols[5]);
      cell(it.gstPct, cols[6]);
      cell(it.gstAmt, cols[7]);
      cell(it.amount, cols[8], { font: "Inter-Bold" });

      y += h;
      hLine(y);
    });

    // ================= TOTALS + AMOUNT IN WORDS =================
    // Order totals as stored at checkout; GST falls back to the per-line sum
    // for older orders saved before the gst field existed.
    const itemsSubtotal = order.orderItems.reduce((s, it) => s + Number(it.price) * Number(it.quantity), 0);
    const gstTotal = order.gst != null ? Number(order.gst) : items.reduce((s, r) => s + r.gstAmtRaw, 0);
    const subtotal = order.subtotal != null ? Number(order.subtotal) : itemsSubtotal;
    const discount = Number(order.discountAmount) || 0;

    // Subtotal + Shipping + GST − Discount = Total Amount
    const totalRows = [["Subtotal (Taxable Value)", money(subtotal)], ["Shipping Charges", money(order.shippingCharge)]];
    if (intraState) {
      totalRows.push(["CGST", money(gstTotal / 2)], ["SGST", money(gstTotal / 2)]);
    } else {
      totalRows.push(["IGST", money(gstTotal)]);
    }
    if (discount > 0) {
      totalRows.push([order.couponCode ? `Discount (${order.couponCode})` : "Discount", `- ${money(discount)}`]);
    }

    const TOTAL_ROW_H = 16;
    const GRAND_H = 26;
    const totalsH = totalRows.length * TOTAL_ROW_H + GRAND_H + 8;
    const SIGN_H = 120; // declaration + signatory block below
    if (y + 14 + totalsH + SIGN_H > bottomLimit) {
      doc.addPage();
      y = M;
    }
    y += 14;

    const totW = 230;
    const totX = M + W - totW;
    let ty = y;
    totalRows.forEach(([label, value]) => {
      text(label, totX + 8, ty, { size: 8.5, color: COLORS.muted, width: 130 });
      text(value, totX + 130, ty, { font: "Inter-Bold", size: 8.5, width: totW - 138, align: "right" });
      ty += TOTAL_ROW_H;
    });
    ty += 4;
    doc.rect(totX, ty, totW, GRAND_H).fillColor(COLORS.accent).fill();
    text("GRAND TOTAL", totX + 8, ty + 8.5, { font: "Inter-Bold", size: 9, color: COLORS.white, width: 110 });
    text(money(order.totalAmount), totX + 110, ty + 6.5, { font: "Inter-Bold", size: 12, color: COLORS.white, width: totW - 118, align: "right" });

    // Left: amount in words.
    const wordsW = W - totW - 20;
    text("AMOUNT IN WORDS", M, y, { font: "Inter-Bold", size: 7, color: COLORS.muted, characterSpacing: 0.4 });
    text(amountInWords(order.totalAmount), M, doc.y + 4, { font: "Inter-Bold", size: 9, width: wordsW });

    y = y + totalsH + 18;

    // ================= DECLARATION + SIGNATORY =================
    hLine(y);
    y += 12;
    const declW = W - 200;
    text("DECLARATION", M, y, { font: "Inter-Bold", size: 7, color: COLORS.muted, characterSpacing: 0.4 });
    text(
      "We declare that this invoice shows the actual price of the goods described and that all particulars are true and correct.",
      M, doc.y + 4, { size: 8, color: COLORS.muted, width: declW }
    );
    text(
      `Returns and replacements are handled as per the Return Policy on ${COMPANY.website}.`,
      M, doc.y + 4, { size: 8, color: COLORS.muted, width: declW }
    );

    const signX = M + W - 180;
    text(`For ${COMPANY.name}`, signX, y, { font: "Inter-Bold", size: 8.5, width: 180, align: "right" });
    doc.moveTo(signX + 40, y + 58).lineTo(M + W, y + 58).lineWidth(0.75).strokeColor(COLORS.text).stroke();
    text("Authorised Signatory", signX, y + 62, { size: 8, color: COLORS.muted, width: 180, align: "right" });

    // ================= FOOTER ON EVERY PAGE =================
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
      doc.switchToPage(i);
      const fy = pageH - M - 18;
      hLine(fy - 6);
      // Writing below the bottom margin would make pdfkit add a page.
      const savedBottom = doc.page.margins.bottom;
      doc.page.margins.bottom = 0;
      text(
        "This is a computer-generated invoice and does not require a physical signature.  ·  Thank you for shopping with us!",
        M, fy, { size: 7, color: COLORS.muted, width: W - 70, lineBreak: false }
      );
      text(`Page ${i - range.start + 1} of ${range.count}`, M + W - 70, fy, { size: 7, color: COLORS.muted, width: 70, align: "right", lineBreak: false });
      doc.page.margins.bottom = savedBottom;
    }

    doc.end();

    stream.on("finish", () => {
      resolve(`/uploads/invoices/${fileName}`);
    });

    stream.on("error", reject);
  });
};

export default generateOrderPdf;
