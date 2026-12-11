import * as THREE from "three";
import { computeFilamentThermalStep } from "./opticsMath.js";
import { createKnurledBrassMaps } from "./proceduralTextures.js";

const SEGMENT_LAYOUT = [
  { pos: [0, 0.54, 0.04], rotZ: Math.PI / 2, len: 0.30 }, // a: top
  { pos: [0.20, 0.27, 0.04], rotZ: 0, len: 0.37 }, // b: top-right
  { pos: [0.20, -0.24, 0.04], rotZ: 0, len: 0.37 }, // c: bottom-right
  { pos: [0, -0.50, 0.04], rotZ: Math.PI / 2, len: 0.30 }, // d: bottom
  { pos: [-0.20, -0.24, 0.04], rotZ: 0, len: 0.37 }, // e: bottom-left
  { pos: [-0.20, 0.27, 0.04], rotZ: 0, len: 0.37 }, // f: top-left
  { pos: [0, 0.02, 0.04], rotZ: Math.PI / 2, len: 0.28 }, // g: middle
];

function createAnodeMeshTexture(maxAniso = 8) {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 256);

  ctx.strokeStyle = "rgba(72, 92, 80, 0.36)";
  ctx.lineWidth = 1.3;
  const step = 11;
  for (let y = -128; y < 384; y += step) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y + 128);
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(128, y);
    ctx.lineTo(0, y + 128);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  return tex;
}

// Coiled blackbody tungsten filament shader:
// Rich incandescent warm gold-amber core (never sterile flat white!), helical coil bands,
// cooler amber conduction ends, and Zero Finale superheat into Doctor Doom emerald plasma.
const filamentVertexShader = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const filamentFragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vNormalView;
  varying vec3 vViewDir;

  uniform float uHeat;
  uniform float uEmeraldShift;
  uniform float uTime;
  uniform float uPhase;

  void main() {
    // Axial heat conduction taper: cooler near support lead ends, hottest in center
    float axialDist = abs(vUv.y - 0.5) * 2.0;
    float axialHeat = 1.0 - smoothstep(0.62, 1.0, axialDist) * 0.52;

    // Fine helical tungsten micro-coil striations
    float coilWave = 0.86 + 0.14 * sin(vUv.y * 150.0 + vUv.x * 18.8495);

    // Cylindrical core vs warm fiery rim (keeps halogen unmistakably warm gold even under clipping)
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    float coreCenter = pow(ndotv, 0.85);

    float h = clamp(uHeat * axialHeat * coilWave, 0.0, 1.65);

    // Unlit cold tungsten metallic wire base
    vec3 coldWire = vec3(0.055, 0.045, 0.038) * (0.65 + 0.35 * ndotv);

    // Planckian halogen blackbody ramp: deep cherry -> rich amber -> warm gold -> ivory core
    vec3 deepCherry = vec3(0.58, 0.06, 0.01);
    vec3 hotAmber   = vec3(1.0, 0.38, 0.04);
    vec3 warmGold   = vec3(1.0, 0.72, 0.22);
    vec3 ivoryCore  = vec3(1.0, 0.91, 0.64);

    vec3 thermalCol = mix(coldWire, deepCherry, smoothstep(0.01, 0.24, h));
    thermalCol = mix(thermalCol, hotAmber, smoothstep(0.20, 0.56, h));
    thermalCol = mix(thermalCol, warmGold, smoothstep(0.50, 0.90, h));
    // Only the very hottest center spine reaches incandescent ivory-gold; rim stays fiery amber
    thermalCol = mix(thermalCol, ivoryCore, smoothstep(0.84, 1.32, h) * coreCenter);

    // Zero Finale arcane Doctor Doom emerald plasma superheat
    vec3 doomDeep   = vec3(0.03, 0.36, 0.14);
    vec3 doomBright = vec3(0.14, 0.95, 0.46);
    vec3 doomCore   = vec3(0.76, 1.0, 0.88);
    vec3 emeraldPlasma = mix(doomDeep, doomBright, smoothstep(0.10, 0.62, h));
    emeraldPlasma = mix(emeraldPlasma, doomCore, smoothstep(0.68, 1.28, h) * coreCenter);

    vec3 finalCol = mix(thermalCol, emeraldPlasma, clamp(uEmeraldShift, 0.0, 1.0));

    // HDR emissive boost: > 1.0 triggers UnrealBloomPass on GPU while keeping rich warm hue
    float hdrGain = 0.10 + pow(max(0.0, h), 1.38) * 2.15 * mix(0.82, 1.25, coreCenter);
    float shimmer = 1.0 + sin(uTime * 31.0 + uPhase) * 0.016 * min(1.0, h);

    gl_FragColor = vec4(finalCol * hdrGain * shimmer, 1.0);
  }
