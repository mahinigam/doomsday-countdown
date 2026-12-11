import * as THREE from "three";

const smokeVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// Smooth 2D simplex-style gradient noise + domain-warped curl tendrils + Zero Finale shockwave ring
const smokeFragment = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uLayer;
  uniform float uFinale;
  uniform float uTickPulse;
  uniform float uShockRadius;
  uniform float uShockStrength;
  uniform vec2 uParallax;

  vec2 hash2(vec2 p) {
    p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
    return -1.0 + 2.0 * fract(sin(p) * 43758.5453123);
  }

  // Smooth gradient noise (eliminates grid-aligned value-noise blockiness)
  float gnoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);

    float a = dot(hash2(i + vec2(0.0, 0.0)), f - vec2(0.0, 0.0));
    float b = dot(hash2(i + vec2(1.0, 0.0)), f - vec2(1.0, 0.0));
    float c = dot(hash2(i + vec2(0.0, 1.0)), f - vec2(0.0, 1.0));
    float d = dot(hash2(i + vec2(1.0, 1.0)), f - vec2(1.0, 1.0));

    return 0.5 + 0.5 * mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.52;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += amp * gnoise(p);
      p = rot * p * 2.03 + vec2(13.7, 29.3);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(3.4, 1.9);

    // Subtle pointer-driven swirl displacement
    vec2 toCursor = (uv - 0.5) - uParallax * 0.22;
    float cursorDist = length(toCursor);
    vec2 swirl = vec2(-toCursor.y, toCursor.x) * exp(-cursorDist * 3.8) * length(uParallax) * 0.14;
    p += uParallax * (0.07 + uLayer * 0.04) + swirl;

    float t = uTime * (0.042 + uLayer * 0.016);
    vec2 q = vec2(
      fbm(p + vec2(t * 0.65, -t * 0.38) + uLayer * 3.7),
      fbm(p + vec2(-t * 0.48, t * 0.52) + vec2(4.9, 1.7))
    );
    vec2 r = vec2(
      fbm(p + 1.55 * q + vec2(1.7, 9.2) + t * 0.25),
      fbm(p + 1.55 * q + vec2(8.3, 2.8) - t * 0.22)
    );

    float density = fbm(p + 1.45 * r + vec2(t * 0.22, t * 0.18));
    density = smoothstep(0.26, 0.86, density);

    // Soft radial vignette fading into obsidian void
    float dist = length((uv - vec2(0.5, 0.48)) * vec2(1.12, 1.32));
    float vignette = 1.0 - smoothstep(0.30, 0.94, dist);
    density *= vignette;

    // Avengers: Doomsday viridian smoke palette
    vec3 voidCol = vec3(0.010, 0.035, 0.021);
    vec3 deepEmerald = vec3(0.035, 0.175, 0.098);
    vec3 viridian = vec3(0.078, 0.390, 0.210);
    vec3 electric = vec3(0.173, 0.902, 0.478);

    vec3 smokeCol = mix(voidCol, deepEmerald, smoothstep(0.0, 0.42, density));
    smokeCol = mix(smokeCol, viridian, smoothstep(0.34, 0.76, density));
    smokeCol = mix(
      smokeCol,
      electric,
      smoothstep(0.68, 1.0, density) * (0.26 + 0.55 * uFinale + 0.08 * uTickPulse)
    );

    // Warm halogen scatter around the 8-tube row (dims as emerald finale takes over)
    float tubeProximity = exp(-length((uv - vec2(0.5, 0.50)) * vec2(1.45, 3.8)) * 2.1);
    vec3 scatterTint = mix(vec3(1.0, 0.62, 0.24), electric, uFinale * 0.85);
    smokeCol += scatterTint * tubeProximity * (0.16 + 0.06 * uTickPulse) * (1.0 - uLayer * 0.25);

    // Zero Finale expanding arcane emerald shockwave ring ripping through the mist
    if (uShockStrength > 0.005) {
      float radialDist = length((uv - vec2(0.5, 0.5)) * vec2(1.75, 1.0));
      float ring = exp(-pow((radialDist - uShockRadius) * 14.0, 2.0));
      smokeCol += vec3(0.28, 1.0, 0.62) * ring * uShockStrength * 1.4;
      density = clamp(density + ring * uShockStrength * 0.45, 0.0, 1.0);
    }

    float baseAlpha = uLayer > 0.7 ? 0.22 : (0.64 - uLayer * 0.14);
    float alpha = density * baseAlpha * (1.0 + 0.30 * uFinale);
    gl_FragColor = vec4(smokeCol, clamp(alpha, 0.0, 0.88));
  }
