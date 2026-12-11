# Halogen Doomsday Clock Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use subagent-driven-development (recommended) or executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a photorealistic 3D Halogen/Numitron filament tube countdown clock targeting `2026-12-17 12:45:00 IST` (`UTC+05:30`), set in an *Avengers: Doomsday* volumetric green smoke environment, using Elm + Three.js PBR + custom GLSL shaders + Web Audio API, deployable as a static site on Vercel.

**Architecture:** Elm (`src/Main.elm`) owns the deterministic state machine (exact IST epoch math, Preview Zero 5-second rehearsal mode, audio toggle, pointer parallax coordinates) and communicates via Elm `ports` with a Three.js WebGL2 PBR scene (`src/scene/`) and procedural Web Audio synthesizer (`src/audio/`). A custom `build.mjs` script compiles Elm with `--optimize`, bundles Three.js + GLSL modules via `esbuild`, and outputs a zero-config static `dist/` directory for Vercel.

**Tech Stack:** Elm `0.19.1`, Three.js (`three`), `esbuild`, custom GLSL (FBM volumetric smoke + filament bloom), Web Audio API, Node.js test runner (`node --test`), Vercel static hosting.

---

## File Structure

- `DESIGN.md` — Authoritative design system (palette, typography, materials, lighting, states)
- `package.json`, `elm.json`, `vercel.json`, `build.mjs` — Toolchain, dependencies, static build, Vercel config
- `src/Countdown.elm` — Pure Elm IST countdown & digit-decomposition module (unit-tested)
- `src/Main.elm` — Elm TEA application, `Browser.Events`, `ports` (`sendClockState`, `sendAudioEvent`, `sendParallax`), minimal HUD
- `tests/countdown.test.mjs` — Node test suite verifying IST epoch math (`1797491700000`), clamping at zero, and segment mapping
- `src/scene/smokeShader.js` — Custom GLSL FBM volumetric *Avengers: Doomsday* green smoke shader
- `src/scene/halogenTube.js` — 3D borosilicate glass capsule, brass/copper knurled socket, ceramic wafer, 7-segment tungsten-halogen filament cage with thermal inertia
- `src/scene/clockRig.js` — Brushed titanium/gunmetal chassis, 8 tubes (`DD:HH:MM:SS`), 3 colon bulb pairs, dynamic point lights, damped pointer parallax camera
- `src/scene/postprocessing.js` — `EffectComposer` + `RenderPass` + `UnrealBloomPass` + `OutputPass`
- `src/audio/filamentAudio.js` — Procedural 60Hz/120Hz filament hum, relay second tick, and zero-finale harmonic swell
- `public/index.html`, `public/styles.css`, `src/main.js` — Bootstraps Elm + Three.js + Audio + WebGL2 fallback

---

## Tasks Overview

1. **Task 1:** Initialize Git, `DESIGN.md`, `package.json`, `elm.json`, `vercel.json`, and install `elm`, `three`, `esbuild`
2. **Task 2:** Pure Elm IST Countdown Engine (`src/Countdown.elm`) + TDD tests (`tests/countdown.test.mjs`)
3. **Task 3:** Elm Application & Ports (`src/Main.elm`)
4. **Task 4:** Custom GLSL Volumetric Doomsday Green Smoke (`src/scene/smokeShader.js`)
5. **Task 5:** 3D Halogen Filament Tube & Thermal Inertia (`src/scene/halogenTube.js`)
6. **Task 6:** Clock Chassis Rig, Lighting, Parallax & Bloom (`src/scene/clockRig.js`, `src/scene/postprocessing.js`)
7. **Task 7:** Procedural Web Audio, Entrypoint, Static Build & Vercel Verification (`src/audio/filamentAudio.js`, `src/main.js`, `public/index.html`, `public/styles.css`, `build.mjs`)

---

### Task 1: Project Initialization, `DESIGN.md`, and Toolchain Setup

**Files:**
- Create: `DESIGN.md`, `package.json`, `elm.json`, `vercel.json`, `.gitignore`

- [ ] **Step 1: Initialize git and `.gitignore`**
```bash
git init
```
Create `.gitignore` with `node_modules/`, `elm-stuff/`, `dist/`, `.vercel/`.

- [ ] **Step 2: Create `DESIGN.md`**
Authoritative design system defining:
- Void (`#030A06`, `#0A2E1A`), Doomsday Smoke (`#135E33`, `#2CE67A`), Chassis (`#121614`), Brass (`#8C6D3F`, `#B58D4C`), Halogen Core (`#FFF4D6`, `#FFD27D`, `#FF9E3D`).
- Physical materials: borosilicate glass (`transmission: 0.92`, `ior: 1.47`, `roughness: 0.06`), brushed gunmetal (`metalness: 0.88`, `roughness: 0.34`), knurled brass (`metalness: 0.92`, `roughness: 0.28`).
- Typography: monospace industrial stencil (`JetBrains Mono` / system `ui-monospace`) for etched deck labels and minimal HUD.

