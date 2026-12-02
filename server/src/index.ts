import { createApp } from './app';
import { config, useClaude } from './config';
import { createStore } from './store';

createApp(createStore(config.dataFile)).listen(config.port, () => {
  console.log(`Inbox automation API on http://localhost:${config.port}`);
  console.log(useClaude() ? `Triage with ${config.claudeModel} (effort: ${config.claudeEffort})` : 'No ANTHROPIC_API_KEY: mock mode (keyword classifier + template drafts)');
});
