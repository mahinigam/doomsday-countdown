export function createFilamentAudio() {
  let ctx = null;
  let masterGain = null;
  let chamberInput = null;
  let humStarted = false;
  let enabled = false;
  let isTock = false;

  function ensureContext() {
    if (ctx) return ctx;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    // Dark vault chamber delay
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.145;

    const echoFilter = ctx.createBiquadFilter();
    echoFilter.type = "lowpass";
    echoFilter.frequency.value = 620;

    const feedback = ctx.createGain();
    feedback.gain.value = 0.26;

    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.38;

    delay.connect(echoFilter);
    echoFilter.connect(feedback);
    feedback.connect(delay);
    echoFilter.connect(wetGain);
    wetGain.connect(masterGain);

    chamberInput = delay;
    return ctx;
  }

  function startHum() {
    if (humStarted || !ctx) return;
    humStarted = true;

    const humFilter = ctx.createBiquadFilter();
    humFilter.type = "lowpass";
    humFilter.frequency.value = 175;
    humFilter.connect(masterGain);

    const freqs = [
      { f: 41.2, type: "sine", g: 0.065 },
      { f: 60.0, type: "sine", g: 0.045 },
      { f: 120.0, type: "triangle", g: 0.014 },
    ];
    for (const cfg of freqs) {
      const osc = ctx.createOscillator();
      osc.type = cfg.type;
      osc.frequency.value = cfg.f;
      const g = ctx.createGain();
      g.gain.value = cfg.g;
      osc.connect(g);
      g.connect(humFilter);
      osc.start();
    }
  }

  function setEnabled(nextEnabled) {
    enabled = Boolean(nextEnabled);
    const ac = ensureContext();
    if (!ac) return;

    if (enabled && ac.state === "suspended") {
      ac.resume();
    }
    startHum();

    const now = ac.currentTime;
    masterGain.gain.cancelScheduledValues(now);
    masterGain.gain.setTargetAtTime(enabled ? 0.92 : 0.0, now, 0.12);
  }

  function playMechanicalImpulse(time, freq, q, gainVal, duration) {
    const len = Math.floor(ctx.sampleRate * duration);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * 0.18));
    }

    const src = ctx.createBufferSource();
    src.buffer = buf;

    const bp = ctx.createBiquadFilter();
    bp.type = "bandpass";
    bp.frequency.value = freq;
    bp.Q.value = q;

    const g = ctx.createGain();
    g.gain.value = gainVal;

    src.connect(bp);
    bp.connect(g);
    g.connect(masterGain);
    g.connect(chamberInput);
    src.start(time);
  }

  // Alternating heavy mechanical escapement: TICK (higher brass) / TOCK (deeper iron)
  function playTick() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;
    const tock = isTock;
    isTock = !isTock;

    // 1. Escapement pallet-fork double-click (gear tooth catch + release)
    const primaryFreq = tock ? 1850 : 2450;
    const secondaryFreq = tock ? 820 : 1080;
    playMechanicalImpulse(now, primaryFreq, 2.4, 0.28, 0.022);
    playMechanicalImpulse(now + 0.024, secondaryFreq, 1.9, 0.16, 0.030);

    // 2. Heavy cast-iron pendulum & chassis thud
    const thud = ctx.createOscillator();
    thud.type = "sine";
    thud.frequency.setValueAtTime(tock ? 72 : 86, now);
    thud.frequency.exponentialRampToValueAtTime(tock ? 26 : 33, now + 0.13);

    const thudGain = ctx.createGain();
    thudGain.gain.setValueAtTime(tock ? 0.34 : 0.28, now);
    thudGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    thud.connect(thudGain);
    thudGain.connect(masterGain);
    thudGain.connect(chamberInput);
    thud.start(now);
    thud.stop(now + 0.17);
  }

  function playFinale() {
    if (!enabled || !ctx) return;
    const now = ctx.currentTime;

    for (const freq of [36.71, 55, 110, 164.81]) {
      const osc = ctx.createOscillator();
      osc.type = freq < 60 ? "sine" : "triangle";
      osc.frequency.setValueAtTime(freq, now);

      const swell = ctx.createGain();
      swell.gain.setValueAtTime(0.0001, now);
      swell.gain.linearRampToValueAtTime(freq < 60 ? 0.24 : 0.075, now + 0.4);
      swell.gain.exponentialRampToValueAtTime(0.0001, now + 3.8);

      osc.connect(swell);
      swell.connect(masterGain);
      swell.connect(chamberInput);
      osc.start(now);
      osc.stop(now + 3.9);
    }
  }

  return { setEnabled, playTick, playFinale };
}
