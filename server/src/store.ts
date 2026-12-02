/** Inbox state persisted to a JSON file (atomic writes). `file: null` keeps everything in memory. */
import fs from 'node:fs';
import path from 'node:path';
import { seedMessages } from '../../shared/data';
import type { InboxItem, Rule } from '../../shared/types';
import { DEFAULT_RULES, toInboxItem } from '../../shared/workflow';

interface State {
  items: InboxItem[];
  rules: Rule[];
}

const fresh = (): State => ({ items: seedMessages().map(toInboxItem), rules: structuredClone(DEFAULT_RULES) });

export function createStore(file: string | null) {
  let state: State = fresh();
  if (file && fs.existsSync(file)) {
    try {
      state = JSON.parse(fs.readFileSync(file, 'utf8')) as State;
    } catch {
      console.warn('inbox.json unreadable — starting from the sample inbox.');
    }
  }
  const save = () => {
    if (!file) return;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(state, null, 2));
    fs.renameSync(`${file}.tmp`, file);
  };

  return {
    items: () => state.items,
    rules: () => state.rules,
    get: (id: string) => state.items.find((i) => i.id === id),
    update(id: string, patch: Partial<InboxItem>) {
      const item = state.items.find((i) => i.id === id);
      if (!item) return undefined;
      Object.assign(item, patch);
      save();
      return item;
    },
    add(item: InboxItem) {
      state.items.unshift(item);
      save();
      return item;
    },
    setRules(rules: Rule[]) {
      state.rules = rules;
      save();
    },
    reset() {
      state = fresh();
      save();
    },
  };
}

export type Store = ReturnType<typeof createStore>;
