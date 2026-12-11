import { createClockRig } from "./scene/clockRig.js";
import { createFilamentAudio } from "./audio/filamentAudio.js";
import {
  mountLiquidGlassFilter,
  bindLiquidGlassPointerTracking,
} from "./scene/liquidGlassLens.js";
import * as App from "./App.res.mjs";

function probeWebGL2() {
  try {
    const probeCanvas = document.createElement("canvas");
    const gl = probeCanvas.getContext("webgl2", { antialias: true });
    if (!gl) return { ok: false, isSoftwareGl: true };

    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || "");
    const isSoftwareGl = /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    return { ok: true, isSoftwareGl };
  } catch {
    return { ok: false, isSoftwareGl: true };
  }
}

const canvas = document.getElementById("clock-canvas");
const { ok: webglOk, isSoftwareGl } = probeWebGL2();
window.__HALO_WEBGL2_OK__ = webglOk;

// Mount state-of-the-art SVG optical displacement filter for Apple Liquid Glass HUD
mountLiquidGlassFilter();
document.body.dataset.phase = "live";

const audio = createFilamentAudio();
let rig = null;

if (webglOk) {
  rig = createClockRig(canvas, {
    isSoftwareGl,
    onPhaseChange(phase) {
      document.body.dataset.phase = phase;
    },
  });

  let lastTime = performance.now();
  const startTime = lastTime;

  function afterDraw(cb) {
    const gl = rig.renderer.getContext();
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        window.setTimeout(cb, 80);
      }
    };
    window.setTimeout(poll, 5);
  }

  function frame() {
    const now = performance.now();
    const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const elapsed = (now - startTime) / 1000;
    rig.render(dt, elapsed);

    if (isSoftwareGl) {
      afterDraw(frame);
    } else {
      requestAnimationFrame(frame);
    }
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
    if (rig) rig.triggerTickPulse();
  },
  playFinale() {
    audio.playFinale();
  },
  triggerSelfDestruct() {
    fetch("/api/self-destruct", { method: "POST" }).catch(() => {});
  },
};

App.start();
bindLiquidGlassPointerTracking(document.getElementById("app"));
