# Wobble Warfare — agent entry point

Read [CURRENT](docs/CURRENT.md) and the [active Timber backlog](docs/TIMBER-BACKLOG.md) first, then [development workflow](docs/DEVELOPMENT.md) and [architecture](docs/ARCHITECTURE.md). These files, the source and Git history are the shared project memory. Chat history is supplementary.

## Non-negotiable workflow
- Start new independent tasks from the current `develop` head. For a documented, active unmerged milestone, resume its exact branch head (currently `fix/timber-physical-foundation`, PR #7) rather than reimplementing its work. Never start from an old abandoned branch or Vercel artifact. Verify the review alias and commit first. `main` is the approved release line; it currently predates the map work. Do not merge or deploy production without the owner's approval.
- Branch once per meaningful feature/fix (`feature/`, `fix/`, `chore/`, `art/`, `polish/`). Small coherent commits; no force pushes, history rewrites, unrelated refactors, secret commits, or parallel edits to the same files.
- Reproduce bugs before fixing where possible. Add a regression that exercises actual behavior, not just flags or screenshots. Use targeted tests while iterating, then the full build and a review deployment.
- Keep CURRENT.md concise and current: scope, exact baseline/review SHA, tests actually run, visual/device validation, open defects, next task and stop conditions. Update it in the same milestone. A successful build is not proof of playability.
- Never claim browser screenshots, mobile FPS, or owner acceptance unless verified. Preserve the last working review alias until the replacement passes the release gate.
- No new map, framework, or dependency merely to fix a local problem. Keep the physics testbed working alongside the game.

## Product and engineering principles
Owner is creative director and reviewer. Build one feature at a time. Develop outside Vercel; GitHub source and develop integration history are authoritative; Vercel is deployment only. Keep the existing domain. XP/Vista stock utility style is for developer tools only, never final game UI. No generic AI dashboard cards, oversized headings or unnecessary copy. Keep the viewport dominant. Final characters must be original. Use fixed 60 Hz physics, seeded tests, and preserve the passive rig until review. Report untested behavior and performance tradeoffs. Do not silently reduce simulation fidelity. Run npm test and npm run build before release where dependencies are available. No secrets in this public repository.

Current priority: complete the Timber reference-driven physical foundation following the task backlog. Owner requests no intermediate review except for major unagreed design changes. Save each tested checkpoint to Git and update task evidence; do not mark incomplete tasks done. The one-bridge visual study requires explicit approval; other independent foundation tasks can proceed. Maintain shared render/physics geometry; no hidden flat collision floor, forced body teleportation, or silent fidelity reduction.
