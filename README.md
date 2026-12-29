# Memnora BlackBox

A private decision-auditing workspace. Run a local payment-policy test, import a Meko chat export, inspect linked event inputs and outputs, archive records, and export JSON evidence.

## Connections

The server optionally reads `MEKO_API_KEY` and `MEKO_DATAPACK_ID` from hosting secrets. Live search calls Meko's MCP endpoint and records its response. A model call is optional and requires `OPENAI_API_KEY` and `OPENAI_MODEL`. Never commit credentials. The policy decision uses the operator-entered threshold. No payment is executed.

## Integrity

Events are chained using SHA-256 within each run. Verification detects changes to an event without corresponding hash updates. An administrator with full database write access could rewrite the chain, so production evidence needs independently signed checkpoints and external storage.

## Deployment

Built with Vinext and Cloudflare D1. The hosted database uses the included migration. Local development requires Node.js 22.13 or later, dependencies, and the platform's local D1 configuration. Hosted access requires a signed-in user.

## ContextCon demo: Show Your Work

Memnora BlackBox demonstrates a synthetic payment approval policy with a
Meko-backed handoff and an inspectable, hash-linked decision record.

1. Sign in to the private BlackBox workspace.
2. Open **Hackathon demo** and choose your downloaded Meko key file.
3. Tap **Save synthetic rule & run**. This writes one synthetic rule to the
   active Meko datapack, then a separate reader searches for the rule.
4. Open the resulting trace. The policy helper evaluates a $750 proposal
   against the retrieved $500 rule only if the matching memory was found.
5. Verify the record and export its evidence. You can record a human review
   and archive or restore the record. No payment is executed.

Meko indexing can lag. An unverified retrieval is reported without making
a policy decision. Repeating the demo creates another synthetic memory.
The application uses deterministic policy helpers; it does not claim to
capture a model's private reasoning. Optional model generation requires
separate hosting configuration.

### Demo recording outline

- Show the problem and select the auditability theme.
- Run the shared-memory handoff, then expand writer and reader events.
- Show the retrieved rule, the $750 decision, and the human review.
- Verify the event chain and export the record.
- Explain the limitations of local hash chains and the optional model.

### Local setup

Use Node.js 22.13 or newer. Install dependencies with `npm ci`, run
`npm run dev`, and configure the local D1 binding and authentication for
the chosen runtime. See `.openai/hosting.json` and the migrations in
`drizzle/`. For live Meko access, supply your own key in the demo or
Connection page. Do not commit keys or database contents.

### Submission checklist

- Select the ContextCon **Best auditability** theme.
- Provide a public, sanitized source repository with setup instructions.
- Record a demonstration under five minutes and submit the video link.
- Include the live demo URL and explain how Meko memory is written and read.

This hosted workspace remains private. A public source repository and
hackathon submission have not been published by the application.

## Auditability review and scenario walkthrough

The official ContextCon “Show Your Work” brief asks for end-to-end traces,
readability for non-engineers, multiple agents, and replay or resume. It
expects at least ten decision traces and an explanation and audit report.
See https://www.hackerearth.com/lp/challenges/contextcon

1. In **Hackathon demo**, load your Meko key and run the live handoff.
2. Once the handoff succeeds, choose **Create 10 audit scenarios**.
3. In **Results**, select a scenario and read **Why this decision?**.
4. Use **Replay decision** to recompute its recorded policy inputs.
5. Use **Verify record** and **Export evidence** for the audit report.

The Trynary Method maps +1 to within threshold, 0 to human review and
−1 to an explicit blocked-recipient constraint. The Trysolidex policy lens
checks input validity, explicit constraints, evidence and the threshold.
The implementation is a deterministic policy evaluator. Its synthetic
blocked-recipient rule is a local test constraint. The original handoff
writes and retrieves a rule from Meko. The ten scenarios reuse that
verified handoff and record local traces referencing its hash. A summary of all ten decisions is written to Meko in one memory operation.
The scenarios do not make ten independent Meko searches or create Meko-native trace records.
Replay recomputes the local decision without external actions. No payment
is executed. Hash chains are local integrity checks, not external signatures.

