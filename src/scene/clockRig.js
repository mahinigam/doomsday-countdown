import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { createHalogenTube, createSharedTubeAssets } from "./halogenTube.js";
import { createDoomsdaySmoke } from "./smokeShader.js";
import { createAtmosphere } from "./atmosphere.js";
import { createPostprocessing } from "./postprocessing.js";

const TUBE_X_POSITIONS = [
  -4.45, -3.45, // DD
  -1.85, -0.85, // HH
  0.85, 1.85,   // MM
  3.45, 4.45,   // SS
];

const COLON_X_POSITIONS = [-2.65, 0.0, 2.65];

function createEtchedPlateTexture(text, width = 512, height = 128) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");

  ctx.fillStyle = "#0e1210";
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = "rgba(212, 175, 55, 0.72)";
  ctx.lineWidth = 4;
  ctx.strokeRect(8, 8, width - 16, height - 16);

  const grad = ctx.createLinearGradient(0, height * 0.2, 0, height * 0.8);
  grad.addColorStop(0, "#FCE39A");
  grad.addColorStop(0.5, "#E2B94F");
  grad.addColorStop(1, "#A88224");
  ctx.fillStyle = grad;
  ctx.font = '700 46px "Cinzel", Georgia, ui-serif, serif';
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(text, width / 2, height / 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildChassis(scene) {
  const chassisGroup = new THREE.Group();

  const gunmetalMat = new THREE.MeshStandardMaterial({
    color: 0x131815,
    metalness: 0.88,
    roughness: 0.34,
  });

  const chamferMat = new THREE.MeshStandardMaterial({
    color: 0x1c221f,
    metalness: 0.86,
    roughness: 0.36,
  });

  // Main monolith deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.64, 2.35), gunmetalMat);
  deck.position.set(0, -1.36, 0);
  chassisGroup.add(deck);

  // Upper beveled plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.1, 0.16, 1.92), chamferMat);
  plinth.position.set(0, -0.98, 0);
  chassisGroup.add(plinth);

  // Grand stepped ceremonial base + inlaid brass trim
  const stepBase = new THREE.Mesh(new THREE.BoxGeometry(11.6, 0.22, 2.95), chamferMat);
  stepBase.position.set(0, -1.66, 0);
  chassisGroup.add(stepBase);

  const brassTrim = new THREE.Mesh(
    new THREE.BoxGeometry(11.64, 0.035, 2.99),
    new THREE.MeshStandardMaterial({ color: 0x9c7a40, metalness: 0.92, roughness: 0.3 })
  );
  brassTrim.position.set(0, -1.56, 0);
  chassisGroup.add(brassTrim);

  // Reflective dark obsidian workbench surface underneath
  const tableMat = new THREE.MeshStandardMaterial({
    color: 0x050a07,
    metalness: 0.72,
    roughness: 0.24,
  });
  const table = new THREE.Mesh(new THREE.PlaneGeometry(46, 26), tableMat);
  table.rotation.x = -Math.PI / 2;
  table.position.set(0, -1.78, 0);
  chassisGroup.add(table);

  // Braided copper/bronze power conduits snaking between tube pairs
  const conduitMat = new THREE.MeshStandardMaterial({
    color: 0x7c5333,
    metalness: 0.85,
    roughness: 0.42,
  });
  for (const cx of COLON_X_POSITIONS) {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(cx - 0.55, -0.90, 0.55),
      new THREE.Vector3(cx - 0.2, -0.87, 0.72),
      new THREE.Vector3(cx + 0.2, -0.87, 0.72),
      new THREE.Vector3(cx + 0.55, -0.90, 0.55),
    ]);
    const conduit = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, 0.028, 8, false), conduitMat);
    chassisGroup.add(conduit);
  }

  // Hex mounting bolts
  const boltGeo = new THREE.CylinderGeometry(0.065, 0.065, 0.06, 6);
  const boltMat = new THREE.MeshStandardMaterial({
    color: 0x79857e,
    metalness: 0.92,
    roughness: 0.25,
  });
  for (const bx of [-4.85, 0, 4.85]) {
    for (const bz of [-0.82, 0.82]) {
      const bolt = new THREE.Mesh(boltGeo, boltMat);
      bolt.position.set(bx, -0.89, bz);
      chassisGroup.add(bolt);
    }
  }

  // Center "Its time for Doom" premium gold plaque on front deck
  const targetTex = createEtchedPlateTexture("Its time for Doom", 768, 112);
  const targetMat = new THREE.MeshStandardMaterial({
    map: targetTex,
    metalness: 0.52,
    roughness: 0.34,
    emissive: new THREE.Color(0x3a2b08),
    emissiveMap: targetTex,
    emissiveIntensity: 0.45,
  });
  const targetPlate = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.42), targetMat);
  targetPlate.position.set(0, -1.32, 1.185);
  chassisGroup.add(targetPlate);

  scene.add(chassisGroup);
  return chassisGroup;
}

