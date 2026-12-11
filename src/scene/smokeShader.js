import * as THREE from "three";

const vertexShader = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const fragmentShader = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uLayer;
  uniform float uFinale;
  uniform vec2 uParallax;

  float hash(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float amp = 0.5;
    mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
    for (int i = 0; i < 5; i++) {
      v += amp * noise(p);
      p = rot * p * 2.04 + vec2(17.1, 31.7);
      amp *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = vUv;
    vec2 p = (uv - 0.5) * vec2(3.2, 1.8);
    p += uParallax * (0.08 + uLayer * 0.05);

    float t = uTime * (0.045 + uLayer * 0.015);
    vec2 q = vec2(
      fbm(p + vec2(t * 0.7, -t * 0.4) + uLayer * 3.1),
      fbm(p + vec2(-t * 0.5, t * 0.6) + vec2(5.2, 1.3))
    );

    float density = fbm(p + 1.65 * q + vec2(t * 0.3, t * 0.2));
    density = smoothstep(0.24, 0.86, density);

    // Soft radial vignette so smoke fades into obsidian void
    float dist = length((uv - vec2(0.5, 0.48)) * vec2(1.15, 1.35));
    float vignette = 1.0 - smoothstep(0.28, 0.92, dist);
    density *= vignette;

    // Avengers: Doomsday green palette
    vec3 voidCol = vec3(0.012, 0.039, 0.024);     // #030A06
    vec3 deepEmerald = vec3(0.039, 0.180, 0.102); // #0A2E1A
    vec3 viridian = vec3(0.075, 0.369, 0.200);    // #135E33
    vec3 electric = vec3(0.173, 0.902, 0.478);    // #2CE67A

    vec3 smokeCol = mix(voidCol, deepEmerald, smoothstep(0.0, 0.45, density));
    smokeCol = mix(smokeCol, viridian, smoothstep(0.35, 0.78, density));
    smokeCol = mix(smokeCol, electric, smoothstep(0.72, 1.0, density) * (0.28 + 0.45 * uFinale));

    // Subtle warm halogen scatter near the center tube row
    float tubeProximity = exp(-length((uv - vec2(0.5, 0.52)) * vec2(1.4, 3.6)) * 2.2);
    vec3 warmScatter = vec3(1.0, 0.62, 0.24) * tubeProximity * 0.14 * (1.0 - uLayer * 0.3);
    smokeCol += warmScatter;

    float alpha = density * (0.68 - uLayer * 0.18) * (1.0 + 0.25 * uFinale);
    gl_FragColor = vec4(smokeCol, clamp(alpha, 0.0, 0.92));
  }
`;

export function createDoomsdaySmoke() {
  const group = new THREE.Group();
  const layers = [
    { z: -2.4, scale: [28, 16], layer: 0.0 },
    { z: -1.1, scale: [22, 13], layer: 0.5 },
    { z: 0.9, scale: [18, 10], layer: 1.0 },
  ];

  const materials = [];
  for (const cfg of layers) {
    const mat = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
      uniforms: {
        uTime: { value: 0 },
        uLayer: { value: cfg.layer },
        uFinale: { value: 0 },
        uParallax: { value: new THREE.Vector2(0, 0) },
      },
    });
    const geo = new THREE.PlaneGeometry(cfg.scale[0], cfg.scale[1]);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(0, 0.4, cfg.z);
    group.add(mesh);
    materials.push(mat);
  }

  return {
    group,
    update(elapsed, parallax, finaleStrength) {
      for (const mat of materials) {
        mat.uniforms.uTime.value = elapsed;
        mat.uniforms.uFinale.value = finaleStrength;
        mat.uniforms.uParallax.value.set(parallax.x, parallax.y);
      }
    },
  };
}
