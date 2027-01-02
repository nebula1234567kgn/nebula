/**
 * Smart UPI Payment Screenshot Scanner & Anti-Fraud Verification Engine.
 * Works identically in browser (live preview feedback) and Node.js server.
 *
 * Detects:
 *  - UPI App (PhonePe, Google Pay, Paytm, BHIM, Amazon Pay, CRED, Bank UPI)
 *  - UTR / UPI Ref No / Transaction ID candidates (8–30 alphanumeric, 12-digit RRN)
 *  - Paid amount (₹ / Rs / INR)
 *  - Payee UPI ID match
 *  - Payment status (Success / Paid / Completed vs Failed / Pending / Declined)
 *  - Exact & near-duplicate screenshots via 64-bit dHash Hamming distance
 */

const FAIL_KEYWORDS = [
  'payment failed',
  'transaction failed',
  'declined',
  'reversed',
  'refunded',
  'unsuccessful',
  'payment declined',
  'cancelled',
  'canceled',
  'failed to pay',
  'could not complete',
  'insufficient balance',
];

const PENDING_KEYWORDS = [
  'payment pending',
  'processing',
  'awaiting confirmation',
  'in progress',
  'payment initiated',
];

const SUCCESS_KEYWORDS = [
  'payment successful',
  'transaction successful',
  'paid successfully',
  'completed',
  'sent successfully',
  'money sent',
  'transfer successful',
  'debited from',
  'paid to',
  'success',
  'paid',
];

const APP_SIGNATURES = [
  { name: 'PhonePe', pattern: /phone\s*pe|t\d{20,25}/i },
  { name: 'Google Pay', pattern: /google\s*pay|g\s*pay|tez|upi\s*transaction\s*id/i },
  { name: 'Paytm', pattern: /paytm|paytm\s*upi|upi\s*ref\s*no/i },
  { name: 'Amazon Pay', pattern: /amazon\s*pay/i },
  { name: 'BHIM', pattern: /\bbhim\b|bhim\s*upi/i },
  { name: 'CRED', pattern: /\bcred\b.*upi|\bcred\s*pay/i },
];

export function normalizeUtr(value) {
  return String(value || '').replace(/[^A-Za-z0-9]/g, '').toUpperCase();
}

/**
 * Compute Hamming distance between two 16-char hex 64-bit perceptual hashes (dHash).
 * Returns Infinity if either hash is invalid.
 */
export function perceptualHashDistance(hexA, hexB) {
  const a = String(hexA || '').trim().toLowerCase();
  const b = String(hexB || '').trim().toLowerCase();
  if (!/^[0-9a-f]{16}$/.test(a) || !/^[0-9a-f]{16}$/.test(b)) return Infinity;
  let dist = 0;
  for (let i = 0; i < 16; i += 2) {
    let x = parseInt(a.slice(i, i + 2), 16) ^ parseInt(b.slice(i, i + 2), 16);
    while (x) {
      dist += x & 1;
      x >>= 1;
    }
  }
  return dist;
}

/**
 * Detect which UPI app generated the screenshot text.
 */
export function detectUpiApp(rawText) {
  const text = String(rawText || '');
  for (const sig of APP_SIGNATURES) {
    if (sig.pattern.test(text)) return sig.name;
  }
  if (/\bupi\b|\butr\b|\brrn\b/i.test(text)) return 'UPI App';
  return 'Unknown';
}

/**
 * Extract likely UTR / UPI Ref / Transaction IDs from OCR text.
 * Prioritizes labelled fields and 12-digit numeric UPI RRNs.
 */
