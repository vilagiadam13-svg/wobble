# Timber reference alignment audit — 2026-12-16

Reference: owner-supplied 1536 × 864 forest fort image in Wobble project conversation (not checked into the public repo). Compared against actual Chromium render of 9cee6ff and projected world-space anchors at the fixed 24° FOV, 16:9 review camera. Pixel targets are approximate manually identified landmarks, not a reconstruction of an unknown source camera. Do not equate exact numeric pixel equality with physical or artistic completeness.

| Landmark | Approx reference px | Current projected px | Assessment |
|---|---:|---:|---|
| Gate base | 768,210 | 758,208 | close; preserve |
| Central rock cluster | 775,428 | 773,420 | close; preserve |
| Secondary rock cluster | 922,545 | 918,529 | close |
| Crane base | 322,463 | 313,462 | close |
| Right lookout base | 1270,313 | 1243,311 | close |
| Log trap toe | 1092,408 | 1075,402 | close; keep tested trap |
| Left lookout base | 154,385 | 212,401 | lateral mismatch; review connected gallery constraints before move |
| Camp base | 1198,648 | 1204,585 | too far rearward; dry bank clearance needed |
| Mine threshold | 1415,335 | 1310,374 | doorway too far inward; limited playable boundary, do not move blindly |
| Waterfall foot | 195,548 | 68,586 | too far left; coordinate with creek source and foreground |
| Workshop base | 447,643 | 415,523 | too far rearward; single-bridge study pending |
| Main bridge center | 804,642 | 874,657 | offset right; single-bridge study pending |
| Extra west bridge | absent | 381,663 | owner approval required to remove |

All major inventory groups represented: four lookout towers, main gate and palisade, elevated left/right gallery network, crane and hanging rock, two rock clusters, heavy log trap, walk-in mine, workshop and stored timber, camp table/canopy, creek/waterwheel/falls, bridges, fence, supply props, stumps/axe, grass/ivy/forest and scenery ring. Current art remains a primitive blockout. Missing fidelity includes foreground bank rock groupings, irregular framing, path details, roof/art detail, dense undergrowth and lighting. Reconcile location/physical footprint before model polish; no second crossing removal without approval.

## Collision audit extension

Code ba80fcd adds 13 convex hulls matching four tower roof meshes and nine exposed mine stones. Tests compare real Rapier ray intersections to actual Three.js triangles at four sample points per hull and assert every substantial gray rock touching the playable slab has a physical hull. Existing mine entry, log trap, gallery and supply tests remain green. Tiny plants, ground pebbles, fabric and distant trees intentionally nonphysical. The complete classification and support/overlap sweep (TF-10) remains open.

Next: use this inventory to work through remaining safe alignment and physical checks. TF-08 proposal affects several foreground anchors; preserve both crossings until owner explicitly approves the alternative. No claim of 100% reference fidelity yet.

4c1cc86: corrected waterfall shelf support depth, wheel axis/bearings, canopy framing and lamp/log attachments. Both bridges and landmark anchors retained; these are structural corrections rather than a new composition. Full physical and navigation tests passed.

v0.9.256: the right lookout's mesh, roof hull, posts and deck match the previous layout exactly. The eave was pinning standing heads on the right stair approach. The accepted fix is grounded clearance in the fighter pose, not a landmark move or an invisible collision exemption. The alternate raised roof was rejected after it disturbed a real weapon pickup. Both original bridges remain.
