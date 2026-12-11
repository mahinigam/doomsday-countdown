import * as THREE from "three";

/**
 * Generates procedural anisotropic brushed-titanium albedo tint, roughness, and bump maps.
 */
export function createBrushedTitaniumMaps(maxAniso = 8) {
  const w = 512;
  const h = 512;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  // Base midtones
  bCtx.fillStyle = "#808080";
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = "#626262";
  rCtx.fillRect(0, 0, w, h);

  // Deterministic pseudo-random for consistent horizontal machined streaks
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 1600; i++) {
    const y = rand() * h;
    const x = rand() * w;
    const len = 60 + rand() * 260;
    const bright = rand() > 0.5;
    const alpha = 0.04 + rand() * 0.14;

    bCtx.strokeStyle = bright
      ? `rgba(225, 225, 225, ${alpha})`
      : `rgba(30, 30, 30, ${alpha})`;
    bCtx.lineWidth = 0.6 + rand() * 1.1;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + len, y);
    bCtx.stroke();
    if (x + len > w) {
      bCtx.beginPath();
      bCtx.moveTo(x - w, y);
      bCtx.lineTo(x + len - w, y);
      bCtx.stroke();
    }

    const rShade = Math.floor(68 + rand() * 75);
    rCtx.strokeStyle = `rgba(${rShade}, ${rShade}, ${rShade}, ${alpha * 1.4})`;
    rCtx.lineWidth = 0.8 + rand() * 1.4;
    rCtx.beginPath();
    rCtx.moveTo(x, y);
    rCtx.lineTo(x + len, y);
    rCtx.stroke();
  }

  // Subtle machined micro-wear blotches on roughness map
  for (let i = 0; i < 45; i++) {
    const gx = rand() * w;
    const gy = rand() * h;
    const rad = 25 + rand() * 70;
    const grad = rCtx.createRadialGradient(gx, gy, 2, gx, gy, rad);
    grad.addColorStop(0, "rgba(130, 130, 130, 0.12)");
    grad.addColorStop(1, "rgba(95, 95, 95, 0.0)");
    rCtx.fillStyle = grad;
    rCtx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
  }

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 1.5);
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 1.5);
  roughnessMap.anisotropy = maxAniso;

  return { bumpMap, roughnessMap };
}

/**
 * Generates diamond-knurled bump & roughness maps for machined brass tube sockets.
 */
export function createKnurledBrassMaps(maxAniso = 8) {
  const w = 256;
  const h = 128;

  const bumpCanvas = document.createElement("canvas");
  bumpCanvas.width = w;
  bumpCanvas.height = h;
  const bCtx = bumpCanvas.getContext("2d");

  const roughCanvas = document.createElement("canvas");
  roughCanvas.width = w;
  roughCanvas.height = h;
  const rCtx = roughCanvas.getContext("2d");

  // Smooth collars at top and bottom, diamond knurling in the middle band
  bCtx.fillStyle = "#888888";
  bCtx.fillRect(0, 0, w, h);

  rCtx.fillStyle = "#484848";
  rCtx.fillRect(0, 0, w, h);

  const bandTop = Math.floor(h * 0.22);
  const bandBot = Math.floor(h * 0.80);

  // Dark recessed grooves for diamond hatch
  bCtx.save();
  bCtx.beginPath();
  bCtx.rect(0, bandTop, w, bandBot - bandTop);
  bCtx.clip();

  bCtx.fillStyle = "#dadada";
  bCtx.fillRect(0, bandTop, w, bandBot - bandTop);

  const step = 10;
  bCtx.strokeStyle = "#222222";
  bCtx.lineWidth = 2.4;
  for (let x = -h; x < w + h; x += step) {
    bCtx.beginPath();
    bCtx.moveTo(x, bandTop);
    bCtx.lineTo(x + (bandBot - bandTop), bandBot);
    bCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(x, bandBot);
    bCtx.lineTo(x + (bandBot - bandTop), bandTop);
    bCtx.stroke();
  }
  bCtx.restore();

  // Roughness: grooves are rougher, diamond peaks are polished brass
  rCtx.save();
  rCtx.beginPath();
  rCtx.rect(0, bandTop, w, bandBot - bandTop);
  rCtx.clip();
  rCtx.fillStyle = "#343434";
  rCtx.fillRect(0, bandTop, w, bandBot - bandTop);
  rCtx.strokeStyle = "#a8a8a8";
  rCtx.lineWidth = 2.6;
  for (let x = -h; x < w + h; x += step) {
    rCtx.beginPath();
    rCtx.moveTo(x, bandTop);
    rCtx.lineTo(x + (bandBot - bandTop), bandBot);
    rCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(x, bandBot);
    rCtx.lineTo(x + (bandBot - bandTop), bandTop);
    rCtx.stroke();
  }
  rCtx.restore();

  // Horizontal lathe turn grooves at collar borders
  bCtx.fillStyle = "#262626";
  bCtx.fillRect(0, bandTop - 3, w, 3);
  bCtx.fillRect(0, bandBot, w, 3);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  bumpMap.repeat.set(3, 1);
  bumpMap.anisotropy = maxAniso;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  roughnessMap.repeat.set(3, 1);
  roughnessMap.anisotropy = maxAniso;

  return { bumpMap, roughnessMap };
}

/**
 * Generates an etched gold-on-obsidian horology plaque texture.
 */
