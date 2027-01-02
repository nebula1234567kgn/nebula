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

// Parses any admin-set prize text (e.g. "20 lakhs", "₹20,00,000/-", "12 Lakhs", "1 Crore", "50,000")
// into a crisp two-line gold medal badge: { top: "20", bottom: "LAKHS" }.
function parsePrizeBadge(rawAmount) {
  const raw = String(rawAmount || '').trim();
  if (!raw) return { top: 'PRIZE', bottom: 'CONFIRMED' };

  const lower = raw.toLowerCase();
  const croreMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:cr|crore|crores)/);
  if (croreMatch) {
    return { top: croreMatch[1], bottom: Number(croreMatch[1]) === 1 ? 'CRORE' : 'CRORES' };
  }
  const lakhMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:l|lac|lacs|lakh|lakhs)/);
  if (lakhMatch) {
    return { top: lakhMatch[1], bottom: Number(lakhMatch[1]) === 1 ? 'LAKH' : 'LAKHS' };
  }
  const kMatch = lower.match(/(\d+(?:\.\d+)?)\s*(?:k|thousand)/);
  if (kMatch) {
    return { top: `₹${kMatch[1]}K`, bottom: 'PRIZE' };
  }

  // Extract pure numeric rupees (e.g. "₹ 20,00,000/-" -> 2000000)
  const numericOnly = raw.replace(/[^0-9.]/g, '');
  const val = Number(numericOnly);
  if (Number.isFinite(val) && val > 0) {
    if (val >= 10000000) {
      const cr = val / 10000000;
      const crText = Number.isInteger(cr) ? String(cr) : cr.toFixed(1).replace(/\.0$/, '');
      return { top: crText, bottom: cr === 1 ? 'CRORE' : 'CRORES' };
    }
    if (val >= 100000) {
      const lk = val / 100000;
      const lkText = Number.isInteger(lk) ? String(lk) : lk.toFixed(1).replace(/\.0$/, '');
      return { top: lkText, bottom: lk === 1 ? 'LAKH' : 'LAKHS' };
    }
    if (val >= 1000) {
      const k = val / 1000;
      const kText = Number.isInteger(k) ? String(k) : k.toFixed(1).replace(/\.0$/, '');
      return { top: `₹${kText}K`, bottom: 'PRIZE' };
    }
    return { top: `₹${Math.round(val)}`, bottom: 'PRIZE' };
  }

  return { top: raw.replace(/\/-$/, '').slice(0, 10).toUpperCase(), bottom: 'PRIZE' };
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
  amount = '50.00',
  reference = '',
  bookingId = '',
}) {
  const W = 1280;
  const H = 680;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const primaryCode = codes[0] || 'KL-000000';
  const serial = (reference || bookingId || primaryCode).replace(/[^A-Z0-9]/gi, '').toUpperCase().slice(0, 14) || 'KL2026TICKET';
  const verifyUrl = buildVerifyUrl(primaryCode, bookingId);
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, {
    width: 340,
    margin: 1,
    color: { dark: '#111111', light: '#ffffff' },
  });
  const qrImg = await loadImage(qrDataUrl);

  // Cream warm ticket base
  ctx.fillStyle = '#fdf4d7';
  ctx.fillRect(0, 0, W, H);

  // Subtle security wave guilloche texture across the cream ticket
  ctx.save();
  ctx.strokeStyle = 'rgba(180, 140, 40, 0.14)';
  ctx.lineWidth = 1.2;
  for (let y = 24; y < H - 40; y += 14) {
    ctx.beginPath();
    for (let x = 0; x <= W; x += 24) {
      const wave = Math.sin((x + y * 2) * 0.028) * 5;
      if (x === 0) ctx.moveTo(x, y + wave);
      else ctx.lineTo(x, y + wave);
    }
    ctx.stroke();
  }
  ctx.restore();

  // Left vibrant golden-orange background sweep
  const leftGrad = ctx.createLinearGradient(0, 0, 880, H);
  leftGrad.addColorStop(0, '#f8cc4e');
  leftGrad.addColorStop(0.55, '#f2b12b');
  leftGrad.addColorStop(1, '#e68c14');
  ctx.fillStyle = leftGrad;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(835, 0);
  ctx.lineTo(560, H);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fill();

  // Top & bottom subtle fine patterned security strips (clean, NO scan text)
  ctx.fillStyle = '#33463a';
  ctx.fillRect(0, 0, W, 16);
  ctx.fillRect(0, H - 36, W, 36);
  ctx.save();
  ctx.strokeStyle = 'rgba(245, 228, 155, 0.25)';
  ctx.lineWidth = 1.5;
  for (let x = 0; x < W + 40; x += 18) {
    ctx.beginPath();
    ctx.moveTo(x, H - 36);
    ctx.lineTo(x - 16, H);
    ctx.stroke();
  }
  ctx.restore();

  // Left burgundy accent diamond (2nd Prize)
  ctx.save();
  ctx.translate(148, 304);
  ctx.rotate(-0.22);
  ctx.fillStyle = '#992d17';
  ctx.beginPath();
  ctx.roundRect(-124, -154, 248, 308, 36);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,220,140,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fde6a6';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('2ND PRIZE', 144, 214);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 68px Georgia, serif';
  ctx.fillText('₹50L', 144, 290);
  ctx.font = 'bold 17px Arial, sans-serif';
  ctx.fillText('COMMON TO ALL', 144, 330);
  ctx.fillText('SERIES', 144, 352);

  // Center bright yellow diamond (1st Prize)
  ctx.save();
  ctx.translate(395, 296);
  ctx.rotate(0.18);
  ctx.fillStyle = '#fff038';
  ctx.beginPath();
  ctx.roundRect(-150, -172, 300, 344, 40);
  ctx.fill();
  ctx.strokeStyle = '#c88400';
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#6c3e00';
  ctx.font = 'bold 24px Arial, sans-serif';
  ctx.fillText('1ST PRIZE', 395, 210);
  ctx.fillStyle = '#8e1b0a';
  ctx.font = 'bold 80px Georgia, serif';
  ctx.fillText('₹1 CR', 395, 298);
  ctx.fillStyle = '#5f3b00';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText('COMMON TO ALL', 395, 344);
  ctx.fillText('SERIES', 395, 368);

  // Right orange diamond (3rd Prize)
  ctx.save();
  ctx.translate(662, 302);
  ctx.rotate(-0.14);
  ctx.fillStyle = '#e8521c';
  ctx.beginPath();
  ctx.roundRect(-120, -158, 240, 316, 32);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,235,190,0.45)';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.restore();
  ctx.fillStyle = '#fff3d4';
  ctx.font = 'bold 20px Arial, sans-serif';
  ctx.fillText('3RD PRIZE', 664, 216);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 60px Georgia, serif';
  ctx.fillText('₹25L', 664, 286);

  // Price sticker badge on 3rd prize diamond
  ctx.fillStyle = '#fffdf4';
  ctx.strokeStyle = '#992d17';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.roundRect(590, 348, 148, 80, 14);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#7b2210';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('TICKET PRICE', 664, 374);
  ctx.font = 'bold 36px Arial, sans-serif';
  ctx.fillText(`₹${amount}`, 664, 412);
  ctx.textAlign = 'left';

  // Top Header Branding (Clean Kerala Lottery emblem, no TOI)
  ctx.fillStyle = '#114d36';
  ctx.font = 'bold 32px Georgia, serif';
  ctx.fillText('✦ KERALA LOTTERY', 38, 66);
  ctx.fillStyle = '#4e3500';
  ctx.font = 'bold 18px Arial, sans-serif';
  ctx.fillText(collectionName.toUpperCase(), 40, 94);

  // Top-right Collection banner
  ctx.fillStyle = '#2d4438';
  ctx.beginPath();
  ctx.roundRect(790, 32, 460, 62, 10);
  ctx.fill();
  ctx.strokeStyle = '#e7c152';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#f5d76e';
  ctx.font = 'bold 28px Georgia, serif';
  ctx.textAlign = 'center';
  ctx.fillText(collectionName.toUpperCase(), 1020, 72);
  ctx.textAlign = 'left';

  // Bottom Barcode Strip + Serial (Clean white strip matching reference ticket, NO name/mobile/TOI)
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(36, 514, 800, 102);
  ctx.strokeStyle = '#c8c2af';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(36, 514, 800, 102);
  drawBarcode(ctx, 58, 532, 290, 66, serial);
  ctx.fillStyle = '#1b1d1b';
  ctx.font = 'bold 38px "Courier New", monospace';
  ctx.fillText(serial, 384, 578);

  // Right White Perforated Ticket Number & Scannable QR Box
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(862, 114, 386, 502);
  ctx.strokeStyle = '#1e382b';
  ctx.lineWidth = 3;
  ctx.setLineDash([10, 7]);
  ctx.strokeRect(862, 114, 386, 502);
  ctx.setLineDash([]);

  // Subtle diagonal micro-texture inside right stub
  ctx.save();
  ctx.strokeStyle = 'rgba(21, 84, 60, 0.06)';
  ctx.lineWidth = 1;
  for (let y = 470; y < 608; y += 8) {
    ctx.beginPath();
    ctx.moveTo(880, y);
    ctx.lineTo(1230, y);
    ctx.stroke();
  }
  ctx.restore();

  // Yellow TICKET NUMBER pill
  ctx.fillStyle = '#f5c233';
  ctx.beginPath();
  ctx.roundRect(928, 134, 254, 34, 17);
  ctx.fill();
  ctx.fillStyle = '#442600';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('TICKET NUMBER', 1055, 157);

  // Bold Ticket Number
  const codeDisplay = codes.length > 1 ? codes.slice(0, 2).join(' · ') : primaryCode;
  ctx.fillStyle = '#111b15';
  ctx.font = codeDisplay.length > 12 ? 'bold 30px "Courier New", monospace' : 'bold 44px "Courier New", monospace';
  ctx.fillText(codeDisplay, 1055, 212);
  if (codes.length > 2) {
    ctx.fillStyle = '#15543c';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.fillText(`+${codes.length - 2} more`, 1055, 236);
  }

  // Crisp scannable QR Code (NO text underneath!)
  ctx.drawImage(qrImg, 938, 252, 234, 234);

  // Clean Authorized Signatory signature
  drawSignature(ctx, 980, 548, '#173866');
  ctx.fillStyle = '#1a2921';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('AUTHORIZED SIGNATORY', 1055, 576);
  ctx.fillStyle = '#5a665d';
  ctx.font = '12px Arial, sans-serif';
  ctx.fillText('KERALA LOTTERY PORTAL', 1055, 594);
  ctx.textAlign = 'left';

  // Vertical ticket stub code on far right margin
  ctx.save();
  ctx.translate(1264, 365);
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
  mobile = '',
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
  const sky = ctx.createLinearGradient(0, 290, 0, 500);
  sky.addColorStop(0, '#9bd5f3');
  sky.addColorStop(1, '#fff2c9');
  ctx.fillStyle = sky;
  ctx.fillRect(56, 290, 275, 220);
  const water = ctx.createLinearGradient(0, 495, 0, 630);
  water.addColorStop(0, '#2c7e74');
  water.addColorStop(1, '#0b3e36');
  ctx.fillStyle = water;
  ctx.fillRect(56, 495, 275, 135);
  ctx.strokeStyle = 'rgba(255,235,160,0.45)';
  ctx.lineWidth = 2;
  for (let r = 0; r < 6; r++) {
    ctx.beginPath();
    ctx.moveTo(80 + r * 14, 520 + r * 16);
    ctx.lineTo(290 - r * 12, 520 + r * 16);
    ctx.stroke();
  }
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
  ctx.fillText('This is to Certify that', W / 2, 354);
  ctx.strokeStyle = '#c8961c';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(395, 342);
  ctx.lineTo(490, 342);
  ctx.moveTo(W - 490, 342);
  ctx.lineTo(W - 395, 342);
  ctx.stroke();

  // Dynamic Certificate Details Grid (Full Name, Mobile Number, Ticket Number, Winning Amount, Draw Date)
  const leftX = 368;
  const colonX = 650;
  const valX = 678;
  const rows = [
    ['Winner Name', winnerName || 'Winner', '#0b2561', 38],
    ['Mobile Number', mobile || '—', '#0b2561', 34],
    ['Ticket Number', ticketCode || '—', '#0b2561', 38],
    ['Winning Amount', winningAmount || 'Prize Confirmed', '#c81d1d', 40],
    ['Draw Date', formatDateDisplay(drawDate), '#0b2561', 34],
  ];

  ctx.textAlign = 'left';
  rows.forEach(([label, value, color, size], i) => {
    const y = 414 + i * 56;
    ctx.fillStyle = '#122640';
    ctx.font = 'bold 28px Georgia, serif';
    ctx.fillText(label, leftX, y);
    ctx.fillText(':', colonX, y);
    ctx.fillStyle = color;
    const text = String(value);
    const adjSize = text.length > 22 ? Math.max(22, size - 12) : text.length > 16 ? size - 6 : size;
    ctx.font = `bold ${adjSize}px Georgia, serif`;
    ctx.fillText(text, valX, y);
  });

  // Right Gold Winner Medal Badge (DYNAMICALLY matches admin-set prize e.g. "20" / "LAKHS")
  const badge = parsePrizeBadge(winningAmount);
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
  ctx.fillText('♛', 0, -56);

  ctx.fillStyle = '#2d1c00';
  ctx.font = badge.top.length > 5 ? 'bold 34px Georgia, serif' : 'bold 52px Georgia, serif';
  ctx.fillText(badge.top, 0, -6);

  ctx.fillStyle = '#4a3000';
  ctx.font = 'bold 22px Arial, sans-serif';
  ctx.fillText(badge.bottom, 0, 22);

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
  ctx.font = 'italic bold 76px Georgia, serif';
  ctx.fillText('★  Congratulations!  ★', W / 2, 722);

  ctx.fillStyle = '#122640';
  ctx.font = 'italic bold 26px Georgia, serif';
  ctx.fillText(`for winning the ${collectionName}.`, W / 2, 762);
  ctx.fillText('May this win bring happiness and prosperity.', W / 2, 796);

  // Bottom bar: Left label, Center scannable QR, Right authorized signature
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0b2561';
  ctx.font = 'bold 22px Georgia, serif';
  ctx.fillText('Kerala Lottery Portal', 148, 846);
  ctx.font = '14px Arial, sans-serif';
  ctx.fillStyle = '#4e5951';
  ctx.fillText('Verified Winner Record', 148, 868);

  // Scannable QR Code (no caption)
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
