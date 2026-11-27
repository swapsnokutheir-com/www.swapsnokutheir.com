import QRCode from 'qrcode';
import type { DigitalMembershipCard } from '../types/commerce';

const CARD_W = 1050;
const CARD_H = 660;

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function drawSkMonogram(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  size: number,
  accentHex: string
): void {
  const s = size / 64;
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(s, s);

  drawRoundedRect(ctx, 2, 2, 60, 60, 12);
  ctx.fillStyle = '#0B1422';
  ctx.fill();
  ctx.lineWidth = 1.6;
  ctx.strokeStyle = accentHex;
  ctx.stroke();

  drawRoundedRect(ctx, 7, 7, 50, 50, 9);
  ctx.strokeStyle = 'rgba(216, 194, 154, 0.25)';
  ctx.lineWidth = 1;
  ctx.stroke();

  // S
  ctx.beginPath();
  ctx.moveTo(28.5, 22.5);
  ctx.bezierCurveTo(28.5, 19.6, 25.2, 18, 21.6, 18);
  ctx.bezierCurveTo(17.4, 18, 14.5, 20.5, 14.5, 24.2);
  ctx.bezierCurveTo(14.5, 28.2, 17.8, 30, 22.2, 31.4);
  ctx.bezierCurveTo(26.7, 32.8, 29.2, 34.6, 29.2, 38.6);
  ctx.bezierCurveTo(29.2, 42.7, 25.8, 45.6, 21, 45.6);
  ctx.bezierCurveTo(16.8, 45.6, 13.8, 43.6, 13.3, 40.4);
  ctx.strokeStyle = '#F7F4ED';
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.stroke();

  // K
  ctx.beginPath();
  ctx.moveTo(35.5, 18);
  ctx.lineTo(35.5, 45.6);
  ctx.moveTo(35.5, 32.4);
  ctx.lineTo(49.2, 18);
  ctx.moveTo(40.6, 27.1);
  ctx.lineTo(50.2, 45.6);
  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 3.2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  ctx.restore();
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function drawMicroPattern(ctx: CanvasRenderingContext2D, w: number, h: number, accentHex: string): void {
  ctx.save();
  ctx.strokeStyle = accentHex;
  ctx.globalAlpha = 0.055;
  ctx.lineWidth = 1;
  for (let i = -h; i < w + h; i += 28) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i + h * 0.45, h);
    ctx.stroke();
  }
  ctx.restore();
}