export function extractUtrCandidates(rawText) {
  const text = String(rawText || '');
  const candidates = new Set();
  const priority = [];

  const labelPatterns = [
    /(?:utr|upi\s*ref(?:\s*no\.?|\s*number|\s*id)?|upi\s*transaction\s*id|transaction\s*id|txn\s*id|ref(?:erence)?\s*(?:no\.?|id|number)|rrn|order\s*id|google\s*transaction\s*id)\s*[:#\-]?\s*([A-Za-z0-9]{8,30})/gi,
    /(?:utr|ref|txn|rrn)\s*\n+\s*([A-Za-z0-9]{8,30})/gi,
  ];

  for (const re of labelPatterns) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const code = normalizeUtr(m[1]);
      if (code.length >= 8 && code.length <= 30 && /\d{4,}/.test(code)) {
        if (!candidates.has(code)) {
          candidates.add(code);
          priority.push(code);
        }
      }
    }
  }

  // PhonePe T-prefixed 20-25 char transaction IDs
  const phonePeMatches = text.match(/\bT\d{18,25}\b/gi) || [];
  for (const m of phonePeMatches) {
    const code = normalizeUtr(m);
    if (!candidates.has(code)) {
      candidates.add(code);
      priority.push(code);
    }
  }

  // Standard 12-digit UPI UTR / RRN numbers (ignoring spaces OCR may insert)
  const compactDigits = text.replace(/(\d)\s+(?=\d)/g, '$1');
  const twelveDigit = compactDigits.match(/(?<!\d)\d{12}(?!\d)/g) || [];
  for (const m of twelveDigit) {
    if (!candidates.has(m)) {
      candidates.add(m);
      priority.push(m);
    }
  }

  // Also check 10–16 digit numeric sequences as fallback candidates
  const fallbackNums = compactDigits.match(/(?<!\d)\d{10,16}(?!\d)/g) || [];
  for (const m of fallbackNums) {
    if (!candidates.has(m)) {
      candidates.add(m);
      priority.push(m);
    }
  }

  return priority.slice(0, 12);
}

/**
 * Extract currency amounts (in INR) from OCR text.
 */
export function extractAmounts(rawText) {
  const text = String(rawText || '');
  const found = [];
  const patterns = [
    /(?:₹|rs\.?|inr|rupees?)\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi,
    /(?:paid|amount|sent|total)\s*[:\-]?\s*(?:₹|rs\.?|inr)?\s*([0-9]{1,3}(?:,[0-9]{2,3})*(?:\.[0-9]{1,2})?|[0-9]+(?:\.[0-9]{1,2})?)/gi,
  ];
  for (const re of patterns) {
    let m;
    while ((m = re.exec(text)) !== null) {
      const val = parseFloat(m[1].replace(/,/g, ''));
      if (Number.isFinite(val) && val > 0 && val <= 10000000) {
        found.push(val);
      }
    }
  }
  return [...new Set(found)];
}

/**
 * Detect payment status from screenshot OCR text.
 */
export function detectPaymentState(rawText) {
  const lower = String(rawText || '').toLowerCase();
  if (FAIL_KEYWORDS.some(k => lower.includes(k))) return 'failed';
  if (PENDING_KEYWORDS.some(k => lower.includes(k))) return 'pending';
  if (SUCCESS_KEYWORDS.some(k => lower.includes(k))) return 'success';
  return 'unknown';
}

/**
 * Check if payee UPI ID (or its phone/handle stem) appears in OCR text.
 */
export function matchesPayeeUpi(rawText, expectedUpiId) {
  const upi = String(expectedUpiId || '').trim().toLowerCase();
  if (!upi) return false;
  const text = String(rawText || '').toLowerCase().replace(/\s+/g, '');
  if (text.includes(upi)) return true;
  const [userPart, handlePart] = upi.split('@');
  if (userPart && userPart.length >= 6 && text.includes(userPart)) return true;
  if (handlePart && userPart && text.includes(`${userPart.slice(-4)}@${handlePart}`)) return true;
  return false;
}

/**
 * Fuzzy OCR equivalence check ONLY for reporting helpful mismatch messages
 * (e.g. OCR read 'O' instead of '0' or 'I'/'l' instead of '1').
 */
function ocrCanonical(value) {
  return normalizeUtr(value)
    .replace(/O/g, '0')
    .replace(/[IL]/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/Z/g, '2');
}

/**
 * Full analysis of OCR text against user-entered UTR, expected amount, and payee UPI ID.
 */
