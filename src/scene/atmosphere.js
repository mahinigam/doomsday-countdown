import * as THREE from "three";

const particleVertex = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uFinale;
  uniform float uTickPulse;
  uniform vec2 uParallax;
  varying float vSeed;
  varying float vAlpha;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;

    // Slow upward thermal convection + tick updraft + gentle mouse turbulence
    float speed = 0.14 + aSeed * 0.18 + uFinale * 0.34;
    pos.y = mod(pos.y + uTime * speed + 4.0, 9.2) - 3.6 + uTickPulse * 0.045 * (0.4 + aSeed);
    pos.x += sin(uTime * 0.45 + aSeed * 12.0) * 0.38 + uParallax.x * (0.25 + aSeed * 0.35);
    pos.z += cos(uTime * 0.35 + aSeed * 9.0) * 0.28;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * (290.0 / max(1.0, -mvPosition.z)) * (1.0 + uFinale * 0.22);
    gl_Position = projectionMatrix * mvPosition;

    float edgeFade = smoothstep(-3.6, -1.6, pos.y) * (1.0 - smoothstep(3.4, 5.5, pos.y));
    vAlpha = edgeFade * (0.42 + 0.38 * sin(uTime * 1.9 + aSeed * 20.0));
  }
`;

const particleFragment = /* glsl */ `
  precision highp float;
  varying float vSeed;
  varying float vAlpha;
  uniform float uFinale;

  void main() {
    float d = length(gl_PointCoord - vec2(0.5));
    if (d > 0.5) discard;

    // Soft optical bokeh ember core + halo
    float core = exp(-d * d * 28.0);
    float halo = exp(-d * d * 8.5) * 0.45;
    float glow = core + halo;

    vec3 emerald = vec3(0.173, 0.902, 0.478); // #2CE67A
    vec3 amber = vec3(1.0, 0.70, 0.30);       // #FFB34D
    vec3 hotWhite = vec3(1.0, 0.96, 0.85);

    vec3 baseCol = mix(emerald, amber, step(0.62, vSeed) * (1.0 - uFinale * 0.85));
    vec3 col = mix(baseCol, hotWhite, core * 0.5);

    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

// Volumetric diagonal emerald crepuscular light shafts (god-rays) slicing between vault pillars
const godRayVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const godRayFragment = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  uniform float uTime;
  uniform float uFinale;
  uniform float uTickPulse;
  uniform float uSeed;

  void main() {
    // Tapered soft beam horizontally, fading smoothly top-to-bottom
    float horiz = exp(-pow((vUv.x - 0.5) * 3.1, 2.0));
    float vert = smoothstep(0.0, 0.42, vUv.y) * (1.0 - smoothstep(0.75, 1.0, vUv.y));

    // Fine internal dust striations drifting slowly across the light beam
    float striations = 0.72 + 0.28 * sin(vUv.x * 22.0 + uTime * 0.35 + uSeed * 6.28);
    float breath = 0.82 + 0.18 * sin(uTime * 0.65 + uSeed * 9.0);

    vec3 emerald = vec3(0.14, 0.86, 0.44);
    vec3 viridian = vec3(0.06, 0.46, 0.24);
    vec3 col = mix(viridian, emerald, horiz * (0.45 + 0.55 * uFinale));

    float alpha = horiz * vert * striations * breath * (0.095 + 0.14 * uFinale + 0.03 * uTickPulse);
    gl_FragColor = vec4(col, alpha);
  }
`;

export function createAtmosphere() {
  const group = new THREE.Group();

  // 1. Floating 3D embers & optical bokeh dust motes (240 particles)
  const count = 240;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 20;
    positions[i * 3 + 1] = Math.random() * 9.2 - 3.6;
    positions[i * 3 + 2] = Math.random() * 8.5 - 5.5;
    sizes[i] = 0.07 + Math.random() * 0.17;
    seeds[i] = Math.random();
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const mat = new THREE.ShaderMaterial({
    vertexShader: particleVertex,
    fragmentShader: particleFragment,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFinale: { value: 0 },
      uTickPulse: { value: 0 },
      uParallax: { value: new THREE.Vector2(0, 0) },
    },
  });

  const points = new THREE.Points(geo, mat);
  group.add(points);

  // 2. Grand Doomsday fluted monolith pillars & brutalist overhead arch beam
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x08100c,
    metalness: 0.84,
    roughness: 0.42,
  });
  const ribMat = new THREE.MeshStandardMaterial({
    color: 0x0f1c15,
    metalness: 0.88,
    roughness: 0.32,
  });
  const pillarVeinMat = new THREE.MeshStandardMaterial({
    color: 0x0a2e1a,
    emissive: new THREE.Color(0x2ce67a),
    emissiveIntensity: 0.16,
    metalness: 0.4,
    roughness: 0.3,
  });

  const pillarSpecs = [
    { x: -8.0, z: -4.4, w: 1.55, d: 1.55 },
    { x: -4.5, z: -5.9, w: 1.25, d: 1.35 },
    { x: 4.5, z: -5.9, w: 1.25, d: 1.35 },
    { x: 8.0, z: -4.4, w: 1.55, d: 1.55 },
  ];
  for (const p of pillarSpecs) {
    const pGroup = new THREE.Group();
    pGroup.position.set(p.x, 1.4, p.z);

    // Core monolith column (grounded cleanly down to the table y=-1.78, height=13.5 -> center y=4.97)
    const core = new THREE.Mesh(new THREE.BoxGeometry(p.w, 14.0, p.d), pillarMat);
    core.position.y = 3.8;
    pGroup.add(core);

    // Fluted front architectural ribs
    for (const rx of [-p.w * 0.32, p.w * 0.32]) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(p.w * 0.14, 14.0, p.d + 0.14), ribMat);
      rib.position.set(rx, 3.8, 0);
      pGroup.add(rib);
    }

    // Center recessed arcane emerald seam vein (ignites during Finale)
    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.055, 13.6, p.d + 0.06), pillarVeinMat);
    vein.position.set(0, 3.8, 0.04);
    pGroup.add(vein);

    // Stepped stone/iron plinth foot resting flush on workbench
    const foot = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.35, 0.48, p.d + 0.35), ribMat);
    foot.position.set(0, -2.94, 0);
    pGroup.add(foot);

    group.add(pGroup);
  }

  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.15, 1.5), pillarMat);
  archBeam.position.set(0, 4.75, -4.6);
  group.add(archBeam);

  const archTrim = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.12, 1.62), ribMat);
  archTrim.position.set(0, 4.18, -4.6);
  group.add(archTrim);

  // 3. Diagonal volumetric emerald crepuscular god-rays slicing down between vault pillars
  const raySpecs = [
    { x: -5.2, y: 2.3, z: -4.2, w: 3.4, h: 12.0, rotZ: -0.24, seed: 0.1 },
    { x: -1.4, y: 2.6, z: -5.0, w: 4.0, h: 12.6, rotZ: -0.14, seed: 0.4 },
    { x: 2.1, y: 2.5, z: -4.8, w: 3.8, h: 12.4, rotZ: 0.16, seed: 0.7 },
    { x: 5.5, y: 2.2, z: -4.1, w: 3.2, h: 11.8, rotZ: 0.26, seed: 0.9 },
  ];
  const rayMaterials = [];
  for (const r of raySpecs) {
    const rMat = new THREE.ShaderMaterial({
      vertexShader: godRayVertex,
      fragmentShader: godRayFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
      uniforms: {
        uTime: { value: 0 },
        uFinale: { value: 0 },
        uTickPulse: { value: 0 },
        uSeed: { value: r.seed },
      },
    });
    const rMesh = new THREE.Mesh(new THREE.PlaneGeometry(r.w, r.h), rMat);
    rMesh.position.set(r.x, r.y, r.z);
    rMesh.rotation.z = r.rotZ;
    group.add(rMesh);
    rayMaterials.push(rMat);
  }

  return {
    group,
    update(elapsed, finaleStrength, tickPulse = 0, parallax = { x: 0, y: 0 }) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uFinale.value = finaleStrength;
      mat.uniforms.uTickPulse.value = tickPulse;
      mat.uniforms.uParallax.value.set(parallax.x, parallax.y);

      pillarVeinMat.emissiveIntensity = 0.14 + finaleStrength * 2.4 + tickPulse * 0.12;

      for (const rm of rayMaterials) {
        rm.uniforms.uTime.value = elapsed;
        rm.uniforms.uFinale.value = finaleStrength;
        rm.uniforms.uTickPulse.value = tickPulse;
      }
    },
  };
}
