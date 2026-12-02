import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express, { type ErrorRequestHandler } from 'express';
import { z, ZodError } from 'zod';
import { classifyWithRules } from '../../shared/classifier';
import { AppError } from '../../shared/errors';
import type { Classification, InboxItem, Message } from '../../shared/types';
import { applyRules, computeStats, toInboxItem } from '../../shared/workflow';
import { config, useClaude } from './config';
import { classifyWithClaude } from './llm';
import type { Store } from './store';

type Classifier = (m: Message) => Promise<Classification>;

const patchSchema = z.object({
  status: z.enum(['needs_review', 'sent', 'escalated', 'archived']).optional(),
  reply: z.string().max(5000).nullable().optional(),
  assignee: z.string().max(60).nullable().optional(),
});
const newMessageSchema = z.object({
  channel: z.enum(['email', 'whatsapp', 'webform']).default('email'),
  name: z.string().trim().min(1).max(80),
  address: z.string().trim().min(3).max(120),
  subject: z.string().trim().min(1).max(200),
  body: z.string().trim().min(3).max(5000),
});
const rulesSchema = z.array(z.object({ id: z.string(), enabled: z.boolean() }));

export function createApp(store: Store, options: { classifier?: Classifier } = {}) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors());
  app.use(express.json({ limit: '200kb' }));
  const api = express.Router();

  /** Classify with Claude when configured; any failure falls back to the keyword engine. */
  async function process(item: InboxItem): Promise<InboxItem> {
    let classification: Classification;
    let engine: 'claude' | 'rules' = 'rules';
    const classifier = options.classifier ?? (useClaude() ? classifyWithClaude : null);
    if (classifier) {
      try {
        classification = await classifier(item);
        engine = 'claude';
      } catch (err) {
        console.error(`Claude triage failed for ${item.id}:`, (err as Error).message);
        classification = classifyWithRules(item);
      }
    } else {
      classification = classifyWithRules(item);
    }
    const outcome = applyRules(classification, store.rules(), engine);
    return store.update(item.id, outcome)!;
  }

  api.get('/health', (_req, res) => {
    res.json({ ok: true, mode: useClaude() ? 'claude' : 'rules', model: useClaude() ? config.claudeModel : null });
  });

  api.get('/messages', (_req, res) => {
    res.json(store.items());
  });

  api.post('/messages', async (req, res) => {
    const m = newMessageSchema.parse(req.body);
    const item = store.add(
      toInboxItem({
        id: `m${Date.now().toString(36)}`,
        channel: m.channel,
        from: { name: m.name, address: m.address },
        subject: m.subject,
        body: m.body,
        receivedAt: new Date().toISOString(),
      }),
    );
    res.status(201).json(await process(item));
  });

  api.post('/messages/:id/process', async (req, res) => {
    const item = store.get(req.params.id);
    if (!item) throw new AppError(404, 'not_found', 'Message not found.');
    res.json(await process(item));
  });

  /** Processes every unprocessed message, a few at a time. */
  api.post('/process-all', async (_req, res) => {
    const queue = store.items().filter((i) => !i.processed);
    const workers = Array.from({ length: 3 }, async () => {
      while (queue.length) await process(queue.shift()!);
    });
    await Promise.all(workers);
    res.json(store.items());
  });

  api.patch('/messages/:id', (req, res) => {
    const patch = patchSchema.parse(req.body);
    const updated = store.update(req.params.id, patch);
    if (!updated) throw new AppError(404, 'not_found', 'Message not found.');
    res.json(updated);
  });

  api.get('/stats', (_req, res) => {
    res.json(computeStats(store.items()));
  });

  api.get('/rules', (_req, res) => {
    res.json(store.rules());
  });
  api.put('/rules', (req, res) => {
    const toggles = rulesSchema.parse(req.body);
    store.setRules(store.rules().map((r) => ({ ...r, enabled: toggles.find((t) => t.id === r.id)?.enabled ?? r.enabled })));
    res.json(store.rules());
  });

  api.post('/reset', (_req, res) => {
    store.reset();
    res.json(store.items());
  });

  api.use((_req, res) => {
    res.status(404).json({ error: 'not_found', message: 'Unknown API route.' });
  });
  app.use('/api', api);

  if (fs.existsSync(config.clientDist)) {
    app.use(express.static(config.clientDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(config.clientDist, 'index.html'));
    });
  }

  const onError: ErrorRequestHandler = (err, _req, res, _next) => {
    if (err instanceof ZodError) {
      res.status(400).json({ error: 'validation_error', message: err.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ') });
      return;
    }
    if (err instanceof AppError) {
      res.status(err.status).json({ error: err.code, message: err.message });
      return;
    }
    console.error(err);
    res.status(500).json({ error: 'server_error', message: 'Something went wrong.' });
  };
  app.use(onError);
  return app;
}
