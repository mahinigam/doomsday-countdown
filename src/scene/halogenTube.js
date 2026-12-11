import * as THREE from "three";

const COOL_AMBER = new THREE.Color(0xff5e14);
const WARM_GOLD = new THREE.Color(0xffcb6b);
const WHITE_CORE = new THREE.Color(0xfff7e0);

const SEGMENT_LAYOUT = [
  { pos: [0, 0.54, 0.04], rotZ: Math.PI / 2, len: 0.30 },     // a: top
  { pos: [0.20, 0.27, 0.04], rotZ: 0, len: 0.38 },             // b: top-right
  { pos: [0.20, -0.24, 0.04], rotZ: 0, len: 0.38 },            // c: bottom-right
  { pos: [0, -0.50, 0.04], rotZ: Math.PI / 2, len: 0.30 },     // d: bottom
  { pos: [-0.20, -0.24, 0.04], rotZ: 0, len: 0.38 },           // e: bottom-left
  { pos: [-0.20, 0.27, 0.04], rotZ: 0, len: 0.38 },            // f: top-left
  { pos: [0, 0.02, 0.04], rotZ: Math.PI / 2, len: 0.28 },      // g: middle
];

function createAnodeMeshTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext("2d");
  ctx.clearRect(0, 0, 128, 256);

  ctx.strokeStyle = "rgba(75, 92, 82, 0.42)";
  ctx.lineWidth = 1.5;
  const step = 12;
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
  return tex;
}

