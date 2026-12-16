# Timber Fort — v0.9.0 foundation

Reference: user-selected isometric forest fort concept, with four towers, open yard, a log ramp, stone cover, workshop, camp, stream, crossings and dense forest backdrop. This is a layout prototype, not final artwork. World units are meters.

## Plan (north is -Z)
```
                 NORTH / forest backdrop
  +------------------------------------------------+
  | pines   TOWER == PALISADE / GATE == TOWER pines |
  |        deck                         deck mine  |
  |        deck         open yard       deck       |
  |        deck                    LOG  deck       |
  |        deck                   RAMP  deck       |
  |        deck    rock cover           deck       |
  |        ramp                         ramp tower |
  |     workshop       open approach     camp      |
  |~~~~~~~~ bridge ~~~~~~~~ bridge ~~~~~~~~~~~~~~~~|
  |          south bank / forest edge              |
  +------------------------------------------------+
                         SOUTH / default camera
```
- Ground: 40 x 40 (previously 24 x 24); +178% area. Grid test arena remains 24 x 24.
- Fort side walls x = ±17, rear wall z = -15.5, main rear towers x = ±12.2, z = -13.1.
- Side deck height approximately 2.32, ramps toward front. Forward lookout footprints, workshop and camp use temporary volumes.
- Existing five-log trap moved to x = 9, z = -5.1; all masses, slope, release and contact FX remain unchanged. Its lane points into the open yard.
- Central cover offset to the west to leave a clear primary combat lane. Crates/barrels remain physical.
- Stream marker z = 14.5, bridges x = -10 and 2.5. Blue surface marks the future channel, not actual water. Main ground is flat for this checkpoint.
- Tree silhouettes establish the boundary, not final trees. Mine entrance is a reserved solid blockout, not an explorable cave.
- Camera, shadows, planar navigation and combat bounds expand with the arena.
- Existing tower assets retained, new structures are deliberately simplified. Elevated paths are physical but autonomous climbing, support height and bridge traversal require a separate controller milestone.
- No new traps, weapons or water mechanics.

## Review order
1. Approve size, zone locations and clear combat routes.
2. Terrain grades, channel and support-height aware traversal.
3. Palisade, towers, connected walkways and ramps, asset by asset.
4. Rock cover, workshop, camp and mine dressing.
5. Vegetation, background terrain, sky and water.
6. Lighting, atmosphere, audio and performance pass.

Do not treat reference illustration as shipped game art.

## v0.9.1 — Terrain & Routes
- Preserve the flat combat yard and its approved log-trap lane; cut a real 5.2m creek corridor in the front edge with a roughly 0.9m-deep bed and gently varied south bank.
- Share triangulated height data between the Rapier terrain collider, rendered surface and placement sampling. Water is an early translucent visual layer, not a swimming, current or buoyancy system.
- Two 3.4m-wide fixed bridge decks span the channel, with low pitched approaches. Shift the workshop left to clear the western bridge entrance.
- The active rig detects upward fixed-surface contacts and uses local support heights for standing, recovery and step targets. Planar navigation avoids the creek except at bridge openings. Full elevated fort routing and traversal are not yet implemented.
- Preserve Grid behavior and all approved weapons, props, impacts and effects. Do not equate physical traversal tests with visual or mobile performance verification.

## v0.9.3 — Reference fort layout, pass 1
Use the selected forest-fort image as the composition target, not a generic symmetrical fortress. Coordinates below are estimated world-space positions from the single perspective image, not recovered source geometry.
- Rear gate at (0,-13.55), separate opening between wall segments; rear towers at (-7.3,-12.1) and (7.3,-12.1), deck elevation 3.25m.
- Left gallery bends toward the back-left cliff, climbs to a 4.35m terminal landing, and has an inward access ramp at (-8.1,-3.4). Foreground left lookout (-16.1,5.6) has its own short gallery and descent.
- Right gallery extends from rear tower through (11.9,-9.3) and (15.7,-5.7) to the right lookout (16.1,3.7), all at 3.25m. Its inward ramp ends at (13.2,1.1), outside the approved log-trap lane.
- Surface heights come from actual rotated physical slabs; art and collision share transforms. No final models, new traps, or full elevated AI navigation in this pass. Keep creek, rock cluster, forest and workshop layout intact for separate reference passes.

## v0.9.4 — Reference reconstruction II: landmarks
Reference reviewed directly (selected forest fort render). Central landmark rock pile enlarged and centered, secondary cluster positioned nearer camp, workshop shifted toward the left creek bend, open gabled shed and supply canopy footprints, right mine facing the foreground with a walk-in alcove, physical wall/roof/back colliders, and reserved noninteractive crane silhouette. Storage logs remain static; interactive log ramp dimensions and physics unchanged. Nine crates and eight barrels follow reference groupings and remain dynamic. No new traps. The two bridge crossings, terrain outline, forest and waterfall await their own reference adjustment. Position estimates are not a measured 3D reconstruction; compare using the existing reset camera. Do not equate feature coverage with measured visual similarity.

## v0.9.5 — Reference reconstruction III: creek and landscape
The selected reference shows a left-edge waterfall/wheel, winding foreground creek, low curved fence, bank rocks, tall rear cliffs and pines framing both near corners. Add those spatial landmarks with simple shapes and variable channel width. Keep both previously tested bridge crossings and a clear southern approach, rather than removing the secondary crossing to match the single prominent bridge in the illustration. The wheel and waterfall are static visual placeholders; no water physics, final vegetation, or new gameplay. Mine, structures and physical log trap unchanged. Surrounding cliff and forest extension outside the playable slab is scenery. Layout coverage estimates are subjective until an actual browser capture is compared with the reference.

