import { classifyWithRules } from '@shared/classifier';
import { seedMessages } from '@shared/data';
import type { Channel, InboxItem, Rule, Stats } from '@shared/types';
import { applyRules, computeStats, DEFAULT_RULES, toInboxItem } from '@shared/workflow';

export interface InboxApi {
  health(): Promise<{ mode: 'claude' | 'rules'; model: string | null }>;
  messages(): Promise<InboxItem[]>;
  processAll(): Promise<InboxItem[]>;
  process(id: string): Promise<InboxItem>;
  update(id: string, patch: Partial<Pick<InboxItem, 'status' | 'reply' | 'assignee'>>): Promise<InboxItem>;
  addMessage(m: { channel: Channel; name: string; address: string; subject: string; body: string }): Promise<InboxItem>;
  stats(): Promise<Stats>;
  rules(): Promise<Rule[]>;
  setRules(toggles: { id: string; enabled: boolean }[]): Promise<Rule[]>;
  reset(): Promise<InboxItem[]>;
}

/* ---------------- HTTP (Node server) ---------------- */

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, { method, headers: body ? { 'Content-Type': 'application/json' } : undefined, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error('Can’t reach the inbox server — is it running on port 4400?');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message ?? `Request failed (${res.status})`);
  return data as T;
}

const httpApi: InboxApi = {
  health: () => request('GET', '/health'),
  messages: () => request('GET', '/messages'),
  processAll: () => request('POST', '/process-all'),
  process: (id) => request('POST', `/messages/${id}/process`),
  update: (id, patch) => request('PATCH', `/messages/${id}`, patch),
  addMessage: (m) => request('POST', '/messages', m),
  stats: () => request('GET', '/stats'),
  rules: () => request('GET', '/rules'),
  setRules: (t) => request('PUT', '/rules', t),
  reset: () => request('POST', '/reset'),
};

/* ---------------- Demo (static build): same shared engine, state in localStorage ---------------- */

const KEY = 'kiln-inbox.demo.v1';
interface State {
  items: InboxItem[];
  rules: Rule[];
}
const fresh = (): State => ({ items: seedMessages().map(toInboxItem), rules: structuredClone(DEFAULT_RULES) });
const load = (): State => {
  try {
    return (JSON.parse(localStorage.getItem(KEY) ?? 'null') as State | null) ?? fresh();
  } catch {
    return fresh();
  }
};
let state = load();
const save = () => localStorage.setItem(KEY, JSON.stringify(state));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clone = <T,>(v: T): T => structuredClone(v);

function processItem(item: InboxItem) {
  Object.assign(item, applyRules(classifyWithRules(item), state.rules, 'rules'));
}

const demoApi: InboxApi = {
  health: async () => ({ mode: 'rules', model: null }),
  messages: async () => clone(state.items),
  async processAll() {
    for (const item of state.items.filter((i) => !i.processed)) {
      await wait(60);
      processItem(item);
    }
    save();
    return clone(state.items);
  },
  async process(id) {
    await wait(250);
    const item = state.items.find((i) => i.id === id)!;
    processItem(item);
    save();
    return clone(item);
  },
  async update(id, patch) {
    const item = state.items.find((i) => i.id === id)!;
    Object.assign(item, patch);
    save();
    return clone(item);
  },
  async addMessage(m) {
    const item = toInboxItem({ id: `m${Date.now().toString(36)}`, channel: m.channel, from: { name: m.name, address: m.address }, subject: m.subject, body: m.body, receivedAt: new Date().toISOString() });
    state.items.unshift(item);
    processItem(item);
    save();
    return clone(item);
  },
  stats: async () => computeStats(state.items),
  rules: async () => clone(state.rules),
  async setRules(toggles) {
    state.rules = state.rules.map((r) => ({ ...r, enabled: toggles.find((t) => t.id === r.id)?.enabled ?? r.enabled }));
    save();
    return clone(state.rules);
  },
  async reset() {
    state = fresh();
    save();
    return clone(state.items);
  },
};

export const api: InboxApi = __DEMO__ ? demoApi : httpApi;