- [ ] **Step 3: Create `package.json`, `elm.json`, `vercel.json` and install packages**
`package.json`:
```json
{
  "name": "halo-clock-doomsday",
  "version": "1.0.0",
  "type": "module",
  "scripts": {
    "build": "node build.mjs",
    "test": "node --test tests/*.test.mjs",
    "preview": "npx serve dist"
  },
  "dependencies": {
    "three": "^0.170.0"
  },
  "devDependencies": {
    "elm": "^0.19.1-6",
    "esbuild": "^0.24.2"
  }
}
```
`vercel.json`:
```json
{
  "buildCommand": "npm run build",
  "outputDirectory": "dist"
}
```
Run `npm install` and `npx elm init` (or write `elm.json` with `elm/core`, `elm/browser`, `elm/html`, `elm/json`, `elm/time`), then verify `npx elm --version` outputs `0.19.1`.
- [ ] **Step 4: Commit** `git add . && git commit -m "chore: initialize Elm + Three.js project and DESIGN.md"`

---

### Task 2: Pure Elm IST Countdown Engine (`src/Countdown.elm`)

**Files:**
- Create: `src/Countdown.elm`, `tests/countdown.test.mjs`

- [ ] **Step 1: Write failing unit tests in `tests/countdown.test.mjs`**
Test:
1. `targetEpochMs` equals `1797491700000` (`2026-12-17T12:45:00+05:30`).
2. Given `nowMs = 1797491700000 - 90061000` (1 day, 1 hour, 1 min, 1 sec before), `computeRemaining` returns `{ days = 1, hours = 1, minutes = 1, seconds = 1, isZero = false }`.
3. Given `nowMs >= targetEpochMs`, `computeRemaining` clamps to `{ days = 0, hours = 0, minutes = 0, seconds = 0, isZero = true }`.
4. `digitsFromRemaining` produces 8 digits `[d1, d2, h1, h2, m1, m2, s1, s2]` and 7-segment bitmasks for `0..9`.

- [ ] **Step 2: Run test to verify it fails**
Run: `npm test` -> Expected: FAIL (Elm module not yet created / compiled).

- [ ] **Step 3: Implement `src/Countdown.elm`**
Pure Elm functions:
- `targetEpochMs : Int` (`1797491700000`)
- `computeRemaining : Int -> Int -> Remaining`
- `toEightDigits : Remaining -> List Int`
- `segmentMask : Int -> List Bool` (7 segments `[a, b, c, d, e, f, g]` for digits `0..9`)

- [ ] **Step 4: Compile & run tests**
Compile `Countdown.elm` or test via Elm-compiled worker/harness in `tests/countdown.test.mjs`, run `npm test` -> Expected: PASS.
- [ ] **Step 5: Commit** `git add src/Countdown.elm tests/countdown.test.mjs && git commit -m "feat: add pure Elm IST countdown engine with tests"`

---

### Task 3: Elm TEA Application & Ports (`src/Main.elm`)

**Files:**
- Create: `src/Main.elm`

- [ ] **Step 1: Implement `src/Main.elm` with `Browser.element`**
- `Model`: `{ nowMs : Int, previewRemainingMs : Maybe Int, audioEnabled : Bool, pointer : { x : Float, y : Float }, lastSentSecond : Int, webglSupported : Bool }`
- `Msg`: `Tick Time.Posix | ToggleAudio | TogglePreviewZero | PointerMove Float Float`
- Outgoing `ports`:
  - `port sendClockState : Encode.Value -> Cmd msg` (8 digits, `isZero`, `colonOn`, `isPreview`)
  - `port sendAudioEvent : Encode.Value -> Cmd msg` (`{ type: "toggle", enabled }` / `{ type: "tick" }` / `{ type: "finale" }`)
  - `port sendParallax : Encode.Value -> Cmd msg` (`{ x, y }` normalized `-1..1`)
- Minimal HUD overlay: bottom-right brushed-metal pills for `Sound: Off/On` and `Preview Zero` / `Live IST`, plus WebGL2 fallback HTML view when `webglSupported == False`.

- [ ] **Step 2: Verify Elm compilation**
Run: `npx elm make src/Main.elm --output=/dev/null` -> Expected: `Success!`
- [ ] **Step 3: Commit** `git add src/Main.elm && git commit -m "feat: add Elm TEA app, ports, and minimal HUD"`

---

### Task 4: Custom GLSL Volumetric Doomsday Green Smoke (`src/scene/smokeShader.js`)

**Files:**
- Create: `src/scene/smokeShader.js`

- [ ] **Step 1: Implement `createDoomsdaySmoke()` returning a Three.js `Mesh` + `update(elapsed, parallax, isZero)`**
- Multi-octave 2D/3D Simplex/FBM GLSL fragment shader on layered planes behind and around the clock base.
- Palette: `#030A06` void, `#0A2E1A` deep emerald, `#135E33` Doomsday viridian, `#2CE67A` subtle electric edge.
- Warm amber scatter uniform (`uWarmGlow`) near the tube row, plus `uFinalePulse` that intensifies emerald swirls when `isZero` is true.
- [ ] **Step 2: Commit** `git add src/scene/smokeShader.js && git commit -m "feat: add custom GLSL volumetric Doomsday green smoke shader"`

