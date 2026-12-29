# Memnora BlackBox — Show Your Work

## Submission

- Challenge: ContextCon 07 · Best auditability
- Builder: Dwight R. Vaughn, Memnora Enterprizes Corp
- Live demo: https://memnora-blackbox.dwight-vaughn103.chatgpt.site/
- Source: https://github.com/Dwightvaughn1/Memnora-BlackBox
- Demo video: add the recording link after recording and uploading
- Deadline: January 17, 2027, 9:30 AM Pacific (12:30 PM Eastern)

## Project description

Memnora BlackBox helps a reviewer understand why an agent made a decision. A synthetic payment-policy handoff demonstrates how a writer saves a rule to Meko, a separate reader retrieves it, and a policy helper evaluates a proposal. BlackBox records visible inputs, outputs, references and linked hashes. Reviewers can inspect a plain-language outcome, replay the local policy decision, verify the record and export evidence.

## Architecture and Meko

Memnora coordinates the workflow and its helpers. The PO Box exposes connected tools and functions. Meko provides the shared context through its MCP endpoint. The audit suite evaluates ten synthetic cases against the handoff rule. Individual results can be published and promoted to Meko Collective Memories. BlackBox checks the shared inventory against each run identifier and records the verification in the local ledger.

The hosted ledger uses D1. Each event includes the preceding hash and its own SHA-256 hash. The chain detects edits that do not recompute the hashes. It does not provide independent signatures or protect against an administrator rewriting the entire chain. The ten cases reuse the verified handoff and do not each perform a fresh model inference. No payment is executed.

## Recording script — target 3 minutes 30 seconds

1. **0:00–0:25 — Hackathon home.** “When agents make decisions, reviewers need to know what context and rules shaped the outcome. BlackBox makes that trail inspectable.”
2. **0:25–0:50 — PO Box and Connection.** Show available tools and Meko connection status. “Memnora coordinates the tools and helpers. Meko supplies shared context.” Keep credentials off screen.
3. **0:50–1:25 — Workflows.** Show the existing memory handoff. “The writer stored the synthetic approval rule. The reader retrieved it for the policy helper.” Use the existing result to avoid duplicate writes.
4. **1:25–1:55 — Verify the ten.** Show the latest suite and its 10/10 shared verification status. “Each case has its own recorded decision and a verified shared memory reference.” If the status is not loaded, run Verify and sync all 10 and wait for completion.
5. **1:55–2:40 — Results.** Inspect a published scenario. Expand Meko shared verification and explain the outcome and inputs. Show a different outcome if useful. Use Replay decision to recompute locally.
6. **2:40–3:10 — Integrity.** Select Verify record, show the result, and export evidence. “The linked hashes check local record integrity.”
7. **3:10–3:30 — Close.** “BlackBox gives reviewers a readable decision, its context and a replayable policy evaluation. The next step is independently signed checkpoints for production use.”

## Before submitting

- Confirm the public GitHub repository and setup instructions open while signed out.
- Record the walkthrough in under five minutes. Avoid displaying keys or private account details.
- Upload the recording and paste its accessible link into the submission.
- Register on the ContextCon page and complete the entry form with the source and video links.
- Select Best auditability and verify the submission confirmation.

Official brief https://www.hackerearth.com/lp/challenges/contextcon