`;

// Soft volumetric optical halo around each filament segment (gives luscious warm halogen bloom
// on every renderer including software WebGL, and amplifies HDR glow on GPU!)
const auraVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const auraFragmentShader = /* glsl */ `
  precision highp float;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec2 vUv;

  uniform vec3 uColor;
  uniform float uOpacity;

  void main() {
    float ndotv = clamp(abs(dot(normalize(vNormalView), normalize(vViewDir))), 0.0, 1.0);
    // Soft Gaussian-like falloff from filament spine outward so halo has zero hard capsule edges
    float falloff = pow(ndotv, 2.6);
    float tipFade = 1.0 - smoothstep(0.76, 1.0, abs(vUv.y - 0.5) * 2.0) * 0.65;
    gl_FragColor = vec4(uColor, falloff * tipFade * uOpacity);
  }
`;

// Inner borosilicate glass back-wall reflection shader:
// Gives realistic dual-wall thickness, soft curved back-wall bounce of internal filament glow,
// and warm optical meniscus illumination at the ceramic base.
const innerGlassVertexShader = /* glsl */ `
  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying float vLocalY;

  void main() {
    vUv = uv;
    vLocalY = position.y;
    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
    vNormalView = normalize(normalMatrix * normal);
    vViewDir = normalize(-mvPos.xyz);
    gl_Position = projectionMatrix * mvPos;
  }
`;

const innerGlassFragmentShader = /* glsl */ `
  precision highp float;

  varying vec3 vNormalView;
  varying vec3 vViewDir;
  varying vec2 vUv;
  varying float vLocalY;

  uniform float uHeat;
  uniform float uEmeraldShift;
  uniform float uFinale;

  void main() {
    vec3 N = normalize(vNormalView);
    vec3 V = normalize(vViewDir);
    float ndotv = clamp(abs(dot(N, V)), 0.0, 1.0);

    // Inner-wall grazing double-rim silhouette
    float innerRim = pow(1.0 - ndotv, 3.8);
    // Curved internal reflection band of the filament glow on the back wall
    float backBounce = pow(ndotv, 1.6) * exp(-abs(vLocalY) * 1.35);
    // Warm glass meniscus catch near bottom ceramic seal
    float baseMeniscus = smoothstep(-0.46, -0.74, vLocalY) * (0.45 + 0.55 * innerRim);

    vec3 warmGlow = vec3(1.0, 0.58, 0.16);
    vec3 emeraldGlow = vec3(0.16, 0.94, 0.48);
    vec3 glowCol = mix(warmGlow, emeraldGlow, clamp(uEmeraldShift, 0.0, 1.0));

    vec3 rimCol = mix(vec3(0.30, 0.86, 0.58), vec3(1.0, 0.78, 0.44), 0.40 * (1.0 - uEmeraldShift));
    vec3 color = rimCol * innerRim * (0.38 + 0.55 * uFinale)
               + glowCol * backBounce * uHeat * 0.28
               + glowCol * baseMeniscus * (0.16 + uHeat * 0.48);

    float alpha = clamp(innerRim * 0.34 + backBounce * uHeat * 0.16 + baseMeniscus * 0.24, 0.0, 0.54);
    gl_FragColor = vec4(color, alpha);
  }
