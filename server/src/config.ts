import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..');

try {
  process.loadEnvFile(path.join(SERVER_ROOT, '.env'));
} catch {
  // No .env file: mock mode (keyword classifier + template drafts).
}

const EFFORTS = ['low', 'medium', 'high', 'xhigh', 'max'] as const;
type Effort = (typeof EFFORTS)[number];
const effort = process.env.CLAUDE_EFFORT as Effort | undefined;

export const config = {
  port: Number(process.env.PORT) || 4400,
  anthropicApiKey: process.env.ANTHROPIC_API_KEY || undefined,
  llmMode: process.env.LLM_MODE === 'mock' ? 'mock' : 'auto',
  claudeModel: process.env.CLAUDE_MODEL || 'claude-opus-5-5',
  // Triage + a short reply: low effort keeps batch processing quick and cheap.
  claudeEffort: (effort && EFFORTS.includes(effort) ? effort : 'low') as Effort,
  dataFile: path.resolve(SERVER_ROOT, process.env.DATA_FILE || './data/inbox.json'),
  clientDist: path.resolve(SERVER_ROOT, '../client/dist'),
};

export const useClaude = () => config.llmMode !== 'mock' && !!config.anthropicApiKey;