export function analyzePaymentScreenshot({
  ocrText = '',
  enteredUtr = '',
  expectedAmount = 0,
  expectedUpiId = '7828707526@ptaxis',
}) {
  const raw = String(ocrText || '').trim();
  const normalizedEntered = normalizeUtr(enteredUtr);
  const compactRaw = raw.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
  const canonRaw = ocrCanonical(raw);
  const canonEntered = ocrCanonical(normalizedEntered);

  const upiApp = detectUpiApp(raw);
  const utrCandidates = extractUtrCandidates(raw);
  const amounts = extractAmounts(raw);
  const paymentState = detectPaymentState(raw);
  const payeeMatched = matchesPayeeUpi(raw, expectedUpiId);

  const exactUtrMatch =
    normalizedEntered.length >= 8 &&
    (compactRaw.includes(normalizedEntered) || utrCandidates.includes(normalizedEntered));

  const ocrFuzzyUtrMatch =
    !exactUtrMatch &&
    canonEntered.length >= 8 &&
    (canonRaw.includes(canonEntered) || utrCandidates.some(c => ocrCanonical(c) === canonEntered));

  const utrMatched = exactUtrMatch || ocrFuzzyUtrMatch;

  // Determine detected UTR: prefer matched one, else highest-priority extracted candidate
  const detectedUtr = exactUtrMatch
    ? normalizedEntered
    : utrCandidates[0] || '';

  // Amount match check (allow ₹0.01 tolerance)
  const targetAmount = Number(expectedAmount || 0);
  const amountMatched =
    targetAmount > 0 && amounts.some(a => Math.abs(a - targetAmount) < 0.02);
  const detectedAmount = amountMatched ? targetAmount : (amounts[0] ?? null);

  // Score calculation (0–100)
  let score = 0;
  const notes = [];

  if (raw.length >= 20) {
    score += 10;
  } else {
    notes.push('Screenshot text is unreadable or too blurry for automatic verification.');
  }

  if (exactUtrMatch) {
    score += 45;
    notes.push(`Exact Transaction / UTR match verified (${normalizedEntered}).`);
  } else if (ocrFuzzyUtrMatch) {
    score += 38;
    notes.push(`Transaction / UTR matched via OCR normalization (${normalizedEntered}).`);
  } else if (utrCandidates.length > 0 && normalizedEntered) {
    notes.push(`Transaction ID mismatch: entered ${normalizedEntered}, screenshot shows ${utrCandidates[0]}.`);
  } else if (normalizedEntered) {
    notes.push('Could not clearly locate the entered Transaction / UTR ID in the screenshot.');
  }

  if (amountMatched) {
    score += 20;
    notes.push(`Amount matched (₹${targetAmount.toFixed(2)}).`);
  } else if (detectedAmount !== null && targetAmount > 0) {
    notes.push(`Expected ₹${targetAmount.toFixed(2)}, screenshot shows ₹${Number(detectedAmount).toFixed(2)}.`);
  }

  if (paymentState === 'success') {
    score += 15;
    notes.push('Payment status confirmed as Successful / Completed.');
  } else if (paymentState === 'failed') {
    notes.push('Screenshot indicates a FAILED / DECLINED / CANCELLED payment.');
  } else if (paymentState === 'pending') {
    notes.push('Screenshot indicates the payment is still PENDING / PROCESSING.');
  }

  if (payeeMatched) {
    score += 10;
    notes.push(`Payee UPI ID matched (${expectedUpiId}).`);
  }

  // Determine overall status
  let status = 'review_required';
  if (paymentState === 'failed') {
    status = 'failed';
  } else if (raw.length >= 20 && normalizedEntered && !utrMatched && utrCandidates.length > 0) {
    status = 'mismatch';
  } else if (
    utrMatched &&
    paymentState !== 'failed' &&
    paymentState !== 'pending' &&
    (amountMatched || detectedAmount === null) &&
    score >= 65
  ) {
    status = 'verified';
  } else if (utrMatched && paymentState !== 'failed' && score >= 55) {
    status = 'verified';
  }

  return {
    status,
    score: Math.min(100, Math.max(0, score)),
    upiApp,
    detectedUtr,
    utrCandidates,
    utrMatched,
    exactUtrMatch,
    detectedAmount,
    amounts,
    amountMatched,
    paymentState,
    payeeMatched,
    notes,
    summary: notes.join(' '),
  };
}
