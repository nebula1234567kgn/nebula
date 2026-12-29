import SiteFooter from '../site-footer';
import InformationHeader from '../information-header';
import { getLiveSupportDetails } from '../../lib/support-details';
import BookingClient from './booking-client';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Book Tickets | Kerala Lottery', description: 'Select and reserve available Kerala Lottery tickets.' };

export default async function BookingPage() {
  const support = await getLiveSupportDetails();
  return <>
    <InformationHeader support={support} booking />
    <BookingClient />
    <SiteFooter support={support} />
  </>;
}
