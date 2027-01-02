import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';

function getOrigin() {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://keralakinglottery.org';
}

export function buildVerifyUrl(code, bookingId = '') {
  const origin = getOrigin();
  const params = new URLSearchParams({ code: String(code || '').trim().toUpperCase() });
  if (bookingId) params.set('ref', String(bookingId).trim());
  return `${origin}/verify-ticket?${params.toString()}`;
}

function drawBarcode(ctx, x, y, width, height, seedText) {
  const str = String(seedText || 'KERALALOTTERY');
  let xPos = x;
  let i = 0;
  ctx.fillStyle = '#1b1d1b';
  while (xPos < x + width - 3) {
    const ch = str.charCodeAt(i % str.length);
    const barW = ((ch + i * 7) % 3) + 1.6;
    const gapW = ((ch * 3 + i) % 3) + 1.8;
    if ((i + ch) % 5 !== 0) {
      ctx.fillRect(xPos, y, Math.min(barW, x + width - xPos), height);
    }
    xPos += barW + gapW;
    i++;
  }
}

function drawSignature(ctx, x, y, color = '#173866') {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.bezierCurveTo(x + 12, y - 34, x + 28, y - 40, x + 26, y - 12);
  ctx.bezierCurveTo(x + 24, y + 6, x + 46, y - 22, x + 64, y - 14);
  ctx.bezierCurveTo(x + 76, y - 8, x + 82, y - 24, x + 98, y - 12);
  ctx.bezierCurveTo(x + 110, y - 4, x + 126, y - 16, x + 142, y - 10);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(x - 6, y + 6);
  ctx.lineTo(x + 150, y + 6);
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.restore();
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function formatDateDisplay(value) {
  if (!value) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' }).format(new Date());
  }
  const s = String(value).slice(0, 10);
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split('-');
    return `${d}/${m}/${y}`;
  }
  const dt = new Date(value);
  if (!Number.isFinite(dt.getTime())) return String(value);
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata' }).format(dt);
}

function saveCanvasAsPdf(canvas, filename, orientation = 'landscape') {
  const w = canvas.width;
  const h = canvas.height;
  const pdf = new jsPDF({
    orientation,
    unit: 'px',
    format: [w / 2, h / 2],
    compress: true,
  });
  pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, w / 2, h / 2);
  pdf.save(filename);
}

function triggerPngDownload(canvas, filename) {
  const link = document.createElement('a');
  link.download = filename;
  link.href = canvas.toDataURL('image/png');
  link.click();
}

