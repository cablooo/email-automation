/**
 * The no-API-key engine: keyword classification plus template reply drafts.
 * Shared by the server's mock mode and the browser demo, so both behave identically.
 */
import { ORDERS } from './data';
import type { Category, Classification, Message, Priority, Sentiment } from './types';

const KEYWORDS: Record<Category, RegExp[]> = {
  spam: [/won|winner|prize|click here|bank details|backlink|guarantee first page|seo|unsubscribe|limited time/i],
  damaged_item: [/broken|shattered|cracked|chipped|damaged|smashed|مكسور|مكسورة|تالف|كسر/i],
  returns_refunds: [/return|refund|exchange|send it back|استرجاع|استرداد|ارجاع|استبدال/i],
  billing: [/invoice|vat|charged twice|double charge|duplicate payment|receipt|billing|فاتورة/i],
  wholesale: [/wholesale|trade pricing|quotation|rfq|bulk|procurement|units|custom glaze|hotel restaurant|café|cafe|exhibit|partnership|booth/i],
  order_status: [/where is my order|when will .* arrive|track|tracking|order status|update on my order|not received them|shipped|متى يتم شحن|طلبي|الطلب/i],
  complaint: [/unacceptable|rude|disappointed|third time|no reply|nobody answers|dispute|worst|terrible|complain|سيء|غير مقبول/i],
  feedback: [/love|beautiful|thank you|thanks for|amazing|lovely|great job|رائع|شكر|ممتاز/i],
  product_question: [/dishwasher|microwave|glaze|colour|color|size|ship to|international|do you (ship|sell|offer)|how long would|before i order/i],
};

// Order matters when several match: the most specific/actionable intent wins.
const PRECEDENCE: Category[] = ['spam', 'damaged_item', 'billing', 'returns_refunds', 'wholesale', 'complaint', 'order_status', 'product_question', 'feedback'];

const NEGATIVE = /broken|shattered|disappointed|rude|unacceptable|still have not|third time|nobody|dispute|soaked|charged twice|مكسور|😢/i;
const POSITIVE = /love|beautiful|thank|lovely|amazing|great|رائع|شكر|ممتاز/i;
const ESCALATION = /dispute|bank|third time|urgent|urgently|today|lawyer|social media|this weekend|before the end of the week|قبل نهاية الأسبوع/i;

export const isArabic = (text: string) => /[؀-ۿ]/.test(text);
export const findOrderNumber = (text: string) => text.match(/\bKLN-\d{4}\b/i)?.[0].toUpperCase() ?? null;

export function classifyWithRules(m: Message): Classification {
  const text = `${m.subject}\n${m.body}`;
  const matches = PRECEDENCE.filter((c) => KEYWORDS[c].some((re) => re.test(text)));
  let category: Category = matches[0] ?? 'product_question';
  // Praise that merely mentions "thank you" inside a complaint stays a complaint, and vice versa.
  if (category === 'complaint' && matches.includes('damaged_item')) category = 'damaged_item';

  const sentiment: Sentiment = NEGATIVE.test(text) ? 'negative' : POSITIVE.test(text) && category !== 'spam' ? 'positive' : 'neutral';
  const escalating = ESCALATION.test(text);
  let priority: Priority = 'normal';
  if (category === 'spam') priority = 'low';
  else if (category === 'feedback') priority = 'low';
  else if (sentiment === 'negative' && escalating) priority = 'urgent';
  else if (
    sentiment === 'negative' ||
    category === 'damaged_item' ||
    category === 'complaint' ||
    category === 'wholesale' ||
    (category === 'billing' && /twice|duplicate|double/i.test(text))
  )
    priority = 'high';

  const orderNumber = findOrderNumber(text);
  const language = isArabic(text) ? 'ar' : 'en';
  const needsHuman =
    priority === 'urgent' ||
    category === 'complaint' ||
    category === 'wholesale' ||
    (category === 'billing' && /twice|duplicate|double/i.test(text)) ||
    (category === 'order_status' && !(orderNumber && ORDERS[orderNumber]));

  const reason = needsHuman
    ? priority === 'urgent'
      ? 'Upset customer with an escalation signal (deadline, bank dispute or repeat contact).'
      : category === 'wholesale'
        ? 'Sales opportunity — a person should quote.'
        : category === 'order_status'
          ? 'No matching order number found — needs a lookup.'
          : 'Sensitive issue — a person should review before replying.'
    : 'Routine request covered by store policies.';

  return {
    category,
    priority,
    sentiment,
    language,
    summary: summarize(m, category),
    orderNumber,
    needsHuman,
    reason,
    draft: category === 'spam' ? '' : draftReply(m, category, orderNumber, language),
  };
}

function summarize(m: Message, category: Category): string {
  const first = m.body.split(/(?<=[.!?؟])\s+/)[0];
  const short = first.length > 110 ? `${first.slice(0, 107)}…` : first;
  return category === 'spam' ? 'Unsolicited marketing / phishing.' : short;
}

