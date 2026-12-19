// Development-only preview data. These prices, prizes and sold statuses are simulated.
const names = ['Daily Bumper', 'VVIP', 'Diwali Bumper', 'VIP', 'Festival Bumper'];
const prices = [5000, 14900, 20000, 14900, 50000];
const prefixes = ['KL', 'AB', 'A', 'B', 'K'];
const prizes = [
  { rank: 1, label: '1st prize', amount: '1 crore' },
  { rank: 2, label: '2nd prize', amount: '50 lakhs' },
  { rank: 3, label: '3rd prize', amount: '25 lakhs' },
  { rank: 4, label: '4th prize', amount: '12 lakhs' },
  { rank: 5, label: '5th prize', amount: '8 lakhs' },
  { rank: 6, label: '6th prize', amount: '5 lakhs' },
];
export const demoCollections = names.map((name, i) => ({
  id: `demo-${i + 1}`, name, category: 'demo', price_paise: prices[i],
  starts_at: null, venue: '', prizes: i === 0 ? prizes : [],
}));
export const demoTickets = Array.from({ length: 500 }, (_, n) => {
  const i = Math.floor(n / 100);
  return {
    code: `${prefixes[n % 5]}-${100000 + ((n * 7919 + 3469) % 900000)}`,
    status: ((n * 37 + 11) % 100) < 30 ? 'sold' : 'available',
    event_id: demoCollections[i].id,
    event_name: demoCollections[i].name,
    price_paise: prices[i],
  };
});
export const demoResults = Array.from({length: 8}, (_, i) => ({
  id: `demo-result-${i+1}`, title: 'Daily Bumper · preview',
  draw_date: `2026-12-${String(18-i).padStart(2,'0')}`,
  winning_number: 'PREVIEW', details: 'Example only — not a published lottery result.',
  published_at: null,
}));
