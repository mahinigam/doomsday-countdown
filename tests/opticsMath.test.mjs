import test from "node:test";
import assert from "node:assert/strict";
import {
  computePillBevelNormal,
  computeFilamentThermalStep,
  computeSpringStep,
  computeShockwaveEnvelope,
} from "../src/scene/opticsMath.js";

test("Liquid Glass pill SDF bezel keeps center optically undistorted and refracts curved rims", () => {
  // Center must have zero displacement so HUD text stays razor-sharp
  const center = computePillBevelNormal(0.5, 0.5, 4.0, 0.45);
  assert.equal(center.inside, true);
  assert.equal(center.nx, 0);
  assert.equal(center.ny, 0);
  assert.equal(center.rimFactor, 0);

  // Top edge bevel should point upward (ny < 0) with non-zero rim refraction
  const topRim = computePillBevelNormal(0.5, 0.04, 4.0, 0.48);
  assert.equal(topRim.inside, true);
  assert.ok(topRim.ny < -0.1, `expected negative ny at top rim, got ${topRim.ny}`);
  assert.ok(topRim.rimFactor > 0.1);

  // Right rounded cap should point outward to the right (nx > 0)
  const rightCap = computePillBevelNormal(0.985, 0.5, 4.0, 0.48);
  assert.equal(rightCap.inside, true);
  assert.ok(rightCap.nx > 0.1, `expected positive nx at right cap, got ${rightCap.nx}`);

  // Outside rounded corner should report inside=false and zero normal
  const outsideCorner = computePillBevelNormal(0.01, 0.01, 4.0, 0.48);
  assert.equal(outsideCorner.inside, false);
  assert.equal(outsideCorner.rimFactor, 0);
});

test("Filament thermodynamics heats with ignition overshoot and cools slower than it rises", () => {
  const initial = { heat: 0, overshoot: 0, wasLit: false };
  const ignited = computeFilamentThermalStep(initial, true, 0.016);
  assert.ok(ignited.heat > 0.25, "filament should heat rapidly on ignition");
  assert.ok(ignited.overshoot > 0.2, "fresh ignition should produce brief overshoot flash");

  // Compare rise delta vs cooling delta over identical dt
  const heatedStep = computeFilamentThermalStep({ heat: 0.2, overshoot: 0, wasLit: true }, true, 0.02);
  const cooledStep = computeFilamentThermalStep({ heat: 0.8, overshoot: 0, wasLit: false }, false, 0.02);
  const riseDelta = heatedStep.heat - 0.2;
  const coolDelta = 0.8 - cooledStep.heat;
  assert.ok(riseDelta > coolDelta, "tungsten should cool slower than it heats for warm ember afterglow");
});

test("Damped spring converges cleanly toward target without diverging", () => {
  let val = 0.4;
  let vel = 0.0;
  for (let i = 0; i < 120; i++) {
    const next = computeSpringStep(val, 0.0, vel, 42.0, 7.5, 1 / 60);
    val = next.value;
    vel = next.velocity;
  }
  assert.ok(Math.abs(val) < 0.005, `expected spring to settle near 0, got ${val}`);
});

test("Zero Finale shockwave expands monotonically and decays cleanly", () => {
  const early = computeShockwaveEnvelope(0.2);
  const mid = computeShockwaveEnvelope(0.9);
  const late = computeShockwaveEnvelope(2.2);

  assert.ok(early.radius > 0 && mid.radius > early.radius);
  assert.ok(early.strength > 0.4);
  assert.equal(late.strength, 0);
});