const firstName = (name: string) => name.split(/[\s-]+/)[0];

export function draftReply(m: Message, category: Category, orderNumber: string | null, language: 'en' | 'ar'): string {
  const order = orderNumber ? ORDERS[orderNumber] : undefined;
  if (language === 'ar') {
    const hi = `مرحبًا ${firstName(m.from.name)}،\n\n`;
    const bye = '\n\nمع التحية،\nفريق دعم استوديو كِلن';
    const bodies: Partial<Record<Category, string>> = {
      order_status: order
        ? `شكرًا لتواصلك. طلبك ${orderNumber} (${order.items}) قيد ${order.status === 'shipped' ? 'الشحن' : 'التجهيز'} ومن المتوقع شحنه ${order.eta ?? 'قريبًا'}. سنرسل لك رقم التتبع فور خروجه.`
        : 'شكرًا لتواصلك. هل يمكنك تزويدنا برقم الطلب (يبدأ بـ KLN-) حتى نتحقق من حالته فورًا؟',
      damaged_item: 'نعتذر جدًا عن وصول المنتج مكسورًا. لا داعي لإرجاع القطعة المكسورة — سنشحن لك بديلًا مجانيًا خلال يوم عمل، أو نسترد المبلغ كاملًا إن فضّلت ذلك.',
      returns_refunds: 'يمكنك إرجاع أو استبدال أي منتج غير مستخدم خلال 30 يومًا في عبوته الأصلية. سنرسل لك ملصق الشحن، ويُعاد المبلغ إلى وسيلة الدفع الأصلية خلال 5–7 أيام عمل من استلامنا للمنتج.',
      feedback: 'شكرًا جزيلًا على كلماتك الجميلة! سعدنا كثيرًا بأن القطع نالت إعجابك، ونتطلع لخدمتك مجددًا.',
    };
    return hi + (bodies[category] ?? 'شكرًا لتواصلك معنا. سيعود إليك أحد أعضاء الفريق قريبًا بالتفاصيل.') + bye;
  }

  const hi = `Hi ${firstName(m.from.name)},\n\n`;
  const bye = '\n\nWarm regards,\nKiln Studio support';
  const bodies: Record<Category, string> = {
    order_status: order
      ? order.status === 'shipped'
        ? `Thanks for checking in! Your order ${orderNumber} (${order.items}) is on its way with ${order.tracking} and should arrive ${order.eta}.`
        : order.status === 'delivered'
          ? `Our records show order ${orderNumber} (${order.items}) was delivered. If you can’t find it, reply and we’ll open a trace with the courier right away.`
          : `Thanks for your patience! Order ${orderNumber} (${order.items}) is being packed and will ship ${order.eta}. You’ll get a tracking number by email as soon as it leaves the studio.`
      : 'Thanks for reaching out! Could you share your order number (it starts with KLN-)? I’ll check its status straight away.',
    damaged_item:
      'I’m so sorry your piece arrived damaged — that’s not the experience we want for you. There’s no need to send the broken item back: reply with a quick photo and we’ll ship a free replacement within one business day, or refund you in full if you prefer.',
    returns_refunds: `Of course — unused items can be returned or exchanged within 30 days in their original packaging.${orderNumber ? ` I’ve noted order ${orderNumber}.` : ''} I’ll email you a prepaid return label; once the item reaches us, your refund goes back to your original payment method within 5–7 business days.`,
    product_question:
      /ship|international|bahrain/i.test(m.body)
        ? 'Thanks for your interest! At the moment we ship within Saudi Arabia only (standard 3–5 business days, free over SAR 250; express next business day). We’re working on GCC shipping and will announce it on our newsletter.'
        : 'Great question! Our pieces are dishwasher and microwave safe unless the product page says “hand wash”. Because every piece is glazed by hand, colours vary slightly from one to the next — that’s part of their charm.',
    wholesale:
      'Thank you for thinking of Kiln Studio! Trade orders start at SAR 3,000 with a 25% discount, custom glazes are available from 50 units, and lead time is 4–6 weeks. Our trade team (trade@kiln.example) will send a tailored quote within one business day.',
    billing: /twice|duplicate|double/i.test(m.body)
      ? 'I’m sorry about the duplicate charge. I’ve asked our finance team to check the payment and refund the extra amount; you’ll receive a confirmation by email within one business day.'
      : `Certainly — I’ll reissue the VAT invoice${orderNumber ? ` for order ${orderNumber}` : ''} with the details you provided and email it within one business day.`,
    complaint:
      'Thank you for telling us, and I’m truly sorry for the experience. I’ve escalated this to our team lead, who will contact you personally today to put it right.',
    feedback: 'Thank you so much for your kind words — it made the whole studio smile! We’re delighted the pieces found a good home and hope to see you again soon.',
    spam: '',
  };
  return hi + bodies[category] + bye;
}
