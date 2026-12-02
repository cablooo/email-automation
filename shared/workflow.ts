/** Automation rules and the processing step that applies them after classification. */
import { ORDERS } from './data';
import type { Classification, InboxItem, Message, Processed, Rule, RuleAction, Stats, Status } from './types';
import { CATEGORIES } from './types';

export const DEFAULT_RULES: Rule[] = [
  { id: 'archive-spam', name: 'Auto-archive spam', description: 'Messages classified as spam are archived without a reply.', enabled: true },
  { id: 'escalate-urgent', name: 'Escalate urgent messages', description: 'Urgent messages are assigned to the team lead for a personal reply.', enabled: true },
  { id: 'route-wholesale', name: 'Route wholesale leads to sales', description: 'Wholesale and B2B enquiries are assigned to the trade team.', enabled: true },
  { id: 'autosend-praise', name: 'Auto-send thank-you replies', description: 'Positive feedback gets the drafted thank-you sent automatically.', enabled: true },
  { id: 'autosend-orders', name: 'Auto-send order updates', description: 'Order-status questions with a known order number are answered automatically.', enabled: false },
];

export interface Outcome {
  processed: Processed;
  status: Status;
  assignee: string | null;
  reply: string | null;
}

/** Decides what happens to a message once it has been classified. */
export function applyRules(c: Classification, rules: Rule[], engine: Processed['engine']): Outcome {
  const on = (id: string) => rules.find((r) => r.id === id)?.enabled ?? false;
  const actions: RuleAction[] = [];
  let status: Status = 'needs_review';
  let assignee: string | null = null;

  if (c.category === 'spam' && on('archive-spam')) {
    status = 'archived';
    actions.push({ ruleId: 'archive-spam', label: 'Archived as spam' });
  } else {
    if (c.priority === 'urgent' && on('escalate-urgent')) {
      status = 'escalated';
      assignee = 'Team lead';
      actions.push({ ruleId: 'escalate-urgent', label: 'Escalated to team lead' });
    }
    if (c.category === 'wholesale' && on('route-wholesale')) {
      assignee = 'Trade team';
      actions.push({ ruleId: 'route-wholesale', label: 'Assigned to trade team' });
    }
    if (c.category === 'feedback' && c.sentiment === 'positive' && on('autosend-praise')) {
      status = 'sent';
      actions.push({ ruleId: 'autosend-praise', label: 'Thank-you sent automatically' });
    }
    if (c.category === 'order_status' && c.orderNumber && ORDERS[c.orderNumber] && c.sentiment !== 'negative' && on('autosend-orders')) {
      status = 'sent';
      actions.push({ ruleId: 'autosend-orders', label: 'Order update sent automatically' });
    }
  }

  return {
    processed: { classification: c, engine, actions, processedAt: new Date().toISOString() },
    status,
    assignee,
    reply: c.draft || null,
  };
}

export function toInboxItem(m: Message): InboxItem {
  return { ...m, status: 'new', processed: null, reply: null, assignee: null };
}

export function computeStats(items: InboxItem[]): Stats {
  const processed = items.filter((i) => i.processed);
  const count = (pred: (i: InboxItem) => boolean) => items.filter(pred).length;
  return {
    total: items.length,
    unprocessed: count((i) => !i.processed),
    needsReview: count((i) => i.status === 'needs_review' || i.status === 'escalated'),
    urgent: count((i) => i.processed?.classification.priority === 'urgent' && i.status !== 'sent' && i.status !== 'archived'),
    autoArchived: count((i) => i.status === 'archived' && !!i.processed?.actions.some((a) => a.ruleId === 'archive-spam')),
    sent: count((i) => i.status === 'sent'),
    byCategory: CATEGORIES.map((c) => ({ category: c.id, count: processed.filter((i) => i.processed!.classification.category === c.id).length })).filter((c) => c.count > 0).sort((a, b) => b.count - a.count),
    bySentiment: {
      positive: processed.filter((i) => i.processed!.classification.sentiment === 'positive').length,
      neutral: processed.filter((i) => i.processed!.classification.sentiment === 'neutral').length,
      negative: processed.filter((i) => i.processed!.classification.sentiment === 'negative').length,
    },
  };
}
