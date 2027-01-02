import InformationHeader from '../information-header';
import SiteFooter from '../site-footer';
import { getLiveSupportDetails } from '../../lib/support-details';
import { MobileResultChecker } from '../page-sections';

export const dynamic = 'force-dynamic';
export const metadata = {
  title: 'Check Ticket Status | Kerala Lottery',
  description: 'Check your ticket status and daily 2:00 PM IST draw results using your 10-digit mobile number.',
};

export default async function StatusCheckPage() {
  const support = await getLiveSupportDetails();
  return (
    <div className="page-shell page-results">
      <InformationHeader support={support} />
      <div className="page-hero">
        <span className="hero-pill">✦ NO LOGIN REQUIRED</span>
        <h1>Check Ticket Status</h1>
        <p>Enter your 10-digit mobile number to check your booking status, download your ticket, and view results at 2:00 PM IST.</p>
      </div>
      <main className="page-content">
        <div className="results-shortcut" style={{ display: 'block' }}>
          <MobileResultChecker />
        </div>
      </main>
      <SiteFooter support={support} />
    </div>
  );
}
