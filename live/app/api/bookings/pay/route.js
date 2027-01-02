import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { auth } from '../../../../lib/auth';
import { db, identity } from '../../../../lib/db';
import { analyzePaymentScreenshot, perceptualHashDistance } from '../../../../lib/payment-verifier';

const privateHeaders = { 'Cache-Control': 'private, no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function verifyGuestToken(userId, bookingIds, token) {
  if (typeof token !== 'string' || !/^[0-9a-f]{64}$/i.test(token)) return false;
  const secret = process.env.NEON_AUTH_COOKIE_SECRET || process.env.RESERVATION_CRON_SECRET || process.env.DATABASE_URL || '';
  const expected = Buffer.from(createHmac('sha256', secret).update(`${userId}:${[...bookingIds].sort().join(',')}`).digest('hex'));
  const actual = Buffer.from(token.toLowerCase());
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

const allowedTypes = new Set(['image/jpeg', 'image/png', 'application/pdf']);
const minReceiptBytes = 4 * 1024; // Reject tiny dummy/1x1 blank files
const maxReceiptBytes = 2 * 1024 * 1024;
const MAX_PHASH_DISTANCE = 6; // Catches re-compressed / slightly resized repeated screenshots

function matchesMagicBytes(buf, mime) {
  if (!buf || buf.length < 5) return false;
  if (mime === 'image/jpeg') return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  if (mime === 'image/png') {
    return buf.length >= 8 && buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47 &&
      buf[4] === 0x0d && buf[5] === 0x0a && buf[6] === 0x1a && buf[7] === 0x0a;
  }
  if (mime === 'application/pdf') {
    return buf[0] === 0x25 && buf[1] === 0x50 && buf[2] === 0x44 && buf[3] === 0x46 && buf[4] === 0x2d;
  }
  return false;
}

export async function POST(request) {
  let client;
  try {
    const me = await identity(auth).catch(() => null);

    const contentType = request.headers.get('content-type') || '';
    let bookingIds = [];
    let transactionId = '';
    let guestToken = '';
    let clientOcrText = '';
    let receiptPhash = '';
    let receiptBuffer = null;
    let receiptType = null;

    if (contentType.includes('multipart/form-data')) {
      const form = await request.formData();
      const rawIds = form.get('bookingIds');
      try {
        bookingIds = JSON.parse(typeof rawIds === 'string' ? rawIds : '[]');
      } catch {
        bookingIds = [];
      }
      transactionId = typeof form.get('transactionId') === 'string' ? form.get('transactionId').trim() : '';
      guestToken = typeof form.get('guestToken') === 'string' ? form.get('guestToken').trim() : '';
      clientOcrText = typeof form.get('ocrText') === 'string' ? form.get('ocrText').slice(0, 8000) : '';
      const rawPhash = typeof form.get('receiptPhash') === 'string' ? form.get('receiptPhash').trim().toLowerCase() : '';
      if (/^[0-9a-f]{16}$/.test(rawPhash)) receiptPhash = rawPhash;

      const file = form.get('receipt');
      if (!file || typeof file !== 'object' || !('size' in file) || file.size <= 0) {
        return json({ error: 'Please upload your payment screenshot for verification.' }, 400);
      }
      if (!allowedTypes.has(file.type)) {
        return json({ error: 'Payment screenshot must be a JPG, PNG, or PDF file.' }, 400);
      }
      if (file.size < minReceiptBytes) {
        return json({ error: 'Uploaded screenshot file is too small or invalid. Upload the full UPI payment receipt.' }, 400);
      }
      if (file.size > maxReceiptBytes) {
        return json({ error: 'Payment screenshot must be 2 MB or smaller.' }, 400);
      }
      receiptBuffer = Buffer.from(await file.arrayBuffer());
      if (!matchesMagicBytes(receiptBuffer, file.type)) {
        return json({ error: 'Uploaded file content does not match JPG, PNG, or PDF.' }, 400);
      }
      receiptType = file.type;
    } else {
      const body = await request.json().catch(() => null);
      bookingIds = Array.isArray(body?.bookingIds) ? body.bookingIds : [];
      transactionId = typeof body?.transactionId === 'string' ? body.transactionId.trim() : '';
      guestToken = typeof body?.guestToken === 'string' ? body.guestToken.trim() : '';
      clientOcrText = typeof body?.ocrText === 'string' ? body.ocrText.slice(0, 8000) : '';
      const rawPhash = typeof body?.receiptPhash === 'string' ? body.receiptPhash.trim().toLowerCase() : '';
      if (/^[0-9a-f]{16}$/.test(rawPhash)) receiptPhash = rawPhash;
    }

    if (
      !Array.isArray(bookingIds) ||
      bookingIds.length < 1 ||
      bookingIds.length > 20 ||
      bookingIds.some(id => typeof id !== 'string' || !uuidRe.test(id))
    ) {
      return json({ error: 'Invalid booking selection.' }, 400);
    }

    transactionId = transactionId.toUpperCase();
    if (!/^[A-Z0-9]{8,30}$/.test(transactionId)) {
      return json({ error: 'Enter a valid Transaction / UTR ID (8–30 letters or digits, no spaces).' }, 400);
    }

    // Cryptographic SHA-256 hash always computed server-side from raw uploaded bytes.
    const receiptHash = receiptBuffer ? createHash('sha256').update(receiptBuffer).digest('hex') : null;

    await db().query('SELECT expire_unpaid_reservations()');

    // Read active merchant UPI ID from site_settings (with fallback).
    let expectedUpiId = '7828707526@ptaxis';
    try {
      const s = await db().query("SELECT value FROM site_settings WHERE key = 'upi_id' LIMIT 1");
      if (s.rows[0]?.value) expectedUpiId = String(s.rows[0].value).trim();
    } catch {}

    client = await db().connect();
    await client.query('BEGIN');

    const { rows: bookings } = await client.query(
      `SELECT b.id, b.user_id, b.ticket_id, b.amount_paise, b.payment_status
       FROM bookings b
       WHERE b.id = ANY($1::uuid[])
       FOR UPDATE`,
      [bookingIds]
    );

    if (bookings.length !== bookingIds.length) {
      await client.query('ROLLBACK');
      return json({ error: 'One or more bookings could not be found.' }, 404);
    }

    const ownerId = bookings[0].user_id;
    const sameOwner = bookings.every(b => b.user_id === ownerId);
    const authorizedAsUser = me && sameOwner && ownerId === me.user.id;
    const authorizedAsGuest = !me && sameOwner && ownerId.startsWith('guest:') && verifyGuestToken(ownerId, bookingIds, guestToken);
    if (!authorizedAsUser && !authorizedAsGuest) {
      await client.query('ROLLBACK');
      return json({ error: 'Sign in required or invalid booking token.' }, me ? 403 : 401);
    }

    if (bookings.some(b => b.payment_status !== 'pending')) {
      await client.query('ROLLBACK');
      return json({ error: 'One or more bookings are no longer pending payment.' }, 409);
    }

    // Advisory locks prevent race conditions on concurrent duplicate submissions.
    await client.query('SELECT pg_advisory_xact_lock(hashtext(upper($1)))', [transactionId]);
    if (receiptHash) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [receiptHash]);
    }
    if (receiptPhash) {
      await client.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`phash:${receiptPhash}`]);
    }

    // 1. Exact duplicate UTR or SHA-256 screenshot check.
    // Includes 'disabled' bookings so fraudsters cannot recycle blacklisted UTRs/screenshots.
    const duplicate = await client.query(
      `SELECT id, payment_status FROM bookings
       WHERE payment_status <> 'cancelled'
         AND NOT (id = ANY($1::uuid[]))
         AND (
           upper(transaction_id) = upper($2)
           OR ($3::text IS NOT NULL AND receipt_hash = $3)
         )
       LIMIT 1`,
      [bookingIds, transactionId, receiptHash]
    );
    const duplicatePayment = await client.query(
      `SELECT booking_id FROM payment_records
       WHERE upper(reference) = upper($1)
         AND NOT (booking_id = ANY($2::uuid[]))
       LIMIT 1`,
      [transactionId, bookingIds]
    );
    if (duplicate.rows.length > 0 || duplicatePayment.rows.length > 0) {
      await client.query('ROLLBACK');
      return json({
        error: 'Repeated payment detected: this Transaction / UTR ID or payment screenshot has already been used or blacklisted. Duplicate submissions are ignored.',
        duplicate: true,
        ocrStatus: 'duplicate',
      }, 409);
    }

    // 2. Near-duplicate visual screenshot check (64-bit dHash Hamming distance <= 6).
    if (receiptPhash) {
      const { rows: recentHashes } = await client.query(
        `SELECT id, receipt_phash FROM bookings
         WHERE receipt_phash IS NOT NULL
           AND payment_status <> 'cancelled'
           AND NOT (id = ANY($1::uuid[]))
         ORDER BY created_at DESC
         LIMIT 500`,
        [bookingIds]
      );
      const nearMatch = recentHashes.find(r => perceptualHashDistance(r.receipt_phash, receiptPhash) <= MAX_PHASH_DISTANCE);
      if (nearMatch) {
        await client.query('ROLLBACK');
        return json({
          error: 'Repeated screenshot detected: this payment image matches a previously submitted screenshot (even if cropped or re-saved). Duplicate submissions are ignored.',
          duplicate: true,
          ocrStatus: 'duplicate',
        }, 409);
      }
    }

    // 3. Analyze OCR report against DB total amount & active merchant UPI ID.
    // SECURITY: Client-supplied ocrText is strictly used to REJECT mismatches/failures and
    // score the submission for admin review — NEVER to auto-approve a booking as 'paid'
    // (which would allow an attacker to spoof ocrText via curl without paying).
    const totalPaise = bookings.reduce((sum, b) => sum + Number(b.amount_paise || 0), 0);
    const expectedAmount = totalPaise / 100;
    const verification = analyzePaymentScreenshot({
      ocrText: clientOcrText,
      enteredUtr: transactionId,
      expectedAmount,
      expectedUpiId,
    });

    if (verification.status === 'failed') {
      await client.query('ROLLBACK');
      return json({
        error: 'Payment verification failed: the uploaded screenshot indicates a FAILED / DECLINED / CANCELLED payment.',
        ocrStatus: 'failed',
        verification,
      }, 422);
    }

    if (verification.status === 'mismatch') {
      await client.query('ROLLBACK');
      return json({
        error: `Transaction ID mismatch: you entered ${transactionId}, but the screenshot shows ${verification.detectedUtr}. Please upload the exact screenshot matching your Transaction / UTR ID.`,
        ocrStatus: 'mismatch',
        verification,
      }, 422);
    }

    // Reject if OCR clearly detected a DIFFERENT amount than the DB booking total.
    if (verification.detectedAmount !== null && !verification.amountMatched) {
      await client.query('ROLLBACK');
      return json({
        error: `Amount mismatch: expected ₹${expectedAmount.toFixed(2)}, but the screenshot shows ₹${Number(verification.detectedAmount).toFixed(2)}.`,
        ocrStatus: 'mismatch',
        verification,
      }, 422);
    }

    const detectedAmountNum =
      verification.detectedAmount !== null && Number.isFinite(Number(verification.detectedAmount))
        ? Number(verification.detectedAmount)
        : null;

    const noteSuffix = verification.status === 'verified'
      ? ' [Awaiting final bank/admin confirmation — client OCR cannot bypass settlement verification]'
      : '';

    for (const b of bookings) {
      await client.query(
        `UPDATE bookings
         SET transaction_id = $1,
             receipt_data = COALESCE($2, receipt_data),
             receipt_type = COALESCE($3, receipt_type),
             receipt_hash = COALESCE($4, receipt_hash),
             receipt_phash = COALESCE(NULLIF($5, ''), receipt_phash),
             ocr_detected_utr = NULLIF($6, ''),
             ocr_detected_amount = $7,
             ocr_detected_app = NULLIF($8, ''),
             ocr_status = $9,
             ocr_score = $10,
             ocr_notes = $11
         WHERE id = $12`,
        [
          transactionId,
          receiptBuffer,
          receiptType,
          receiptHash,
          receiptPhash,
          verification.detectedUtr || '',
          detectedAmountNum,
          verification.upiApp || '',
          verification.status,
          verification.score,
          `${verification.summary}${noteSuffix}`.slice(0, 1000),
          b.id,
        ]
      );

      await client.query(
        `INSERT INTO audit_log (actor_id, booking_id, action) VALUES ($1, $2, 'payment_submitted')`,
        [ownerId, b.id]
      );
    }

    await client.query('COMMIT');
    return json({
      ok: true,
      updated: bookings.length,
      autoVerified: false,
      paymentStatus: 'pending',
      verification: {
        status: verification.status,
        score: verification.score,
        upiApp: verification.upiApp,
        detectedUtr: verification.detectedUtr,
        utrMatched: verification.utrMatched,
        amountMatched: verification.amountMatched,
        paymentState: verification.paymentState,
        payeeMatched: verification.payeeMatched,
        summary: `${verification.summary}${noteSuffix}`,
      },
    });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error?.code === '23505') {
      return json({
        error: 'Repeated payment detected: this Transaction / UTR ID has already been used. Duplicate submissions are ignored.',
        duplicate: true,
        ocrStatus: 'duplicate',
      }, 409);
    }
    console.error('Payment submission failed', error);
    return json({ error: 'Unable to save payment details right now.' }, 500);
  } finally {
    client?.release();
  }
}
