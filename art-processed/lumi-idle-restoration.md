# Lumi idle restoration

The large upper-left pose from the original 1536 × 1024 RGB movement sheet is the source. The sheet is preserved byte-for-byte.

- Source: [lumi_movement_sprite_sheet.png](../art-source/characters/lumi_movement_sprite_sheet.png)
- SHA-256: b0b534caabebccefdb32675fe32fb141ecc9dc1e7849299bff81fb94d02a7b7c
- Crop in source pixels: left 42, top 8, right 414, bottom 345, with exclusive right and bottom edges.
- Derived asset: [lumi-idle-restored.png](../frontend/src/world/illustrated/lumi-idle-restored.png), 372 × 337 RGBA at native sampling. Nonzero alpha bounds are (9, 3, 370, 334) relative to the crop.
- Alpha counts: 45,952 fully transparent pixels, 588 partially transparent, and 78,824 fully opaque.

A hand-traced silhouette isolates the character from the marks and ribbons around it. Edge connectivity and localized masks separate the matte in the hat charm, around the raised arm, and alongside the lantern. Protected regions retain the pale face, gold highlights, and glass interior. Boundary pixels with partial coverage have the local neutral matte removed. Opaque pixels keep their source RGB. The sprite has no separate painted environmental illumination layer.

In Phase 1A, the idle art was opt-in in Vite development through `?view=world&lumi=restored`. Use `lumi=svg` to start the comparison on the SVG. Both URLs display a toggle that preserves the current position. In that prototype, the SVG remained the default and the loading or error fallback. The existing anchor shadow stays fixed during the small idle bob. Reduced motion disables the bob. The restored art is an idle pose, and uses the same pose while the existing controller moves. No directional frames or portrait were changed.

At close zoom, small stepped edges and faint light edge pixels remain around parts of the hat and lantern. Review on both light and dark backgrounds before approving this cutout for wider use.
