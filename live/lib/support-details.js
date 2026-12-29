import { db } from './db';

const defaults = {
  phone: '7763801835',
  email: 'keralakinglottery@gmail.com',
  address: 'Kerala Lottery Center, Thiruvananthapuram, Kerala - 695001',
  whatsapp: '7763801835',
  hours: 'Monday - Friday: 9:00 AM - 8:00 PM | Saturday: 9:00 AM - 6:00 PM | Sunday: 10:00 AM - 4:00 PM',
};

export function getSupportDetails() {
  return {
    phone: process.env.SUPPORT_PHONE ?? defaults.phone,
    email: process.env.SUPPORT_EMAIL ?? defaults.email,
    address: process.env.SUPPORT_ADDRESS ?? defaults.address,
    whatsapp: process.env.SUPPORT_WHATSAPP ?? defaults.whatsapp,
    hours: process.env.SUPPORT_HOURS ?? defaults.hours,
    upiId: process.env.PAYMENT_UPI_ID || 'financialconsultant393@okaxis',
    upiQrUrl: process.env.PAYMENT_UPI_QR_URL || '/payment-qr.jpeg',
  };
}

export async function getLiveSupportDetails() {
  const base = getSupportDetails();
  if (!process.env.DATABASE_URL) return base;
  try {
    const { rows } = await db().query('SELECT key, value FROM site_settings');
    const overrides = {};
    for (const row of rows) {
      if (row.value !== '') overrides[row.key] = row.value;
    }
    return { ...base, ...overrides };
  } catch {
    return base;
  }
}
