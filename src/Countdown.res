type remaining = {
  days: int,
  hours: int,
  minutes: int,
  seconds: int,
  isZero: bool,
}

// Target: 2026-12-17 12:45:00 IST (UTC+05:30) == 2026-12-17T07:15:00Z
let targetEpochMs = 1797491700000.0

let computeRemaining = (targetMs: float, nowMs: float): remaining => {
  let diffMs = Js.Math.max_float(0.0, targetMs -. nowMs)
  let totalSeconds = Js.Math.floor_int(diffMs /. 1000.0)
  let days = totalSeconds / 86400
  let remAfterDays = mod(totalSeconds, 86400)
  let hours = remAfterDays / 3600
  let remAfterHours = mod(remAfterDays, 3600)
  let minutes = remAfterHours / 60
  let seconds = mod(remAfterHours, 60)

  {
    days,
    hours,
    minutes,
    seconds,
    isZero: totalSeconds == 0,
  }
}

let clampInt = (lo: int, hi: int, n: int): int =>
  if n < lo {
    lo
  } else if n > hi {
    hi
  } else {
    n
  }

let twoDigits = (n: int): array<int> => {
  let c = clampInt(0, 99, n)
  [c / 10, mod(c, 10)]
}

let toEightDigits = (rem: remaining): array<int> =>
  Js.Array2.concatMany(
    [],
    [
      twoDigits(rem.days),
      twoDigits(rem.hours),
      twoDigits(rem.minutes),
      twoDigits(rem.seconds),
    ],
  )

let formatTwoDigits = (n: int): string => {
  let c = clampInt(0, 99, n)
  Belt.Int.toString(c / 10) ++ Belt.Int.toString(mod(c, 10))
}

// 7-segment mask [a, b, c, d, e, f, g]
let segmentMask = (digit: int): array<bool> =>
  switch digit {
  | 0 => [true, true, true, true, true, true, false]
  | 1 => [false, true, true, false, false, false, false]
  | 2 => [true, true, false, true, true, false, true]
  | 3 => [true, true, true, true, false, false, true]
  | 4 => [false, true, true, false, false, true, true]
  | 5 => [true, false, true, true, false, true, true]
  | 6 => [true, false, true, true, true, true, true]
  | 7 => [true, true, true, false, false, false, false]
  | 8 => [true, true, true, true, true, true, true]
  | 9 => [true, true, true, true, false, true, true]
  | _ => [false, false, false, false, false, false, false]
  }
