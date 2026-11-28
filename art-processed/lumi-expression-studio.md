# Lumi Expression Studio

Open http://127.0.0.1:5173/?view=world&lumi=studio in the local Vite preview. The Studio mounts independently of the world, the workspace and connection callback handling. Sequences are visual simulations. Blessing previews approval of an exact version. Delivering shows progress. Celebrating is a separate visual state and carries no execution or receipt-verification implications.

The shared typed registry in `frontend/src/world/lumi/expressions.ts` maps semantic state and facing to an approved directional pose or a source cutout, motion, palette, effects and loop behavior. It reuses the world renderer's spatial layers and directional anchors. Motion-only states facing South use the approved restored Idle pose. Other facings use their existing directional art. Character art stays gold at the lantern. The colored aura and ground illumination are separate layers. There are no aligned animation frames or isolated face overlays. Motion is procedural, and the timeline owns at most one timer.

| State | Available source art | Missing artwork and preview |
| --- | --- | --- |
| Idle | Approved restored South portrait pose. Original neutral directional poses for other facings. | No matched blink frames. Gentle float and amber ground light. |
| Moving | Existing directional movement poses for all facings. | No matched movement frames or separate lantern sway. Floating lean and warm trail. |
| Curious | Neutral directional poses. | Missing attentive face. Warm light, tilt and question cue. |
| Greeting | Original smile, South three-quarter pose. | Missing other facings and a clean wave. Brief bounce and warm stars. |
| Analyzing | Neutral directional poses. | Missing focused Lumi pose. The source scan sheet depicts screenshot ghosts. Lavender scan. |
| Thinking | Neutral directional poses. | Missing thoughtful Lumi face. Slow float and violet sparks. |
| Confused | Original puzzled face, East three-quarter pose. | Missing other facings. Lavender-white glow and question cue. |
| Blessing | Neutral directional poses. | Source candidate overlaps painted magic. Gold approval seal and sparks. |
| Delivering | Neutral directional poses. | Missing matching delivery gesture. Violet-gold work-in-progress trail. |
| Celebrating | Original joyful smile, South three-quarter pose. | Missing other facings. Brief bounce with gold and soft green particles. |
| Concerned | Neutral directional poses. | Missing worried facial art. Restrained float and warning with dim lavender light. |
| Sleeping | Original closed eyes, South three-quarter pose. | Missing other facings. Slow float, dim amber light and sleep cue. |

## Source cutouts

New PNGs live in `frontend/src/world/illustrated/lumi-expressions/`. All were extracted from `art-source/characters/lumi_movement_sprite_sheet.png`. Coordinates are source pixels as (left, top, right, bottom), with the right and bottom excluded.

| File | Crop | Native size | Inspection note |
| --- | --- | --- | --- |
| `lumi-greeting.png` | (458, 104, 660, 286) | 202 × 182 | Header gesture with open smile. The contiguous lavender swirl was removed. |
| `lumi-celebrating.png` | (686, 88, 886, 287) | 200 × 199 | Joyful header gesture. Preserves the small gold ornament. |
| `lumi-sleeping.png` | (908, 151, 1102, 296) | 194 × 145 | Header rest pose. A thin strip of painted contact shading remains below the body. |
| `lumi-confused.png` | (410, 845, 558, 994) | 148 × 149 | Lower gesture row. The source face is asymmetric and lower-resolution. The separate question mark was excluded. |

Each cutout has real alpha spanning 0–255. Local outline selection, protected pale interiors and edge-only cleanup preserve the painterly colors and facial details at native resolution. Enlarged checker previews expose small edge irregularities that remain. The original sheets and approved Lumi assets were preserved byte-for-byte. The approved restored Idle stays the default Studio pose.
