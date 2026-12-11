# Design System — Halogen Doomsday Clock

## Aesthetic Direction
Tactile *Avengers: Doomsday* industrial horology: a heavy brushed titanium/gunmetal monolith housing 8 borosilicate glass halogen/Numitron filament tubes (`DD : HH : MM : SS`), enveloped in volumetric Doctor Doom viridian smoke.

## Color Palette
- **Void & Obsidian Shadows:** `#030A06` (background void), `#0A2E1A` (deep emerald shadow)
- **Doomsday Volumetric Smoke:** `#135E33` (viridian midtone), `#2CE67A` (electric emerald rim/finale pulse)
- **Chassis & Hardware:** `#121614` (brushed titanium/gunmetal), `#1E2421` (beveled chamfer), `#8C6D3F` / `#B58D4C` (knurled brass/copper sockets)
- **Halogen Filaments:** `#FFF4D6` (incandescent white-gold core), `#FFD27D` (warm halogen aura), `#FF9E3D` (amber afterglow & bloom)
- **HUD Text:** `#A9CBB7` (muted etched sage), `#E2F2E8` (active label)

## Physical Materials (PBR)
- **Borosilicate Glass:** `transmission: 0.92`, `ior: 1.47`, `roughness: 0.06`, `thickness: 0.35`, `clearcoat: 1.0`
- **Brushed Gunmetal Chassis:** `metalness: 0.88`, `roughness: 0.34`
- **Machined Brass Sockets:** `metalness: 0.92`, `roughness: 0.28`
- **Tungsten-Halogen Filaments:** emissive `#FF9E3D` → `#FFF4D6`, thermal rise ~90ms, cooling afterglow ~140ms

## Typography & Layout
- **Typeface:** `ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace` for etched deck plates and minimal HUD pills.
- **Viewport:** Full-bleed `100vw × 100vh` WebGL2 canvas (`overflow: hidden`) with unobtrusive bottom-right brushed-metal HUD pills (`Sound`, `Preview Zero`).
- **States:** Live IST Countdown (`2026-12-17 12:45:00 IST`), Preview Zero (5s rehearsal), Zero Finale (`00:00:00:00` emerald surge), and HTML/CSS WebGL2 fallback.
