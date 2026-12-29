import { getLiveSupportDetails } from '../../../lib/support-details';

export const dynamic = 'force-dynamic';

export async function GET() {
  return Response.json(await getLiveSupportDetails(), { headers: { 'Cache-Control': 'no-store' } });
}
