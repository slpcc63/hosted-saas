# closeout-core (customer-facing name: Handoff)

Data model and business rules for Handoff: the checklist staff finish before they clock out.
The folder keeps the internal id `closeout` that `extensions.json` and `guardrails.config.json`
already reserve; customers only ever see "Handoff".

Approved plan: `claude/handoff/handoff-plan-v1.md` in the project files (Shannon, 2026-12-17).

Rules this package follows (docs/ARCHITECTURE.md):
- No vendor names. People and clock-ins come in through generic ids (`workerRef`), never a
  specific point-of-sale's types.
- No imports from other extensions or the hub.
- Tables live in `db/migrations` (`handoff_*`), never created at runtime.

Step 1 (this folder's first version): the model, shift setup checks, picking a shift from a
clock-in time, and which items apply on a given day. Screens, the object system and the
register count form come in later steps.
