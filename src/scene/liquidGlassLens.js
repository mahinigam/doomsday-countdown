import { computePillBevelNormal } from "./opticsMath.js";

const SVG_NS = "http://www.w3.org/2000/svg";
const XLINK_NS = "http://www.w3.org/1999/xlink";

/**
 * Renders a mathematical convex stadium-pill normal displacement map to a PNG data URI.
 * R channel = X displacement (128 neutral), G channel = Y displacement (128 neutral).
 * Interior stays neutral (128, 128) so HUD labels remain 100% razor-sharp while the
 * curved glass rim refracts the emerald smoke and embers behind it.
 */
function generateLensDisplacementDataUri(width = 256, height = 64, bevelWidth = 0.48) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  const img = ctx.createImageData(width, height);
  const data = img.data;
  const aspect = width / height;

  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const { nx, ny } = computePillBevelNormal(u, v, aspect, bevelWidth);

      const idx = (y * width + x) * 4;
      // Encode [-1, 1] -> [0, 255] with 128 as neutral center
      data[idx] = Math.max(0, Math.min(255, Math.round(128 + nx * 124)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(128 + ny * 124)));
      data[idx + 2] = 128;
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  return canvas.toDataURL("image/png");
}

function el(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === "href") {
      node.setAttribute("href", v);
      node.setAttributeNS(XLINK_NS, "xlink:href", v);
    } else {
      node.setAttribute(k, String(v));
    }
  }
  return node;
}

/**
 * Injects the inline SVG optical refraction filter (#liquid-glass-lens) into the DOM
 * with subtle 3-channel RGB chromatic dispersion along the curved bevel rim.
 */
export function mountLiquidGlassFilter() {
  if (document.getElementById("liquid-glass-svg-defs")) return;

  const mapUri = generateLensDisplacementDataUri(256, 64, 0.50);

  const svg = el("svg", {
    id: "liquid-glass-svg-defs",
    "aria-hidden": "true",
    width: "0",
    height: "0",
    style: "position:fixed;width:0;height:0;pointer-events:none;overflow:hidden;",
  });

  const defs = el("defs");
  const filter = el("filter", {
    id: "liquid-glass-lens",
    x: "-10%",
    y: "-10%",
    width: "120%",
    height: "120%",
    colorInterpolationFilters: "sRGB",
    primitiveUnits: "objectBoundingBox",
  });

  // Load convex stadium-pill normal displacement map
  filter.appendChild(
    el("feImage", {
      href: mapUri,
      result: "lensMap",
      x: "0",
      y: "0",
      width: "1",
      height: "1",
      preserveAspectRatio: "none",
    })
  );

  // Subtle backdrop softening before lensing so refraction looks creamy & optical
  filter.appendChild(
    el("feGaussianBlur", {
      in: "SourceGraphic",
      stdDeviation: "0.004",
      result: "softSrc",
    })
  );

  // Chromatic dispersion: slightly distinct IOR scale for Red, Green, Blue along the curved bevel
  filter.appendChild(
    el("feDisplacementMap", {
      in: "softSrc",
      in2: "lensMap",
      scale: "0.056",
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "dispR",
    })
  );
  filter.appendChild(
    el("feColorMatrix", {
      in: "dispR",
      type: "matrix",
      values: "1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0",
      result: "chanR",
    })
  );

  filter.appendChild(
    el("feDisplacementMap", {
      in: "softSrc",
      in2: "lensMap",
      scale: "0.044",
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "dispG",
    })
  );
  filter.appendChild(
    el("feColorMatrix", {
      in: "dispG",
      type: "matrix",
      values: "0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0",
      result: "chanG",
    })
  );

  filter.appendChild(
    el("feDisplacementMap", {
      in: "softSrc",
      in2: "lensMap",
      scale: "0.032",
      xChannelSelector: "R",
      yChannelSelector: "G",
      result: "dispB",
    })
  );
  filter.appendChild(
    el("feColorMatrix", {
      in: "dispB",
      type: "matrix",
      values: "0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0",
      result: "chanB",
    })
  );

  filter.appendChild(
    el("feBlend", {
      in: "chanR",
      in2: "chanG",
      mode: "screen",
      result: "chanRG",
    })
  );
  filter.appendChild(
    el("feBlend", {
      in: "chanRG",
      in2: "chanB",
      mode: "screen",
      result: "refracted",
    })
  );

  defs.appendChild(filter);
  svg.appendChild(defs);
  document.body.appendChild(svg);
}

/**
 * Attaches pointer-reactive specular rim & caustic tracking to Liquid Glass surfaces.
 */
export function bindLiquidGlassPointerTracking(rootEl) {
  if (!rootEl) return;

  const updatePointer = (ev) => {
    const targets = rootEl.querySelectorAll(".lg-surface");
    for (const elNode of targets) {
      const rect = elNode.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) continue;

      const x = ((ev.clientX - rect.left) / rect.width) * 100;
      const y = ((ev.clientY - rect.top) / rect.height) * 100;
      const cx = ev.clientX - (rect.left + rect.width * 0.5);
      const cy = ev.clientY - (rect.top + rect.height * 0.5);
      const angleDeg = (Math.atan2(cy, cx) * 180) / Math.PI + 90;

      // Proximity falloff so nearby cursor illuminates the specular rim smoothly
      const dist = Math.hypot(cx, cy);
      const proximity = Math.max(0, 1 - dist / 340);

      elNode.style.setProperty("--mx", `${x.toFixed(1)}%`);
      elNode.style.setProperty("--my", `${y.toFixed(1)}%`);
      elNode.style.setProperty("--rim-angle", `${angleDeg.toFixed(1)}deg`);
      elNode.style.setProperty("--rim-glow", (0.35 + proximity * 0.65).toFixed(3));
    }
  };

  window.addEventListener("pointermove", updatePointer, { passive: true });
}
