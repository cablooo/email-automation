export const CATEGORIES = [
  { id: 'order_status', label: 'Order status' },
  { id: 'returns_refunds', label: 'Returns & refunds' },
  { id: 'damaged_item', label: 'Damaged item' },
  { id: 'product_question', label: 'Product question' },
  { id: 'wholesale', label: 'Wholesale / B2B' },
  { id: 'billing', label: 'Billing & invoices' },
  { id: 'complaint', label: 'Complaint' },
  { id: 'feedback', label: 'Feedback & praise' },
  { id: 'spam', label: 'Spam' },
] as const;
export type Category = (typeof CATEGORIES)[number]['id'];
export const CATEGORY_IDS = CATEGORIES.map((c) => c.id) as [Category, ...Category[]];

export const PRIORITIES = ['urgent', 'high', 'normal', 'low'] as const;
export type Priority = (typeof PRIORITIES)[number];

export type Sentiment = 'positive' | 'neutral' | 'negative';
export type Channel = 'email' | 'whatsapp' | 'webform';
export type Status = 'new' | 'needs_review' | 'sent' | 'escalated' | 'archived';

export interface Message {
  id: string;
  channel: Channel;
  from: { name: string; address: string };
  subject: string;
  body: string;
  receivedAt: string;
}

export interface Classification {
  category: Category;
  priority: Priority;
  sentiment: Sentiment;
  language: 'en' | 'ar';
  summary: string;
  orderNumber: string | null;
  needsHuman: boolean;
  reason: string;
  draft: string;
}

export interface RuleAction {
  ruleId: string;
  label: string;
}

export interface Processed {
  classification: Classification;
  engine: 'claude' | 'rules';
  actions: RuleAction[];
  processedAt: string;
}

export interface InboxItem extends Message {
  status: Status;
  processed: Processed | null;
  /** The reply as edited by a person (defaults to the draft). */
  reply: string | null;
  assignee: string | null;
}

export interface Rule {
  id: string;
  name: string;
  description: string;
  enabled: boolean;
}

export interface Stats {
  total: number;
  unprocessed: number;
  needsReview: number;
  urgent: number;
  autoArchived: number;
  sent: number;
  byCategory: { category: Category; count: number }[];
  bySentiment: Record<Sentiment, number>;
}
