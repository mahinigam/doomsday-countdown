# Halogen Doomsday Clock — Design Specification

**Date:** 2026-12-11  
**Target Event:** December 17, 2026, 12:45:00 PM IST (`UTC+05:30` / `2026-12-17T07:15:00Z`)  
**Stack:** Elm 0.19.1 + Three.js (PBR & UnrealBloom) + Custom GLSL Shaders + Web Audio API  
**Deployment:** Static build (`dist/`) on Vercel

---

## 1. Aesthetic Direction & Physical Realism

- **Reference Aesthetic:** *Avengers: Doomsday* promotional poster palette paired with a physical **Halogen / Numitron Filament Tube Clock**.
- **Color System:**
  - **Environment Void:** Deep obsidian-emerald (`#030A06` → `#0A2E1A`)
  - **Doomsday Volumetric Smoke:** Doctor Doom viridian (`#135E33`) with electric emerald highlights (`#2CE67A`) and warm amber scatter near active tubes
  - **Chassis & Hardware:** Brushed titanium/gunmetal monolith (`#121614`), machined brass/copper knurled tube sockets (`#8C6D3F` / `#B58D4C`), ceramic insulator wafers, hex-head mounting bolts
  - **Halogen Filaments:** Incandescent white-gold core (`#FFF4D6`) with warm amber-halogen bloom (`#FF9E3D` → `#FFD27D`)
- **Physical Tube Construction (`DD : HH : MM : SS`):**
  - 8 borosilicate glass capsules arranged in 4 pairs (`DAYS`, `HOURS`, `MINUTES`, `SECONDS`), separated by 3 pairs of pulsing miniature halogen colon bulbs.
  - Each capsule contains a 7-segment tungsten-halogen filament cage suspended on dark molybdenum support wires above a ceramic wafer and brass socket.
  - **Thermal Inertia:** Segment transitions animate with realistic filament physics (~90ms incandescent rise, ~140ms cooling afterglow fade) rather than instant digital snapping.
  - **Glass & Light Interaction:** Physical transmission/refraction, curved specular highlights, and dynamic point lights from the glowing filaments illuminating the brushed gunmetal deck and nearby smoke.

## 2. Volumetric Smoke & Post-Processing

- **Custom GLSL Smoke Shader:** Multi-layered Fractional Brownian Motion (FBM) volumetric smoke drifting behind and curling around the base of the glass tubes, reacting subtly to camera parallax and picking up warm amber light near active filaments.
- **Post-Processing:** `EffectComposer` with `RenderPass` + `UnrealBloomPass` tuned for crisp, warm filament halos without washing out the dark metallic chassis.

## 3. Countdown Engine & State Coverage

- **Elm Core (`src/Main.elm`):**
  - Anchored to exact UTC epoch `1797491700000` ms (`2026-12-17T07:15:00Z`), immune to viewer's local browser timezone.
  - Computes `{ days, hours, minutes, seconds }` and dispatches updates over Elm `ports` only when digit values or UI states change.
- **States:**
  - **Live Countdown:** Real-time IST countdown with pulsing colon bulbs and filament thermal transitions.
  - **Preview Zero Mode:** Subtle bottom-right toggle (`Preview Zero` / `Live IST`) that runs a 5-second simulated countdown (`00:00:00:05` → `00:00:00:00`) to rehearse and inspect the finale state anytime.
  - **Zero / Finale (`00:00:00:00`):** All filaments briefly surge in unison, the volumetric green smoke intensifies with an emerald pulse, and the display locks at `00:00:00:00` with a subtle etched `DOOMSDAY` / `TIME EXPIRED` indicator.
  - **WebGL2 Fallback:** If WebGL2 is unavailable, a graceful HTML/CSS/SVG fallback renders the glowing halogen tubes and countdown cleanly.

## 4. Tactile Interaction & Procedural Web Audio

- **Pointer Parallax:** Mouse/touch movement smoothly shifts the 3D camera (`±6°` yaw, `±3°` pitch) with damped spring physics so glass reflections and smoke layers shift naturally.
- **Procedural Audio (`src/audio/filamentAudio.js`):**
  - Off by default (respecting browser autoplay policy), toggled via a minimal brushed-metal HUD pill.
  - **Ambient Hum:** 60Hz/120Hz transformer & filament hum + soft filtered air hiss.
  - **Relay Tick:** Subtle mechanical relay click on each second transition.
  - **Finale Swell:** Deep sub-bass resonance + harmonic shimmer upon reaching `00:00:00:00`.

## 5. Architecture & Vercel Deployment

- `src/Main.elm` — Pure Elm TEA state machine, IST epoch math, `ports`.
- `src/scene/clockRig.js` — Chassis, brass sockets, camera parallax rig, lighting.
- `src/scene/halogenTube.js` — Borosilicate glass capsule, 7-segment filament geometry, thermal inertia shader/emissive interpolation.
- `src/scene/smokeShader.js` — Custom GLSL FBM volumetric Doomsday green smoke.
- `src/scene/postprocessing.js` — Three.js `EffectComposer` + `UnrealBloomPass`.
- `src/audio/filamentAudio.js` — Web Audio API procedural soundscape.
- `public/index.html` & `public/styles.css` — Full-viewport canvas host, minimal HUD, WebGL fallback.
- `build.mjs` / `package.json` / `vercel.json` — Compiles Elm (`elm make src/Main.elm --optimize --output=dist/elm.js`) and bundles ES modules + static assets into `dist/` for zero-config Vercel static deployment.
