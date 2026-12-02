import type { Channel, InboxItem, Rule, Stats, Status } from '@shared/types';
import { Bot, Inbox as InboxIcon, Loader2, PenLine, RotateCcw, Settings2, X } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api } from './api';
import { Automations } from './components/Automations';
import { MessageDetail, MessageList } from './components/Inbox';
import { cx } from './lib/cx';

type Filter = 'all' | 'new' | 'review' | 'sent' | 'archived';
const FILTERS: { id: Filter; label: string; match: (s: Status) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'new', label: 'Untriaged', match: (s) => s === 'new' },
  { id: 'review', label: 'Needs review', match: (s) => s === 'needs_review' || s === 'escalated' },
  { id: 'sent', label: 'Sent', match: (s) => s === 'sent' },
  { id: 'archived', label: 'Archived', match: (s) => s === 'archived' },
];

export default function App() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [rules, setRules] = useState<Rule[]>([]);
  const [stats, setStats] = useState<Stats | null>(null);
  const [mode, setMode] = useState<{ mode: 'claude' | 'rules'; model: string | null } | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>('all');
  const [tab, setTab] = useState<'inbox' | 'automations'>('inbox');
  const [processing, setProcessing] = useState(false);
  const [composing, setComposing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshStats = useCallback(() => void api.stats().then(setStats).catch(() => {}), []);

  useEffect(() => {
    Promise.all([api.messages(), api.rules(), api.health()])
      .then(([m, r, h]) => {
        setItems(m);
        setRules(r);
        setMode(h);
        setSelected(m[0]?.id ?? null);
      })
      .catch((e: Error) => setError(e.message));
    refreshStats();
  }, [refreshStats]);

  const replace = (item: InboxItem) => setItems((all) => all.map((i) => (i.id === item.id ? item : i)));

  async function processAll() {
    setProcessing(true);
    setError(null);
    try {
      setItems(await api.processAll());
      refreshStats();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setProcessing(false);
    }
  }

  const visible = items
    .filter((i) => FILTERS.find((f) => f.id === filter)!.match(i.status))
    .sort((a, b) => b.receivedAt.localeCompare(a.receivedAt));
  const current = items.find((i) => i.id === selected);
  const unprocessed = items.filter((i) => !i.processed).length;

  const kpis = stats
    ? [
        { label: 'Untriaged', value: stats.unprocessed },
        { label: 'Awaiting review', value: stats.needsReview, tone: 'text-post' },
        { label: 'Urgent', value: stats.urgent, tone: 'text-post' },
        { label: 'Replies sent', value: stats.sent, tone: 'text-sage' },
        { label: 'Spam auto-archived', value: stats.autoArchived },
      ]
    : [];

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="airmail h-1.5" aria-hidden />
      {__DEMO__ && <div className="bg-navy px-4 py-1.5 text-center text-xs text-white/80">Live demo · mock inbox and keyword classifier running in your browser — connect an API key on the server for Claude triage</div>}
      <header className="border-b border-line bg-card">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-3 px-5 py-3">
          <div className="leading-tight">
            <p className="font-serif text-2xl">Kiln Studio</p>
            <p className="text-xs tracking-widest text-muted uppercase">Inbox automation</p>
          </div>
          <nav className="flex gap-1">
            {[
              { id: 'inbox' as const, label: 'Inbox', icon: InboxIcon },
              { id: 'automations' as const, label: 'Automations & insights', icon: Settings2 },
            ].map(({ id, label, icon: Icon }) => (
              <button key={id} onClick={() => setTab(id)} className={cx('inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-sm', tab === id ? 'bg-navy text-white' : 'hover:bg-paper')}>
                <Icon className="size-4" /> {label}
              </button>
            ))}
          </nav>
          <div className="ms-auto flex flex-wrap items-center gap-2">
            {mode && (
              <span className={cx('rounded-full px-3 py-1 text-xs', mode.mode === 'claude' ? 'bg-post-wash text-post' : 'bg-paper text-navy-soft')}>
                {mode.mode === 'claude' ? `Claude · ${mode.model}` : 'Mock mode · keyword classifier'}
              </span>
            )}
            <button onClick={() => setComposing(true)} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-line px-3.5 text-sm hover:border-navy">
              <PenLine className="size-4" /> Simulate message
            </button>
            <button
              onClick={async () => {
                const fresh = await api.reset();
                setItems(fresh);
                setSelected(fresh[0]?.id ?? null);
                refreshStats();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-sm text-muted hover:text-navy"
            >
              <RotateCcw className="size-4" /> Reset
            </button>
            <button onClick={processAll} disabled={processing || unprocessed === 0} className="inline-flex h-9 items-center gap-1.5 rounded-full bg-post px-4 text-sm font-medium text-white hover:bg-post-deep disabled:opacity-40">
              {processing ? <Loader2 className="size-4 animate-spin" /> : <Bot className="size-4" />}
              {unprocessed ? `Process inbox (${unprocessed})` : 'Inbox processed'}
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-[1400px] flex-1 space-y-4 px-5 py-5">
        {error && <p className="rounded-xl bg-post-wash px-4 py-3 text-sm text-post">{error}</p>}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
          {kpis.map((k) => (
            <div key={k.label} className="rounded-2xl border border-line bg-card px-4 py-3">
              <p className="text-xs text-muted">{k.label}</p>
              <p className={cx('font-serif text-4xl', k.tone)}>{k.value}</p>
            </div>
          ))}
        </div>

        {tab === 'automations' ? (
          <Automations
            rules={rules}
            stats={stats}
            onToggle={async (id, enabled) => setRules(await api.setRules(rules.map((r) => ({ id: r.id, enabled: r.id === id ? enabled : r.enabled }))))}
          />
        ) : (
          <div className="grid gap-4 lg:h-[calc(100dvh-250px)] lg:grid-cols-[400px_1fr]">
            <section className="flex min-h-80 flex-col overflow-hidden rounded-3xl border border-line bg-card">
              <div className="flex gap-1 overflow-x-auto border-b border-line p-2">
                {FILTERS.map((f) => (
                  <button key={f.id} onClick={() => setFilter(f.id)} className={cx('shrink-0 rounded-full px-3 py-1.5 text-xs', filter === f.id ? 'bg-navy text-white' : 'text-navy-soft hover:bg-paper')}>
                    {f.label} <span className="opacity-60">{items.filter((i) => f.match(i.status)).length}</span>
                  </button>
                ))}
              </div>
              <div className="thin-scroll flex-1 overflow-y-auto">
                <MessageList items={visible} selected={selected} onSelect={setSelected} />
              </div>
            </section>
            <section className="thin-scroll overflow-y-auto rounded-3xl border border-line bg-card">
              {current ? (
                <MessageDetail
                  key={current.id}
                  item={current}
                  onProcess={async () => {
                    replace(await api.process(current.id));
                    refreshStats();
                  }}
                  onUpdate={async (patch) => {
                    replace(await api.update(current.id, patch));
                    refreshStats();
                  }}
                />
              ) : (
                <p className="p-10 text-center text-muted">Select a message.</p>
              )}
            </section>
          </div>
        )}
      </main>

      {composing && (
        <Compose
          onClose={() => setComposing(false)}
          onSent={(item) => {
            setItems((all) => [item, ...all]);
            setSelected(item.id);
            setFilter('all');
            setTab('inbox');
            setComposing(false);
            refreshStats();
          }}
        />
      )}
    </div>
  );
}

function Compose({ onClose, onSent }: { onClose: () => void; onSent: (item: InboxItem) => void }) {
  const [form, setForm] = useState({ channel: 'email' as Channel, name: 'Hala Yamani', address: 'hala@example.com', subject: '', body: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => setForm((f) => ({ ...f, [k]: e.target.value }));

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      onSent(await api.addMessage(form));
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  const field = 'w-full rounded-xl border border-line bg-paper px-3 py-2 focus:border-navy focus:outline-none';
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-navy/40 p-4" role="dialog" aria-modal="true" aria-label="Simulate an incoming message">
      <form onSubmit={submit} className="w-full max-w-lg space-y-3 rounded-3xl bg-card p-6 shadow-2xl">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl">Simulate an incoming message</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid size-8 place-items-center rounded-full hover:bg-paper">
            <X className="size-4" />
          </button>
        </div>
        <p className="text-sm text-muted">It arrives in the inbox and is triaged straight away. Try a complaint, a refund question or a message in Arabic.</p>
        <div className="grid grid-cols-3 gap-2">
          <select value={form.channel} onChange={set('channel')} className={field} aria-label="Channel">
            <option value="email">Email</option>
            <option value="whatsapp">WhatsApp</option>
            <option value="webform">Web form</option>
          </select>
          <input value={form.name} onChange={set('name')} className={cx(field, 'col-span-2')} aria-label="Sender name" required />
        </div>
        <input value={form.address} onChange={set('address')} className={field} aria-label="Sender address" required />
        <input value={form.subject} onChange={set('subject')} className={field} placeholder="Subject" aria-label="Subject" dir="auto" required />
        <textarea value={form.body} onChange={set('body')} className={field} rows={5} placeholder="Message…" aria-label="Message" dir="auto" required minLength={3} />
        {error && <p className="text-sm text-post">{error}</p>}
        <button disabled={busy} className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-post font-medium text-white hover:bg-post-deep disabled:opacity-50">
          {busy && <Loader2 className="size-4 animate-spin" />} Deliver to inbox
        </button>
      </form>
    </div>
  );
}
