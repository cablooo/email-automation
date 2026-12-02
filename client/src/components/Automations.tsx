import type { Rule, Stats } from '@shared/types';
import { cx } from '../lib/cx';
import { categoryLabel } from '../lib/labels';

export function Automations({ rules, stats, onToggle }: { rules: Rule[]; stats: Stats | null; onToggle: (id: string, enabled: boolean) => void }) {
  const max = Math.max(1, ...(stats?.byCategory.map((c) => c.count) ?? [1]));
  const sentimentTotal = stats ? stats.bySentiment.positive + stats.bySentiment.neutral + stats.bySentiment.negative : 0;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="rounded-3xl border border-line bg-card p-6">
        <h2 className="font-serif text-2xl">Automation rules</h2>
        <p className="mt-1 text-sm text-muted">Run after every message is triaged. Changes apply to the next messages you process.</p>
        <ul className="mt-5 divide-y divide-line">
          {rules.map((r) => (
            <li key={r.id} className="flex items-start gap-4 py-4">
              <div className="flex-1">
                <p className="font-medium">{r.name}</p>
                <p className="text-sm text-muted">{r.description}</p>
              </div>
              <label className="relative mt-1 inline-flex cursor-pointer items-center">
                <input type="checkbox" className="peer sr-only" checked={r.enabled} onChange={(e) => onToggle(r.id, e.target.checked)} aria-label={r.name} />
                <span className="h-6 w-11 rounded-full bg-line transition peer-checked:bg-sage after:absolute after:start-0.5 after:top-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition peer-checked:after:translate-x-5" />
              </label>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-3xl border border-line bg-card p-6">
        <h2 className="font-serif text-2xl">What customers write about</h2>
        {!stats || stats.byCategory.length === 0 ? (
          <p className="mt-4 text-sm text-muted">Process the inbox to see the breakdown.</p>
        ) : (
          <>
            <ul className="mt-5 space-y-3">
              {stats.byCategory.map((c) => (
                <li key={c.category} title={`${categoryLabel(c.category)}: ${c.count}`}>
                  <div className="mb-1 flex justify-between text-sm">
                    <span>{categoryLabel(c.category)}</span>
                    <span className="font-mono text-xs text-muted">{c.count}</span>
                  </div>
                  <div className="h-2 rounded-full bg-paper">
                    <div className="h-2 rounded-full bg-navy" style={{ width: `${(c.count / max) * 100}%` }} />
                  </div>
                </li>
              ))}
            </ul>
            <h3 className="mt-8 mb-2 text-sm font-semibold">Sentiment</h3>
            <div className="flex h-3 overflow-hidden rounded-full" aria-label="Sentiment split">
              {(['positive', 'neutral', 'negative'] as const).map((s) => (
                <div
                  key={s}
                  className={cx(s === 'positive' ? 'bg-sage' : s === 'neutral' ? 'bg-line' : 'bg-post')}
                  style={{ width: `${sentimentTotal ? (stats.bySentiment[s] / sentimentTotal) * 100 : 0}%` }}
                />
              ))}
            </div>
            <div className="mt-2 flex gap-4 text-xs text-muted">
              <span>● Positive {stats.bySentiment.positive}</span>
              <span>● Neutral {stats.bySentiment.neutral}</span>
              <span className="text-post">● Negative {stats.bySentiment.negative}</span>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