export async function renderTicketCanvas({
  codes = [],
  collectionName = 'Daily Bumper',
  name = '',
  mobile = '',
  location = '',
  amount = '50.00',
  reference = '',
  status = 'PAYMENT SUBMITTED',
  bookingId = '',
  dateText = '',
}) {
  const W = 1280;
  const H = 680;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const primaryCode = codes[0] || 'KL-000000';
  const serial = (reference || bookingId || primaryCode).replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 16) || 'KL2026TICKET';
  const verifyUrl = buildVerifyUrl(primaryCode, bookingId);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 300,
    margin: 1,
    color: { dark: '#111111', light: '#ffffff' },
  });
  const qrImg = await loadImage(qrDataUrl);

  // Cream warm ticket base
  ctx.fillStyle = '#fdf4d7';
  ctx.fillRect(0, 0, W, H);

  // Left vibrant golden-orange background sweep (NO TOI watermark!)
  const leftGrad = ctx.createLinearGradient(0, 0, 860, H);
  leftGrad.addColorStop(0, '#f7c547');
  leftGrad.addColorStop(0.55, '#f2b12b');
  leftGrad.addColorStop(1, '#e89117');
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(820, 0);
  ctx.lineTo(540, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Top & bottom subtle security pattern bars
  ctx.fillStyle = '#2d4438';
  ctx.fillRect(0, 0, W, 14);
  ctx.fillRect(0, H - 46, W, 46);
  ctx.fillStyle = '#f5e49b';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.fillText(
    'OFFICIAL BOOKING TICKET  ·  SCAN QR WITH GOOGLE LENS TO VERIFY TICKET & RESULT STATUS  ·  18+ PLAY RESPONSIBLY',
    28,
    H - 18
  );

  // Left burgundy accent diamond (2nd Prize style)
  ctx.save();
  ctx.translate(145, 290);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#992d17';
  ctx.beginPath();
  ctx.roundRect(-118, -142, 236, 284, 34);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fde6a6';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2ND PRIZE', 140, 206);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 62px Georgia, serif';
  ctx.fillText('₹50L', 140, 276);
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('COMMON TO ALL', 140, 312);

  // Center bright yellow diamond (1st Prize highlight)
  ctx.save();
  ctx.translate(382, 286);
  ctx.rotate(0.18);
  ctx.fillStyle = '#fff03c';
  ctx.beginPath();
  ctx.roundRect(-142, -162, 284, 324, 38);
  ctx.fill();
  ctx.strokeStyle = '#c88400';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#6c3e00';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText('1ST PRIZE', 382, 204);
  ctx.fillStyle = '#8e1b0a';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.fillText('₹1 CR', 382, 286);
  ctx.fillStyle = '#5f3b00';
  ctx.font = 'bold 19px Arial, sans-serif';
  ctx.fillText('DRAW · 2:00 PM IST', 382, 330);

  // Right orange diamond (3rd Prize + Price tag)
  ctx.save();
  ctx.translate(646, 290);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#e8521c';
  ctx.beginPath();
  ctx.roundRect(-114, -148, 228, 296, 30);
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = '#fff3d4';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('3RD PRIZE', 648, 210);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 56px Georgia, serif';
  ctx.fillText('₹25L', 648, 276);

  // Price sticker badge
  ctx.fillStyle = '#fffdf4';
  ctx.strokeStyle = '#992d17';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(576, 336, 142, 74, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7b2210';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('TICKET PRICE', 647, 360);
  ctx.font = 'bold 34px Arial, sans-serif';
  ctx.fillText(`₹${amount}`, 647, 396);
  ctx.textAlign = 'left';

  // Top Header Branding
  ctx.fillStyle = '#114d36';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('✦ KERALA LOTTERY', 36, 62);
  ctx.fillStyle = '#4e3500';
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText(collectionName.toUpperCase(), 38, 88);

  // Top-right Collection banner
  ctx.fillStyle = '#2d4438';
  ctx.beginPath();
  ctx.roundRect(790, 32, 460, 56, 10);
  ctx.fill();
  ctx.fillStyle = '#f5d76e';
  ctx.font = 'bold 26px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(collectionName.toUpperCase(), 1020, 69);
  ctx.textAlign = 'left';

  // Customer Details pill on left-middle
  ctx.fillStyle = 'rgba(255, 253, 244, 0.94)';
  ctx.strokeStyle = '#9a6d0e';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(36, 444, 800, 62, 12);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#15543c';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('BOOKED FOR', 54, 466);
  ctx.fillStyle = '#111d16';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(name || 'Customer', 54, 493);

  ctx.fillStyle = '#15543c';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('MOBILE', 360, 466);
  ctx.fillStyle = '#111d16';
  ctx.font = 'bold 21px Arial, sans-serif';
  ctx.fillText(mobile || '—', 360, 493);

  ctx.fillStyle = '#15543c';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('DRAW DATE', 590, 466);
  ctx.fillStyle = '#111d16';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText(formatDateDisplay(dateText), 590, 493);

  // Bottom Barcode Strip (replaces TOI watermark completely!)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 522, 800, 92);
  ctx.strokeStyle = '#c8c2af';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 522, 800, 92);
  drawBarcode(ctx, 56, 536, 280, 64, serial);
  ctx.fillStyle = '#1b1d1b';
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.fillText(serial, 366, 580);
  if (location) {
    ctx.fillStyle = '#4e5951';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.fillText(location.slice(0, 42), 366, 603);
  }

  // Right White Perforated Ticket Number & Scannable QR Box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(862, 108, 386, 506);
  ctx.strokeStyle = '#1e382b';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(862, 108, 386, 506);
  ctx.setLineDash([]);

  // Status badge pill
  const upperStatus = String(status || 'PAYMENT SUBMITTED').toUpperCase();
  ctx.fillStyle = '#f5c233';
  ctx.beginPath();
  ctx.roundRect(910, 126, 290, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#442600';
  ctx.font = 'bold 15px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(upperStatus.slice(0, 24), 1055, 149);

  // Ticket Number display
  ctx.fillStyle = '#536057';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('TICKET NUMBER', 1055, 186);

  const codeDisplay = codes.length > 1 ? codes.slice(0, 2).join(' · ') : primaryCode;
  ctx.fillStyle = '#111b15';
  ctx.font = codeDisplay.length > 12 ? 'bold 30px "Courier New", monospace' : 'bold 42px "Courier New", monospace';
  ctx.fillText(codeDisplay, 1055, 232);
  if (codes.length > 2) {
    ctx.fillStyle = '#15543c';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText(`+${codes.length - 2} more ticket(s) in booking`, 1055, 256);
  }

  // Scannable QR Code (Google Lens redirects to /verify-ticket)
  ctx.drawImage(qrImg, 955, 272, 200, 200);
  ctx.fillStyle = '#15543c';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('SCAN WITH GOOGLE LENS', 1055, 492);
  ctx.fillStyle = '#5a665d';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText('Verify ticket & winner details', 1055, 510);

  // Clean Platform Authorized Signature (NO forged gov director signature)
  drawSignature(ctx, 980, 562, '#173866');
  ctx.fillStyle = '#1a2921';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('AUTHORIZED SIGNATORY', 1055, 588);
  ctx.fillStyle = '#5a665d';
  ctx.font = '11px Arial, sans-serif';
  ctx.fillText('KERALA LOTTERY PORTAL', 1055, 604);
  ctx.textAlign = 'left';

  // Vertical ticket stub code on far right margin
  ctx.save();
  ctx.translate(1264, 360);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = '#2d4438';
  ctx.font = 'bold 20px "Courier New", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(primaryCode, 0, 0);
  ctx.restore();

  return canvas;
}