---

### Task 5: 3D Halogen Filament Tube & Thermal Inertia (`src/scene/halogenTube.js`)

**Files:**
- Create: `src/scene/halogenTube.js`

- [ ] **Step 1: Implement `createHalogenTube(position)`**
- **Base Assembly:** Machined knurled brass collar (`MeshStandardMaterial`, `metalness: 0.92`, `roughness: 0.28`), dark ceramic insulator disc, molybdenum support posts.
- **7-Segment Filament Cage:** 7 beveled capsule/cylinder filament meshes (`a..g`) with emissive `MeshStandardMaterial` (`#FFF4D6` core, `#FF9E3D` emissive).
- **Thermal Inertia:** Each segment tracks `currentHeat` (`0..1`). `update(dt)` rises toward `1.0` (~90ms) when active and decays toward `0.0` (~140ms) when inactive, driving emissive intensity (`0.05` standby glow to `4.2` peak incandescent) and color temperature shift.
- **Borosilicate Glass Capsule:** Rounded cylinder + dome cap (`MeshPhysicalMaterial`, `transmission: 0.92`, `ior: 1.47`, `roughness: 0.06`, `thickness: 0.35`, `clearcoat: 1.0`) with subtle top getter-flash/nipple tip.
- [ ] **Step 2: Commit** `git add src/scene/halogenTube.js && git commit -m "feat: add 3D halogen filament tube with thermal inertia"`

---

### Task 6: Clock Chassis Rig, Lighting, Parallax & Bloom (`src/scene/clockRig.js`, `src/scene/postprocessing.js`)

**Files:**
- Create: `src/scene/clockRig.js`, `src/scene/postprocessing.js`

- [ ] **Step 1: Implement `src/scene/postprocessing.js`**
- Configure `EffectComposer` with `RenderPass`, `UnrealBloomPass` (`threshold: 0.85`, `strength: 0.75`, `radius: 0.55`), and `OutputPass` (ACESFilmic tone mapping) so halogen filaments glow warmly without blowing out the gunmetal chassis.

- [ ] **Step 2: Implement `src/scene/clockRig.js`**
- Brushed titanium/gunmetal monolith base (`#121614`, beveled `ExtrudeGeometry`), recessed socket wells, hex bolts, and canvas-textured etched brass/steel unit plates (`DAYS`, `HOURS`, `MINUTES`, `SECONDS`, plus `DOOMSDAY` / `DEC 17 · 12:45 IST` badge).
- Mount 8 `halogenTube` instances (`DD : HH : MM : SS`) and 3 pairs of pulsing miniature halogen colon bulbs.
- Dynamic warm `PointLight`s above the tube pairs + cold emerald rim `SpotLight` from behind.
- Spring-damped pointer parallax (`±6°` yaw, `±3°` pitch) + responsive resize handler.
- [ ] **Step 3: Commit** `git add src/scene/clockRig.js src/scene/postprocessing.js && git commit -m "feat: add 3D clock chassis, lighting, parallax, and bloom"`

---

### Task 7: Procedural Web Audio, Entrypoint, Static Build & Vercel Verification

**Files:**
- Create: `src/audio/filamentAudio.js`, `src/main.js`, `public/index.html`, `public/styles.css`, `build.mjs`

- [ ] **Step 1: Implement `src/audio/filamentAudio.js`**
- Lazy-init `AudioContext` on user toggle:
  - 60Hz + 120Hz low-pass-filtered hum oscillators + soft pink-noise filament hiss.
  - `playTick()`: crisp 20ms bandpass-filtered relay click on second transitions.
  - `playFinale()`: sub-bass 55Hz/110Hz resonant swell on `00:00:00:00`.

- [ ] **Step 2: Implement `public/index.html`, `public/styles.css`, `src/main.js`**
- Full-viewport `<canvas id="clock-canvas">` + `<div id="elm-hud"></div>` + WebGL2 detection.
- Wire Elm `ports` (`sendClockState`, `sendAudioEvent`, `sendParallax`) to `clockRig` and `filamentAudio`.

- [ ] **Step 3: Implement `build.mjs` and verify full build + tests**
- `build.mjs` runs `npx elm make src/Main.elm --optimize --output=dist/elm.js`, bundles `src/main.js` via `esbuild` to `dist/app.js`, and copies `public/*` to `dist/`.
- Run `npm test` -> Expected: all tests PASS.
- Run `npm run build` -> Expected: `dist/index.html`, `dist/elm.js`, `dist/app.js`, `dist/styles.css` created with exit code 0.
- Verify live rendering in headless/real browser (`npm run preview` + Playwright/browser check): confirm 8 halogen tubes, volumetric green smoke, zero console errors, and `Preview Zero` finale transition.

- [ ] **Step 4: Commit** `git add . && git commit -m "feat: wire Web Audio, static build, and Vercel config"`
