export async function GET() {
  return Response.json({ error: 'QR codes are no longer available.' }, { status: 410 });
}
