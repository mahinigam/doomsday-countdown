type bridgeState = {
  masks: array<array<bool>>,
  colonOn: bool,
  isZero: bool,
  isPreview: bool,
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
@send external setAttribute: (domEl, string, string) => unit = "setAttribute"
@send external appendChild: (domEl, domEl) => unit = "appendChild"
@send external addClick: (domEl, @as("click") _, unit => unit) => unit = "addEventListener"

@val external setInterval: (unit => unit, int) => int = "setInterval"
@val @scope("window")
external addMouseMove: (@as("mousemove") _, {"clientX": float, "clientY": float} => unit) => unit =
  "addEventListener"
@val @scope("window")
external addKeyDown: (@as("keydown") _, {"key": string} => unit) => unit = "addEventListener"

type appState = {
  mutable previewEndMs: option<float>,
  mutable audioEnabled: bool,
  mutable hudHidden: bool,
  mutable lastSecond: int,
  mutable wasZero: bool,
}

let start = () => {
  let state: appState = {
    previewEndMs: None,
    audioEnabled: false,
    hudHidden: false,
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

  // Unified Apple Liquid Glass Dock
  let dockWrap = createElement("div")
  setClassName(dockWrap, "hud-dock-wrap")

  let dock = createElement("nav")
  setClassName(dock, "hud-dock lg-surface")
  setAttribute(dock, "aria-label", "Clock controls")

  let audioBtn = createElement("button")
  setClassName(audioBtn, "hud-pill")
  setAttribute(audioBtn, "type", "button")
  setAttribute(audioBtn, "aria-pressed", "false")
  setTextContent(audioBtn, "Sound: Off")

  let sep1 = createElement("span")
  setClassName(sep1, "hud-sep")
  setAttribute(sep1, "aria-hidden", "true")

  let previewBtn = createElement("button")
  setClassName(previewBtn, "hud-pill")
  setAttribute(previewBtn, "type", "button")
  setAttribute(previewBtn, "aria-pressed", "false")
  setTextContent(previewBtn, "Preview Zero")

  let sep2 = createElement("span")
  setClassName(sep2, "hud-sep")
  setAttribute(sep2, "aria-hidden", "true")

  let hideBtn = createElement("button")
  setClassName(hideBtn, "hud-pill hud-pill-quiet")
  setAttribute(hideBtn, "type", "button")
  setAttribute(hideBtn, "aria-label", "Hide controls")
  setTextContent(hideBtn, "Cinema")

  appendChild(dock, audioBtn)
  appendChild(dock, sep1)
  appendChild(dock, previewBtn)
  appendChild(dock, sep2)
  appendChild(dock, hideBtn)

  let restoreBtn = createElement("button")
  setClassName(restoreBtn, "hud-restore lg-surface")
  setAttribute(restoreBtn, "type", "button")
  setAttribute(restoreBtn, "aria-label", "Show controls")
  setTextContent(restoreBtn, "Controls")

  appendChild(dockWrap, dock)
  appendChild(dockWrap, restoreBtn)
  appendChild(mount, dockWrap)

  let syncHudVisibility = () => {
    setClassName(dockWrap, "hud-dock-wrap" ++ (state.hudHidden ? " hidden" : ""))
    setClassName(badge, "doomsday-badge" ++ (state.wasZero ? " zero" : "") ++ (state.hudHidden ? " dim" : ""))
  }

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
    let isPreview = Belt.Option.isSome(state.previewEndMs)

    pushClockState({masks, colonOn, isZero: rem.isZero, isPreview})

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

    let badgeText = if rem.isZero {
      "Its time for Doom"
    } else if isPreview {
      "Its time for Doom · Preview"
    } else {
      "Its time for Doom"
    }

    setTextContent(badge, badgeText)
    setClassName(
      badge,
      "doomsday-badge" ++ (rem.isZero ? " zero" : "") ++ (state.hudHidden ? " dim" : ""),
    )
    setTextContent(previewBtn, isPreview ? "Live IST" : "Preview Zero")
    setAttribute(previewBtn, "aria-pressed", isPreview ? "true" : "false")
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
    setAttribute(audioBtn, "aria-pressed", state.audioEnabled ? "true" : "false")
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

  addClick(hideBtn, () => {
    state.hudHidden = true
    syncHudVisibility()
  })

  addClick(restoreBtn, () => {
    state.hudHidden = false
    syncHudVisibility()
  })

  addKeyDown(ev => {
    if ev["key"] == "h" || ev["key"] == "H" {
      state.hudHidden = !state.hudHidden
      syncHudVisibility()
    }
  })

  addMouseMove(ev => {
    let nx = ev["clientX"] /. innerWidth *. 2.0 -. 1.0
    let ny = -1.0 *. (ev["clientY"] /. innerHeight *. 2.0 -. 1.0)
    pushParallax(nx, ny)
  })

  sync()
  let _ = setInterval(sync, 100)
}
