# Lumi directional prototype

The source is the [original movement sheet](../art-source/characters/lumi_movement_sprite_sheet.png), 1536 × 1024 RGB with a painted checkerboard. Its four directional rows each show seven pose references at variable spacing. The header also contains the canonical three-quarter pose, reaction poses, a sleeping pose, and two larger rear/turn views. The bottom row contains gestures and magic effects. The [design board](../art-source/design-boards/final_visual_design_board.png) shows additional expression intent, including a blink, but it supplies no matched four-direction animation frames at runtime quality.

## Source mapping

Coordinates are native pixels, with exclusive right and bottom edges. Use the world-facing renderer configuration for exact logical sizes, anchors, and prototype status.

| Direction | Runtime PNG | Source crop | Native size | Ground anchor | Lantern anchor |
| --- | --- | --- | --- | --- | --- |
| North / back | lumi-north.png | (1130, 68, 1321, 271), large back pose in header | 191 × 203 | (91, 210) | (28, 140) |
| South / front | lumi-south.png | (552, 576, 659, 674), front row pose 3 | 107 × 98 | (53, 102) | (81, 84) |
| East / right | lumi-east.png | (544, 460, 665, 552), right row pose 3 | 121 × 92 | (61, 98) | (105, 70) |
| West / left | lumi-west.png | (720, 691, 838, 786), left row pose 4 | 118 × 95 | (59, 96) | (18, 72) |
| HUD portrait | lumi-portrait.png | (8, 2, 340, 218) of the approved 372 × 337 idle cutout | 332 × 216 | n/a | n/a |

Each view is a direct extract, including the separately drawn East and West profiles. A connected silhouette and protected interior preserve the pale face/body and lantern glass. The north charm and lantern-handle apertures and the south handle received localized edge cleanup. A one-pixel matte pass reduced checkerboard residue without recoloring the opaque interior. The four runtime cutouts were checked with both dark and light backing plates. The smaller profile/front sources retain their native stair-stepped outlines; a few pale contour pixels are still visible under magnification. No checkerboard pockets are apparent at gameplay scale.

## Gameplay and use

The visible silhouettes normalize to 42 logical pixels high before the existing scene-depth transform. Original aspect ratios and native raster samples are preserved. Per-pose anchors compensate for different trim margins, body centers, and the side the source depicts the lantern on. The light pool uses the visible pose's lantern position projected toward the ground. The ground shadow uses the existing world anchor.

Use the development URL with `lumi=directional`, select **Follow movement** for actual controller facing, or pin any direction for comparison. **Enlarge pose** opens a separate inspection view and leaves Lumi's gameplay scale unchanged. Pause/resume affects visual motion. Reduced motion still disables the idle and lean animation. The SVG remains available in the comparison and while any selected art fails or loads.

There is one prototype frame per direction, with no timed frame sequence. Direction switches use the controller's existing horizontal-first diagonal policy and keep the last facing at rest. Motion uses the established float and breathing plus a small whole-body lean during horizontal travel. Source variations between neighboring frames include body width, hat position, and lantern placement. A matched flipbook, blink, independently moving cape or hat, and lantern sway would need clean matched frames or layered originals. No additional illustration is required to review these four single-pose directions.
