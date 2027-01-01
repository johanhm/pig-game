# World atmosphere and seasons

The open world starts in the morning. Its visual day lasts 180 active gameplay seconds, and each season lasts 220 seconds. Spring, summer, autumn and winter repeat. Weather changes smoothly between clear sky, clouds, overcast, rain and snow according to season. Clear dark nights in autumn and winter occasionally have aurora, with stars and moon otherwise visible when clouds permit.

The atmosphere clock pauses for blocking menus and hidden tabs and does not jump ahead after a long frame or background suspension. The season signal is shared with seasonal activities. These visual conditions do not alter collision geometry, quests, terrain edits, or save formats. Snow changes only visible terrain color; garden foliage, blooms and beds gradually change across seasons. Existing non-terrain scenes keep their own lighting.

Weather uses bounded visual effects (up to 100 rain lines, 65 snow points, 150 stars and six cloud shapes). Terrain color uniforms update without recreating chunks or recompiling materials. The cycle is sampled at 10 Hz; no React state change occurs each frame.

## Bedtime and farm days

The clock starts in the morning and now checkpoints separately per saved world. Returning to a world resumes the same time and farm day, rather than resetting the season. Daily activities use the one-based farm day; it advances at dawn, not midnight. The walking player can use the bed aisle in the farmhouse during evening or night to skip to the next morning. A season-changing sleep is identified in the action label. Sleeping does not grant, complete or refill any task or inventory; normal day/season rules still apply. The actual player position, vehicle occupancy, blocking overlays and time phase are revalidated on the action.
