import * as THREE from "three";
import { createHalogenTube, createSharedTubeAssets } from "./halogenTube.js";
import { createDoomsdaySmoke } from "./smokeShader.js";
import { createAtmosphere } from "./atmosphere.js";
import { createPostprocessing } from "./postprocessing.js";
import {
  createBrushedTitaniumMaps,
  createContactShadowTexture,
  createEtchedPlateTexture,
  createStudioEnvironment,
} from "./proceduralTextures.js";
import { computeShockwaveEnvelope, computeSpringStep } from "./opticsMath.js";

const TUBE_X_POSITIONS = [
  -4.45, -3.45, // DD
  -1.85, -0.85, // HH
  0.85, 1.85,   // MM
  3.45, 4.45,   // SS
];

const PAIR_CENTERS = [
  { x: -3.95, label: "DAYS" },
  { x: -1.35, label: "HRS" },
  { x: 1.35, label: "MIN" },
  { x: 3.95, label: "SEC" },
];

const COLON_X_POSITIONS = [-2.65, 0.0, 2.65];
const TABLE_Y = -1.78;

/**
 * Creates a cleanly chamfered/beveled industrial slab using ExtrudeGeometry.
 */
function createBeveledSlab(width, height, depth, bevel = 0.055) {
  const hw = width * 0.5 - bevel;
  const hh = height * 0.5 - bevel;
  const r = Math.min(0.06, bevel * 1.1);

  const shape = new THREE.Shape();
  shape.moveTo(-hw + r, -hh);
  shape.lineTo(hw - r, -hh);
  shape.quadraticCurveTo(hw, -hh, hw, -hh + r);
  shape.lineTo(hw, hh - r);
  shape.quadraticCurveTo(hw, hh, hw - r, hh);
  shape.lineTo(-hw + r, hh);
  shape.quadraticCurveTo(-hw, hh, -hw, hh - r);
  shape.lineTo(-hw, -hh + r);
  shape.quadraticCurveTo(-hw, -hh, -hw + r, -hh);

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.02, depth - bevel * 2),
    bevelEnabled: true,
    bevelSegments: 3,
    steps: 1,
    bevelSize: bevel,
    bevelThickness: bevel,
  });
  geo.center();
  return geo;
}

// Real-time blurred planar reflection shader for the dark obsidian workbench
const obsidianTableVertex = /* glsl */ `
  varying vec3 vWorldPos;
  varying vec2 vUv;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const obsidianTableFragment = /* glsl */ `
  precision highp float;

  varying vec3 vWorldPos;
  varying vec2 vUv;

  uniform sampler2D uReflectionMap;
  uniform mat4 uMirrorMatrix;
  uniform vec3 uCamPos;
  uniform float uTime;
  uniform float uFinale;
  uniform float uTickPulse;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float vnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  void main() {
    // Project world point on desk into mirrored virtual camera clip space
    vec4 mirrorClip = uMirrorMatrix * vec4(vWorldPos, 1.0);
    vec2 refUv = (mirrorClip.xy / max(0.0001, mirrorClip.w)) * 0.5 + 0.5;

    // Subtle obsidian stone micro-veining perturbation
    float vein1 = vnoise(vWorldPos.xz * 1.45);
    float vein2 = vnoise(vWorldPos.xz * 3.8 + vec2(vein1 * 1.4, -vein1 * 1.2));
    float stoneRough = mix(0.65, 1.35, vein2);

    // Anisotropic vertical soft blur (9 taps) mimicking dark wet-honed obsidian reflection
    vec2 jitter = (vec2(vein1, vein2) - 0.5) * 0.0028;
    vec3 refl = vec3(0.0);
    float totalW = 0.0;
    for (int ix = -1; ix <= 1; ix++) {
      for (int iy = -1; iy <= 1; iy++) {
        vec2 off = vec2(float(ix) * 0.0022, float(iy) * 0.0085) * stoneRough;
        vec2 sampleUv = clamp(refUv + off + jitter, vec2(0.002), vec2(0.998));
        float w = (ix == 0 && iy == 0) ? 2.6 : 1.0;
        refl += texture2D(uReflectionMap, sampleUv).rgb * w;
        totalW += w;
      }
    }
    refl /= totalW;

    // Mask out out-of-bounds UVs cleanly
    float inBounds = step(0.0, refUv.x) * step(refUv.x, 1.0) * step(0.0, refUv.y) * step(refUv.y, 1.0);
    refl *= inBounds;

    // Grazing Fresnel reflection falloff
    vec3 viewDir = normalize(uCamPos - vWorldPos);
    float ndotv = clamp(viewDir.y, 0.0, 1.0);
    float fresnel = 0.34 + 0.58 * pow(1.0 - ndotv, 1.85);

    // Wide radial fade so foreground desk cleanly displays all 8 reflected glowing halogen tubes
    float radialDist = length(vWorldPos.xz * vec2(0.058, 0.072));
    float radialFade = 1.0 - smoothstep(0.45, 1.38, radialDist);

    // Base dark honed obsidian stone tone
    vec3 voidCol = vec3(0.011, 0.036, 0.022);
    vec3 stoneBase = mix(vec3(0.010, 0.024, 0.016), vec3(0.022, 0.048, 0.034), vein2 * 0.55);

    // Warm halogen / finale emerald bounce pool across foreground obsidian surface
    float frontPool = exp(-length((vWorldPos.xz - vec2(0.0, 2.4)) * vec2(0.16, 0.32)) * 1.25);
    vec3 poolTint = mix(vec3(0.36, 0.18, 0.05), vec3(0.06, 0.38, 0.18), uFinale * 0.85);
    stoneBase += poolTint * frontPool * (0.26 + 0.08 * uTickPulse);

    // Blend obsidian base with vivid anisotropic planar reflection
    float reflStrength = fresnel * (0.58 + 0.24 * (1.0 - vein2)) * radialFade;
    vec3 col = mix(voidCol, stoneBase + refl * reflStrength * 1.45, radialFade);

    gl_FragColor = vec4(col, 1.0);
  }
