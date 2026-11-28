# Full-resolution room interiors

Clock Tower, Memory Library, and Approval Altar were generated individually with Codex’s built-in image generation tool. Each uses the approved Upload Well runtime painting as a style reference and its small design-board crop in `art-processed/room-illustration-references` as a concept reference. The original room mockups and the board were used for visual review. Their interface elements are kept out of the runtime backgrounds.

| Room | Runtime image under `frontend/src/world/illustrated` | Native PNG dimensions | PNG master SHA-256 |
| --- | --- | --- | --- |
| Clock Tower | `clock_tower_interior.webp` | 1672 × 941 | `104cd63a72f0bac6db0edfbef1fd3f8525cb58f3f29cc62043476ca0cb1024f4` |
| Memory Library | `memory_library_interior.webp` | 1672 × 941 | `a9abbea2fb4b9879001317c4c6476c192a90ed126128bde2054b0f80c80a4bf7` |
| Approval Altar | `approval_altar_interior.webp` | 1672 × 941 | `75c0b8b7093fd7d614987312a2884c1d9dd03703f9e66868dafed5dc302e7bca` |

The RGB PNGs were encoded to WebP at native dimensions with quality 92 and method 6. The runtime files are 597,012, 571,862, and 542,860 bytes respectively. Each is a static full-bleed painting. The responsive view crops the margins as needed, and the app renders Lumi, controls, and workflow state separately.

The Crypt reuses the existing 1672 × 941 `crypt.webp` derived from `art-source/environments/crypt.png`. The assets for Portal Hall and Upload Well are the already-approved runtime paintings.

## Generation prompts

### clock tower

```text
Use case: stylized-concept. Generate one new opaque clean 16:9 game environment painting, preferably native 1672 × 941 (or equivalent native 16:9), edge-to-edge with no border. Image 1 is Screenshot Graveyard's own approved Upload Well interior, a STYLE reference only for crisp painterly 2.5D gothic fantasy RPG art, midnight blue and lavender stone, focused amber lantern pools, detailed textures and depth. Image 2 is a small project-owned visual concept crop for this room, a SUBJECT reference only. Build a genuinely distinct room. Keep a clear, uninterrupted lower central foreground stone floor at about x=42–56%, y=82–91% so a separate small runtime character can stand there. Soft atmosphere, no photorealism, flat vectors or generic cartoons. No people, ghosts, mascot, portrait, screenshot cards, interactive surfaces, receipts, HUD, buttons, checkboxes, labels, signage, letters, numbers, watermark or interface edges. All actual interface and characters will be rendered separately.
Room brief: A tall magical medieval clockmaker's chamber. Make a magnificent circular brass-and-gold clock face with hands and engraved tick marks (no written numerals) the focal point high around x=46%, y=37%. Surround it with believable interlocking antique brass gears, curved dark stone ribs and tall violet-moonlit windows. A small antique desk with physical timekeeping instruments and rolled blank scrolls sits in a side alcove. Warm lanterns and a reflective but textured open floor create depth. The important clock and gears stay inside the central area on narrower crops. Keep lower right physically quiet for live Calendar UI.
```

### memory library

```text
Use case: stylized-concept. Generate one new opaque clean 16:9 game environment painting, preferably native 1672 × 941 (or equivalent native 16:9), edge-to-edge with no border. Image 1 is Screenshot Graveyard's own approved Upload Well interior, a STYLE reference only for crisp painterly 2.5D gothic fantasy RPG art, midnight blue and lavender stone, focused amber lantern pools, detailed textures and depth. Image 2 is a small project-owned visual concept crop for this room, a SUBJECT reference only. Build a genuinely distinct room. Keep a clear, uninterrupted lower central foreground stone floor at about x=42–56%, y=82–91% so a separate small runtime character can stand there. Soft atmosphere, no photorealism, flat vectors or generic cartoons. No people, ghosts, mascot, portrait, screenshot cards, interactive surfaces, receipts, HUD, buttons, checkboxes, labels, signage, letters, numbers, watermark or interface edges. All actual interface and characters will be rendered separately.
Room brief: A cozy library for preserving knowledge, viewed deep into a circular gothic reading room. Tall richly detailed shelves, curved mezzanine and elegant sweeping staircase, antique reading desk with an open illuminated book around x=48%, y=57%. A few subtle floating blank parchment pages around the reading lamp, no rectangular cards or text. Hanging wisteria, lavender, cool stained windows and amber candles draw the eye down to an open central floor. Leave the lower sides visually quiet for live note panels. Distinct warm wood and curved reading-room architecture should dominate.
```

### approval altar

```text
Use case: stylized-concept. Generate one new opaque clean 16:9 game environment painting, preferably native 1672 × 941 (or equivalent native 16:9), edge-to-edge with no border. Image 1 is Screenshot Graveyard's own approved Upload Well interior, a STYLE reference only for crisp painterly 2.5D gothic fantasy RPG art, midnight blue and lavender stone, focused amber lantern pools, detailed textures and depth. Image 2 is a small project-owned visual concept crop for this room, a SUBJECT reference only. Build a genuinely distinct room. Keep a clear, uninterrupted lower central foreground stone floor at about x=42–56%, y=82–91% so a separate small runtime character can stand there. Soft atmosphere, no photorealism, flat vectors or generic cartoons. No people, ghosts, mascot, portrait, screenshot cards, interactive surfaces, receipts, HUD, buttons, checkboxes, labels, signage, letters, numbers, watermark or interface edges. All actual interface and characters will be rendered separately.
Room brief: A welcoming authorization chamber, with one ornate low stone altar and broad open ceremonial spellbook centered beneath a gothic arch around x=48%, y=52%. Candle clusters, violet flowers and fine warm gilded stone carvings. Abstract geometric ornamental gold linework and small engraved circles, with no glyph text or visual success badges. Gentle golden light from the resting book, restrained ambient particles and cool violet moonlight from side arches. The book is a physical object with purely abstract ornament on its pages. Keep the lower right physically quiet for the real approval panel and leave a clear foreground approach.
```
