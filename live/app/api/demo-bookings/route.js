export async function GET() {
  return Response.json({ error: 'Demo bookings have been retired.' }, { status: 410 });
}

export async function POST() {
  return Response.json({ error: 'Demo bookings have been retired.' }, { status: 410 });
}
