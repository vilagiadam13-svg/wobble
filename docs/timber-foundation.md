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
