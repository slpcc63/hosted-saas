# Principles and constraints

## Principles

Owner-approved product doctrine:
• Public catalog plus authenticated customer app.
• Keep navigation simple and entitlement-aware.
• Let customers manage applicable subscriptions, cancellations, package changes, and billing in the app.
• Tell the truth about what is live; do not present unimplemented modes or speculative catalog promises as available.
• Use clean, compact, responsive UI with readable spacing and no overflowing content.
• Preserve product boundaries even when multiple products share the same hosted application and Square connection.
• Verify deployed behavior; source code or a successful build alone is not customer acceptance.

## Non negotiables

• This is not a task-management system: no work intake, assignment, task lifecycle, or generic workspace model belongs in committed product scope.
• Features not specifically requested or approved by Shannon must not appear in customer materials or offerings.
• SLPCC63 branding links home; signed-out users see Sign In/Register, not customer-only navigation.
• Product controls are available according to subscription/access state.
• Shared Square credentials, tokens, OAuth state, scope union, refresh, versioning, and pagination stay in shared infrastructure; Calendar Sync and Time Card Manager retain separate product behavior.
• Implementation reports do not silently establish live acceptance.

## Constraints

• Preserve only owner-requested or explicitly approved functionality. Unsupported promises move to proposal/backlog review rather than customer-facing copy.
• No internal task-management or generic workspace model.
• Customer-only controls must not appear as available to signed-out or unsubscribed users.
• SLPCC63 owns company identity, authentication, subscriptions, shared Square authorization, and navigation; product workflows stay with their owning products.
• Square tokens remain server-side. Current production Square monitoring is read-only unless a separately approved write scope and seller reauthorization are added.
• Calendar Sync and Time Card Manager currently share one Square connection, so scopes and reconnect behavior must protect both products.
• No verified target date, staffing commitment, or public marketplace launch is inferred.

## Tradeoff rules

• Prefer the smallest honest customer flow over broad speculative features.
• When public copy and implementation differ, remove or qualify the promise until the capability is accepted.
• Keep public discovery, customer account management, and individual product workflows separate even when they share deployment infrastructure.
• Stable acceptance evidence outranks branch state, local implementation claims, or historical status exports.
• A proposed feature remains a proposal until Shannon explicitly adopts it.
