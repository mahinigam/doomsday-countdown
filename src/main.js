import { createClockRig } from "./scene/clockRig.js";
import { createFilamentAudio } from "./audio/filamentAudio.js";
import * as App from "./App.res.mjs";

function checkWebGL2(canvas) {
  try {
    return Boolean(canvas.getContext("webgl2", { antialias: true }));
  } catch {
    return false;
  }
}

const canvas = document.getElementById("clock-canvas");
const webglOk = checkWebGL2(canvas);
window.__HALO_WEBGL2_OK__ = webglOk;

const audio = createFilamentAudio();
let rig = null;

if (webglOk) {
  rig = createClockRig(canvas);
  let lastTime = performance.now();
  const startTime = lastTime;

  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const elapsed = (now - startTime) / 1000;
    rig.render(dt, elapsed);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
} else {
  canvas.style.display = "none";
}

window.__HALO_BRIDGE__ = {
  setClockState(state) {
    if (rig) rig.setClockState(state);
  },
  setParallax(x, y) {
    if (rig) rig.setParallax(x, y);
  },
  setAudioEnabled(enabled) {
    audio.setEnabled(enabled);
  },
  playTick() {
    audio.playTick();
  },
  playFinale() {
    audio.playFinale();
  },
  triggerSelfDestruct() {
    fetch("/api/self-destruct", { method: "POST" }).catch(() => {});
  },
};

App.start();