Run the policy and integrity tests with Node.js 24:
`node --experimental-strip-types --test tests/policy.test.mjs`.

### Recording plan

Show the successful handoff, create the ten scenarios, open one result,
read its explanation, expand the Meko evidence, replay and verify the
record, then export evidence. Keep the video under five minutes. Avoid
showing API keys or private account information.


## Independent model review

Open **Model review**, enter OpenAI and Gemini API keys for this session or
use configured hosting secrets, select a synthetic handoff or audit scenario,
and run the comparison. Both providers receive the same canonical evidence
and instruction. The ledger records the packet hash, source record and hash,
provider verdicts, brief rationales, response IDs, latency and reported usage.
A missing or invalid response leaves the comparison incomplete. The policy
lens can flag disagreement with both models. No payments are executed.

The default models are gpt-4o-mini and gemini-2.5-flash. Hosting can override
them with OPENAI_REVIEW_MODEL and GEMINI_REVIEW_MODEL. Optional server secrets
are OPENAI_API_KEY and GEMINI_API_KEY. Session keys are sent to the private
server for the request and are not stored in the ledger. Provider charges may
apply. The hash chain is local and does not establish decentralized consensus.
Model rationales are summaries returned by the providers, not private reasoning
traces. Live provider access must be tested with the user's own keys.


## Groq alternative

Model review defaults to OpenAI plus Groq, with Gemini available as an
alternative. Groq's free plan has rate limits. Create a key at
https://console.groq.com/keys and select Groq in Model review. The default
second model is qwen/qwen3.8-27b. Override it with GROQ_REVIEW_MODEL if needed.
GROQ_API_KEY is an optional hosting secret. The OpenAI request still requires
working OpenAI API access and may incur charges. Check the provider's current
limits before running a large batch.


## Persistent provider keys and Grok

Model review supports OpenAI with xAI Grok, Groq, or Gemini. Grok uses the
xAI Responses API and defaults to grok-4.7; set GROK_REVIEW_MODEL to override.
In Model review, paste or select a key and tap Save key. The private workspace
stores an AES-GCM encrypted copy per signed-in owner in D1. The server secret
BLACKBOX_VAULT_KEY must be a stable base64-encoded 32-byte key. Saved keys remain
across browser refreshes and sign-ins until deleted or replaced, or until the
hosting database is removed. Back up the encryption secret separately before
moving the database. Keys already entered into an older temporary form cannot
be recovered by the server. Save them once in the new form.

### Named model spaces and feedback

Open **Model spaces** to create named connections using OpenAI, xAI Grok, Groq or Gemini. Each saved connection has its own model ID and encrypted key. Existing saved provider keys can be copied into a named space using the on-screen buttons. Connections are scoped to the signed-in workspace owner and persist in the database until deleted.

Choose two spaces and a starting prompt to run a feedback exchange. The first model answers, the second reviews the answer and proposes a follow-up, and the first responds to that feedback. Up to three billable API calls are made. The Results Observatory records the visible prompts, responses, provider response IDs and linked event hashes. Agreement and feedback do not establish correctness. No model tools or actions are executed.

### Spaces

The Spaces screen combines model connections and chat. Select a space to send a prompt, inspect its conversation and forward an assistant response to another space. Open Settings & inbox to replace a provider key or enable an inbox token.

An external chatbot space uses a polling inbox. Enable its inbox to obtain the endpoint and one-time bearer token. GET the endpoint to list pending prompts, then POST JSON with `replyTo` and `reply` to answer a prompt. A POST with `sender` and `prompt` can send a prompt to a space. Each token is limited to 120 requests per hour and can be rotated or revoked. External callers need network access to the private site; the site hosting access controls still apply. External requests do not receive prior private conversation history.