export function createHalogenTube(position, shared, tubeIndex = 0) {
  const group = new THREE.Group();
  group.position.copy(position);

  // Stepped brass & copper socket collar
  const socketMesh = new THREE.Mesh(shared.socketGeo, shared.brassMat);
  socketMesh.position.y = -0.88;
  group.add(socketMesh);

  const ringMesh = new THREE.Mesh(shared.ringGeo, shared.copperMat);
  ringMesh.position.y = -0.73;
  group.add(ringMesh);

  const lowerRing = new THREE.Mesh(shared.ringGeo, shared.brassMat);
  lowerRing.position.y = -0.82;
  group.add(lowerRing);

  // Ceramic insulator wafer
  const waferMesh = new THREE.Mesh(shared.waferGeo, shared.ceramicMat);
  waferMesh.position.y = -0.66;
  group.add(waferMesh);

  // Subtle dark anode grid behind filaments for contrast & legibility
  const anodeGrid = new THREE.Mesh(shared.anodeGeo, shared.anodeMat);
  anodeGrid.position.set(0, 0.02, -0.09);
  group.add(anodeGrid);

  // Molybdenum vertical support posts
  for (const xOffset of [-0.29, 0.29]) {
    const post = new THREE.Mesh(shared.postGeo, shared.molyMat);
    post.position.set(xOffset, -0.02, -0.05);
    group.add(post);
  }

  // 7-segment crisp incandescent tungsten-halogen cores + subtle warm aura
  const segments = [];
  for (let i = 0; i < SEGMENT_LAYOUT.length; i++) {
    const cfg = SEGMENT_LAYOUT[i];
    const coreMat = new THREE.MeshStandardMaterial({
      color: 0x1c140c,
      emissive: COOL_AMBER.clone(),
      emissiveIntensity: 0.015,
      roughness: 0.3,
      metalness: 0.5,
    });
    const coreGeo = new THREE.CapsuleGeometry(0.017, cfg.len, 6, 12);
    const coreMesh = new THREE.Mesh(coreGeo, coreMat);
    coreMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    coreMesh.rotation.z = cfg.rotZ;
    group.add(coreMesh);

    const auraMat = new THREE.MeshBasicMaterial({
      color: 0xff9e3d,
      transparent: true,
      opacity: 0.0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const auraGeo = new THREE.CapsuleGeometry(0.032, cfg.len + 0.02, 4, 10);
    const auraMesh = new THREE.Mesh(auraGeo, auraMat);
    auraMesh.position.set(cfg.pos[0], cfg.pos[1], cfg.pos[2]);
    auraMesh.rotation.z = cfg.rotZ;
    group.add(auraMesh);

    segments.push({
      coreMat,
      auraMat,
      heat: 0,
      phase: tubeIndex * 1.7 + i * 0.9,
    });
  }

  // Apple Liquid Glass optical capsule (zero transmission distortion so digits stay razor-sharp)
  const glassBody = new THREE.Mesh(shared.glassBodyGeo, shared.glassMat);
  glassBody.position.y = 0.04;
  glassBody.renderOrder = 2;
  group.add(glassBody);

  const glassDome = new THREE.Mesh(shared.glassDomeGeo, shared.glassMat);
  glassDome.position.y = 0.78;
  glassDome.renderOrder = 2;
  group.add(glassDome);

  const exhaustTip = new THREE.Mesh(shared.tipGeo, shared.glassMat);
  exhaustTip.position.y = 1.14;
  exhaustTip.renderOrder = 2;
  group.add(exhaustTip);

  return {
    group,
    update(dt, elapsed, mask, surgeBoost = 0) {
      let totalHeat = 0;
      const riseRate = 1 - Math.exp(-dt / 0.042);
      const coolRate = 1 - Math.exp(-dt / 0.095);

      for (let i = 0; i < 7; i++) {
        const seg = segments[i];
        const target = mask[i] ? 1.0 : 0.0;
        const rate = target > seg.heat ? riseRate : coolRate;
        seg.heat += (target - seg.heat) * rate;
        totalHeat += seg.heat;

        const shimmer = 1.0 + Math.sin(elapsed * 29.0 + seg.phase) * 0.018;
        const effectiveHeat = Math.min(1.4, seg.heat * shimmer + surgeBoost * 0.55);

        if (effectiveHeat < 0.5) {
          seg.coreMat.emissive.lerpColors(COOL_AMBER, WARM_GOLD, effectiveHeat * 2);
        } else {
          seg.coreMat.emissive.lerpColors(
            WARM_GOLD,
            WHITE_CORE,
            Math.min(1, (effectiveHeat - 0.5) * 1.4)
          );
        }

        seg.coreMat.emissiveIntensity = 0.015 + Math.pow(effectiveHeat, 1.35) * 4.2;
        seg.auraMat.opacity = Math.min(0.28, Math.pow(effectiveHeat, 1.5) * 0.22);
      }

      return totalHeat / 7;
    },
  };
}

export function createSharedTubeAssets() {
  return {
    socketGeo: new THREE.CylinderGeometry(0.41, 0.44, 0.34, 32),
    ringGeo: new THREE.TorusGeometry(0.42, 0.022, 12, 32),
    waferGeo: new THREE.CylinderGeometry(0.35, 0.35, 0.06, 24),
    anodeGeo: new THREE.PlaneGeometry(0.54, 1.18),
    postGeo: new THREE.CylinderGeometry(0.012, 0.012, 1.34, 8),
    glassBodyGeo: new THREE.CylinderGeometry(0.38, 0.38, 1.48, 36, 1, true),
    glassDomeGeo: new THREE.SphereGeometry(0.38, 36, 18, 0, Math.PI * 2, 0, Math.PI / 2),
    tipGeo: new THREE.ConeGeometry(0.042, 0.13, 16),
    brassMat: new THREE.MeshStandardMaterial({
      color: 0xb58d4c,
      metalness: 0.92,
      roughness: 0.30,
    }),
    copperMat: new THREE.MeshStandardMaterial({
      color: 0x9c6239,
      metalness: 0.9,
      roughness: 0.28,
    }),
    ceramicMat: new THREE.MeshStandardMaterial({
      color: 0x141715,
      metalness: 0.08,
      roughness: 0.9,
    }),
    anodeMat: new THREE.MeshBasicMaterial({
      map: createAnodeMeshTexture(),
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
      side: THREE.DoubleSide,
    }),
    molyMat: new THREE.MeshStandardMaterial({
      color: 0x4b524e,
      metalness: 0.9,
      roughness: 0.35,
    }),
    glassMat: new THREE.MeshPhysicalMaterial({
      color: 0xd8fff0,
      transparent: true,
      opacity: 0.20,
      roughness: 0.06,
      metalness: 0.06,
      ior: 1.5,
      reflectivity: 0.95,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
      iridescence: 0.45,
      iridescenceIOR: 1.33,
      envMapIntensity: 2.1,
      depthWrite: false,
      side: THREE.FrontSide,
    }),
  };
}