export function createClockRig(canvas) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x030a06);
  scene.fog = new THREE.FogExp2(0x05140c, 0.042);

  // Procedural PMREM environment for realistic borosilicate glass refraction & metal reflections
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environment = envTex;
  scene.environmentIntensity = 0.28;

  const camera = new THREE.PerspectiveCamera(
    36,
    window.innerWidth / window.innerHeight,
    0.1,
    100
  );
  const baseCamPos = new THREE.Vector3(0, 0.22, 12.6);
  camera.position.copy(baseCamPos);
  camera.lookAt(0, 0.02, 0);

  // Soft atmospheric lighting (no harsh specular pinholes)
  const ambient = new THREE.AmbientLight(0x0e3320, 0.85);
  scene.add(ambient);

  const emeraldBack = new THREE.DirectionalLight(0x2ce67a, 2.2);
  emeraldBack.position.set(0, 4.0, -7.0);
  scene.add(emeraldBack);

  const keyFill = new THREE.DirectionalLight(0x9ee6be, 0.55);
  keyFill.position.set(-4, 5, 6);
  scene.add(keyFill);

  // Pair warm point lights (4 pairs)
  const pairLights = [-3.95, -1.35, 1.35, 3.95].map((x) => {
    const light = new THREE.PointLight(0xffa94d, 1.3, 6.0, 1.8);
    light.position.set(x, 0.15, 0.85);
    scene.add(light);
    return light;
  });

  buildChassis(scene);

  const sharedAssets = createSharedTubeAssets();
  const tubes = TUBE_X_POSITIONS.map((x, idx) => {
    const tube = createHalogenTube(new THREE.Vector3(x, -0.05, 0), sharedAssets, idx);
    scene.add(tube.group);
    return tube;
  });

  // 3 pairs of miniature halogen colon bulbs
  const colonBulbs = [];
  const bulbGeo = new THREE.SphereGeometry(0.05, 16, 16);
  for (const cx of COLON_X_POSITIONS) {
    for (const cy of [0.22, -0.22]) {
      const mat = new THREE.MeshStandardMaterial({
        color: 0x2a1c10,
        emissive: new THREE.Color(0xffaa44),
        emissiveIntensity: 0.1,
        roughness: 0.28,
      });
      const mesh = new THREE.Mesh(bulbGeo, mat);
      mesh.position.set(cx, cy, 0.05);
      scene.add(mesh);
      colonBulbs.push(mat);
    }
  }

  const smoke = createDoomsdaySmoke();
  scene.add(smoke.group);

  const atmosphere = createAtmosphere();
  scene.add(atmosphere.group);

  const post = createPostprocessing(renderer, scene, camera);

  let targetMasks = Array.from({ length: 8 }, () => [true, true, true, true, true, true, false]);
  let colonTarget = 1.0;
  let isZero = false;
  let finaleSurge = 0.0;
  let destructProgress = 0.0;
  const targetParallax = { x: 0, y: 0 };
  const currentParallax = { x: 0, y: 0 };

  function onResize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    const aspectScale = w / h < 1.65 ? 1.65 / (w / h) : 1.0;
    baseCamPos.z = Math.min(20.8, 12.6 * Math.pow(aspectScale, 0.9));
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    post.resize(w, h);
  }
  onResize();
  window.addEventListener("resize", onResize);

  return {
    setClockState(state) {
      if (Array.isArray(state.masks) && state.masks.length === 8) {
        targetMasks = state.masks;
      }
      colonTarget = state.colonOn ? 1.0 : 0.12;
      if (state.isZero && !isZero) {
        finaleSurge = 1.4;
        destructProgress = 0.0;
      } else if (!state.isZero && isZero) {
        finaleSurge = 0.0;
        destructProgress = 0.0;
      }
      isZero = Boolean(state.isZero);
    },
    setParallax(x, y) {
      targetParallax.x = THREE.MathUtils.clamp(x, -1, 1);
      targetParallax.y = THREE.MathUtils.clamp(y, -1, 1);
    },
    render(dt, elapsed) {
      const damp = 1 - Math.exp(-dt * 5.5);
      currentParallax.x += (targetParallax.x - currentParallax.x) * damp;
      currentParallax.y += (targetParallax.y - currentParallax.y) * damp;

      camera.position.x = baseCamPos.x + currentParallax.x * 1.05;
      camera.position.y = baseCamPos.y + currentParallax.y * 0.52;
      camera.position.z = baseCamPos.z;
      camera.lookAt(0, 0.02, 0);

      if (isZero) {
        destructProgress = Math.min(1.0, destructProgress + dt / 4.5);
      }
      if (finaleSurge > 0) {
        finaleSurge = Math.max(0, finaleSurge - dt * 0.35);
      }

      // Visual overload flicker -> burnout into smoldering darkness
      const overloadFlicker =
        isZero && destructProgress < 0.48
          ? 0.5 + 0.8 * Math.abs(Math.sin(elapsed * 42.0))
          : 0.0;
      const burnout =
        isZero && destructProgress >= 0.48
          ? Math.max(0.0, 1.0 - (destructProgress - 0.48) / 0.38)
          : 1.0;

      const tubeHeats = tubes.map((tube, idx) =>
        tube.update(
          dt,
          elapsed,
          burnout <= 0.02 ? [false, false, false, false, false, false, false] : targetMasks[idx],
          finaleSurge + overloadFlicker
        )
      );

      for (let p = 0; p < 4; p++) {
        const avgHeat = (tubeHeats[p * 2] + tubeHeats[p * 2 + 1]) * 0.5;
        pairLights[p].intensity = (0.45 + avgHeat * 2.6 + (finaleSurge + overloadFlicker) * 1.8) * burnout;
      }

      const colonIntensity = isZero ? 3.0 * burnout : 0.25 + colonTarget * 2.4;
      for (const mat of colonBulbs) {
        mat.emissiveIntensity += (colonIntensity - mat.emissiveIntensity) * (1 - Math.exp(-dt * 14));
      }

      const finaleStrength = isZero ? 1.0 : finaleSurge;
      emeraldBack.intensity = (2.2 + finaleStrength * 2.2) * (0.35 + 0.65 * burnout);
      smoke.update(elapsed, currentParallax, finaleStrength);
      atmosphere.update(elapsed, finaleStrength);

      post.composer.render();
    },
    dispose() {
      window.removeEventListener("resize", onResize);
      pmrem.dispose();
      envTex.dispose();
      renderer.dispose();
    },
  };
}
