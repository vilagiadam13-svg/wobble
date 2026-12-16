# Engineering decisions

## ADR-001 — Single integration branch (2026-12-16)
Status: adopted for development. Main release merge remains owner-controlled.
Context: main was 354 commits behind the last verified map review; numerous historic branches made handoff ambiguous.
Decision: develop starts at the tested v0.9.11 commit 6e37686; focused task branches integrate there. Main is reserved for owner-approved releases. Preserve prior history and the current review alias.
Consequence: agents have one base and an explicit review gate; main remains older until the owner approves integration.

## ADR-002 — Physical terrain, not visual-only bumps (2026-12-16)
Status: implemented in v0.9.11; owner playtest pending.
Decision: match render and collider triangles, weld terrain seams, correct internal edges, sample shoe footprints and gate support on real upward contacts.
Consequence: terrain modifications require traversal/penetration regressions. No flat hidden floor or kinematic workaround.

## ADR-003 — Incremental modularity
Status: adopted.
Decision: keep the current TypeScript/Three/Rapier codebase and fixed simulation step. Extract boundaries when concrete repeated use cases arise, not speculative frameworks.
Consequence: maintain the physics sandbox and build reusable map/weapon features in small tested increments.
