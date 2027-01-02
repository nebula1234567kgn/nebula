'use client';

/**
 * Browser-side Payment Screenshot Scanner:
 *  - Computes a 64-bit difference hash (dHash) for near-duplicate screenshot detection.
 *  - Preprocesses the image (high-contrast grayscale) for accurate UPI OCR.
 *  - Runs Tesseract.js OCR with live progress updates.
 */

export async function computeImageDHash(file) {
  if (!file || !file.type?.startsWith('image/')) return '';
  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const w = 9;
        const h = 8;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve('');
        ctx.drawImage(img, 0, 0, w, h);
        const data = ctx.getImageData(0, 0, w, h).data;
        const gray = [];
        for (let i = 0; i < w * h; i++) {
          const r = data[i * 4];
          const g = data[i * 4 + 1];
          const b = data[i * 4 + 2];
          gray.push(0.299 * r + 0.587 * g + 0.114 * b);
        }
        let bits = '';
        for (let y = 0; y < h; y++) {
          for (let x = 0; x < w - 1; x++) {
            bits += gray[y * w + x] > gray[y * w + x + 1] ? '1' : '0';
          }
        }
        let hex = '';
        for (let i = 0; i < 64; i += 4) {
          hex += parseInt(bits.slice(i, i + 4), 2).toString(16);
        }
        resolve(hex);
      } catch {
        resolve('');
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve('');
    };
    img.src = url;
  });
}

async function preprocessForOcr(file) {
  return new Promise(resolve => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxWidth = 1400;
        const scale = img.naturalWidth > maxWidth ? maxWidth / img.naturalWidth : 1;
        const w = Math.max(1, Math.round(img.naturalWidth * scale));
        const h = Math.max(1, Math.round(img.naturalHeight * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) return resolve(file);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        // Subtle grayscale + contrast boost improves white-on-blue/green UPI screenshots
        const imageData = ctx.getImageData(0, 0, w, h);
        const d = imageData.data;
        for (let i = 0; i < d.length; i += 4) {
          const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
          const boosted = Math.max(0, Math.min(255, (lum - 128) * 1.25 + 128));
          d[i] = boosted;
          d[i + 1] = boosted;
          d[i + 2] = boosted;
        }
        ctx.putImageData(imageData, 0, 0);
        canvas.toBlob(blob => resolve(blob || file), 'image/png', 0.92);
      } catch {
        resolve(file);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });
}

export async function scanPaymentScreenshot(file, onProgress) {
  if (!file) return { text: '', phash: '', skipped: true };
  const phash = await computeImageDHash(file);
  if (!file.type?.startsWith('image/')) {
    return { text: '', phash, skipped: true, reason: 'PDF receipt selected — will be queued for verification.' };
  }
  onProgress?.({ status: 'Preparing screenshot…', progress: 0.1 });
  const prepared = await preprocessForOcr(file);
  onProgress?.({ status: 'Loading OCR scanner…', progress: 0.2 });

  const Tesseract = await import('tesseract.js');
  const result = await Tesseract.recognize(prepared, 'eng', {
    logger: m => {
      if (m?.status === 'recognizing text') {
        const p = 0.25 + (Number(m.progress) || 0) * 0.7;
        onProgress?.({ status: 'Scanning Transaction / UTR ID & amount…', progress: Math.min(0.95, p) });
      }
    },
  });
  onProgress?.({ status: 'Scan complete', progress: 1 });
  return {
    text: String(result?.data?.text || '').trim(),
    confidence: Number(result?.data?.confidence || 0),
    phash,
    skipped: false,
  };
}
