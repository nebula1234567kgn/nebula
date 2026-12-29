import { NextResponse } from 'next/server';

const WINDOW_MS = 60_000;
const buckets = new Map();

const BLOCKED_PATH_RE = /^\/(\.env|\.git|wp-admin|wp-login|xmlrpc\.php|phpmyadmin|actuator|cgi-bin)/i;
const ALLOWED_HOSTS = new Set([
  'keralakinglottery.org',
  'www.keralakinglottery.org',
  'nebula-five-gamma.vercel.app',
  'localhost',
  '127.0.0.1',
]);

function getClientIp(request) {
  const fwd = request.headers.get('x-forwarded-for');
  if (fwd) return fwd.split(',')[0].trim();
  return request.headers.get('x-real-ip') || 'unknown';
}

function isRateLimited(key, limit) {
  const now = Date.now();
  // Prevent unbounded memory growth across warm instances.
  if (buckets.size > 5000) {
    for (const [k, v] of buckets) {
      if (now > v.resetAt) buckets.delete(k);
    }
  }
  const entry = buckets.get(key);
  if (!entry || now > entry.resetAt) {
    buckets.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > limit;
}

function isAllowedOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return true;
  try {
    const originHost = new URL(origin).hostname.toLowerCase();
    const requestHost = (request.headers.get('host') || '').split(':')[0].toLowerCase();
    return originHost === requestHost || ALLOWED_HOSTS.has(originHost);
  } catch {
    return false;
  }
}

export function proxy(request) {
  const { pathname, search } = request.nextUrl;
  const method = request.method.toUpperCase();

  // Block null-byte injections and automated scanner probes.
  if (pathname.includes('\0') || search.includes('%00') || BLOCKED_PATH_RE.test(pathname)) {
    return new NextResponse('Forbidden', { status: 403 });
  }

  if (pathname.startsWith('/api/')) {
    // CSRF origin verification on state-changing API routes (except bearer-authenticated cron).
    if (
      !pathname.startsWith('/api/cron/') &&
      ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method) &&
      !isAllowedOrigin(request)
    ) {
      return NextResponse.json({ error: 'Cross-origin request blocked.' }, { status: 403 });
    }

    const ip = getClientIp(request);
    let limit = 0;
    let bucket = '';
    if (pathname.startsWith('/api/auth/')) {
      limit = 25;
      bucket = 'auth';
    } else if (pathname.startsWith('/api/check-result')) {
      limit = 40;
      bucket = 'check';
    } else if (pathname.startsWith('/api/bookings')) {
      limit = 30;
      bucket = 'bookings';
    } else if (
      pathname.startsWith('/api/roles') ||
      pathname.startsWith('/api/settings') ||
      pathname.startsWith('/api/verify') ||
      pathname.startsWith('/api/customers') ||
      pathname.startsWith('/api/customer-bookings')
    ) {
      limit = 60;
      bucket = 'admin';
    }

    if (limit > 0 && isRateLimited(`${bucket}:${ip}`, limit)) {
      return NextResponse.json(
        { error: 'Too many requests. Please wait a minute and try again.' },
        { status: 429, headers: { 'Retry-After': '60' } }
      );
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|icon.svg|payment-qr.jpeg).*)'],
};
