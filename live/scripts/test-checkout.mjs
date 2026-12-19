import assert from 'node:assert/strict';
import { POST as upload } from '../app/api/payment-receipts/route.js';
import { GET as qr } from '../app/api/bookings/[id]/qr/route.js';

for (const handler of [upload, qr]) assert.equal((await handler()).status, 410);
console.log('Retired payment-receipts and QR route checks passed.');
