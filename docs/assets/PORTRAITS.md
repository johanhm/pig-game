# Character portrait artwork

The game uses a cohesive original storybook-style 3D illustration set for its six playable characters, nine named witnesses and mascot Önki. The pictures were generated specifically for the project using the built-in image generation tool, guided by the existing fictional character designs and clothing palettes. No third-party artwork or personal photograph was used.

## Delivery

- Player selection, the selected-character hero, the world HUD and player dialogue use one portrait per player ID under `public/portraits/{id}-player.webp`. The older Jennie SVG remains available at its historical path.
- The nine NPCs retain the existing authored `public/portraits/*.png` URLs. NPC dialogue therefore requires no metadata or save migration.
- The mascot uses `public/portraits/onki.webp`; the existing celebration animation remains intact.
- All images are native 311 × 311 pixel crops from a 1254 × 1254 original contact sheet (no artificial upscaling). WebP assets use quality 91; existing NPC URLs remain genuine optimized lossless PNG files. The art has no remote runtime dependencies.

## Art direction and asset sheet

Warm illustrated Swedish countryside, dimensional sculptural forms, fabric textures, natural light and approachable expressive faces; center subjects for readable portrait thumbnails. Preserve established outfit colors and silhouettes, including Hamna's forehead star and rainbow eyes, Stella's rainbow mane and golden horn, and Ture's green dinosaur appearance.

| Row | Column 1  | Column 2     | Column 3     | Column 4       |
| --- | --------- | ------------ | ------------ | -------------- |
| 1   | Johan     | Jennie       | Hamna        | Henny          |
| 2   | Stella    | Ture         | Märta Mjölk  | Rune Räfsa     |
| 3   | Kim Kiosk | Berta Brygga | Stig Staket  | Lollo Lanterna |
| 4   | Ulla Ugn  | Per Pall     | Signe Signal | Önki           |

Each panel is cropped one pixel inward from the rounded source grid origin to exclude panel seams. Artistically distinct portraits are independent assets rather than a runtime atlas, so NPC images are loaded only when needed. The selection screen loads approximately 234 kB of compressed new hero and mascot imagery; NPCs are about 186–198 kB each and are loaded on demand.