`;

// Low-lying dry-ice ground mist curling horizontally across the obsidian workbench
const groundMistFragment = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  uniform float uTime;
  uniform float uFinale;
  uniform float uTickPulse;
  uniform vec2 uParallax;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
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

  float fbm4(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * vnoise(p);
      p = p * 2.05 + vec2(7.3, 11.1);
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(5.2, 3.6);
    float t = uTime * 0.09;
    float n1 = fbm4(p + vec2(t, -t * 0.4) + uParallax * 0.12);
    float n2 = fbm4(p * 1.4 - vec2(t * 0.7, t * 0.5) + n1 * 1.1);
    float mist = smoothstep(0.32, 0.85, n2);

    // Keep immediate center beneath plaques clear so obsidian reflections shine through
    float edgeMask = 1.0 - smoothstep(0.20, 0.50, length(uv - vec2(0.5, 0.52)));
    float centerCarve = smoothstep(0.10, 0.34, length((uv - vec2(0.5, 0.56)) * vec2(0.9, 1.8)));
    float alpha = mist * edgeMask * (0.35 + 0.65 * centerCarve) * (0.28 + 0.18 * uFinale + 0.04 * uTickPulse);

    vec3 mistCol = mix(vec3(0.04, 0.25, 0.14), vec3(0.17, 0.85, 0.46), mist * (0.4 + 0.5 * uFinale));
    // Warm tint near chassis perimeter
    float chassisGlow = exp(-length((uv - vec2(0.5, 0.5)) * vec2(1.6, 3.8)) * 2.4);
    mistCol += mix(vec3(1.0, 0.58, 0.20), vec3(0.22, 0.95, 0.52), uFinale) * chassisGlow * 0.22;

    gl_FragColor = vec4(mistCol, clamp(alpha, 0.0, 0.42));
  }
`;

export function createDoomsdaySmoke() {
  const group = new THREE.Group();

  // Behind-clock deep volumetric billows (leave foreground crystal-crisp for chassis & glass!)
  const layers = [
    { z: -3.2, y: 0.45, scale: [30, 17], layer: 0.0 },
    { z: -1.35, y: 0.35, scale: [23, 13.5], layer: 0.45 },
    { z: 1.5, y: -1.15, scale: [18, 4.4], layer: 0.95 }, // Low curling whisper only below clock
  ];

  const materials = [];
  for (const cfg of layers) {
    const mat = new THREE.ShaderMaterial({
      vertexShader: smokeVertex,
      fragmentShader: smokeFragment,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uLayer: { value: cfg.layer },
        uFinale: { value: 0 },
        uTickPulse: { value: 0 },
        uShockRadius: { value: 0 },
        uShockStrength: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
      },
    });
    const geo = new THREE.PlaneGeometry(cfg.scale[0], cfg.scale[1]);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, cfg.y, cfg.z);
    group.add(mesh);
    materials.push(mat);
  }

  // Dry-ice ground fog hugging the obsidian workbench surface
  const groundMistMat = new THREE.ShaderMaterial({
    vertexShader: smokeVertex,
    fragmentShader: groundMistFragment,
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
  const groundMist = new THREE.Mesh(new THREE.PlaneGeometry(24, 14), groundMistMat);
  groundMist.rotation.x = -Math.PI / 2;
  groundMist.position.set(0, -1.735, 0.4);
  groundMist.renderOrder = 1;
  group.add(groundMist);

  return {
    group,
    update(elapsed, parallax, finaleStrength, tickPulse = 0, shockwave = { radius: 0, strength: 0 }) {
      for (const mat of materials) {
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uFinale.value = finaleStrength;
        mat.uniforms.uTickPulse.value = tickPulse;
        mat.uniforms.uShockRadius.value = shockwave.radius;
        mat.uniforms.uShockStrength.value = shockwave.strength;
        mat.uniforms.uParallax.value.set(parallax.x, parallax.y);
      }
      groundMistMat.uniforms.uTime.value = elapsed;
      groundMistMat.uniforms.uFinale.value = finaleStrength;
      groundMistMat.uniforms.uTickPulse.value = tickPulse;
      groundMistMat.uniforms.uParallax.value.set(parallax.x, parallax.y);
    },
  };
}