export async function renderMembershipCardCanvases(
  card: DigitalMembershipCard,
  verifyUrl: string
): Promise<{ frontCanvas: HTMLCanvasElement; backCanvas: HTMLCanvasElement }> {
  const bgHex = card.tier_card_bg_hex || '#0B1422';
  const secondaryHex = card.tier_card_secondary_hex || '#172A43';
  const accentHex = card.tier_card_accent_hex || '#D8C29A';

  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 300,
    margin: 1,
    color: { dark: '#0B1422', light: '#F7F4ED' },
    errorCorrectionLevel: 'M',
  });
  const qrImg = await loadImage(qrDataUrl);

  // ---------------- FRONT CANVAS ----------------
  const frontCanvas = document.createElement('canvas');
  frontCanvas.width = CARD_W;
  frontCanvas.height = CARD_H;
  const fctx = frontCanvas.getContext('2d')!;

  const gradF = fctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  gradF.addColorStop(0, bgHex);
  gradF.addColorStop(0.58, secondaryHex);
  gradF.addColorStop(1, '#17191C');
  drawRoundedRect(fctx, 0, 0, CARD_W, CARD_H, 34);
  fctx.fillStyle = gradF;
  fctx.fill();

  drawMicroPattern(fctx, CARD_W, CARD_H, accentHex);

  // Outer Champagne Foil Frame
  drawRoundedRect(fctx, 18, 18, CARD_W - 36, CARD_H - 36, 26);
  fctx.strokeStyle = accentHex;
  fctx.globalAlpha = 0.55;
  fctx.lineWidth = 2;
  fctx.stroke();
  fctx.globalAlpha = 1;

  // Monogram + Brand Header
  drawSkMonogram(fctx, 64, 58, 76, accentHex);
  fctx.fillStyle = '#F7F4ED';
  fctx.font = '600 32px Georgia, serif';
  fctx.fillText('SWAPNO KUTHEIR', 162, 92);

  fctx.fillStyle = accentHex;
  fctx.font = '500 18px sans-serif';
  fctx.fillText('DIGITAL ATELIER MEMBERSHIP', 164, 122);

  // Tier Badge Top Right
  const tierLabel = `${card.tier_name_en.toUpperCase()} TIER`;
  fctx.font = '600 20px monospace';
  const tierMetrics = fctx.measureText(tierLabel);
  const badgeW = tierMetrics.width + 44;
  drawRoundedRect(fctx, CARD_W - badgeW - 64, 62, badgeW, 48, 10);
  fctx.fillStyle = 'rgba(216, 194, 154, 0.14)';
  fctx.fill();
  fctx.strokeStyle = accentHex;
  fctx.lineWidth = 1.5;
  fctx.stroke();
  fctx.fillStyle = accentHex;
  fctx.fillText(tierLabel, CARD_W - badgeW - 42, 93);

  // Decorative NFC Smart Chip Readiness Icon (left middle)
  drawRoundedRect(fctx, 64, 210, 82, 58, 10);
  fctx.fillStyle = 'rgba(216, 194, 154, 0.16)';
  fctx.fill();
  fctx.strokeStyle = accentHex;
  fctx.lineWidth = 1.6;
  fctx.stroke();
  fctx.strokeStyle = 'rgba(216, 194, 154, 0.45)';
  fctx.beginPath();
  fctx.moveTo(64, 239);
  fctx.lineTo(146, 239);
  fctx.moveTo(105, 210);
  fctx.lineTo(105, 268);
  fctx.stroke();

  fctx.fillStyle = '#9B7950';
  fctx.font = '600 16px monospace';
  fctx.fillText('CRYPTOGRAPHICALLY VERIFIED IDENTITY', 168, 245);

  // Member Display Name
  fctx.fillStyle = '#9B7950';
  fctx.font = '600 16px sans-serif';
  fctx.fillText('MEMBER NAME', 64, 345);
  fctx.fillStyle = '#F7F4ED';
  fctx.font = '600 40px Georgia, serif';
  fctx.fillText(card.display_name.slice(0, 26), 64, 394);

  // Member ID & Since & Status
  fctx.fillStyle = '#9B7950';
  fctx.font = '600 16px sans-serif';
  fctx.fillText('MEMBER ID', 64, 474);
  fctx.fillStyle = accentHex;
  fctx.font = '700 30px monospace';
  fctx.fillText(card.member_id, 64, 514);

  const sinceText = new Date(card.member_since).toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
  });
  fctx.fillStyle = '#9B7950';
  fctx.font = '600 16px sans-serif';
  fctx.fillText('MEMBER SINCE', 64, 576);
  fctx.fillStyle = '#F7F4ED';
  fctx.font = '500 22px monospace';
  fctx.fillText(sinceText.toUpperCase(), 64, 606);

  fctx.fillStyle = '#9B7950';
  fctx.font = '600 16px sans-serif';
  fctx.fillText('STATUS', 320, 576);
  fctx.fillStyle = card.status === 'active' ? '#4CC38A' : '#E0736D';
  fctx.font = '700 22px monospace';
  fctx.fillText(card.status.toUpperCase(), 320, 606);

  // QR Pad on bottom right
  drawRoundedRect(fctx, CARD_W - 280, 354, 216, 244, 18);
  fctx.fillStyle = '#F7F4ED';
  fctx.fill();
  fctx.drawImage(qrImg, CARD_W - 262, 370, 180, 180);
  fctx.fillStyle = '#0B1422';
  fctx.font = '700 14px monospace';
  fctx.fillText('SCAN TO VERIFY', CARD_W - 242, 576);

  // ---------------- BACK CANVAS ----------------
  const backCanvas = document.createElement('canvas');
  backCanvas.width = CARD_W;
  backCanvas.height = CARD_H;
  const bctx = backCanvas.getContext('2d')!;

  const gradB = bctx.createLinearGradient(0, 0, CARD_W, CARD_H);
  gradB.addColorStop(0, '#17191C');
  gradB.addColorStop(0.55, bgHex);
  gradB.addColorStop(1, secondaryHex);
  drawRoundedRect(bctx, 0, 0, CARD_W, CARD_H, 34);
  bctx.fillStyle = gradB;
  bctx.fill();

  drawRoundedRect(bctx, 18, 18, CARD_W - 36, CARD_H - 36, 26);
  bctx.strokeStyle = accentHex;
  bctx.globalAlpha = 0.45;
  bctx.lineWidth = 2;
  bctx.stroke();
  bctx.globalAlpha = 1;

  // Magnetic / Signature architectural band
  bctx.fillStyle = '#070B12';
  bctx.fillRect(18, 66, CARD_W - 36, 74);
  bctx.fillStyle = accentHex;
  bctx.font = '600 18px monospace';
  bctx.fillText('CRAFTED IN BANGLADESH · DESIGNED FOR THE WORLD', 64, 110);

  // Benefits Summary
  bctx.fillStyle = accentHex;
  bctx.font = '600 20px sans-serif';
  bctx.fillText('TIER PRIVILEGES & VERIFICATION POLICY', 64, 200);

  bctx.fillStyle = '#F7F4ED';
  bctx.font = '400 21px sans-serif';
  const benefits = card.tier_benefits.slice(0, 4);
  benefits.forEach((b, idx) => {
    bctx.fillText(`• ${b.slice(0, 56)}`, 64, 248 + idx * 40);
  });

  // Security & Revocable Token Notice
  bctx.fillStyle = '#C8B69E';
  bctx.font = '400 17px sans-serif';
  bctx.fillText('Zero personal information is stored inside the QR code.', 64, 464);
  bctx.fillText('Verification relies exclusively on revocable server-side tokens.', 64, 494);

  bctx.fillStyle = accentHex;
  bctx.font = '600 18px monospace';
  bctx.fillText(`MEMBER ID: ${card.member_id} · TOKEN v${card.token_version}`, 64, 564);
  bctx.fillStyle = '#9B7950';
  bctx.font = '500 17px sans-serif';
  bctx.fillText('swapsnokutheir.com/verify-member', 64, 598);

  // Back Verification QR Stamp
  drawRoundedRect(bctx, CARD_W - 270, 344, 206, 236, 18);
  bctx.fillStyle = '#F7F4ED';
  bctx.fill();
  bctx.drawImage(qrImg, CARD_W - 252, 360, 170, 170);
  bctx.fillStyle = '#0B1422';
  bctx.font = '700 14px monospace';
  bctx.fillText(`VERIFIED v${card.token_version}`, CARD_W - 230, 558);

  return { frontCanvas, backCanvas };
}