`;

// Subtle rising heat-convection shimmer plume above the glass exhaust tip
const heatShimmerVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const heatShimmerFragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uHeat;
  uniform float uEmeraldShift;
  uniform float uSeed;

  void main() {
    float x = (vUv.x - 0.5) * 2.0;
    float y = vUv.y;
    float sway = sin(y * 8.5 - uTime * 3.8 + uSeed * 6.28) * 0.18 * y;
    float radial = exp(-pow((x - sway) * 2.8, 2.0));
    float vertical = smoothstep(0.0, 0.16, y) * (1.0 - smoothstep(0.35, 1.0, y));
    float ripple = 0.65 + 0.35 * sin(y * 19.0 - uTime * 6.5 + uSeed * 11.0);

    vec3 col = mix(vec3(1.0, 0.66, 0.26), vec3(0.20, 0.96, 0.54), uEmeraldShift);
    float alpha = radial * vertical * ripple * uHeat * 0.12;
    gl_FragColor = vec4(col, alpha);
  }
`;

/**
 * Enhances a MeshPhysicalMaterial with Fresnel-edge optical chromatic dispersion,
 * dual Apple-hardware studio specular light ribbons, and crystal-clear optical center.
 */
function createOuterLiquidGlassMaterial() {
  const mat = new THREE.MeshPhysicalMaterial({
    color: 0xdffef2,
    transparent: true,
    opacity: 0.20,
    roughness: 0.038,
    metalness: 0.04,
    ior: 1.52,
    reflectivity: 1.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.025,
    iridescence: 0.88,
    iridescenceIOR: 1.38,
    iridescenceThicknessRange: [160, 500],
    envMapIntensity: 3.1,
    depthWrite: false,
    side: THREE.FrontSide,
  });

  const customUniforms = {
    uGlassHeat: { value: 0.5 },
    uGlassEmerald: { value: 0.0 },
    uGlassFinale: { value: 0.0 },
  };
  mat.userData.customUniforms = customUniforms;

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlassHeat = customUniforms.uGlassHeat;
    shader.uniforms.uGlassEmerald = customUniforms.uGlassEmerald;
    shader.uniforms.uGlassFinale = customUniforms.uGlassFinale;

    shader.fragmentShader =
      `uniform float uGlassHeat;\nuniform float uGlassEmerald;\nuniform float uGlassFinale;\n` +
      shader.fragmentShader;

    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <dithering_fragment>",
      `
      vec3 lgN = normalize(normal);
      vec3 lgV = normalize(vViewPosition);
      float lgNdotV = clamp(abs(dot(lgN, lgV)), 0.0, 1.0);
      float lgFresnel = pow(1.0 - lgNdotV, 3.0);
      float lgEdgeSpec = pow(1.0 - lgNdotV, 6.2);

      // Sleek Apple-hardware vertical curved studio light-former specular ribbons
      // (left cool-pearl strip + right warm-amber optical strip that glide as camera tilts!)
      vec3 lgR = reflect(-lgV, lgN);
      float ribbonLeft = pow(max(0.0, dot(normalize(lgR), normalize(vec3(-0.62, 0.14, 0.77)))), 36.0);
      float ribbonRight = pow(max(0.0, dot(normalize(lgR), normalize(vec3(0.68, 0.10, 0.72)))), 44.0);
      float crownSpec = pow(max(0.0, dot(normalize(lgR), normalize(vec3(-0.18, 0.88, 0.44)))), 28.0);

      // Edge-only RGB chromatic dispersion (thick blown borosilicate lens rim)
      vec3 lgChromatic = vec3(
        pow(1.0 - lgNdotV, 2.50) * 0.65,
        pow(1.0 - lgNdotV, 3.10) * 1.00,
        pow(1.0 - lgNdotV, 4.00) * 0.82
      );
      vec3 lgTint = mix(vec3(1.0, 0.76, 0.38), vec3(0.18, 0.96, 0.54), clamp(uGlassEmerald, 0.0, 1.0));
      gl_FragColor.rgb += lgChromatic * mix(vec3(0.42, 0.95, 0.78), lgTint, 0.48) * (0.36 + uGlassHeat * 0.42 + uGlassFinale * 0.74);
      gl_FragColor.rgb += vec3(0.95, 1.0, 0.97) * lgEdgeSpec * (0.76 + uGlassFinale * 0.48);

      // Add glossy curved specular ribbons
      gl_FragColor.rgb += vec3(0.88, 1.0, 0.95) * ribbonLeft * 0.58;
      gl_FragColor.rgb += mix(vec3(1.0, 0.84, 0.52), vec3(0.32, 1.0, 0.64), uGlassEmerald) * ribbonRight * 0.44;
      gl_FragColor.rgb += vec3(0.92, 1.0, 0.96) * crownSpec * 0.48;

      // Crystal-clear optical center window, lush refractive specular edges
      float specAlpha = (ribbonLeft + ribbonRight + crownSpec) * 0.32;
      gl_FragColor.a = clamp(0.045 + lgFresnel * 0.56 + lgEdgeSpec * 0.35 + specAlpha, 0.045, 0.92);

      #include <dithering_fragment>
      `
    );
  };

  return mat;
}

