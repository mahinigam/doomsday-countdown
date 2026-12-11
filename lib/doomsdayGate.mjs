export const TARGET_EPOCH_MS = 1797491700000; // 2026-12-17 12:45:00 IST (07:15:00Z)
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

export function canSelfDestruct(nowMs) {
  return nowMs >= TARGET_EPOCH_MS;
}

export function isInTwoHourAlertWindow(nowMs) {
  const windowStart = TARGET_EPOCH_MS - TWO_HOURS_MS - 15 * 60 * 1000;
  return nowMs >= windowStart && nowMs < TARGET_EPOCH_MS;
}
