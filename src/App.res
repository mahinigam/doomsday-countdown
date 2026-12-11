type bridgeState = {
  masks: array<array<bool>>,
  colonOn: bool,
  isZero: bool,
}

@val @scope(("window", "__HALO_BRIDGE__"))
external pushClockState: bridgeState => unit = "setClockState"

@val @scope(("window", "__HALO_BRIDGE__"))
external pushParallax: (float, float) => unit = "setParallax"

@val @scope(("window", "__HALO_BRIDGE__"))
external setAudioEnabled: bool => unit = "setAudioEnabled"

@val @scope(("window", "__HALO_BRIDGE__"))
external playTick: unit => unit = "playTick"

@val @scope(("window", "__HALO_BRIDGE__"))
external playFinale: unit => unit = "playFinale"

@val @scope(("window", "__HALO_BRIDGE__"))
external triggerSelfDestruct: unit => unit = "triggerSelfDestruct"

@val @scope("window")
external webglSupported: bool = "__HALO_WEBGL2_OK__"

@val external innerWidth: float = "window.innerWidth"
@val external innerHeight: float = "window.innerHeight"

type domEl
@val @scope("document") external getById: string => Js.Nullable.t<domEl> = "getElementById"
@val @scope("document") external createElement: string => domEl = "createElement"
@set external setClassName: (domEl, string) => unit = "className"
@set external setTextContent: (domEl, string) => unit = "textContent"
@send external appendChild: (domEl, domEl) => unit = "appendChild"
@send external addClick: (domEl, @as("click") _, unit => unit) => unit = "addEventListener"

@val external setInterval: (unit => unit, int) => int = "setInterval"
@val @scope("window")
external addMouseMove: (@as("mousemove") _, {"clientX": float, "clientY": float} => unit) => unit =
  "addEventListener"

type appState = {
  mutable previewEndMs: option<float>,
  mutable audioEnabled: bool,
  mutable lastSecond: int,
  mutable wasZero: bool,
}

let start = () => {
  let state: appState = {
    previewEndMs: None,
    audioEnabled: false,
    lastSecond: -1,
    wasZero: false,
  }

  let mount = switch Js.Nullable.toOption(getById("app")) {
  | Some(el) => el
  | None => failwith("Missing #app mount element")
  }

  // Badge
  let badge = createElement("div")
  setClassName(badge, "doomsday-badge")
  appendChild(mount, badge)

  // WebGL2 fallback container
  let fallbackWrap = createElement("div")
  let fallbackDigits = createElement("div")
  let fallbackSub = createElement("div")
  if !webglSupported {
    setClassName(fallbackWrap, "fallback-wrap")
    setClassName(fallbackDigits, "fallback-digits")
    setClassName(fallbackSub, "fallback-sub")
    appendChild(fallbackWrap, fallbackDigits)
    appendChild(fallbackWrap, fallbackSub)
    appendChild(mount, fallbackWrap)
  }

  // HUD controls
  let hudBar = createElement("div")
  setClassName(hudBar, "hud-bar")
  let audioBtn = createElement("button")
  setClassName(audioBtn, "hud-pill")
  setTextContent(audioBtn, "Sound: Off")
  let previewBtn = createElement("button")
  setClassName(previewBtn, "hud-pill")
  setTextContent(previewBtn, "Preview Zero")
  appendChild(hudBar, audioBtn)
  appendChild(hudBar, previewBtn)
  appendChild(mount, hudBar)

  let sync = () => {
    let now = Js.Date.now()
    let target = switch state.previewEndMs {
    | Some(pEnd) => pEnd
    | None => Countdown.targetEpochMs
    }
    let rem = Countdown.computeRemaining(target, now)
    let digits = Countdown.toEightDigits(rem)
    let masks = Js.Array2.map(digits, Countdown.segmentMask)
    let colonOn = mod(Js.Math.floor_int(now /. 500.0), 2) == 0

    pushClockState({masks, colonOn, isZero: rem.isZero})

    if rem.seconds != state.lastSecond && !rem.isZero {
      state.lastSecond = rem.seconds
      playTick()
    }

    if rem.isZero && !state.wasZero {
      state.wasZero = true
      playFinale()
      if Belt.Option.isNone(state.previewEndMs) {
        triggerSelfDestruct()
      }
    }

    let isPreview = Belt.Option.isSome(state.previewEndMs)
    let badgeText = if rem.isZero {
      "Its time for Doom"
    } else if isPreview {
      "Its time for Doom · Preview"
    } else {
      "Its time for Doom"
    }

    setTextContent(badge, badgeText)
    setClassName(badge, "doomsday-badge" ++ (rem.isZero ? " zero" : ""))
    setTextContent(previewBtn, isPreview ? "Live IST" : "Preview Zero")
    setClassName(previewBtn, "hud-pill" ++ (isPreview ? " active" : ""))

    if !webglSupported {
      let text =
        Countdown.formatTwoDigits(rem.days) ++
        ":" ++
        Countdown.formatTwoDigits(rem.hours) ++
        ":" ++
        Countdown.formatTwoDigits(rem.minutes) ++
        ":" ++
        Countdown.formatTwoDigits(rem.seconds)
      setTextContent(fallbackDigits, text)
      setTextContent(fallbackSub, badgeText)
    }
  }

  addClick(audioBtn, () => {
    state.audioEnabled = !state.audioEnabled
    setAudioEnabled(state.audioEnabled)
    setTextContent(audioBtn, state.audioEnabled ? "Sound: On" : "Sound: Off")
    setClassName(audioBtn, "hud-pill" ++ (state.audioEnabled ? " active" : ""))
  })

  addClick(previewBtn, () => {
    state.previewEndMs = switch state.previewEndMs {
    | Some(_) => None
    | None => Some(Js.Date.now() +. 5400.0)
    }
    state.wasZero = false
    sync()
  })

  addMouseMove(ev => {
    let nx = ev["clientX"] /. innerWidth *. 2.0 -. 1.0
    let ny = -1.0 *. (ev["clientY"] /. innerHeight *. 2.0 -. 1.0)
    pushParallax(nx, ny)
  })

  sync()
  let _ = setInterval(sync, 100)
}