export function createHalogenTube(position, shared, tubeIndex = 0) {
  const group = new THREE.Group();
  group.position.copy(position);

  // 1. Machined diamond-knurled brass & copper socket collar assembly
  const socketMesh = new THREE.Mesh(shared.socketGeo, shared.brassMat);
  socketMesh.position.y = -0.88;
  group.add(socketMesh);

  // Horizontal retention rings (TorusGeometry lies in XY by default -> rotate X 90 deg!)
  const ringMesh = new THREE.Mesh(shared.ringGeo, shared.copperMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = -0.73;
  group.add(ringMesh);

  const lowerRing = new THREE.Mesh(shared.ringGeo, shared.brassSmoothMat);
  lowerRing.rotation.x = Math.PI / 2;
  lowerRing.position.y = -0.82;
  group.add(lowerRing);

  const baseFlange = new THREE.Mesh(shared.flangeGeo, shared.brassSmoothMat);
  baseFlange.position.y = -1.03;
  group.add(baseFlange);

  // 2. Ceramic insulator wafer & upper mica spacer disc
  const waferMesh = new THREE.Mesh(shared.waferGeo, shared.ceramicMat);
  waferMesh.position.y = -0.66;
  group.add(waferMesh);

  const upperMica = new THREE.Mesh(shared.micaGeo, shared.micaMat);
  upperMica.position.y = 0.67;
  group.add(upperMica);

  // 3. Curved semi-cylindrical dark anode mesh behind filaments for deep contrast
  const anodeGrid = new THREE.Mesh(shared.anodeGeo, shared.anodeMat);
  anodeGrid.position.set(0, 0.02, 0.02);
  anodeGrid.rotation.y = Math.PI;
  group.add(anodeGrid);

  // 4. Molybdenum vertical support posts + delicate hairline filament lead wires
  for (const xOffset of [-0.29, 0.29]) {
    const post = new THREE.Mesh(shared.postGeo, shared.molyMat);
    post.position.set(xOffset, -0.01, -0.05);
    group.add(post);
  }

  const leadPositions = [];
  for (let i = 0; i < SEGMENT_LAYOUT.length; i++) {
    const cfg = SEGMENT_LAYOUT[i];
    const endX = cfg.pos[0] + (cfg.rotZ !== 0 ? cfg.len * 0.45 : 0);
    const endY = cfg.pos[1] - (cfg.rotZ === 0 ? cfg.len * 0.46 : 0);
    const pinX = -0.22 + i * 0.073;
    leadPositions.push(endX, endY, cfg.pos[2] - 0.018, pinX, -0.64, -0.04);
  }
  const leadGeo = new THREE.BufferGeometry();
  leadGeo.setAttribute("position", new THREE.Float32BufferAttribute(leadPositions, 3));
  const leadLines = new THREE.LineSegments(leadGeo, shared.leadWireMat);
  group.add(leadLines);

  // 5. Seven coiled blackbody tungsten-halogen filament segments + dual-layer optical halo
  const segments = [];
  for (let i = 0; i < SEGMENT_LAYOUT.length; i++) {
    const cfg = SEGMENT_LAYOUT[i];

    const coreMat = new THREE.ShaderMaterial({
      vertexShader: filamentVertexShader,
      fragmentShader: filamentFragmentShader,
      uniforms: {
        uHeat: { value: 0.0 },
        uEmeraldShift: { value: 0.0 },
        uTime: { value: 0.0 },
        uPhase: { value: tubeIndex * 1.7 + i * 0.9 },
      },
      toneMapped: false,
    });
    const coreGeo = new THREE.CapsuleGeometry(0.019, cfg.len, 6, 12);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    coreMesh.rotation.z = cfg.rotZ;
    group.add(coreMesh);

    // Inner bright warm-gold halo
    const innerAuraMat = new THREE.ShaderMaterial({
      vertexShader: auraVertexShader,
      fragmentShader: auraFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color(0xffb84d) },
        uOpacity: { value: 0.0 },
      },
    });
    const innerAuraGeo = new THREE.CapsuleGeometry(0.044, cfg.len + 0.025, 6, 12);
    const innerAuraMesh = new THREE.Mesh(innerAuraGeo, innerAuraMat);
    innerAuraMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    innerAuraMesh.rotation.z = cfg.rotZ;
    innerAuraMesh.renderOrder = 1;
    group.add(innerAuraMesh);

    // Outer lush warm-amber photographic bloom envelope
    const outerAuraMat = new THREE.ShaderMaterial({
      vertexShader: auraVertexShader,
      fragmentShader: auraFragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uColor: { value: new THREE.Color(0xff7a1a) },
        uOpacity: { value: 0.0 },
      },
    });
    const outerAuraGeo = new THREE.CapsuleGeometry(0.092, cfg.len + 0.04, 6, 12);
    const outerAuraMesh = new THREE.Mesh(outerAuraGeo, outerAuraMat);
    outerAuraMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    outerAuraMesh.rotation.z = cfg.rotZ;
    outerAuraMesh.renderOrder = 1;
    group.add(outerAuraMesh);

    segments.push({
      coreMat,
      innerAuraMat,
      outerAuraMat,
      thermal: { heat: 0.0, overshoot: 0.0, wasLit: false },
      phase: tubeIndex * 1.7 + i * 0.9,
    });
  }

  // 6. Dual-wall borosilicate Liquid Glass capsule
  // 6a. Inner glass wall (BackSide internal filament reflection & double silhouette)
  const innerGlassMat = new THREE.ShaderMaterial({
    vertexShader: innerGlassVertexShader,
    fragmentShader: innerGlassFragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.BackSide,
    uniforms: {
      uHeat: { value: 0.0 },
      uEmeraldShift: { value: 0.0 },
      uFinale: { value: 0.0 },
    },
  });
  const innerGlassBody = new THREE.Mesh(shared.innerGlassBodyGeo, innerGlassMat);
  innerGlassBody.position.y = 0.04;
  innerGlassBody.renderOrder = 1;
  group.add(innerGlassBody);

  // 6b. Refractive glass meniscus bead fused to ceramic base
  const meniscusMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffa944),
    transparent: true,
    opacity: 0.24,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const meniscusRing = new THREE.Mesh(shared.meniscusGeo, meniscusMat);
  meniscusRing.position.y = -0.64;
  meniscusRing.rotation.x = Math.PI / 2;
  meniscusRing.renderOrder = 2;
  group.add(meniscusRing);

  // 6c. Outer optical borosilicate capsule (FrontSide with Fresnel chromatic dispersion + specular ribbons)
  const glassBody = new THREE.Mesh(shared.glassBodyGeo, shared.glassMat);
  glassBody.position.y = 0.04;
  glassBody.renderOrder = 3;
  group.add(glassBody);

  const glassDome = new THREE.Mesh(shared.glassDomeGeo, shared.glassMat);
  glassDome.position.y = 0.78;
  glassDome.renderOrder = 3;
  group.add(glassDome);

  const exhaustTip = new THREE.Mesh(shared.tipGeo, shared.glassMat);
  exhaustTip.position.y = 1.14;
  exhaustTip.renderOrder = 3;
  group.add(exhaustTip);

  // Fiber-optic jewel glow inside the top exhaust pip
  const pipGlowMat = new THREE.MeshBasicMaterial({
    color: new THREE.Color(0xffc966),
    transparent: true,
    opacity: 0.18,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    toneMapped: false,
  });
  const pipJewel = new THREE.Mesh(shared.pipJewelGeo, pipGlowMat);
  pipJewel.position.y = 1.11;
  pipJewel.renderOrder = 2;
  group.add(pipJewel);

  // 7. Internal Zero Finale plasma arc spark inside the dome
  const arcPts = new Float32Array(7 * 3);
  const arcGeo = new THREE.BufferGeometry();
  arcGeo.setAttribute("position", new THREE.BufferAttribute(arcPts, 3));
  const arcMat = new THREE.LineBasicMaterial({
    color: 0x7effb5,
    transparent: true,
    opacity: 0.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const arcLine = new THREE.Line(arcGeo, arcMat);
  arcLine.renderOrder = 2;
  group.add(arcLine);

  // 8. Rising thermal convection shimmer plume above the exhaust tip
  const shimmerMat = new THREE.ShaderMaterial({
    vertexShader: heatShimmerVertex,
    fragmentShader: heatShimmerFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0.0 },
      uHeat: { value: 0.0 },
      uEmeraldShift: { value: 0.0 },
      uSeed: { value: (tubeIndex + 0.37) / 8.0 },
    },
  });
  const shimmerPlane = new THREE.Mesh(shared.shimmerGeo, shimmerMat);
  shimmerPlane.position.set(0, 1.54, 0);
  shimmerPlane.renderOrder = 4;
  group.add(shimmerPlane);

  const warmInnerColor = new THREE.Color(0xffbe55);
  const warmOuterColor = new THREE.Color(0xff7718);
  const emeraldInnerColor = new THREE.Color(0x5effa0);
  const emeraldOuterColor = new THREE.Color(0x14c960);
  const tmpColor = new THREE.Color();

  return {
    group,
    update(dt, elapsed, mask, surgeBoost = 0, emeraldShift = 0, arcIntensity = 0) {
      let totalHeat = 0;

      for (let i = 0; i < 7; i++) {
        const seg = segments[i];
        seg.thermal = computeFilamentThermalStep(seg.thermal, mask[i], dt);
        totalHeat += seg.thermal.heat;

        const effectiveHeat = Math.min(
          1.6,
          seg.thermal.heat + seg.thermal.overshoot + surgeBoost * 0.58
        );

        seg.coreMat.uniforms.uHeat.value = effectiveHeat;
        seg.coreMat.uniforms.uEmeraldShift.value = emeraldShift;
        seg.coreMat.uniforms.uTime.value = elapsed;

        seg.innerAuraMat.uniforms.uColor.value.lerpColors(
          warmInnerColor,
          emeraldInnerColor,
          emeraldShift
        );
        seg.innerAuraMat.uniforms.uOpacity.value = Math.min(
          0.62,
          Math.pow(effectiveHeat, 1.35) * 0.44
        );

        seg.outerAuraMat.uniforms.uColor.value.lerpColors(
          warmOuterColor,
          emeraldOuterColor,
          emeraldShift
        );
        seg.outerAuraMat.uniforms.uOpacity.value = Math.min(
          0.34,
          Math.pow(effectiveHeat, 1.45) * 0.24
        );
      }

      const avgHeat = totalHeat / 7;

      // Update inner glass back-wall reflection & meniscus & exhaust pip prism
      innerGlassMat.uniforms.uHeat.value = avgHeat;
      innerGlassMat.uniforms.uEmeraldShift.value = emeraldShift;
      innerGlassMat.uniforms.uFinale.value = Math.min(1.0, surgeBoost);

      tmpColor.lerpColors(warmInnerColor, emeraldInnerColor, emeraldShift);
      meniscusMat.color.copy(tmpColor);
      meniscusMat.opacity = 0.08 + avgHeat * 0.28 + emeraldShift * 0.26;

      pipGlowMat.color.copy(tmpColor);
      pipGlowMat.opacity = 0.10 + avgHeat * 0.36 + emeraldShift * 0.52;

      shimmerMat.uniforms.uTime.value = elapsed;
      shimmerMat.uniforms.uHeat.value = avgHeat;
      shimmerMat.uniforms.uEmeraldShift.value = emeraldShift;

      // Crackling arcane emerald arc-sparks inside glass dome during Zero Finale
      if (arcIntensity > 0.02) {
        const flashGate = Math.sin(elapsed * 53.0 + tubeIndex * 4.3) > 0.05 ? 1.0 : 0.3;
        arcMat.opacity = Math.min(0.98, arcIntensity * flashGate);
        const arr = arcGeo.attributes.position.array;
        for (let k = 0; k < 7; k++) {
          const t = k / 6;
          const x = -0.27 + t * 0.54;
          const archY = 0.68 + Math.sin(t * Math.PI) * 0.28;
          const jitterX =
            k === 0 || k === 6 ? 0 : Math.sin(elapsed * 95 + k * 7.1 + tubeIndex) * 0.05;
          const jitterY =
            k === 0 || k === 6 ? 0 : Math.cos(elapsed * 112 + k * 5.3 + tubeIndex) * 0.07;
          const jitterZ =
            k === 0 || k === 6 ? 0 : Math.sin(elapsed * 83 + k * 3.7 + tubeIndex) * 0.05;
          arr[k * 3] = x + jitterX;
          arr[k * 3 + 1] = archY + jitterY;
          arr[k * 3 + 2] = jitterZ;
        }
        arcGeo.attributes.position.needsUpdate = true;
      } else if (arcMat.opacity > 0) {
        arcMat.opacity = 0;
      }

      return avgHeat;
    },
  };
}

