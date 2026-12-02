import type { InboxItem, Priority, Status } from '@shared/types';
import { Archive, Bot, CheckCheck, Globe, Loader2, Mail, MessageCircle, RefreshCw, Send, ShieldAlert, UserRound } from 'lucide-react';
import { useState } from 'react';
import { cx } from '../lib/cx';
import { categoryLabel } from '../lib/labels';

const PRIORITY: Record<Priority, string> = {
  urgent: 'bg-post text-white',
  high: 'bg-amber-wash text-amber',
  normal: 'bg-paper text-navy-soft',
  low: 'bg-paper text-muted',
};

const STATUS_LABEL: Record<Status, string> = {
  new: 'New',
  needs_review: 'Needs review',
  escalated: 'Escalated',
  sent: 'Sent',
  archived: 'Archived',
};

const ChannelIcon = ({ channel }: { channel: InboxItem['channel'] }) => {
  const Icon = channel === 'whatsapp' ? MessageCircle : channel === 'webform' ? Globe : Mail;
  return <Icon className="size-3.5" aria-label={channel} />;
};

const timeAgo = (iso: string) => {
  const mins = Math.round((Date.now() - new Date(iso).getTime()) / 60000);
  if (mins < 60) return `${Math.max(1, mins)}m`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)}h`;
  return `${Math.round(mins / 1440)}d`;
};

export function MessageList({ items, selected, onSelect }: { items: InboxItem[]; selected: string | null; onSelect: (id: string) => void }) {
  return (
    <ul className="divide-y divide-line">
      {items.map((m) => {
        const c = m.processed?.classification;
        return (
          <li key={m.id}>
            <button onClick={() => onSelect(m.id)} className={cx('block w-full px-4 py-3 text-left transition', selected === m.id ? 'bg-post-wash/60' : 'hover:bg-paper')}>
              <div className="flex items-center gap-2 text-xs text-muted">
                <ChannelIcon channel={m.channel} />
                <span className="truncate font-medium text-navy" dir="auto">
                  {m.from.name}
                </span>
                <span className="ms-auto shrink-0">{timeAgo(m.receivedAt)}</span>
              </div>
              <p className={cx('mt-1 truncate text-sm', !m.processed && 'font-semibold')} dir="auto">
                {m.subject}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                {c ? (
                  <>
                    <span className="rounded border border-dashed border-navy/30 px-1.5 py-px text-[11px]">{categoryLabel(c.category)}</span>
                    <span className={cx('rounded px-1.5 py-px text-[11px] font-medium capitalize', PRIORITY[c.priority])}>{c.priority}</span>
                  </>
                ) : (
                  <span className="rounded bg-navy px-1.5 py-px text-[11px] text-white">Untriaged</span>
                )}
                <span className="ms-auto text-[11px] text-muted">{STATUS_LABEL[m.status]}</span>
              </div>
            </button>
          </li>
        );
      })}
      {items.length === 0 && <li className="px-4 py-10 text-center text-sm text-muted">Nothing here.</li>}
    </ul>
  );
}

export function MessageDetail({
  item,
  onProcess,
  onUpdate,
}: {
  item: InboxItem;
  onProcess: () => Promise<void>;
  onUpdate: (patch: Partial<Pick<InboxItem, 'status' | 'reply' | 'assignee'>>) => Promise<void>;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [draft, setDraft] = useState(item.reply ?? '');
  const [prevReply, setPrevReply] = useState(item.reply);
  if (prevReply !== item.reply) {
    setPrevReply(item.reply);
    setDraft(item.reply ?? '');
  }
  const c = item.processed?.classification;

  const run = async (label: string, fn: () => Promise<void>) => {
    setBusy(label);
    try {
      await fn();
    } finally {
      setBusy(null);
    }
  };

  return (
    <article className="animate-in space-y-5 p-6" key={item.id}>
      <header>
        <div className="flex items-center gap-2 text-sm text-muted">
          <ChannelIcon channel={item.channel} /> <span className="capitalize">{item.channel}</span> · {new Date(item.receivedAt).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short' })}
          <span className="ms-auto rounded-full bg-paper px-2.5 py-0.5 text-xs text-navy-soft">{STATUS_LABEL[item.status]}</span>
        </div>
        <h2 className="mt-2 font-serif text-3xl leading-tight" dir="auto">
          {item.subject}
        </h2>
        <p className="mt-1 text-sm text-navy-soft">
          {item.from.name} · <span className="font-mono text-xs">{item.from.address}</span>
          {item.assignee && (
            <span className="ms-2 inline-flex items-center gap-1 rounded-full bg-navy px-2 py-0.5 text-xs text-white">
              <UserRound className="size-3" /> {item.assignee}
            </span>
          )}
        </p>
      </header>

      <p className="rounded-2xl border border-line bg-card p-4 leading-relaxed whitespace-pre-wrap" dir="auto">
        {item.body}
      </p>

      {!c ? (
        <button
          onClick={() => run('process', onProcess)}
          className="inline-flex h-11 items-center gap-2 rounded-full bg-navy px-5 font-medium text-white hover:bg-navy-soft"
        >
          {busy === 'process' ? <Loader2 className="size-4 animate-spin" /> : <Bot className="size-4" />} Triage & draft a reply
        </button>
      ) : (
        <>
          <section className="rounded-2xl border border-line bg-card p-4">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="flex items-center gap-2 text-sm font-semibold">
                <Bot className="size-4 text-post" /> Triage {item.processed!.engine === 'claude' ? 'by Claude' : 'by keyword rules'}
              </h3>
              <button onClick={() => run('process', onProcess)} className="inline-flex items-center gap-1 text-xs text-muted hover:text-navy" title="Re-run triage">
                <RefreshCw className={cx('size-3.5', busy === 'process' && 'animate-spin')} /> Re-run
              </button>
            </div>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-4">
              {[
                ['Category', categoryLabel(c.category)],
                ['Priority', c.priority],
                ['Sentiment', c.sentiment],
                ['Language', c.language === 'ar' ? 'Arabic' : 'English'],
              ].map(([k, v]) => (
                <div key={k}>
                  <dt className="text-xs text-muted">{k}</dt>
                  <dd className="font-medium capitalize">{v}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-3 text-sm" dir="auto">
              <span className="text-muted">Summary: </span>
              {c.summary}
            </p>
            <p className={cx('mt-2 flex items-start gap-1.5 text-sm', c.needsHuman ? 'text-post' : 'text-sage')}>
              {c.needsHuman ? <ShieldAlert className="mt-0.5 size-4 shrink-0" /> : <CheckCheck className="mt-0.5 size-4 shrink-0" />}
              {c.needsHuman ? 'Needs a person: ' : 'Safe to send: '}
              {c.reason}
            </p>
            {item.processed!.actions.length > 0 && (
              <ul className="mt-3 flex flex-wrap gap-2">
                {item.processed!.actions.map((a) => (
                  <li key={a.ruleId} className="rounded-full bg-sage-wash px-2.5 py-1 text-xs text-sage">
                    ⚙ {a.label}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {c.category !== 'spam' && (
            <section>
              <label className="mb-2 block text-sm font-semibold" htmlFor="reply">
                Reply draft
              </label>
              <textarea
                id="reply"
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={9}
                dir="auto"
                disabled={item.status === 'sent'}
                className="w-full rounded-2xl border border-line bg-card p-4 leading-relaxed focus:border-navy focus:outline-none disabled:opacity-70"
              />
            </section>
          )}

          <div className="flex flex-wrap gap-2">
            {item.status !== 'sent' && c.category !== 'spam' && (
              <button
                onClick={() => run('send', () => onUpdate({ status: 'sent', reply: draft }))}
                disabled={!draft.trim()}
                className="inline-flex h-11 items-center gap-2 rounded-full bg-post px-5 font-medium text-white hover:bg-post-deep disabled:opacity-40"
              >
                {busy === 'send' ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />} Approve & send
              </button>
            )}
            {item.status !== 'escalated' && item.status !== 'sent' && (
              <button onClick={() => run('esc', () => onUpdate({ status: 'escalated', assignee: 'Team lead', reply: draft }))} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-4 hover:border-navy">
                <ShieldAlert className="size-4" /> Escalate
              </button>
            )}
            {item.status !== 'archived' && (
              <button onClick={() => run('arc', () => onUpdate({ status: 'archived' }))} className="inline-flex h-11 items-center gap-2 rounded-full border border-line bg-card px-4 hover:border-navy">
                <Archive className="size-4" /> Archive
              </button>
            )}
            {item.status === 'sent' && <p className="self-center text-sm text-sage">Reply sent (simulated — no email leaves this demo).</p>}
          </div>
        </>
      )}
    </article>
  );
}
