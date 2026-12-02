import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { after, describe, it } from 'node:test';
import { classifyWithRules } from '../../shared/classifier';
import type { InboxItem } from '../../shared/types';
import { createApp } from '../src/app';
import { config } from '../src/config';
import { createStore } from '../src/store';

config.llmMode = 'mock'; // tests never call the real API

const servers: { close(): void }[] = [];
after(() => servers.forEach((s) => s.close()));

async function start(options: Parameters<typeof createApp>[1] = {}) {
  const app = createApp(createStore(null), options);
  const server = app.listen(0);
  servers.push(server);
  await new Promise((r) => server.once('listening', r));
  const base = `http://localhost:${(server.address() as AddressInfo).port}/api`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const call = async (method: string, path: string, body?: unknown): Promise<any> => {
    const res = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });
    return { status: res.status, body: await res.json() };
  };
  return call;
}

const byId = (items: InboxItem[], id: string) => items.find((i) => i.id === id)!;

describe('workflow (mock engine)', () => {
  it('processes the whole inbox and applies automation rules', async () => {
    const call = await start();
    const { body: items } = await call('POST', '/process-all');
    assert.ok(items.every((i: InboxItem) => i.processed));

    const spam = byId(items, 'm06');
    assert.equal(spam.status, 'archived');
    assert.equal(spam.processed!.actions[0].ruleId, 'archive-spam');

    const threat = byId(items, 'm10'); // "third time… dispute the charge"
    assert.equal(threat.processed!.classification.priority, 'urgent');
    assert.equal(threat.status, 'escalated');
    assert.equal(threat.assignee, 'Team lead');

    assert.equal(byId(items, 'm08').status, 'sent'); // praise auto-replied
    assert.equal(byId(items, 'm03').assignee, 'Trade team'); // wholesale routed

    const { body: stats } = await call('GET', '/stats');
    assert.equal(stats.unprocessed, 0);
    assert.equal(stats.autoArchived, 2);
  });

  it('drafts in Arabic for Arabic messages and quotes the order record', async () => {
    const call = await start();
    const { body } = await call('POST', '/messages/m04/process');
    const c = body.processed.classification;
    assert.equal(c.language, 'ar');
    assert.equal(c.orderNumber, 'KLN-1066');
    assert.match(c.draft, /KLN-1066/);
    assert.match(c.draft, /[؀-ۿ]/);
  });

  it('honours disabled rules', async () => {
    const call = await start();
    await call('PUT', '/rules', [{ id: 'archive-spam', enabled: false }]);
    const { body } = await call('POST', '/messages/m13/process');
    assert.equal(body.processed.classification.category, 'spam');
    assert.equal(body.status, 'needs_review');
  });

  it('accepts new messages, edits and status changes', async () => {
    const call = await start();
    const created = await call('POST', '/messages', { name: 'Test', address: 't@example.com', subject: 'Cracked plate', body: 'My plate arrived cracked, order KLN-1042.' });
    assert.equal(created.status, 201);
    assert.equal(created.body.processed.classification.category, 'damaged_item');
    const sent = await call('PATCH', `/messages/${created.body.id}`, { status: 'sent', reply: 'Edited reply' });
    assert.equal(sent.body.status, 'sent');
    assert.equal(sent.body.reply, 'Edited reply');
    assert.equal((await call('PATCH', '/messages/nope', { status: 'sent' })).status, 404);
    assert.equal((await call('PATCH', `/messages/${created.body.id}`, { status: 'deleted' })).status, 400);
  });
});

describe('LLM engine wiring', () => {
  it('uses the injected LLM classifier and marks the engine', async () => {
    const call = await start({ classifier: async (m) => ({ ...classifyWithRules(m), summary: 'from llm' }) });
    const { body } = await call('POST', '/messages/m01/process');
    assert.equal(body.processed.engine, 'claude');
    assert.equal(body.processed.classification.summary, 'from llm');
  });

  it('falls back to the keyword engine when the LLM call fails', async () => {
    const call = await start({
      classifier: async () => {
        throw new Error('overloaded');
      },
    });
    const { body } = await call('POST', '/messages/m02/process');
    assert.equal(body.processed.engine, 'rules');
    assert.equal(body.processed.classification.category, 'damaged_item');
  });
});
