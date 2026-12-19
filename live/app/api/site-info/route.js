import { getSupportDetails } from '../../../lib/support-details';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(getSupportDetails(), { headers: { 'Cache-Control': 'no-store' } });
}
