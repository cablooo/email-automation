# Kiln Studio inbox automation

A workflow tool that **triages incoming customer messages and drafts replies with an LLM**, then applies automation rules (archive spam, escalate urgent issues, route sales leads, auto-send safe replies). People stay in control from a simple review dashboard. It's built with **Node/Express and React**, uses Claude for triage, and runs on **mock data by default**, so it works without an API key.

The business is the fictional ceramics shop from my [mini-store](https://github.com/cablooo/mini-store) project. The sample inbox has 22 emails, WhatsApp messages and web-form submissions in English and Arabic: order questions, broken items, refunds, wholesale RFQs, a chargeback threat, praise and spam.

**Live demo:** https://cablooo.github.io/mini-store/ is the shop. The inbox tool is at **https://cablooo.github.io/email-automation/**, where the mock engine runs in your browser.

![Inbox with triage](docs/screenshots/inbox.png)

## What it does

1. **Triage.** Every message gets a category (9 types), priority, sentiment, language, a one-line summary, the order number if one is mentioned, and a *needs a person?* decision with a reason.
2. **Draft.** A reply in the customer's language, grounded in the store policies and, when the order exists, the order record (status, items, tracking).
3. **Automate.** Rules run on the result, and each one can be toggled:
   - spam → archived
   - urgent → escalated to the team lead
   - wholesale and B2B → assigned to the trade team
   - positive feedback → thank-you sent automatically
   - known-order status questions → answered automatically (off by default)
4. **Review.** A person edits the draft and approves, escalates or archives it. KPIs and an insights view show what customers write about and the sentiment split.

| Arabic message, Arabic draft | Automations & insights |
| --- | --- |
| ![Arabic draft quoting the order record](docs/screenshots/arabic-draft.png) | ![Automation rules and insights](docs/screenshots/automations.png) |

## Two engines, one workflow

| | Claude (`ANTHROPIC_API_KEY` set) | Mock (default) |
| --- | --- | --- |
| Classification | `client.beta.messages.parse` with a **Zod schema** (`betaZodOutputFormat`), so the output always matches the type the rules expect | Keyword patterns in English and Arabic, with category precedence, sentiment lexicon and escalation signals |
| Reply drafts | Written by the model from the policies and order record in the prompt | Templates per category and language, filled with order data |
| Failure handling | Any API error or refusal falls back to the mock engine for that message | n/a |

Both engines return the same `Classification` type, and the automation rules (`shared/workflow.ts`) don't care which one produced it. The mock engine is shared TypeScript, so the static GitHub Pages demo runs exactly what the server runs in mock mode.

**Claude settings:**
- model `claude-opus-5-5` (`CLAUDE_MODEL`) at effort `low` (`CLAUDE_EFFORT`), because triage plus a short reply is a simple task and keeps batch processing fast
- server-side refusal fallback (`fallbacks: "default"`)
- batch processing runs three messages at a time

## Tech stack

| Layer | Tools |
| --- | --- |
| Frontend | React 19, TypeScript, Vite, Tailwind CSS v4, lucide-react |
| Backend | Node.js, Express 5, Anthropic TypeScript SDK (structured outputs), Zod, JSON-file persistence |
| Shared | Classifier, drafts, automation rules and stats used by both the server and the browser demo |
| Tooling | npm workspaces, tsx, node:test, ESLint, gh-pages |

## Getting started

```bash
git clone https://github.com/cablooo/email-automation.git
cd email-automation
npm install
cp server/.env.example server/.env     # optional: add ANTHROPIC_API_KEY for Claude triage
npm run dev
```

- App: http://localhost:5179
- API: http://localhost:4400

Click **Process inbox**, then open messages to review the drafts. Use **Simulate message** to send your own test message, for example a complaint or an Arabic question. `.env` is git-ignored, so never commit it.

| Command | What it does |
| --- | --- |
| `npm test` | 6 API tests: whole-inbox processing and rules, Arabic drafts with order lookup, disabled rules, new messages and edits, the LLM path (injected classifier) and the LLM-failure fallback. No real API calls. |
| `npm run typecheck` / `npm run lint` | TypeScript and ESLint |
| `npm run deploy` | Publish the static demo to GitHub Pages |

## API

| Method | Endpoint | Notes |
| --- | --- | --- |
| GET | `/api/messages` | Inbox with triage results |
| POST | `/api/process-all` | Triage every unprocessed message |
| POST | `/api/messages/:id/process` | (Re-)triage one message |
| POST | `/api/messages` | Simulate an incoming message, which is triaged immediately |
| PATCH | `/api/messages/:id` | `{ status, reply, assignee }` |
| GET / PUT | `/api/rules` | List or toggle automation rules |
| GET | `/api/stats` | KPIs, categories, sentiment |
| POST | `/api/reset` | Restore the sample inbox |

## What I learned

- **Typed LLM output is what makes automation safe.** Constraining the model to a Zod schema means a rule like "urgent → escalate" can trust the `priority` field, with no regex over free text.
- **Keep humans in the loop by default.** Only low-risk outcomes are sent automatically (thank-yous, and optionally order updates where the order exists). Anything involving money, anger or sales goes to a person, and the reason is shown.
- **The heuristic baseline is worth building.** The keyword engine made the app usable without a key, gave the tests a deterministic engine, and is the fallback when the API fails.
- **Small details decide whether rules feel right.** A neutral "I haven't received them yet" was first scored as negative, and a routine invoice request as high priority. Testing every sample message refined the heuristics.

## License

MIT. Kiln Studio, its customers and their messages are fictional.
