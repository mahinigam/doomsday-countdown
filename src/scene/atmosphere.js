import * as THREE from "three";

const particleVertex = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  uniform float uTime;
  uniform float uFinale;
  varying float vSeed;
  varying float vAlpha;

  void main() {
    vSeed = aSeed;
    vec3 pos = position;

    // Slow upward thermal drift + gentle turbulence
    float speed = 0.14 + aSeed * 0.16 + uFinale * 0.25;
    pos.y = mod(pos.y + uTime * speed + 4.0, 9.0) - 3.5;
    pos.x += sin(uTime * 0.45 + aSeed * 12.0) * 0.35;
    pos.z += cos(uTime * 0.35 + aSeed * 9.0) * 0.25;

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_PointSize = aSize * (280.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;

    float edgeFade = smoothstep(-3.5, -1.5, pos.y) * (1.0 - smoothstep(3.5, 5.5, pos.y));
    vAlpha = edgeFade * (0.45 + 0.35 * sin(uTime * 1.8 + aSeed * 20.0));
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

    float glow = exp(-d * d * 14.0);
    vec3 emerald = vec3(0.173, 0.902, 0.478); // #2CE67A
    vec3 amber = vec3(1.0, 0.72, 0.32);       // #FFB852
    vec3 col = mix(emerald, amber, step(0.68, vSeed) * (1.0 - uFinale * 0.7));

    gl_FragColor = vec4(col, glow * vAlpha);
  }
`;

export function createAtmosphere() {
  const group = new THREE.Group();

  // 1. Floating 3D embers & dust motes
  const count = 180;
  const positions = new Float32Array(count * 3);
  const sizes = new Float32Array(count);
  const seeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    positions[i * 3] = (Math.random() - 0.5) * 18;
    positions[i * 3 + 1] = Math.random() * 9 - 3.5;
    positions[i * 3 + 2] = Math.random() * 7.5 - 5.0;
    sizes[i] = 0.08 + Math.random() * 0.16;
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
    },
  });

  const points = new THREE.Points(geo, mat);
  group.add(points);

  // 2. Grand Doomsday vault monolith pillars & overhead arch beam
  const pillarMat = new THREE.MeshStandardMaterial({
    color: 0x070e0a,
    metalness: 0.82,
    roughness: 0.48,
  });

  const pillarSpecs = [
    { x: -7.8, z: -4.4, w: 1.5, d: 1.5 },
    { x: -4.4, z: -5.8, w: 1.2, d: 1.3 },
    { x: 4.4, z: -5.8, w: 1.2, d: 1.3 },
    { x: 7.8, z: -4.4, w: 1.5, d: 1.5 },
  ];
  for (const p of pillarSpecs) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, 18, p.d), pillarMat);
    mesh.position.set(p.x, 1.4, p.z);
    group.add(mesh);
  }

  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(19, 1.1, 1.4), pillarMat);
  archBeam.position.set(0, 4.7, -4.6);
  group.add(archBeam);

  return {
    group,
    update(elapsed, finaleStrength) {
      mat.uniforms.uTime.value = elapsed;
      mat.uniforms.uFinale.value = finaleStrength;
    },
  };
}
