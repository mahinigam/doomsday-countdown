import * as THREE from "three";
import { EffectComposer } from "three/examples/jsm/postprocessing/EffectComposer.js";
import { RenderPass } from "three/examples/jsm/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/examples/jsm/postprocessing/ShaderPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// Custom Cinematic Lens Shader:
// - Subtle horizontal anamorphic halogen streaks on ultra-bright filament cores
// - Micro optical edge chromatic aberration
// - Expanding radial refractive shockwave ripple during Zero Finale
// - Whisper-quiet animated film grain (eliminates remaining dark emerald banding)
// - Gentle photographic vignette
const CinematicLensShader = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFinale: { value: 0 },
    uShockRadius: { value: 0 },
    uShockStrength: { value: 0 },
    uAspect: { value: 1.6 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    precision highp float;

    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFinale;
    uniform float uShockRadius;
    uniform float uShockStrength;
    uniform float uAspect;

    varying vec2 vUv;

    float grainHash(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      vec2 centered = uv - 0.5;
      vec2 aspectCentered = vec2(centered.x * uAspect, centered.y);
      float distFromCenter = length(aspectCentered);

      // Zero Finale radial refractive shockwave screen ripple
      if (uShockStrength > 0.004) {
        float waveBand = exp(-pow((distFromCenter - uShockRadius * 0.85) * 16.0, 2.0));
        vec2 radialDir = distFromCenter > 0.001 ? normalize(centered) : vec2(0.0);
        uv -= radialDir * waveBand * uShockStrength * 0.022;
      }

      // Micro optical lens edge chromatic aberration
      float caStrength = (0.0012 + uFinale * 0.0022 + uShockStrength * 0.0045) * dot(centered, centered) * 2.4;
      vec2 caOffset = centered * caStrength;

      float r = texture2D(tDiffuse, uv + caOffset).r;
      float g = texture2D(tDiffuse, uv).g;
      float b = texture2D(tDiffuse, uv - caOffset).b;
      vec3 col = vec3(r, g, b);

      // Subtle cinema horizontal anamorphic streak flare from ultra-bright filament cores
      vec3 streak = vec3(0.0);
      for (int i = -4; i <= 4; i++) {
        if (i == 0) continue;
        float fi = float(i);
        float w = exp(-abs(fi) * 0.45);
        vec3 s = texture2D(tDiffuse, uv + vec2(fi * 0.0075, 0.0)).rgb;
        float luma = dot(s, vec3(0.299, 0.587, 0.114));
        float bright = max(0.0, luma - 1.15);
        streak += s * bright * w;
      }
      vec3 anamorphicTint = mix(vec3(1.0, 0.78, 0.45), vec3(0.35, 1.0, 0.65), uFinale * 0.8);
      col += streak * anamorphicTint * 0.026;

      // Photographic vignette
      float vig = 1.0 - smoothstep(0.45, 1.18, length(centered * vec2(1.15, 1.25)));
      col *= mix(0.68, 1.0, vig);

      // Whisper-quiet animated film grain (prevents dark emerald 8-bit banding)
      float grain = (grainHash(uv * 1024.0 + fract(uTime * 17.3)) - 0.5) * 0.016;
      col += grain;

      gl_FragColor = vec4(max(col, vec3(0.0)), 1.0);
    }
  `,
};

export function createPostprocessing(renderer, scene, camera, isSoftwareGl = false) {
  const width = window.innerWidth;
  const height = window.innerHeight;

  if (isSoftwareGl) {
    // On software WebGL (headless SwiftShader), render directly without multi-pass composer stalls
    return {
      render() {
        renderer.render(scene, camera);
      },
      update() {},
      resize() {},
      dispose() {},
    };
  }

  // Half-float multisampled (4x MSAA) HDR render target eliminates dark-green banding and jagged edges
  const renderTarget = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, renderTarget);
  composer.setPixelRatio(renderer.getPixelRatio());
  composer.setSize(width, height);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(width, height),
    0.46, // crisp HDR bloom strength
    0.66, // silky wide halogen halo radius
    1.08  // threshold: only hot filament cores & finale plasma bloom
  );
  composer.addPass(bloomPass);

  const lensPass = new ShaderPass(CinematicLensShader);
  lensPass.uniforms.uAspect.value = width / Math.max(1, height);
  composer.addPass(lensPass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    composer,
    render() {
      composer.render();
    },
    update(elapsed, finaleStrength, shockwave) {
      lensPass.uniforms.uTime.value = elapsed;
      lensPass.uniforms.uFinale.value = finaleStrength;
      lensPass.uniforms.uShockRadius.value = shockwave.radius;
      lensPass.uniforms.uShockStrength.value = shockwave.strength;
      bloomPass.strength = 0.46 + finaleStrength * 0.34;
    },
    resize(w, h) {
      composer.setSize(w, h);
      bloomPass.resolution.set(w, h);
      lensPass.uniforms.uAspect.value = w / Math.max(1, h);
    },
    dispose() {
      renderTarget.dispose();
      composer.dispose();
    },
  };
}
