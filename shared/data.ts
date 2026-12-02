import type { Message } from './types';

/** Fictional order database the reply drafter can quote from. */
export const ORDERS: Record<string, { customer: string; status: string; items: string; total: string; tracking?: string; eta?: string }> = {
  'KLN-1042': { customer: 'Layla Hassan', status: 'shipped', items: 'Ember Mug ×2', total: 'SAR 147.40', tracking: 'SMSA 290114785', eta: 'Thursday' },
  'KLN-1051': { customer: 'Omar Farouk', status: 'processing', items: 'Indigo Serving Bowl', total: 'SAR 190.00', eta: 'within 2 business days' },
  'KLN-1057': { customer: 'Sara Mitchell', status: 'delivered', items: 'Shore Vase, Tide Tumbler', total: 'SAR 221.00' },
  'KLN-1063': { customer: 'Nadia Karim', status: 'shipped', items: 'Night Teapot', total: 'SAR 235.00', tracking: 'Aramex 47720931', eta: 'tomorrow' },
  'KLN-1066': { customer: 'محمد العتيبي', status: 'processing', items: 'Harvest Bowl ×4', total: 'SAR 386.40', eta: 'خلال يومي عمل' },
};

/** Store policies the drafts must follow (also given to the LLM). */
export const POLICIES = `Kiln Studio policies:
- Shipping: standard 3–5 business days (SAR 25, free over SAR 250); express next business day (SAR 45). Couriers: SMSA and Aramex. We currently ship within Saudi Arabia only.
- Returns: 30 days for unused items in original packaging; refunds go back to the original payment method within 5–7 business days after we receive the item.
- Damaged on arrival: send a photo within 7 days and we ship a free replacement or refund in full — no need to return the broken piece.
- Wholesale: minimum order SAR 3,000; 25% trade discount; custom glazes from 50 units; lead time 4–6 weeks. Contact: trade@kiln.example.
- Care: dishwasher and microwave safe unless the product page says "hand wash".
- Invoices: VAT invoices are emailed automatically; reissues on request within 1 business day.
- Tone: warm, concise, sign off as "Kiln Studio support".`;

const at = (daysAgo: number, hour: number, minute = 0) => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(hour, minute, 0, 0);
  // Early in the day "today 09:12" would be in the future — keep every sample in the past.
  if (d.getTime() > Date.now()) d.setDate(d.getDate() - 1);
  return d.toISOString();
};

const msg = (id: string, channel: Message['channel'], name: string, address: string, subject: string, body: string, receivedAt: string): Message => ({
  id,
  channel,
  from: { name, address },
  subject,
  body,
  receivedAt,
});

