import SiteFooter from '../site-footer';
import InformationHeader from '../information-header';
import { getSupportDetails } from '../../lib/support-details';
import BookingClient from './booking-client';

export const metadata = { title: 'Book Tickets | Kerala Lottery', description: 'Select and reserve available Kerala Lottery tickets.' };

export default function BookingPage() {
  const support = getSupportDetails();
  return <>
    <InformationHeader support={support} booking />
    <BookingClient />
    <SiteFooter support={support} />
  </>;
}
