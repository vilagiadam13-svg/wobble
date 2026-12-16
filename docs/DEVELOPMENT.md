# Development workflow

## Branch model
```
main             approved releases only
  ^              merge approved, tested milestones by PR
develop          latest integrated development baseline
  ^
feature/* fix/* chore/* art/* polish/*   one focused task
```

The previous workflow accumulated many sequential branches while main stayed at an earlier release. Preserve those refs as historical checkpoints; don't delete or reset them. Develop is now the sole integration starting point. Do not infer the latest game from the default branch. The current review link is a separately pinned, tested Vercel preview.

Start:
```sh
git fetch origin
git switch develop
git pull --ff-only origin develop
git switch -c fix/short-description
npm install
```
Use Node 22. Inspect git status, log and diff first. Keep parallel AI changes in separate worktrees/branches; reconcile overlaps explicitly. No direct production writes. Do not use an old branch simply because its name matches the feature. For an active unmerged milestone, CURRENT and the backlog identify the existing PR and branch to resume; verify its remote head first.

## Validation loop
1. Define one user-visible outcome, acceptance criteria, risk and non-goals. For bugs, capture the failing scenario with seed, arena, inputs, and relevant telemetry.
2. Read the actual affected code. Trace data from UI -> controller -> physics -> render. Implement the smallest coherent change and a meaningful regression.
3. Run focused tests during iteration (e.g. `npm run test:terrain`), then `npm run build` (full suite, type check, Vite). Never weaken an existing assertion merely to turn CI green.
4. Commit related changes together. Update CURRENT.md with version, verified baseline, actual results, limitations, and next task. Append detailed history to the relevant subsystem doc only if useful.
5. Open a PR into develop, review the diff, confirm CI. Merge tested changes without losing history. If the task is documentation-only, it does not need a gameplay deployment.
6. For gameplay changes, create a preview from the exact integration commit on the existing Vercel project. Check READY and the tests; keep the old review alias until the new build meets the gate. Browser playtest on desktop/touch when possible; explicitly distinguish unavailable checks. Assign the same review alias only to the verified commit. Owner review decides whether to promote to main.
7. For approved releases, use a PR from develop to main; record the release SHA and review URL. Do not bypass owner approval or change production automatically.

## Definition of done
- Relevant behavior demonstrated with real measurements, not merely a controller state.
- All existing regressions plus new ones pass, typecheck and build succeed.
- No new warnings or performance claims hidden; physics, visual and device validation reported separately.
- Version in package.json, Ragdoll Lab and CURRENT.md agrees for a versioned gameplay checkpoint.
- Exact commit and environment identified, last good checkpoint recoverable.
- Owner acceptance is recorded separately from technical readiness.

## Physics regression principles
- Measure actual rigid body displacement, support contacts, velocity, joint separation, penetration, and contact damage when applicable. Use multiple seeds/directions and normal AI loops.
- Cover flat Grid and uneven Timber terrain, bridges, standing/recovery, grab/release, and weapon behavior when relevant.
- Never mask collider defects with teleports, fake hit logic, an invisible flat floor, or arbitrary increased tolerances.
- Keep fixed 60 Hz simulation. Do not add per-frame allocation or broad physics costs without reviewing workload.

## Recovery
If a preview fails, leave the last verified review alias unchanged. Revert the narrow offending commit on a branch (not a force reset). If an integration change breaks, restore through a tested revert PR. Do not rewrite shared history or redeploy an unverified revision.

## Handoff template
Update CURRENT.md at each milestone with the actual base/review commit, changed subsystem, results, open defects, user feedback, and one concrete next step. For a nontrivial design decision, append the reason and consequences to DECISIONS.md. Historical commits remain the detailed audit trail; don't duplicate whole chat transcripts.

## Approved task batches
For long owner prompts, create a versioned numbered backlog with dependencies, acceptance criteria, risk and explicit approval gates. Ask the owner to approve scope before major unagreed design work; do not ask for routine implementation confirmations after approval. Execute and test individual tasks, keep evidence and exact commits alongside each item, and update the agent entry point/current handoff. Leave blocked tasks visible and continue independent approved work. A milestone closes only after all required tasks and release gates are satisfied.