export async function downloadTicketPng(opts) {
  const canvas = await renderTicketCanvas(opts);
  const slug = (opts.codes?.[0] || 'ticket').replace(/[^A-Z0-9-]/gi, '');
  triggerPngDownload(canvas, `kerala-lottery-ticket-${slug}.png`);
}

export async function downloadTicketPdf(opts) {
  const canvas = await renderTicketCanvas(opts);
  const slug = (opts.codes?.[0] || 'ticket').replace(/[^A-Z0-9-]/gi, '');
  saveCanvasAsPdf(canvas, `kerala-lottery-ticket-${slug}.pdf`, 'landscape');
}

export async function renderCertificateCanvas({
  winnerName = 'Winner',
  ticketCode = 'KL-000000',
  winningAmount = 'Prize Confirmed',
  drawDate = '',
  collectionName = 'Kerala Lottery',
  bookingId = '',
}) {
  const W = 1400;
  const H = 920;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const verifyUrl = buildVerifyUrl(ticketCode, bookingId);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 240,
    margin: 1,
    color: { dark: '#0a2554', light: '#ffffff' },
  });
  const qrImg = await loadImage(qrDataUrl);

  // Cream parchment background
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#fffdf5');
  bg.addColorStop(0.5, '#fff9e6');
  bg.addColorStop(1, '#fdf4d6');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Double ornate gold border
  ctx.strokeStyle = '#c8961c';
  ctx.lineWidth = 10;
  ctx.strokeRect(20, 20, W - 40, H - 40);
  ctx.strokeStyle = '#e7c152';
  ctx.lineWidth = 3;
  ctx.strokeRect(34, 34, W - 68, H - 68);

  // Bottom decorative red & gold corner waves
  ctx.fillStyle = '#c81d1d';
  ctx.beginPath();
  ctx.moveTo(20, H - 20);
  ctx.lineTo(20, H - 180);
  ctx.quadraticCurveTo(100, H - 70, 260, H - 20);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W - 20, H - 20);
  ctx.lineTo(W - 20, H - 180);
  ctx.quadraticCurveTo(W - 100, H - 70, W - 260, H - 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = '#e7c152';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(20, H - 180);
  ctx.quadraticCurveTo(100, H - 70, 260, H - 20);
  ctx.moveTo(W - 20, H - 180);
  ctx.quadraticCurveTo(W - 100, H - 70, W - 260, H - 20);
  ctx.stroke();

  // Left scenic Kerala backwaters & houseboat illustration
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(56, 290, 275, 340, 18);
  ctx.clip();
  // Sky
  const sky = ctx.createLinearGradient(0, 290, 0, 500);
  sky.addColorStop(0, '#9bd5f3');
  sky.addColorStop(1, '#fff2c9');
  ctx.fillStyle = sky;
  ctx.fillRect(56, 290, 275, 220);
  // Water
  const water = ctx.createLinearGradient(0, 495, 0, 630);
  water.addColorStop(0, '#2c7e74');
  water.addColorStop(1, '#0b3e36');
  ctx.fillStyle = water;
  ctx.fillRect(56, 495, 275, 135);
  // Subtle water ripples
  ctx.strokeStyle = 'rgba(255,235,160,0.45)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 6; r++) {
    ctx.beginPath();
    ctx.moveTo(80 + r * 14, 520 + r * 16);
    ctx.lineTo(290 - r * 12, 520 + r * 16);
    ctx.stroke();
  }
  // Palm tree silhouette
  ctx.strokeStyle = '#3b2c1a';
  ctx.lineWidth = 9;
  ctx.beginPath();
  ctx.moveTo(96, 510);
  ctx.quadraticCurveTo(106, 410, 128, 342);
  ctx.stroke();
  ctx.strokeStyle = '#1b6d2e';
  ctx.lineWidth = 6;
  for (const [dx, dy] of [[-48, -14], [-34, -38], [26, -34], [52, -10], [44, 18], [-40, 16]]) {
    ctx.beginPath();
    ctx.moveTo(128, 342);
    ctx.quadraticCurveTo(128 + dx * 0.6, 342 + dy * 0.6 - 12, 128 + dx, 342 + dy);
    ctx.stroke();
  }
  // Houseboat
  ctx.fillStyle = '#5c3312';
  ctx.beginPath();
  ctx.moveTo(106, 488);
  ctx.lineTo(286, 488);
  ctx.lineTo(266, 518);
  ctx.lineTo(126, 518);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d3953e';
  ctx.beginPath();
  ctx.roundRect(136, 438, 122, 52, [28, 28, 0, 0]);
  ctx.fill();
  ctx.strokeStyle = '#6f4212';
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = '#fff5cf';
  for (let w = 0; w < 4; w++) {
    ctx.fillRect(150 + w * 25, 456, 16, 18);
  }
  ctx.restore();
  ctx.strokeStyle = '#e7c152';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.roundRect(56, 290, 275, 340, 18);
  ctx.stroke();

  // Top-left clean platform emblem
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0f3668';
  ctx.beginPath();
  ctx.arc(146, 128, 44, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#e7c152';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = '#f7d86c';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('KL', 146, 140);
  ctx.fillStyle = '#0f3668';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('OFFICIAL PORTAL', 146, 198);

  // Top-right colorful KL emblem
  ctx.fillStyle = '#009245';
  ctx.beginPath();
  ctx.moveTo(1165, 162);
  ctx.quadraticCurveTo(1150, 110, 1188, 92);
  ctx.quadraticCurveTo(1176, 128, 1178, 162);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f4b400';
  ctx.beginPath();
  ctx.moveTo(1182, 162);
  ctx.quadraticCurveTo(1182, 102, 1222, 82);
  ctx.quadraticCurveTo(1204, 122, 1196, 162);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#d91f26';
  ctx.beginPath();
  ctx.moveTo(1198, 162);
  ctx.quadraticCurveTo(1214, 96, 1264, 84);
  ctx.quadraticCurveTo(1234, 118, 1212, 162);
  ctx.closePath();
  ctx.fill();
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0f7a38';
  ctx.font = 'bold 26px Arial, sans-serif';
  ctx.fillText('KERALA', 1224, 134);
  ctx.fillStyle = '#c81d1d';
  ctx.fillText('LOTTERY', 1224, 162);

  // Top center main heading
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0b2561';
  ctx.font = 'bold 74px Georgia, serif';
  ctx.fillText('KERALA LOTTERY', W / 2, 122);
  ctx.font = 'italic bold 26px Georgia, serif';
  ctx.fillText('Win Win Dreams... Real Rewards...', W / 2, 162);

  // Red Ribbon Banner: WINNER ANNOUNCEMENT CERTIFICATE
  ctx.fillStyle = '#a80f0f';
  ctx.beginPath();
  ctx.moveTo(222, 232);
  ctx.lineTo(310, 214);
  ctx.lineTo(310, 314);
  ctx.lineTo(222, 336);
  ctx.lineTo(256, 276);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(W - 222, 232);
  ctx.lineTo(W - 310, 214);
  ctx.lineTo(W - 310, 314);
  ctx.lineTo(W - 222, 336);
  ctx.lineTo(W - 256, 276);
  ctx.closePath();
  ctx.fill();

  const ribbonGrad = ctx.createLinearGradient(0, 185, 0, 305);
  ribbonGrad.addColorStop(0, '#e32626');
  ribbonGrad.addColorStop(0.5, '#c40f0f');
  ribbonGrad.addColorStop(1, '#990b0b');
  ctx.fillStyle = ribbonGrad;
  ctx.beginPath();
  ctx.roundRect(290, 186, W - 580, 118, 22);
  ctx.fill();
  ctx.strokeStyle = '#f5d25c';
  ctx.lineWidth = 6;
  ctx.stroke();

  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 46px Georgia, serif';
  ctx.fillText('WINNER ANNOUNCEMENT', W / 2, 244);
  ctx.fillStyle = '#f5d76e';
  ctx.font = 'bold 30px Georgia, serif';
  ctx.fillText('★   CERTIFICATE   ★', W / 2, 286);

  // "This is to Certify that"
  ctx.fillStyle = '#153466';
  ctx.font = 'italic bold 36px Georgia, serif';
  ctx.fillText('This is to Certify that', W / 2, 356);
  ctx.strokeStyle = '#c8961c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(395, 344);
  ctx.lineTo(490, 344);
  ctx.moveTo(W - 490, 344);
  ctx.lineTo(W - 395, 344);
  ctx.stroke();

  // Dynamic Certificate Details Grid
  const leftX = 368;
  const colonX = 640;
  const valX = 668;
  const rows = [
    ['Winner Name', winnerName || 'Winner', '#0b2561', 42],
    ['Ticket Number', ticketCode || '—', '#0b2561', 42],
    ['Winning Amount', winningAmount || 'Prize Confirmed', '#c81d1d', 44],
    ['Draw Date', formatDateDisplay(drawDate), '#0b2561', 36],
  ];

  ctx.textAlign = 'left';
  rows.forEach(([label, value, color, size], i) => {
    const y = 426 + i * 64;
    ctx.fillStyle = '#122640';
    ctx.font = 'bold 31px Georgia, serif';
    ctx.fillText(label, leftX, y);
    ctx.fillText(':', colonX, y);
    ctx.fillStyle = color;
    const text = String(value);
    const adjSize = text.length > 22 ? Math.max(24, size - 12) : text.length > 15 ? size - 6 : size;
    ctx.font = `bold ${adjSize}px Georgia, serif`;
    ctx.fillText(text, valX, y);
  });

  // Right Gold Winner Medal Badge
  ctx.save();
  ctx.translate(1222, 480);
  // Red medal ribbons
  ctx.fillStyle = '#c40f0f';
  ctx.beginPath();
  ctx.moveTo(-58, 72);
  ctx.lineTo(-92, 198);
  ctx.lineTo(-32, 168);
  ctx.lineTo(0, 198);
  ctx.lineTo(0, 72);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(58, 72);
  ctx.lineTo(92, 198);
  ctx.lineTo(32, 168);
  ctx.lineTo(0, 198);
  ctx.lineTo(0, 72);
  ctx.closePath();
  ctx.fill();

  // Outer gold medal
  const medalGrad = ctx.createRadialGradient(-20, -24, 16, 0, 0, 114);
  medalGrad.addColorStop(0, '#fff2a8');
  medalGrad.addColorStop(0.55, '#ecc13a');
  medalGrad.addColorStop(1, '#b5800e');
  ctx.fillStyle = medalGrad;
  ctx.beginPath();
  ctx.arc(0, 0, 108, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#8b6007';
  ctx.lineWidth = 4;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.fillStyle = '#5a3a00';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.fillText('♛', 0, -54);
  const badgeText = String(winningAmount || 'PRIZE').replace(/\/-$/, '').trim();
  ctx.fillStyle = '#2d1c00';
  ctx.font = badgeText.length > 10 ? 'bold 24px Georgia, serif' : 'bold 30px Georgia, serif';
  ctx.fillText(badgeText.slice(0, 13), 0, -6);
  ctx.fillStyle = '#593b00';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText('OFFICIAL PRIZE', 0, 22);

  // Red "WINNER" banner across medal
  ctx.fillStyle = '#b91212';
  ctx.beginPath();
  ctx.roundRect(-92, 34, 184, 44, 10);
  ctx.fill();
  ctx.strokeStyle = '#f5d76e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 24px Georgia, serif';
  ctx.fillText('WINNER', 0, 64);
  ctx.restore();

  // Festive "Congratulations!" script
  ctx.textAlign = 'center';
  ctx.fillStyle = '#c81616';
  ctx.font = 'italic bold 78px Georgia, serif';
  ctx.fillText('★  Congratulations!  ★', W / 2, 718);

  ctx.fillStyle = '#122640';
  ctx.font = 'italic bold 28px Georgia, serif';
  ctx.fillText(`for winning the ${collectionName}.`, W / 2, 760);
  ctx.fillText('May this win bring happiness and prosperity.', W / 2, 796);

  // Bottom bar: Left label, Center scannable QR, Right authorized signature
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0b2561';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Kerala Lottery Portal', 148, 846);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#4e5951';
  ctx.fillText('Verified Winner Record', 148, 868);

  // Scannable QR Code linking to /verify-ticket
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(W / 2 - 46, 804, 92, 92);
  ctx.drawImage(qrImg, W / 2 - 44, 806, 88, 88);

  // Right Authorized Signature
  drawSignature(ctx, 1068, 828, '#173866');
  ctx.textAlign = 'center';
  ctx.fillStyle = '#0b2561';
  ctx.font = 'bold 20px Georgia, serif';
  ctx.fillText('Authorized Signatory', 1142, 856);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#4e5951';
  ctx.fillText('Kerala Lottery Booking Portal', 1142, 876);

  return canvas;
}

export async function downloadCertificatePng(opts) {
  const canvas = await renderCertificateCanvas(opts);
  const slug = (opts.ticketCode || 'winner').replace(/[^A-Z0-9-]/gi, '');
  triggerPngDownload(canvas, `kerala-lottery-winner-certificate-${slug}.png`);
}

export async function downloadCertificatePdf(opts) {
  const canvas = await renderCertificateCanvas(opts);
  const slug = (opts.ticketCode || 'winner').replace(/[^A-Z0-9-]/gi, '');
  saveCanvasAsPdf(canvas, `kerala-lottery-winner-certificate-${slug}.pdf`, 'landscape');
}