## v0.9.6 — Reference reconstruction IV: right-side calibration
User review: mine was facing the wrong direction. The complete mine is now transformed in local coordinates by -55 degrees around Y, facing inward and toward the foreground, including all collision walls, roof, trim and markers. Move its center from (17.6,6.8) to (17.5,0.3); terminate the right palisade by the side lookout, and move that lookout from (16.1,3.7) to (16.1,-3.9). Reconnect its physical gallery and lead the dirt path to the mine mouth. Keep the approved five-log trap unchanged. Using the fixed 16:9 review camera, approximate projected right lookout foot moves from (1299,415) to (1243,311), closer to the manually read reference anchor (~1275,285) at 1536x864. Mine threshold moves from (1397,497) to (1276,381); reference (~1410,342) still differs horizontally, so this is not a verified exact match. These are geometric projections, not browser screenshots. The mine entry test follows the rotated local axis. No final models or terrain expansion in this checkpoint.

## v0.9.7 — Reference reconstruction V: spacing
Compared the reference image at 1536x864 with the projection of world anchors using the existing 24-degree review camera. Move left lookout from (-16.1,5.6) to (-17,2.1), reconnect its deck and move the crane forward. Move shed slightly forward and toward center while keeping the western bridge access. Move log trap from (9,-5.1) to (10.65,.65), yaw -30 degrees so logs roll diagonally inward, retaining the 5.8m slope, all five 250kg logs and the original lashing/release mechanics. Use one rigid transform for ramp, planks, posts, ropes and actual log bodies. Keep both crossings at their previous coordinates for regression stability; further bridge/camp/creek layout calibration remains. No final art. These are geometric position estimates, not measured visual similarity.

## v0.9.8 — Complete landmark blockout pass
Reopened the selected 1536x864 reference. Fill remaining recognizable small landmarks: sagging rope bridge rails, warm lantern markers, additional pennants and crossed emblems, cut stumps and axe, crane rope sling, stored timber lashings, right cliff cascade, reed clusters, flowers, mushroom clusters, cliff/rock ivy, bridge stepping stones and crane-side cut timber. Add four dynamic crates and one barrel in the right supply area and shed. Keep all small new markers in the existing static batched decorative mesh, without new physics or light sources. Preserve all prior tested structural geometry. This is coverage, not an art pass. Quantitative check: manually identified image anchors versus projection of current 16:9 review camera (pixels, approximate): gate 758,208 vs 768,210; left lookout 212,401 vs 154,385; right lookout 1243,311 vs 1270,313; center rock 754,409 vs 775,428; crane 268,463 vs 322,463; shed 320,546 vs 447,643; camp 1212,541 vs 1198,648; primary bridge 875,624 vs 804,642; mine threshold 1276,381 vs 1415,335; waterfall 64,569 vs 195,548; ramp toe 1076,398 vs 1092,408. These approximate anchor errors demonstrate that complete object coverage does not mean exact composition. Next calibrate foreground shed/camp/creek arrangement and mine/waterfall horizontal position together, then verify actual browser screenshots. Both existing crossings retained. Lanterns and water are static visual markers, bridge rope rails not physical yet.

## v0.9.9 — Natural terrain conformation
Replace the flat 40m-wide northern yard slab with a real shared triangulated heightfield (1m grid). Broad deterministic waves with blended foundation pads, stronger variation toward the perimeter, gentle transition to the existing creek at z=8. Reduce amplitude to 76% after the first slope regression detected a 0.489m adjacent height difference; keep the adjacent grid slope budget below 0.4m/m. The exact same triangles are used by the physics collider, visible ground and height sampling. Preserve grid arena and existing creek/bridge elevations. Keep gate, towers, mine, ramp landings and trap foundations level; adapt individual structural support post lengths and rock bases to local terrain, and initialize upright props above their footprint before settling. Spawn and placement use local height. Existing decorative placeholders remain approximate; visual inspection is still required. Test numerical mesh agreement, actual dropped body contacts, active walking and support post contact, alongside existing regressions. Do not equate terrain conformation with completed 1:1 visual recreation.

## v0.9.10 — Layout clearance
Move shed to (-9.8,9.6) behind the western bridge approach; bring it toward the reference's horizontal anchor instead of displacing it to the west. Move camp toward the foreground to (11.2,12.0), move crane right to (-13.2,6.1), and move the right gallery descent to (9.4,-4.6) behind the log ramp, clearing its rotated deck footprint. Approximate world-anchor projection at the 1536x864 reset camera: shed (320,546) to (415,523), target (447,643); camp (1212,541) to (1194,560), target (1198,648); crane (268,463) to (313,462), target (322,463). Foreground depth remains constrained by creek and bridge geometry. These projections are not screenshots. Update shared anchor coordinates, foundation masks, dirt paths, lantern and emblem placement, supply crates and barrels, and crane sling together. Retain the five-log trap, mine, both bridges and natural heightfield. Add geometric clearance regressions. Visual comparison remains required; no claimed exact reconstruction.

## v0.9.11 — Terrain contact repair
Pause reference layout work. Weld the two terrain meshes at the shared boundary for a single physical surface with Rapier internal-edge contact correction. Preserve every height sample and render triangle. Round the physical shoe corners within their existing dimensions and enable CCD for lower legs in Timber Fort. Spawn standing rigs with clearance under the actual rotated soles. Use uphill toe/heel samples for step placement and swing clearance, and require upward-facing contact for supporting body weight. Add bidirectional and combat-gait traversal tests with penetration tracking. No art or map-layout changes.
