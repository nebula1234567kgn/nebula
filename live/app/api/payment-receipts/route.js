export async function POST() {
  return Response.json({ error: 'Public payment uploads have closed. Contact support about an existing booking.' }, { status: 410 });
}
