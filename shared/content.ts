export const promotionFields = [
  { key: 'saleTitle', label: 'Sale name', max: 100 },
  { key: 'saleStarts', label: 'Start date (IST)', max: 10, inputType: 'date' },
  { key: 'saleEnds', label: 'End date (IST)', max: 10, inputType: 'date' },
  { key: 'saleDetails', label: 'Sale details', max: 400 },
  { key: 'externalBooks', label: 'Books from other publishers', max: 3200 }
] as const;

export const contentFields = [
  { key: 'announcement', label: 'Announcement bar', max: 100 },
  { key: 'heroTitle', label: 'Home headline', max: 120 },
  { key: 'heroAccent', label: 'Home headline accent', max: 55 },
  { key: 'heroIntro', label: 'Home introduction', max: 300 },
  { key: 'authorName', label: 'Featured author', max: 100 },
  { key: 'authorBio', label: 'Featured author description', max: 800 },
  { key: 'aboutLead', label: 'About headline', max: 160 },
  { key: 'aboutBody', label: 'About page text', max: 1200 },
  { key: 'contactIntro', label: 'Contact introduction', max: 400 },
  { key: 'shipping', label: 'Shipping policy', max: 2000 },
  { key: 'returns', label: 'Returns policy', max: 2000 },
  { key: 'privacy', label: 'Privacy policy', max: 2000 },
  ...promotionFields
] as const;

export type ContentKey = typeof contentFields[number]['key'];
export type StoreContent = Record<ContentKey, string>;
export type ContentRecord = { content: StoreContent; revision: number; authorPhoto: string | null };

export function matchesAuthor(bookAuthor: string, profileName: string) {
  return bookAuthor.trim().toLowerCase() === profileName.trim().toLowerCase();
}

export function isStoreDate(value: string) {
  const date = new Date(value + 'T00:00:00Z');
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && Number.isFinite(date.valueOf()) &&
    date.toISOString().slice(0, 10) === value;
}

const indiaDate = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Kolkata', dateStyle: 'short' });

export function saleStatus(content: StoreContent, now = new Date()) {
  if (!content.saleTitle) return null;
  const today = indiaDate.format(now);
  if (content.saleEnds && today > content.saleEnds) return null;
  return content.saleStarts && today < content.saleStarts ? 'upcoming' : 'active';
}

export function parseExternalBooks(value: string) {
  const books: { title: string; publisher: string; url: string }[] = [];
  const lines = value.split(/\r?\n/u).filter(line => line.trim());
  if (lines.length > 12) return null;
  const seen = new Set<string>();
  for (const line of lines) {
    const parts = line.split('|').map(part => part.trim());
    const [title, publisher, raw] = parts;
    if (parts.length !== 3 || !title || title.length > 180 || !publisher || publisher.length > 120 || !raw) return null;
    try {
      const url = new URL(raw);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      const key = title + '\n' + url.href;
      if (seen.has(key)) return null;
      seen.add(key);
      books.push({ title, publisher, url: url.href });
    } catch {
      return null;
    }
  }
  return books;
}

export const defaultContent: StoreContent = {
  saleTitle: '',
  saleStarts: '',
  saleEnds: '',
  saleDetails: '',
  externalBooks: '',
  announcement: 'Books in English and Hindi',
  heroTitle: 'A new perspective is just a',
  heroAccent: 'page away.',
  heroIntro: 'Explore business wisdom, ideas that shape our future, and stories of life told through Hindi literature.',
  authorName: 'Dr. S. B. Saraswat',
  authorBio: 'Explore Dr. S. B. Saraswat’s work on management, auctions, artificial intelligence and Hindi literature.',
  aboutLead: 'A books-only collection spanning business, management, technology and Hindi literature.',
  aboutBody: 'Discover Dr. S. B. Saraswat’s titles on auctions, inventory, leadership and artificial intelligence alongside his Hindi work भाई हो तो ऐसा.\n\nPublisher history, a verified author biography and official business information are pending publisher approval.',
  contactIntro: 'Ask about books, bulk orders or publishing using the form below.',
  shipping: 'Print orders require a delivery address. You can see the shipping charge and total at checkout. Orders containing only digital titles do not require a shipping address or a shipping fee.',
  returns: 'Return eligibility, timelines and the process for requesting a return are pending publisher confirmation.',
  privacy: 'The cart saves book IDs and quantities in your browser. The store keeps your account details, order requests, delivery addresses and any enquiries you submit in its database. Your optional UPI ID, wishlist and notification history are saved to your account. A browser cookie keeps you signed in. You can remove your default address and UPI ID from your account.'
};