export function createEtchedPlateTexture(
  text,
  width = 768,
  height = 112,
  fontSize = 44,
  maxAniso = 8,
  options = {}
) {
  const { fontFamily = '"Cinzel", Georgia, ui-serif, serif', border = true, letterSpacing = 0 } =
    options;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  // Brushed dark obsidian plate backing
  const bg = ctx.createLinearGradient(0, 0, width, height);
  bg.addColorStop(0, "#0b110d");
  bg.addColorStop(0.5, "#111914");
  bg.addColorStop(1, "#090e0b");
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Fine hairline brushing
  ctx.strokeStyle = "rgba(255, 255, 255, 0.03)";
  ctx.lineWidth = 1;
  for (let y = 2; y < height; y += 3) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(width, y);
    ctx.stroke();
  }

  if (border) {
    ctx.strokeStyle = "rgba(226, 185, 79, 0.78)";
    ctx.lineWidth = 3;
    ctx.strokeRect(7, 7, width - 14, height - 14);

    // Inner filigree line
    ctx.strokeStyle = "rgba(226, 185, 79, 0.25)";
    ctx.lineWidth = 1;
    ctx.strokeRect(13, 13, width - 26, height - 26);

    // Corner rivets
    ctx.fillStyle = "#c9a043";
    const r = 4;
    for (const [rx, ry] of [
      [20, 20],
      [width - 20, 20],
      [20, height - 20],
      [width - 20, height - 20],
    ]) {
      ctx.beginPath();
      ctx.arc(rx, ry, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const grad = ctx.createLinearGradient(0, height * 0.16, 0, height * 0.86);
  grad.addColorStop(0, "#FFF0BF");
  grad.addColorStop(0.45, "#E8C05A");
  grad.addColorStop(1, "#9E7822");

  ctx.fillStyle = grad;
  ctx.font = `700 ${fontSize}px ${fontFamily}`;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";

  if (letterSpacing > 0) {
    const chars = text.split("");
    const totalW =
      chars.reduce((acc, ch) => acc + ctx.measureText(ch).width, 0) +
      letterSpacing * (chars.length - 1);
    let cursor = (width - totalW) * 0.5;
    for (const ch of chars) {
      const cw = ctx.measureText(ch).width;
      ctx.fillText(ch, cursor + cw * 0.5, height * 0.52);
      cursor += cw + letterSpacing;
    }
  } else {
    ctx.fillText(text, width * 0.5, height * 0.52);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

/**
 * Generates a soft radial contact-shadow texture to ground the chassis on the obsidian table.
 */
export function createContactShadowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext("2d");

  ctx.clearRect(0, 0, 256, 128);
  const grad = ctx.createRadialGradient(128, 64, 18, 128, 64, 122);
  grad.addColorStop(0, "rgba(0, 0, 0, 0.88)");
  grad.addColorStop(0.55, "rgba(0, 0, 0, 0.52)");
  grad.addColorStop(1, "rgba(0, 0, 0, 0.0)");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  const tex = new THREE.CanvasTexture(canvas);
  return tex;
}

/**
 * Builds a bespoke dark watch-studio PMREM environment with tall vertical softbox ribbons.
 * On cylindrical borosilicate glass and brushed titanium, tall softboxes create iconic
 * sleek Apple-hardware specular light ribbons that glide smoothly as the camera moves.
 */
export function createStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color(0x020604);

  const addLightStrip = (w, h, colorHex, intensity, pos, lookAtTarget) => {
    const mat = new THREE.MeshBasicMaterial({
      color: new THREE.Color(colorHex).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    mesh.position.set(pos[0], pos[1], pos[2]);
    mesh.lookAt(lookAtTarget[0], lookAtTarget[1], lookAtTarget[2]);
    envScene.add(mesh);
  };

  // Tall crisp left-front vertical optical rim strip (gives clean white-emerald glass ribbon)
  addLightStrip(0.95, 14.0, 0xe8fff4, 4.4, [-9.5, 1.5, 6.2], [0, 0, 0]);
  // Secondary razor-thin right-front warm gold strip (catches warm halogen highlight on glass & brass)
  addLightStrip(0.75, 13.0, 0xffd58a, 3.6, [9.2, 1.2, 6.8], [0, 0, 0]);
  // Broad overhead studio softbox for smooth glass dome and chamfer crown reflections
  addLightStrip(12.0, 2.6, 0xbef5d8, 2.2, [0, 10.5, 2.2], [0, 0, 0]);
  // Grazing rear viridian rim panels for dramatic Doctor Doom silhouette edges
  addLightStrip(3.8, 12.0, 0x2ce67a, 3.8, [-7.2, 2.0, -8.5], [0, 0, 0]);
  addLightStrip(3.8, 12.0, 0x2ce67a, 3.8, [7.2, 2.0, -8.5], [0, 0, 0]);
  // Low warm bounce strip (simulates glowing filament light bouncing off the obsidian desk)
  addLightStrip(14.0, 1.4, 0xff9a36, 1.4, [0, -6.5, 4.0], [0, 0, 0]);

  const rt = pmrem.fromScene(envScene, 0.025);

  // Dispose temporary studio scene meshes & generator
  envScene.traverse((obj) => {
    if (obj.isMesh) {
      obj.geometry.dispose();
      obj.material.dispose();
    }
  });
  pmrem.dispose();

  return rt;
}
