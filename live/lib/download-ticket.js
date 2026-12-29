export function downloadTicketPng({
  codes = [],
  collectionName = 'Kerala Lottery',
  name = '',
  mobile = '',
  location = '',
  amount = '0.00',
  reference = '',
  status = 'PAYMENT SUBMITTED',
  bookingId = '',
  dateText = '',
}) {
  const width = 1040;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, '#053927');
  bg.addColorStop(0.55, '#0a5a3d');
  bg.addColorStop(1, '#083324');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Outer gold frame
  ctx.strokeStyle = '#e2bd47';
  ctx.lineWidth = 6;
  ctx.strokeRect(20, 20, width - 40, height - 40);

  // Inner subtle border
  ctx.strokeStyle = 'rgba(240, 201, 80, 0.45)';
  ctx.lineWidth = 2;
  ctx.strokeRect(32, 32, width - 64, height - 64);

  // Header band
  ctx.fillStyle = 'rgba(0, 0, 0, 0.22)';
  ctx.fillRect(32, 32, width - 64, 92);
  ctx.strokeStyle = 'rgba(226, 189, 71, 0.5)';
  ctx.beginPath();
  ctx.moveTo(32, 124);
  ctx.lineTo(width - 32, 124);
  ctx.stroke();

  // Brand title
  ctx.fillStyle = '#f5d76e';
  ctx.font = 'bold 34px Georgia, serif';
  ctx.fillText('✦ KERALA LOTTERY', 60, 82);
  ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.fillText('OFFICIAL BOOKING TICKET · 18+ PLAY RESPONSIBLY', 62, 108);

  // Status pill
  const pillText = status.toUpperCase();
  ctx.font = 'bold 15px Arial, sans-serif';
  const pillW = Math.max(190, ctx.measureText(pillText).width + 36);
  const pillX = width - 60 - pillW;
  ctx.fillStyle = pillText.includes('PAID') || pillText.includes('VERIFIED') || pillText.includes('WINNER') ? '#e2bd47' : 'rgba(226,189,71,0.22)';
  ctx.strokeStyle = '#e2bd47';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.roundRect(pillX, 56, pillW, 40, 20);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = pillText.includes('PAID') || pillText.includes('VERIFIED') || pillText.includes('WINNER') ? '#063826' : '#f5e49b';
  ctx.textAlign = 'center';
  ctx.fillText(pillText, pillX + pillW / 2, 81);
  ctx.textAlign = 'left';

  // Main ticket area
  ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
  ctx.beginPath();
  ctx.roundRect(58, 148, width - 116, 118, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(226, 189, 71, 0.5)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 6]);
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.fillStyle = '#f0c950';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('TICKET NUMBER(S)', 82, 178);

  const codeLine = codes.join('  ·  ') || '—';
  ctx.fillStyle = '#ffffff';
  const fontSize = codeLine.length > 34 ? 26 : codeLine.length > 22 ? 32 : 42;
  ctx.font = `bold ${fontSize}px "Courier New", monospace`;
  ctx.fillText(codeLine.slice(0, 48), 82, 228);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = 'bold 16px Arial, sans-serif';
  ctx.fillText(collectionName.toUpperCase(), 82, 254);

  // Details grid
  const items = [
    ['NAME', name || 'Customer'],
    ['MOBILE', mobile || '—'],
    ['AMOUNT', `₹${amount}`],
    ['DRAW TIME', 'Daily 02:00 PM IST'],
    ['LOCATION', location || '—'],
    ['UTR / REF', reference || 'Pending verification'],
  ];

  items.forEach(([label, value], i) => {
    const col = i % 3;
    const row = Math.floor(i / 3);
    const x = 62 + col * 316;
    const y = 310 + row * 82;
    ctx.fillStyle = '#f0c950';
    ctx.font = 'bold 12px Arial, sans-serif';
    ctx.fillText(label, x, y);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 20px Arial, sans-serif';
    const text = String(value);
    ctx.fillText(text.length > 24 ? text.slice(0, 23) + '…' : text, x, y + 28);
  });

  // Footer
  ctx.strokeStyle = 'rgba(226, 189, 71, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(58, 466);
  ctx.lineTo(width - 58, 466);
  ctx.stroke();

  ctx.fillStyle = 'rgba(255, 255, 255, 0.78)';
  ctx.font = '13px Arial, sans-serif';
  ctx.fillText(`BOOKED: ${dateText || new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST`, 60, 496);
  if (bookingId) {
    ctx.fillText(`REF: ${bookingId.slice(0, 18)}`, 440, 496);
  }
  ctx.textAlign = 'right';
  ctx.fillStyle = '#f5e49b';
  ctx.font = 'bold 13px Arial, sans-serif';
  ctx.fillText('CHECK RESULT WITH MOBILE NUMBER', width - 60, 496);
  ctx.textAlign = 'left';

  // Side ticket notches
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(0, 280, 18, 0, Math.PI * 2);
  ctx.arc(width, 280, 18, 0, Math.PI * 2);
  ctx.fill();

  const fileSlug = (codes[0] || 'ticket').replace(/[^A-Z0-9-]/gi, '');
  const link = document.createElement('a');
  link.download = `kerala-lottery-${fileSlug}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}