export function createSharedTubeAssets(maxAniso = 8) {
  const knurl = createKnurledBrassMaps(maxAniso);
  const glassMat = createOuterLiquidGlassMaterial();

  return {
    socketGeo: new THREE.CylinderGeometry(0.41, 0.44, 0.32, 36, 1, false),
    flangeGeo: new THREE.CylinderGeometry(0.455, 0.475, 0.055, 36),
    ringGeo: new THREE.TorusGeometry(0.422, 0.02, 14, 36),
    waferGeo: new THREE.CylinderGeometry(0.35, 0.35, 0.06, 28),
    micaGeo: new THREE.CylinderGeometry(0.32, 0.32, 0.014, 24),
    anodeGeo: new THREE.CylinderGeometry(
      0.27,
      0.27,
      1.18,
      20,
      1,
      true,
      -Math.PI * 0.42,
      Math.PI * 0.84
    ),
    postGeo: new THREE.CylinderGeometry(0.012, 0.012, 1.35, 8),
    innerGlassBodyGeo: new THREE.CylinderGeometry(0.356, 0.356, 1.46, 32, 1, true),
    glassBodyGeo: new THREE.CylinderGeometry(0.382, 0.382, 1.48, 40, 1, true),
    glassDomeGeo: new THREE.SphereGeometry(0.382, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2),
    tipGeo: new THREE.ConeGeometry(0.044, 0.14, 18),
    pipJewelGeo: new THREE.SphereGeometry(0.028, 12, 12),
    meniscusGeo: new THREE.TorusGeometry(0.366, 0.012, 10, 36),
    shimmerGeo: new THREE.PlaneGeometry(0.52, 0.82),

    brassMat: new THREE.MeshStandardMaterial({
      color: 0xc29852,
      metalness: 0.94,
      roughness: 0.42,
      bumpMap: knurl.bumpMap,
      bumpScale: 0.028,
      roughnessMap: knurl.roughnessMap,
    }),
    brassSmoothMat: new THREE.MeshStandardMaterial({
      color: 0xc8a05a,
      metalness: 0.95,
      roughness: 0.22,
    }),
    copperMat: new THREE.MeshStandardMaterial({
      color: 0xa6693d,
      metalness: 0.93,
      roughness: 0.24,
    }),
    ceramicMat: new THREE.MeshStandardMaterial({
      color: 0x131614,
      metalness: 0.06,
      roughness: 0.92,
    }),
    micaMat: new THREE.MeshPhysicalMaterial({
      color: 0x3b4840,
      transparent: true,
      opacity: 0.30,
      roughness: 0.4,
      metalness: 0.1,
      depthWrite: false,
    }),
    anodeMat: new THREE.MeshBasicMaterial({
      map: createAnodeMeshTexture(maxAniso),
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    molyMat: new THREE.MeshStandardMaterial({
      color: 0x5c6660,
      metalness: 0.92,
      roughness: 0.28,
    }),
    leadWireMat: new THREE.LineBasicMaterial({
      color: 0x6c7870,
      transparent: true,
      opacity: 0.26,
    }),
    glassMat,
    updateGlassUniforms(avgHeat, emeraldShift, finaleStrength) {
      const u = glassMat.userData.customUniforms;
      if (!u) return;
      u.uGlassHeat.value = avgHeat;
      u.uGlassEmerald.value = emeraldShift;
      u.uGlassFinale.value = finaleStrength;
    },
  };
}
