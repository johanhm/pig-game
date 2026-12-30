# Overlay Audit RCA

## Summary
- Primary cause: always-visible generic world labels are saturating the 3D scene.
- Secondary amplifiers: scene-baked static structure labels and always-on NPC name bubbles.
- Layout amplifier: the same label counts become much harder to read on narrow screens and at 125% browser zoom.
- Contextual overlays are not the main bug by themselves. The reveal overlay behaves correctly in reveal mode, while magnifier and vehicle overlays mainly make an already cluttered scene worse.

## Evidence
- Solglantan spawn: `generic=11`, `static=2`, `npc=3`, `hud=1`.
  Screenshot: [solglantan-spawn.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-spawn.png)
- Solglantan near a track with magnifier off: `generic=12`, `static=2`, `npc=3`, `hud=1`.
  Screenshot: [solglantan-track-off.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-track-off.png)
- Solglantan near a track with magnifier on: `generic=13`, `static=2`, `npc=3`, `hud=1`, `magnifier=1`.
  Screenshot: [solglantan-track-on.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-track-on.png)
- Kvallsviken spawn: `generic=11`, `static=5`, `npc=3`, `hud=1`.
  Screenshot: [kvallsviken-spawn.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/kvallsviken-spawn.png)
- Granbacka spawn: `generic=11`, `static=5`, `npc=3`, `hud=1`.
  Screenshot: [granbacka-spawn.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/granbacka-spawn.png)
- Mobile compression check (`390x844`): counts stay the same as desktop but the scene becomes much denser visually.
  Screenshot: [solglantan-mobile.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-mobile.png)
- Browser zoom check (`125%`): visual viewport shrinks to `1152 x 720 @ 1.25x` with the same label counts, which increases overlap pressure.
  Screenshot: [solglantan-zoom-125.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-zoom-125.png)
- Reveal mode check: `generic=0`, `static=0`, `npc=0`, `hud=0`, `cutscene=1`.
  Screenshot: [reveal-overlay.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/reveal-overlay.png)

## Hide-Source Checks
- Hide `generic`: Solglantan drops from `generic=11` to `generic=0` and the scene becomes readable immediately even though `static=2` and `npc=3` remain.
  Screenshot: [solglantan-hide-generic.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-hide-generic.png)
- Hide `static`: structure names disappear, but the generic chips still dominate the screen.
  Screenshot: [solglantan-hide-static.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-hide-static.png)
- Hide `npc`: some clutter drops, but the main obstruction remains.
  Screenshot: [solglantan-hide-npc.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-hide-npc.png)
- Hide `hud`: bottom guidance disappears, but the scene is still overcrowded.
  Screenshot: [solglantan-hide-hud.png](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots/solglantan-hide-hud.png)

## Ranked Cause List
1. Generic overlay labels are the primary blocker.
   The scene starts with 11 generic labels in Solglantan and 11 in both Kvallsviken and Granbacka before the player does anything.
2. Static structure labels are the next largest amplifier.
   Kvallsviken and Granbacka each add 5 more fixed labels that stay visible at the same time.
3. NPC bubbles are a third always-on source.
   Farms add 3 more labels even when the player is not near those characters.
4. Responsive and zoom pressure magnify the same problem.
   The counts do not change, but the visible area gets smaller and overlap becomes worse.
5. Magnifier and vehicle overlays are contextual amplifiers, not the root cause.
   They stack on top of the clutter, but the screen is already crowded without them.

## Minimum Fix Order
1. Make generic interactable labels contextual-only by default.
   Show them only when nearby, focused, or explicitly revealed by a search mode.
2. Reduce static structure labels.
   Keep only welcome signage or switch building names to nearby/hover behavior.
3. Reduce NPC bubbles.
   Show NPC name chips only on hover, focus, or proximity.
4. Tune responsive overlay behavior.
   Clamp chip density or hide low-priority labels sooner on narrow widths and zoomed viewports.
5. After label reduction, revisit magnifier and vehicle HUD sizing only if they still obstruct the center play area.

## Artifacts
- Raw panel dumps: [audit-results.json](/D:/00_Projects/pig-game/artifacts/overlay-audit/audit-results.json)
- Screenshots folder: [screenshots](/D:/00_Projects/pig-game/artifacts/overlay-audit/screenshots)
