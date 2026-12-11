// Pure mathematical helpers for Liquid Glass refraction, filament blackbody thermodynamics,
// damped spring kinematics, and Zero Finale shockwave dynamics.

/**
 * Analytical rounded-rectangle (stadium pill) SDF and convex bezel refraction normal.
 * Returns { nx, ny, rimFactor, inside } where:
 *  - u, v in [0, 1]
 *  - aspect = width / height (>= 1 for horizontal pill)
 *  - bevelWidth = normalized bevel thickness relative to half-height (0..0.95)
 */
export function computePillBevelNormal(u, v, aspect = 4.0, bevelWidth = 0.42) {
  const safeAspect = Math.max(1.0, aspect);
  const px = (u * 2.0 - 1.0) * safeAspect;
  const py = v * 2.0 - 1.0;

  // Stadium pill: half-height = 1, corner radius = 1, straight half-length = aspect - 1
  const halfLen = safeAspect - 1.0;
  const qx = Math.abs(px) - halfLen;
  const clampedQx = Math.max(qx, 0.0);
  const distToSpine = Math.hypot(clampedQx, py);
  // Signed distance to outer boundary: negative inside, 0 on edge, positive outside
  const sdf = distToSpine - 1.0;

  if (sdf >= 0.0) {
    return { nx: 0.0, ny: 0.0, rimFactor: 0.0, inside: false };
  }

  const depthInside = -sdf; // 0 at outer rim, 1 at center spine
  if (depthInside >= bevelWidth) {
    // Flat optical center: zero displacement so text stays razor-sharp
    return { nx: 0.0, ny: 0.0, rimFactor: 0.0, inside: true };
  }

  // Analytical outward unit normal
  let nx = 0.0;
  let ny = 0.0;
  if (qx > 0.0 && distToSpine > 1e-6) {
    nx = (clampedQx / distToSpine) * Math.sign(px);
    ny = py / distToSpine;
  } else {
    nx = 0.0;
    ny = py >= 0.0 ? 1.0 : -1.0;
  }

  // Smooth convex lens profile (quarter-circle squircle slope)
  const t = 1.0 - depthInside / bevelWidth; // 0 at inner bevel edge -> 1 at outer rim
  const rimFactor = Math.pow(t, 1.65) * Math.sqrt(Math.max(0.0, 1.0 - Math.pow(1.0 - t, 2.0)));

  return {
    nx: nx * rimFactor,
    ny: ny * rimFactor,
    rimFactor,
    inside: true,
  };
}

/**
 * Advances tungsten-halogen filament thermal state with ignition overshoot flash
 * and realistic asymmetric rise vs. slower cherry-ember cooling.
 */
export function computeFilamentThermalStep(state, isLit, dt) {
  const safeDt = Math.max(0.0, Math.min(0.1, dt));
  const target = isLit ? 1.0 : 0.0;

  // Detect fresh ignition edge (off -> on) for brief 45ms tungsten inrush flash
  let overshoot = state.overshoot || 0.0;
  if (isLit && !state.wasLit && state.heat < 0.45) {
    overshoot = 0.34;
  }

  const riseRate = 1.0 - Math.exp(-safeDt / 0.036);
  const coolRate = 1.0 - Math.exp(-safeDt / 0.145);
  const rate = target > state.heat ? riseRate : coolRate;

  const heat = state.heat + (target - state.heat) * rate;
  overshoot = overshoot * Math.exp(-safeDt / 0.055);
  if (overshoot < 0.001) overshoot = 0.0;

  return {
    heat,
    overshoot,
    wasLit: Boolean(isLit),
  };
}

/**
 * Frame-rate-independent damped harmonic spring integration (semi-implicit Euler).
 */
export function computeSpringStep(value, target, velocity, stiffness, damping, dt) {
  const safeDt = Math.max(0.0, Math.min(0.05, dt));
  const force = (target - value) * stiffness;
  const nextVelocity = (velocity + force * safeDt) * Math.exp(-damping * safeDt);
  const nextValue = value + nextVelocity * safeDt;
  return {
    value: nextValue,
    velocity: nextVelocity,
  };
}

/**
 * Computes Zero Finale radial refractive shockwave radius and intensity over elapsed finale seconds.
 */
export function computeShockwaveEnvelope(finaleElapsed) {
  if (finaleElapsed <= 0.0) {
    return { radius: 0.0, strength: 0.0 };
  }
  // Primary wave expands from 0 to 1.65 over 1.85 seconds
  const progress = Math.min(1.0, finaleElapsed / 1.85);
  const eased = 1.0 - Math.pow(1.0 - progress, 2.4);
  const radius = eased * 1.65;
  const attack = Math.min(1.0, finaleElapsed / 0.08);
  const decay = Math.pow(Math.max(0.0, 1.0 - progress), 1.6);
  return {
    radius,
    strength: attack * decay,
  };
}
