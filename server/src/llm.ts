/**
 * Claude triage: one structured-output call returns the classification and a reply draft,
 * constrained to a Zod schema so the result can drive automation rules directly.
 */
import Anthropic from '@anthropic-ai/sdk';
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod';
import { z } from 'zod';
import { findOrderNumber } from '../../shared/classifier';
import { ORDERS, POLICIES } from '../../shared/data';
import { CATEGORY_IDS, PRIORITIES, type Classification, type Message } from '../../shared/types';
import { config } from './config';

const TriageSchema = z.object({
  category: z.enum(CATEGORY_IDS),
  priority: z.enum(PRIORITIES),
  sentiment: z.enum(['positive', 'neutral', 'negative']),
  language: z.enum(['en', 'ar']),
  summary: z.string().describe('One sentence, max 20 words, describing what the customer wants'),
  orderNumber: z.string().nullable().describe('Order number like KLN-1042 if mentioned, otherwise null'),
  needsHuman: z.boolean().describe('True if a person should review before replying (upset customer, money disputes, sales leads, missing info)'),
  reason: z.string().describe('Short justification for the priority and needsHuman decision'),
  draft: z.string().describe('Reply in the customer’s language following the policies; empty string for spam'),
});

const SYSTEM = `You triage the customer inbox of Kiln Studio, a small ceramics shop in Saudi Arabia, and draft replies.

${POLICIES}

Priority guide: urgent = upset customer with a deadline, chargeback/dispute threat or repeated unanswered contact; high = damaged items, complaints, money problems, sales leads; low = spam and praise; otherwise normal.
Drafts: greet the customer by first name, answer only with facts from the policies or the order record provided, never invent tracking numbers or promises, keep it under 120 words.`;

let client: Anthropic | null = null;

export async function classifyWithClaude(m: Message): Promise<Classification> {
  client ??= new Anthropic({ apiKey: config.anthropicApiKey, maxRetries: 2 });
  const orderNumber = findOrderNumber(`${m.subject} ${m.body}`);
  const order = orderNumber ? ORDERS[orderNumber] : undefined;

  const response = await client.beta.messages.parse({
    model: config.claudeModel,
    max_tokens: 16000,
    system: SYSTEM,
    output_config: { effort: config.claudeEffort, format: betaZodOutputFormat(TriageSchema) },
    // If a safety classifier declines, the API retries on a fallback model in the same call.
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    messages: [
      {
        role: 'user',
        content: [
          `Channel: ${m.channel}`,
          `From: ${m.from.name} <${m.from.address}>`,
          `Subject: ${m.subject}`,
          '',
          m.body,
          '',
          order ? `Order record for ${orderNumber}: ${JSON.stringify(order)}` : orderNumber ? `Order ${orderNumber} was not found in the order system.` : 'No order number found in the message.',
        ].join('\n'),
      },
    ],
  });

  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new Error(`No structured output (stop_reason: ${response.stop_reason})`);
  }
  return response.parsed_output;
}
