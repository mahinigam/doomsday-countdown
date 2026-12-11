import test from "node:test";
import assert from "node:assert/strict";
import {
  TARGET_EPOCH_MS,
  TWO_HOURS_MS,
  canSelfDestruct,
  isInTwoHourAlertWindow,
} from "../lib/doomsdayGate.mjs";

test("doomsdayGate enforces exact 2h email window and zero self-destruct gate", () => {
  assert.equal(TARGET_EPOCH_MS, Date.UTC(2026, 11, 17, 7, 15, 0));

  // Before 2h window (e.g. 3 hours left)
  assert.equal(isInTwoHourAlertWindow(TARGET_EPOCH_MS - 3 * 3600 * 1000), false);
  // Exactly 2 hours left (10:45 AM IST)
  assert.equal(isInTwoHourAlertWindow(TARGET_EPOCH_MS - TWO_HOURS_MS), true);
  // At zero: alert window closed, self-destruct unlocked
  assert.equal(isInTwoHourAlertWindow(TARGET_EPOCH_MS), false);

  assert.equal(canSelfDestruct(TARGET_EPOCH_MS - 1000), false);
  assert.equal(canSelfDestruct(TARGET_EPOCH_MS), true);
  assert.equal(canSelfDestruct(TARGET_EPOCH_MS + 60000), true);
});
