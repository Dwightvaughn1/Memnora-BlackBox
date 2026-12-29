# Memnora BlackBox

A decision-auditing workspace for ContextCon’s **Best auditability — Show Your Work** challenge. Memnora coordinates a synthetic payment-policy handoff using Meko shared memory. The workspace records inputs, outputs, evidence references and hash-linked events.

[Live demo](https://memnora-blackbox.dwight-vaughn103.chatgpt.site/) · [Submission and recording script](docs/CONTEXTCON-SUBMISSION.md) · [Setup](docs/SETUP-HACKATHON.md)

## Demonstration

1. Open Video guide and follow the eight stops. Use the jump menu to resume.
2. In Workflows, show the existing handoff and verify the latest ten audit results in Meko.
3. In Results, inspect a published scenario, expand its shared verification, replay the decision and verify its record.
4. Export evidence for the audit report. No payment is executed.

The ten synthetic scenarios reuse the verified handoff. Individual publication and shared-memory verification are recorded separately. SHA-256 chains provide local integrity checks and do not prevent a database administrator from rewriting the entire chain.

## Development

See [setup](docs/SETUP-HACKATHON.md) for Node, D1, authentication and Meko configuration. Never commit credentials or private database exports.