export function seedMessages(): Message[] {
  return [
    msg('m01', 'email', 'Layla Hassan', 'layla@example.com', 'Where is my order KLN-1042?', 'Hi, I ordered two Ember mugs last week (order KLN-1042) and have not received them yet. Can you tell me when they will arrive? Thanks!', at(0, 9, 12)),
    msg('m02', 'email', 'Fahad Al-Shammari', 'fahad@example.com', 'Broken vase!!', 'The Shore Vase arrived completely shattered. This was a gift for my mother’s birthday this weekend and now I have nothing. Very disappointed. I need a replacement urgently.', at(0, 8, 47)),
    msg('m03', 'webform', 'Rania Saleh', 'rania@cafe-saleh.example', 'Wholesale order for our new café', 'Hello, we are opening a specialty café in Jeddah next month and would like around 200 mugs and 80 plates in a custom glaze matching our brand colours. Do you offer trade pricing and what is the lead time?', at(0, 8, 5)),
    msg('m04', 'whatsapp', 'محمد العتيبي', '+966 55 123 4567', 'استفسار عن الطلب', 'السلام عليكم، متى يتم شحن طلبي رقم KLN-1066؟ أحتاجه قبل نهاية الأسبوع.', at(0, 7, 30)),
    msg('m05', 'email', 'Sara Mitchell', 'sara@example.com', 'Return request', 'Hello, I would like to return the Tide Tumbler from order KLN-1057 — the colour is not what I expected. It is unused and still in the box. How do I send it back?', at(1, 18, 22)),
    msg('m06', 'email', 'Prize Department', 'winner@lucky-prizes.example', 'Congratulations!!! You have WON $1,000,000', 'Dear winner, click here to claim your prize now. Limited time offer!!! Send your bank details to receive the transfer.', at(1, 16, 3)),
    msg('m07', 'email', 'Omar Farouk', 'omar@example.com', 'Is the Night Teapot dishwasher safe?', 'Hi there, before I order: can the Night Teapot go in the dishwasher, and does the strainer come out for cleaning?', at(1, 14, 40)),
    msg('m08', 'email', 'Hessa Al-Dosari', 'hessa@example.com', 'Love my new bowls', 'Just wanted to say the Harvest Bowls are even more beautiful in person. Thank you for the lovely packaging and handwritten note!', at(1, 12, 15)),
    msg('m09', 'email', 'Accounts - Masar Co.', 'accounts@masar.example', 'VAT invoice needed for order KLN-1051', 'Good morning, please send a VAT invoice addressed to Masar Logistics Co. (VAT 300444555600003) for order KLN-1051 so we can process payment.', at(1, 10, 2)),
    msg('m10', 'email', 'Nadia Karim', 'nadia@example.com', 'Third time asking — no reply', 'This is the third email I am sending about my teapot order KLN-1063. Nobody answers and the tracking has not moved in 4 days. If I do not hear back today I will dispute the charge with my bank.', at(1, 9, 50)),
    msg('m11', 'whatsapp', 'نورة القحطاني', '+966 50 987 6543', 'منتج مكسور', 'وصلني الطبق مكسور 😢 هل يمكن استبداله؟ أرفقت صورة.', at(2, 21, 10)),
    msg('m12', 'email', 'Design Week Riyadh', 'partners@designweek.example', 'Exhibitor invitation — Riyadh Design Week', 'We would love to invite Kiln Studio to exhibit at Riyadh Design Week in February. Booths are limited; please let us know by Sunday if you are interested so we can share the exhibitor pack.', at(2, 15, 33)),
    msg('m13', 'email', 'SEO Experts', 'rank1@seo-guru.example', 'Get your website to #1 on Google', 'We guarantee first page ranking in 7 days. Buy our backlink package now at 90% discount. Reply STOP to unsubscribe.', at(2, 11, 0)),
    msg('m14', 'webform', 'Khalid Nasser', 'khalid@example.com', 'Charged twice', 'I was charged twice for the same order (SAR 190 each) on my mada card. Please refund the duplicate payment.', at(2, 10, 18)),
    msg('m15', 'email', 'Lina Park', 'lina@example.com', 'Do you ship to Bahrain?', 'Hello! Do you ship internationally, specifically to Bahrain? And how long would delivery take?', at(3, 17, 45)),
    msg('m16', 'whatsapp', 'Abdullah Fahad', '+966 54 222 3333', 'Order status', 'Hey, any update on my order? It says processing for a week now.', at(3, 13, 5)),
    msg('m17', 'email', 'Dana Kareem', 'dana@example.com', 'Refund not received', 'I returned a planter 12 days ago and still have not received my refund. Can you check what is happening?', at(3, 9, 40)),
    msg('m18', 'email', 'Hotel Al Bahr Procurement', 'procurement@albahr-hotel.example', 'RFQ: tableware for 120-room hotel', 'Dear team, we are requesting a quotation for 600 dinner plates, 600 side plates and 400 bowls for our hotel restaurant, delivery to Al Khobar in Q1. Please share unit prices with trade discount and lead time.', at(4, 11, 20)),
    msg('m19', 'email', 'Mona Saeed', 'mona@example.com', 'Glaze colour question', 'Is the Fog Mug glaze the same colour as in the photos? My screen shows it slightly grey. Does each mug look different?', at(4, 8, 30)),
    msg('m20', 'whatsapp', 'سارة الحربي', '+966 56 444 5555', 'شكر', 'شكرًا لكم، الأكواب رائعة جدًا والتغليف ممتاز! سأطلب مرة أخرى بالتأكيد.', at(5, 19, 2)),
    msg('m21', 'email', 'Yousef Haddad', 'yousef@example.com', 'Rude delivery driver', 'The courier was extremely rude and left the box in the rain outside my building. The box was soaked. The plates look ok but this is unacceptable service.', at(5, 15, 25)),
    msg('m22', 'email', 'Reem Al-Shehri', 'reem@example.com', 'Exchange for a different colour', 'Can I exchange my Saffron Tumbler for the Tide Tumbler instead? It has not been used.', at(6, 12, 0)),
  ];
}
