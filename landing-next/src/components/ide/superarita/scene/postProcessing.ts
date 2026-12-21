export interface PostProcessConfig {
  bloomStrength: number; // 0.0 .. 1.6
  vignetteIntensity: number; // 0.0 .. 1.0
  chromaticAberration: number; // 0.0 .. 0.015
}

export const DEFAULT_POST_PROCESS: PostProcessConfig = {
  bloomStrength: 0.36,
  vignetteIntensity: 0.28,
  chromaticAberration: 0.0018,
};

/** Combined Vignette & radial Chromatic Aberration post-processing shader pass for Three.js EffectComposer. */
export const VignetteChromaticAberrationShader = {
  uniforms: {
    tDiffuse: { value: null },
    uVignette: { value: DEFAULT_POST_PROCESS.vignetteIntensity },
    uChromaticAberration: { value: DEFAULT_POST_PROCESS.chromaticAberration },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uVignette;
    uniform float uChromaticAberration;
    varying vec2 vUv;

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float dist = length(centered);
      vec2 dir = dist > 0.0001 ? centered / dist : vec2(0.0);
      float abOffset = uChromaticAberration * dist * dist * 2.4;

      float r = texture2D(tDiffuse, clamp(vUv + dir * abOffset, 0.0, 1.0)).r;
      vec4 base = texture2D(tDiffuse, vUv);
      float b = texture2D(tDiffuse, clamp(vUv - dir * abOffset, 0.0, 1.0)).b;

      vec3 color = vec3(r, base.g, b);

      float vig = smoothstep(0.32, 0.96, dist);
      float darken = 1.0 - vig * clamp(uVignette, 0.0, 1.0) * 0.88;
      color *= darken;

      gl_FragColor = vec4(color, base.a);
    }
  `,
};