`;

function buildChassis(scene, maxAniso, glassMat) {
  const chassisGroup = new THREE.Group();
  const titanium = createBrushedTitaniumMaps(maxAniso);

  // Anisotropic brushed gunmetal titanium monolith material
  const gunmetalMat = new THREE.MeshPhysicalMaterial({
    color: 0x151b18,
    metalness: 0.90,
    roughness: 0.34,
    bumpMap: titanium.bumpMap,
    bumpScale: 0.012,
    roughnessMap: titanium.roughnessMap,
    anisotropy: 0.72,
    clearcoat: 0.18,
    clearcoatRoughness: 0.42,
  });

  const chamferMat = new THREE.MeshPhysicalMaterial({
    color: 0x161c19,
    metalness: 0.82,
    roughness: 0.44,
    bumpMap: titanium.bumpMap,
    bumpScale: 0.008,
    roughnessMap: titanium.roughnessMap,
    anisotropy: 0.45,
  });

  const brassTrimMat = new THREE.MeshStandardMaterial({
    color: 0xb68f48,
    metalness: 0.94,
    roughness: 0.24,
  });

  // Main beveled monolith deck (chamfered edges catch emerald & amber glints)
  const deck = new THREE.Mesh(createBeveledSlab(10.65, 0.62, 2.38, 0.065), gunmetalMat);
  deck.position.set(0, -1.35, 0);
  chassisGroup.add(deck);

  // Upper beveled plinth
  const plinth = new THREE.Mesh(createBeveledSlab(10.12, 0.18, 1.94, 0.038), chamferMat);
  plinth.position.set(0, -0.98, 0);
  chassisGroup.add(plinth);

  // Grand stepped ceremonial base (bottom sits at -1.77, cleanly above TABLE_Y = -1.78)
  const stepBase = new THREE.Mesh(createBeveledSlab(11.18, 0.22, 2.74, 0.045), chamferMat);
  stepBase.position.set(0, -1.66, 0);
  chassisGroup.add(stepBase);

  // Inlaid machined brass trim bar around stepped base
  const brassTrim = new THREE.Mesh(createBeveledSlab(11.24, 0.042, 2.79, 0.01), brassTrimMat);
  brassTrim.position.set(0, -1.555, 0);
  chassisGroup.add(brassTrim);

  // Arcane emerald seam vein running along the upper recess between plinth and main deck
  // (subtle accent during countdown, ignites & smolders during Zero Finale!)
  const seamMat = new THREE.MeshStandardMaterial({
    color: 0x0a2e1a,
    emissive: new THREE.Color(0x2ce67a),
    emissiveIntensity: 0.22,
    metalness: 0.4,
    roughness: 0.25,
    toneMapped: false,
  });
  const seamStrip = new THREE.Mesh(new THREE.BoxGeometry(10.35, 0.022, 2.16), seamMat);
  seamStrip.position.set(0, -1.06, 0);
  chassisGroup.add(seamStrip);

  // Braided copper/bronze power conduits snaking between tube pairs
  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x8d5c36,
    emissive: new THREE.Color(0xff9234),
    emissiveIntensity: 0.02,
    metalness: 0.88,
    roughness: 0.34,
  });
  for (const cx of COLON_X_POSITIONS) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 0.56, -0.90, 0.56),
      new THREE.Vector3(cx - 0.20, -0.865, 0.74),
      new THREE.Vector3(cx + 0.20, -0.865, 0.74),
      new THREE.Vector3(cx + 0.56, -0.90, 0.56),
    ]);
    const conduit = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 18, 0.03, 10, false),
      conduitMat
    );
    chassisGroup.add(conduit);
  }

  // Hex mounting bolts with machined washers
  const boltGeo = new THREE.CylinderGeometry(0.068, 0.068, 0.06, 6);
  const washerGeo = new THREE.CylinderGeometry(0.095, 0.095, 0.018, 16);
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x849189,
    metalness: 0.94,
    roughness: 0.22,
  });
  for (const bx of [-4.86, 0, 4.86]) {
    for (const bz of [-0.82, 0.82]) {
      const washer = new THREE.Mesh(washerGeo, brassTrimMat);
      washer.position.set(bx, -0.895, bz);
      chassisGroup.add(washer);

      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(bx, -0.87, bz);
      chassisGroup.add(bolt);
    }
  }

  // 4 Etched brass unit micro-plates (DAYS, HRS, MIN, SEC) inlaid below each tube pair
  for (const pair of PAIR_CENTERS) {
    const unitTex = createEtchedPlateTexture(pair.label, 256, 72, 34, maxAniso, {
      fontFamily: '"Michroma", ui-sans-serif, sans-serif',
      border: true,
      letterSpacing: 6,
    });
    const unitMat = new THREE.MeshStandardMaterial({
      map: unitTex,
      metalness: 0.62,
      roughness: 0.30,
      emissive: new THREE.Color(0x3a2a0a),
      emissiveMap: unitTex,
      emissiveIntensity: 0.32,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    const unitPlate = new THREE.Mesh(new THREE.PlaneGeometry(1.16, 0.22), unitMat);
    unitPlate.position.set(pair.x, -0.975, 0.975);
    unitPlate.rotation.x = -0.14;
    chassisGroup.add(unitPlate);
  }

  // Center "Its time for Doom" etched gold plaque on front deck
  const targetTex = createEtchedPlateTexture("Its time for Doom", 768, 112, 44, maxAniso);
  const targetMat = new THREE.MeshStandardMaterial({
    map: targetTex,
    metalness: 0.58,
    roughness: 0.30,
    emissive: new THREE.Color(0x3a2b08),
    emissiveMap: targetTex,
    emissiveIntensity: 0.46,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const targetPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.85, 0.44), targetMat);
  targetPlate.position.set(0, -1.34, 1.196);
  chassisGroup.add(targetPlate);

  // 3 Miniature Liquid-Glass Colon Vials (tiny brass socket + dual vertical electrodes + glass dome)
  const colonElectrodes = [];
  const vialSocketGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.18, 20);
  const vialGlassGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.72, 20, 1, true);
  const vialDomeGeo = new THREE.SphereGeometry(0.098, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  const electrodeGeo = new THREE.CapsuleGeometry(0.022, 0.06, 6, 10);
  const leadGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.54, 6);
  const leadMat = new THREE.MeshStandardMaterial({ color: 0x626b66, metalness: 0.9, roughness: 0.3 });

  for (const cx of COLON_X_POSITIONS) {
    const vialGroup = new THREE.Group();
    vialGroup.position.set(cx, -0.45, 0.04);

    const sock = new THREE.Mesh(vialSocketGeo, brassTrimMat);
    sock.position.y = -0.40;
    vialGroup.add(sock);

    // Internal electrode support rods
    for (const rx of [-0.032, 0.032]) {
      const rod = new THREE.Mesh(leadGeo, leadMat);
      rod.position.set(rx, -0.05, -0.01);
      vialGroup.add(rod);
    }

    // Upper and lower glowing halogen colon beads
    for (const cy of [0.18, -0.14]) {
      const eMat = new THREE.MeshStandardMaterial({
        color: 0x24170c,
        emissive: new THREE.Color(0xffb44c),
        emissiveIntensity: 0.15,
        roughness: 0.24,
        toneMapped: false,
      });
      const bead = new THREE.Mesh(electrodeGeo, eMat);
      bead.position.set(0, cy, 0.01);
      vialGroup.add(bead);
      colonElectrodes.push(eMat);
    }

    // Miniature borosilicate glass enclosure
    const vBody = new THREE.Mesh(vialGlassGeo, glassMat);
    vBody.position.y = 0.02;
    vBody.renderOrder = 3;
    vialGroup.add(vBody);

    const vDome = new THREE.Mesh(vialDomeGeo, glassMat);
    vDome.position.y = 0.38;
    vDome.renderOrder = 3;
    vialGroup.add(vDome);

    chassisGroup.add(vialGroup);
  }

  // Contact shadow grounding plane beneath the stepped monolith base
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: createContactShadowTexture(),
    transparent: true,
    opacity: 0.72,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(13.8, 4.8), contactShadowMat);
  contactShadow.rotation.x = -Math.PI / 2;
  contactShadow.position.set(0, TABLE_Y + 0.014, 0);
  contactShadow.renderOrder = 1;
  chassisGroup.add(contactShadow);

  scene.add(chassisGroup);
  return {
    chassisGroup,
    seamMat,
    conduitMat,
    colonElectrodes,
    contactShadow,
  };
}

export function createClockRig(canvas, options = {}) {
  const { isSoftwareGl = false, onPhaseChange = null } = options;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !isSoftwareGl,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;

  const maxAniso = isSoftwareGl ? 1 : Math.min(16, renderer.capabilities.getMaxAnisotropy());

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030a06);
  scene.fog = new THREE.FogExp2(0x04120a, 0.039);

  // Bespoke watch-studio PMREM environment with tall vertical light-former softboxes
  const envRT = createStudioEnvironment(renderer);
  scene.environment = envRT.texture;
  scene.environmentIntensity = 0.62;

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  const baseCamPos = new THREE.Vector3(0, 0.28, 12.7);
  camera.position.copy(baseCamPos);
  const lookTarget = new THREE.Vector3(0, -0.02, 0);
  camera.lookAt(lookTarget);

  // Balanced cinematic warm/cool + viridian rim lighting rig
  const hemiLight = new THREE.HemisphereLight(0x88e6b4, 0x160e07, 0.55);
  scene.add(hemiLight);

  const emeraldBack = new THREE.DirectionalLight(0x2ce67a, 2.5);
  emeraldBack.position.set(0, 4.4, -7.2);
  scene.add(emeraldBack);

  const keyFill = new THREE.DirectionalLight(0xc2f2d8, 0.68);
  keyFill.position.set(-4.5, 5.5, 6.2);
  scene.add(keyFill);

  const warmRim = new THREE.DirectionalLight(0xffbe68, 0.45);
  warmRim.position.set(5.2, 3.2, 4.5);
  scene.add(warmRim);

  // 4 warm halogen pair point lights
  const pairLights = PAIR_CENTERS.map((p) => {
    const light = new THREE.PointLight(0xffa94d, 1.4, 6.5, 1.75);
    light.position.set(p.x, 0.16, 0.88);
    scene.add(light);
    return light;
  });

  const sharedAssets = createSharedTubeAssets(maxAniso);
  const { seamMat, conduitMat, colonElectrodes, contactShadow } = buildChassis(
    scene,
    maxAniso,
    sharedAssets.glassMat
  );

  const tubes = TUBE_X_POSITIONS.map((x, idx) => {
    const tube = createHalogenTube(new THREE.Vector3(x, -0.05, 0), sharedAssets, idx);
    scene.add(tube.group);
    return tube;
  });

  // Real-time blurred planar reflection workbench surface (y = TABLE_Y)
  const refW = isSoftwareGl ? 256 : 512;
  const refH = isSoftwareGl ? 128 : 256;
  const reflectionTarget = new THREE.WebGLRenderTarget(refW, refH, {
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
  });
  const mirrorCamera = camera.clone();
  const mirrorMatrix = new THREE.Matrix4();

  const tableMat = new THREE.ShaderMaterial({
    vertexShader: obsidianTableVertex,
    fragmentShader: obsidianTableFragment,
    uniforms: {
      uReflectionMap: { value: reflectionTarget.texture },
      uMirrorMatrix: { value: mirrorMatrix },
      uCamPos: { value: new THREE.Vector3() },
      uTime: { value: 0 },
      uFinale: { value: 0 },
      uTickPulse: { value: 0 },
    },
  });
  const tableMesh = new THREE.Mesh(new THREE.PlaneGeometry(46, 26), tableMat);
  tableMesh.rotation.x = -Math.PI / 2;
  tableMesh.position.set(0, TABLE_Y, 0);
  scene.add(tableMesh);

  const smoke = createDoomsdaySmoke();
  scene.add(smoke.group);

  const atmosphere = createAtmosphere();
  scene.add(atmosphere.group);

  const post = createPostprocessing(renderer, scene, camera, isSoftwareGl);

  // Interactive drag-to-tilt camera inspection state (smooth spring return on release)
  let isDragging = false;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragTargetYaw = 0;
  let dragTargetPitch = 0;
  let dragYaw = 0;
  let dragYawVel = 0;
  let dragPitch = 0;
  let dragPitchVel = 0;

  const onPointerDown = (ev) => {
    if (ev.button !== 0) return;
    isDragging = true;
    dragStartX = ev.clientX;
    dragStartY = ev.clientY;
    canvas.setPointerCapture?.(ev.pointerId);
    canvas.style.cursor = "grabbing";
  };

  const onPointerMove = (ev) => {
    if (!isDragging) return;
    const dx = (ev.clientX - dragStartX) / Math.max(1, window.innerWidth);
    const dy = (ev.clientY - dragStartY) / Math.max(1, window.innerHeight);
    dragTargetYaw = THREE.MathUtils.clamp(-dx * 1.45, -0.46, 0.46);
    dragTargetPitch = THREE.MathUtils.clamp(dy * 0.72, -0.22, 0.25);
  };

  const endDrag = () => {
    if (!isDragging) return;
    isDragging = false;
    dragTargetYaw = 0;
    dragTargetPitch = 0;
    canvas.style.cursor = "grab";
  };

  canvas.style.cursor = "grab";
  canvas.addEventListener("pointerdown", onPointerDown);
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", endDrag);
  window.addEventListener("pointercancel", endDrag);

  // Pre-allocated scratch helpers (zero GC in render loop)
  const warmLightCol = new THREE.Color(0xffa94d);
  const emeraldLightCol = new THREE.Color(0x2ce67a);
  const warmColonCol = new THREE.Color(0xffb44c);
  const tmpColor = new THREE.Color();

  let targetMasks = Array.from({ length: 8 }, () => [true, true, true, true, true, true, false]);
  let colonTarget = 1.0;
  let isZero = false;
  let isPreviewMode = false;
  let finaleSurge = 0.0;
  let finaleElapsed = 0.0;
  let destructProgress = 0.0;
  let tickPulse = 0.0;
  let lastReportedPhase = "";
  let frameCounter = 0;
  const targetParallax = { x: 0, y: 0 };
  const currentParallax = { x: 0, y: 0 };

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const aspect = w / Math.max(1, h);
    camera.aspect = aspect;
    const fovRad = THREE.MathUtils.degToRad(camera.fov * 0.5);
    const fitZ = 5.95 / (Math.tan(fovRad) * aspect);
    baseCamPos.z = Math.min(44.0, Math.max(12.7, fitZ));
    if (scene.fog) {
      scene.fog.density = 0.039 * (12.7 / baseCamPos.z);
    }
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.resize(w, h);
  }
  onResize();
  window.addEventListener("resize", onResize);

  function updatePlanarReflection() {
    mirrorCamera.fov = camera.fov;
    mirrorCamera.aspect = camera.aspect;
    mirrorCamera.near = camera.near;
    mirrorCamera.far = camera.far;
    mirrorCamera.position.set(camera.position.x, 2 * TABLE_Y - camera.position.y, camera.position.z);
    mirrorCamera.up.set(0, 1, 0);
    mirrorCamera.lookAt(lookTarget.x, 2 * TABLE_Y - lookTarget.y, lookTarget.z);
    mirrorCamera.updateMatrixWorld();
    mirrorCamera.updateProjectionMatrix();

    mirrorMatrix.multiplyMatrices(mirrorCamera.projectionMatrix, mirrorCamera.matrixWorldInverse);

    tableMesh.visible = false;
    contactShadow.visible = false;

    const prevTarget = renderer.getRenderTarget();
    renderer.setRenderTarget(reflectionTarget);
    renderer.clear();
    renderer.render(scene, mirrorCamera);
    renderer.setRenderTarget(prevTarget);

    tableMesh.visible = true;
    contactShadow.visible = true;
  }

  return {
    renderer,
    setClockState(state) {
      if (Array.isArray(state.masks) && state.masks.length === 8) {
        targetMasks = state.masks;
      }
      colonTarget = state.colonOn ? 1.0 : 0.14;
      isPreviewMode = Boolean(state.isPreview);

      if (state.isZero && !isZero) {
        finaleSurge = 1.6;
        finaleElapsed = 0.001;
        destructProgress = 0.0;
      } else if (!state.isZero && isZero) {
        finaleSurge = 0.0;
        finaleElapsed = 0.0;
        destructProgress = 0.0;
      }
      isZero = Boolean(state.isZero);
    },
    setParallax(x, y) {
      targetParallax.x = THREE.MathUtils.clamp(x, -1, 1);
      targetParallax.y = THREE.MathUtils.clamp(y, -1, 1);
    },
    triggerTickPulse() {
      tickPulse = 1.0;
    },
    render(dt, elapsed) {
      frameCounter += 1;

      const damp = 1 - Math.exp(-dt * 5.5);
      currentParallax.x += (targetParallax.x - currentParallax.x) * damp;
      currentParallax.y += (targetParallax.y - currentParallax.y) * damp;

      // Smooth spring kinematics for drag-to-tilt inspection
      const stiffness = isDragging ? 95.0 : 42.0;
      const damping = isDragging ? 14.0 : 7.5;
      const yawStep = computeSpringStep(dragYaw, dragTargetYaw, dragYawVel, stiffness, damping, dt);
      dragYaw = yawStep.value;
      dragYawVel = yawStep.velocity;
      const pitchStep = computeSpringStep(
        dragPitch,
        dragTargetPitch,
        dragPitchVel,
        stiffness,
        damping,
        dt
      );
      dragPitch = pitchStep.value;
      dragPitchVel = pitchStep.velocity;

      // Subtle organic idle gimbal breathing
      const breathX = Math.sin(elapsed * 0.42) * 0.11;
      const breathY = Math.cos(elapsed * 0.31) * 0.055;

      // Orbit-style camera positioning combining parallax, drag-to-tilt, and breathing
      const radius = baseCamPos.z;
      const yaw = dragYaw + currentParallax.x * 0.088;
      const pitch = dragPitch + currentParallax.y * 0.042;
      camera.position.x = Math.sin(yaw) * radius + breathX;
      camera.position.z = Math.cos(yaw) * radius;
      camera.position.y = baseCamPos.y + Math.sin(pitch) * radius * 0.72 + breathY;
      camera.lookAt(lookTarget);

      // Decay 1-second escapement visual heartbeat pulse
      tickPulse *= Math.exp(-dt * 7.5);
      if (tickPulse < 0.002) tickPulse = 0.0;

      // Zero Finale Choreography:
      // 0..1.7s -> arcane emerald plasma superheat + radial shockwave + dome arc-sparks
      // 1.7..4.6s -> controlled smolder settle leaving emerald monolith veins & vault alive
      if (isZero) {
        finaleElapsed += dt;
        destructProgress = Math.min(1.0, destructProgress + dt / 4.8);
      }
      if (finaleSurge > 0) {
        finaleSurge = Math.max(0, finaleSurge - dt * 0.32);
      }

      const shockwave = isZero
        ? computeShockwaveEnvelope(finaleElapsed)
        : { radius: 0.0, strength: 0.0 };

      const emeraldShift = isZero ? Math.min(1.0, finaleElapsed / 0.48) : 0.0;
      const arcIntensity =
        isZero && destructProgress < 0.65
          ? Math.min(1.0, finaleElapsed * 2.2) * (1.0 - Math.max(0, (destructProgress - 0.42) / 0.23))
          : 0.0;

      const overloadFlicker =
        isZero && destructProgress < 0.48
          ? 0.42 + 0.72 * Math.abs(Math.sin(elapsed * 38.0))
          : 0.0;
      const burnout =
        isZero && destructProgress >= 0.48
          ? Math.max(0.18, 1.0 - (destructProgress - 0.48) / 0.44)
          : 1.0;

      // Report high-level visual phase to DOM/Liquid Glass HUD
      const phase = isZero
        ? destructProgress >= 0.56
          ? "smolder"
          : "finale"
        : isPreviewMode
          ? "preview"
          : "live";
      if (phase !== lastReportedPhase) {
        lastReportedPhase = phase;
        if (onPhaseChange) onPhaseChange(phase);
      }

      // Update all 8 halogen tubes
      let globalHeatSum = 0;
      const tubeHeats = tubes.map((tube, idx) => {
        const h = tube.update(
          dt,
          elapsed,
          burnout <= 0.22
            ? [false, false, false, false, false, false, false]
            : targetMasks[idx],
          finaleSurge + overloadFlicker,
          emeraldShift,
          arcIntensity
        );
        globalHeatSum += h;
        return h;
      });
      const avgGlobalHeat = globalHeatSum / 8;

      const finaleStrength = isZero ? Math.max(0.55, 1.0 * burnout + 0.35) : finaleSurge;
      sharedAssets.updateGlassUniforms(avgGlobalHeat, emeraldShift, finaleStrength);

      // Update pair point lights (warm halogen transitioning to emerald during Zero Finale)
      tmpColor.lerpColors(warmLightCol, emeraldLightCol, emeraldShift);
      for (let p = 0; p < 4; p++) {
        const avgHeat = (tubeHeats[p * 2] + tubeHeats[p * 2 + 1]) * 0.5;
        pairLights[p].color.copy(tmpColor);
        pairLights[p].intensity =
          (0.50 + avgHeat * 2.75 + (finaleSurge + overloadFlicker) * 1.85 + tickPulse * 0.28) *
          burnout;
      }

      // Update miniature glass colon vial electrodes
      const colonIntensity = isZero
        ? (3.2 + overloadFlicker) * burnout
        : 0.22 + colonTarget * 2.55 + tickPulse * 0.85;
      tmpColor.lerpColors(warmColonCol, emeraldLightCol, emeraldShift);
      for (const mat of colonElectrodes) {
        mat.emissive.copy(tmpColor);
        mat.emissiveIntensity +=
          (colonIntensity - mat.emissiveIntensity) * (1 - Math.exp(-dt * 15));
      }

      // 1-second current specular pulse rippling across copper conduits & emerald monolith seam
      conduitMat.emissive.lerpColors(warmLightCol, emeraldLightCol, emeraldShift);
      conduitMat.emissiveIntensity = 0.02 + tickPulse * 0.34 + finaleStrength * 0.26;
      seamMat.emissiveIntensity =
        0.22 + tickPulse * 0.28 + (isZero ? 2.4 + Math.sin(elapsed * 3.2) * 0.45 : 0.0);

      emeraldBack.intensity = (2.5 + finaleStrength * 2.6 + tickPulse * 0.32) * (0.45 + 0.55 * burnout);

      smoke.update(elapsed, currentParallax, finaleStrength, tickPulse, shockwave);
      atmosphere.update(elapsed, finaleStrength, tickPulse, currentParallax);

      // Update real-time blurred planar reflection on obsidian workbench
      if (!isSoftwareGl || frameCounter % 2 === 1) {
        updatePlanarReflection();
      }
      tableMat.uniforms.uCamPos.value.copy(camera.position);
      tableMat.uniforms.uTime.value = elapsed;
      tableMat.uniforms.uFinale.value = finaleStrength;
      tableMat.uniforms.uTickPulse.value = tickPulse;

      post.update(elapsed, finaleStrength, shockwave);
      post.render();
    },
    dispose() {
      window.removeEventListener("resize", onResize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerup", endDrag);
      window.removeEventListener("pointercancel", endDrag);
      reflectionTarget.dispose();
      envRT.dispose();
      post.dispose();
      renderer.dispose();
    },
  };
}
