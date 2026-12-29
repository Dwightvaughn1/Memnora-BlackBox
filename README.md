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

