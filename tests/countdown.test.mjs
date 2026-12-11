import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import * as Countdown from "../src/Countdown.res.mjs";

test("Countdown.res computes exact Dec 17 12:45 PM IST countdown and segments", () => {
  execFileSync("npx", ["rescript"], { stdio: "pipe" });

  assert.equal(Countdown.targetEpochMs, Date.UTC(2026, 11, 17, 7, 15, 0));

  const oneEachBefore = Countdown.computeRemaining(
    Countdown.targetEpochMs,
    Countdown.targetEpochMs - 90061000
  );
  assert.deepEqual(oneEachBefore, {
    days: 1,
    hours: 1,
    minutes: 1,
    seconds: 1,
    isZero: false,
  });

  assert.deepEqual(Countdown.toEightDigits(oneEachBefore), [0, 1, 0, 1, 0, 1, 0, 1]);

  const atTarget = Countdown.computeRemaining(
    Countdown.targetEpochMs,
    Countdown.targetEpochMs
  );
  assert.deepEqual(atTarget, {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isZero: true,
  });

  const pastTarget = Countdown.computeRemaining(
    Countdown.targetEpochMs,
    Countdown.targetEpochMs + 50000
  );
  assert.deepEqual(pastTarget, {
    days: 0,
    hours: 0,
    minutes: 0,
    seconds: 0,
    isZero: true,
  });

  assert.deepEqual(Countdown.segmentMask(0), [true, true, true, true, true, true, false]);
  assert.deepEqual(Countdown.segmentMask(8), [true, true, true, true, true, true, true]);
});