export async function downloadMembershipCardPng(
  card: DigitalMembershipCard,
  verifyUrl: string
): Promise<void> {
  const { frontCanvas, backCanvas } = await renderMembershipCardCanvases(card, verifyUrl);

  // Combined 2-up high-resolution sheet (Front + Back stacked with clean padding)
  const sheet = document.createElement('canvas');
  sheet.width = CARD_W + 120;
  sheet.height = CARD_H * 2 + 180;
  const ctx = sheet.getContext('2d')!;
  ctx.fillStyle = '#0B1422';
  ctx.fillRect(0, 0, sheet.width, sheet.height);

  ctx.fillStyle = '#D8C29A';
  ctx.font = '600 20px monospace';
  ctx.fillText('SWAPNO KUTHEIR · DIGITAL MEMBERSHIP CARD (FRONT & BACK)', 60, 44);
  ctx.drawImage(frontCanvas, 60, 68);
  ctx.drawImage(backCanvas, 60, 68 + CARD_H + 52);

  const blob = await new Promise<Blob | null>((resolve) => sheet.toBlob(resolve, 'image/png', 1.0));
  if (!blob) return;

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SWAPNO-KUTHEIR-${card.member_id}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/**
 * Generates a genuine multi-page binary PDF 1.4 containing the Front and Back
 * high-resolution JPEG DCTDecode card renders — zero external PDF library dependencies.
 */
function buildPdfFromJpegs(pages: Array<{ jpegBytes: Uint8Array; width: number; height: number }>): Uint8Array {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [0]; // 1-indexed object table; 0 is free object
  let bytePos = 0;

  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    bytePos += bytes.length;
  };
  const pushStr = (s: string) => pushBytes(encoder.encode(s));

  pushStr('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');

  // Object layout:
  // 1: Catalog
  // 2: Pages
  // For each page i (0..n-1):
  //   base = 3 + i * 3
  //   base+0: Page
  //   base+1: Contents stream
  //   base+2: Image XObject (DCTDecode)
  const recordOffset = () => {
    offsets.push(bytePos);
  };

  recordOffset(); // obj 1
  pushStr('1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n');

  const pageRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  recordOffset(); // obj 2
  pushStr(`2 0 obj\n<< /Type /Pages /Kids [ ${pageRefs} ] /Count ${pages.length} >>\nendobj\n`);

  const pagePtW = 595.28; // A4 width
  const pagePtH = 420.94; // Landscape editorial presentation sheet
  const margin = 36;
  const drawW = pagePtW - margin * 2;
  const drawH = (drawW * CARD_H) / CARD_W;
  const drawY = (pagePtH - drawH) / 2;

  pages.forEach((p, idx) => {
    const base = 3 + idx * 3;
    const imgName = `/Im${idx + 1}`;
    const contentStream = `q\n${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${margin.toFixed(2)} ${drawY.toFixed(2)} cm\n${imgName} Do\nQ\n`;

    recordOffset(); // Page
    pushStr(
      `${base} 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pagePtW} ${pagePtH}] /Resources << /XObject << ${imgName} ${base + 2} 0 R >> >> /Contents ${base + 1} 0 R >>\nendobj\n`
    );

    recordOffset(); // Contents
    pushStr(`${base + 1} 0 obj\n<< /Length ${contentStream.length} >>\nstream\n${contentStream}endstream\nendobj\n`);

    recordOffset(); // Image XObject
    pushStr(
      `${base + 2} 0 obj\n<< /Type /XObject /Subtype /Image /Width ${p.width} /Height ${p.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpegBytes.length} >>\nstream\n`
    );
    pushBytes(p.jpegBytes);
    pushStr('\nendstream\nendobj\n');
  });

  const xrefPos = bytePos;
  pushStr(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let i = 1; i < offsets.length; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer\n<< /Size ${offsets.length} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`);

  const totalLen = chunks.reduce((s, c) => s + c.length, 0);
  const out = new Uint8Array(totalLen);
  let ptr = 0;
  for (const c of chunks) {
    out.set(c, ptr);
    ptr += c.length;
  }
  return out;
}

async function canvasToJpegBytes(canvas: HTMLCanvasElement): Promise<Uint8Array> {
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.94));
  if (!blob) throw new Error('Unable to encode card canvas as JPEG.');
  return new Uint8Array(await blob.arrayBuffer());
}

export async function downloadMembershipCardPdf(
  card: DigitalMembershipCard,
  verifyUrl: string
): Promise<void> {
  const { frontCanvas, backCanvas } = await renderMembershipCardCanvases(card, verifyUrl);
  const [frontJpeg, backJpeg] = await Promise.all([
    canvasToJpegBytes(frontCanvas),
    canvasToJpegBytes(backCanvas),
  ]);

  const pdfBytes = buildPdfFromJpegs([
    { jpegBytes: frontJpeg, width: frontCanvas.width, height: frontCanvas.height },
    { jpegBytes: backJpeg, width: backCanvas.width, height: backCanvas.height },
  ]);

  const pdfBuffer = pdfBytes.buffer.slice(pdfBytes.byteOffset, pdfBytes.byteOffset + pdfBytes.byteLength) as ArrayBuffer;
  const blob = new Blob([pdfBuffer], { type: 'application/pdf' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `SWAPNO-KUTHEIR-Membership-${card.member_id}.pdf`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
