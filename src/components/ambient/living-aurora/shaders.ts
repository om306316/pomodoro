/**
 * GLSL for the living aurora. Every smoothstep uses ascending edges (reversed
 * edges are undefined behaviour in GLSL ES 1.0).
 */

const PRECISION = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
`;

export const FULLSCREEN_VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`;

const NOISE = `
float hash(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}

const mat2 ROT = mat2(0.8, 0.6, -0.6, 0.8);

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 4; i++) {
    v += a * noise(p);
    p = ROT * p * 2.02 + 3.1;
    a *= 0.5;
  }
  return v;
}

float fbm3(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = ROT * p * 2.03 + 1.7;
    a *= 0.5;
  }
  return v / 0.875;
}
`;

/** Aurora curtains, ambient light layers and rays, rendered at low resolution. */
export const AURORA_FRAGMENT = `${PRECISION}
uniform vec2 uRes;
uniform float uTime;
uniform vec2 uPointer;
uniform vec3 uBase0;
uniform vec3 uBase1;
uniform vec3 uViolet;
uniform vec3 uBlue;
uniform vec3 uCyan;
uniform vec3 uPink;
uniform float uIntensity;
uniform float uSpread;
uniform float uRays;
uniform float uVeil;
uniform float uLight;
${NOISE}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  float aspect = uRes.x / uRes.y;
  vec2 p = vec2((uv.x - 0.5) * aspect, uv.y);
  float t = uTime * 2.5;

  vec3 base = mix(uBase0, uBase1, smoothstep(-0.1, 1.1, uv.y));

  // Slow shared domain warp keeps the motion organic and non-repeating.
  vec2 warp = vec2(fbm3(p * 0.9 + vec2(0.0, t * 0.019)),
                   fbm3(p * 0.9 + vec2(5.2, -t * 0.0153)));

  vec3 violetHi = mix(uViolet, vec3(1.0), 0.35);
  vec3 glow = vec3(0.0);
  float cover = 0.0;
  for (int i = 0; i < 3; i++) {
    float fi = float(i);
    float depth = 1.0 - fi * 0.35;
    vec2 lp = p + uPointer * vec2(0.05, 0.02) * depth;
    float baseline = 0.8 - fi * 0.09 * uSpread;
    float wave = fbm(vec2(lp.x * 0.55 + fi * 4.3 + warp.x * 1.1 + t * (0.0103 + fi * 0.0037),
                          t * 0.0121 + fi * 1.9 + warp.y)) - 0.5;
    float tilt = lp.x * 0.06 * (fi - 1.0);
    float d = uv.y - (baseline + wave * 0.62 + tilt + uPointer.y * 0.015 * depth);
    // Long luminous fade upward, soft lower edge with a brighter rim.
    float curtain = d > 0.0 ? exp(-d * (3.6 + fi * 2.2)) : exp(-d * d * 220.0);
    float rim = exp(-d * d * 1600.0);
    float ray = 0.35 + 0.65 * smoothstep(0.25, 0.8,
      fbm3(vec2(lp.x * 7.0 + fi * 13.0 + warp.x * 2.0, t * 0.031 + fi * 3.0)));
    float patches = smoothstep(0.2, 0.72,
      fbm3(vec2(lp.x * 0.5 - t * 0.0071 + fi * 7.0, fi * 2.0 + t * 0.0043)));
    // Colour by altitude: violet body, electric-blue crowns, occasional cyan.
    float altitude = smoothstep(0.02, 0.32, d);
    float blueMix = altitude * (0.45 + 0.55 * smoothstep(0.3, 0.8,
      fbm3(vec2(lp.x * 0.9 + fi * 3.0, t * 0.01 + fi))));
    vec3 c = mix(uViolet, uBlue, blueMix);
    float cyan = smoothstep(0.62, 0.82, fbm3(vec2(lp.x * 1.1 + 11.0 + fi, t * 0.0083 + fi * 5.0)))
      * altitude;
    c = mix(c, uCyan, cyan * 0.5);
    c = mix(c, uPink, uLight * (1.0 - altitude) * 0.35);
    c = mix(c, violetHi, rim * 0.6 * (1.0 - uLight));
    float a = (curtain * ray + rim * 0.55) * patches * (1.0 - fi * 0.22);
    glow += c * a;
    cover += a;
  }

  // A broad veil of light flowing diagonally across the middle of the screen.
  float veilLine = uv.y - (0.45 + 0.18 * sin(p.x * 0.8 + t * 0.013 + warp.x * 2.0) - p.x * 0.12);
  float veil = exp(-veilLine * veilLine * 9.0)
    * smoothstep(0.25, 0.75, fbm3(vec2(p.x * 0.7 + t * 0.009, warp.y + t * 0.006))) * uVeil;
  glow += mix(uViolet, uBlue, 0.5 + 0.5 * sin(p.x + t * 0.011)) * veil * 0.35;
  cover += veil * 0.35;

  // Translucent ambient light from the top corners, with parallax.
  vec2 g1p = vec2(-0.55 * aspect, 1.1) + uPointer * 0.06;
  vec2 g2p = vec2(0.6 * aspect, 1.15) + uPointer * 0.035;
  float g1 = exp(-length((p - g1p) * vec2(0.9, 1.6)) * 2.2) * 0.5;
  float g2 = exp(-length((p - g2p) * vec2(1.0, 1.8)) * 2.4) * 0.38;
  glow += uViolet * g1 + uBlue * g2;
  cover += g1 + g2;

  // Soft volumetric rays fanning down from above the top-left corner.
  vec2 dv = p - vec2(-0.35 * aspect + uPointer.x * 0.08, 1.45);
  float beams = smoothstep(0.5, 0.85, fbm3(vec2(atan(dv.x, -dv.y) * 6.0, t * 0.0117)));
  float rays = beams * exp(-length(dv) * 1.3) * uRays * 0.5;
  glow += mix(uViolet, uBlue, 0.35) * rays;
  cover += rays;
  vec3 dark = base + glow * uIntensity;
  dark *= 0.82 + 0.18 * (1.0 - smoothstep(0.2, 1.25, length((uv - vec2(0.5, 0.62)) * vec2(1.2, 1.0))));
  // Hue-preserving soft clip: bright crowns roll off instead of clipping blue
  // (which drifts toward grey/olive behind glass) and stay below a level that
  // white text with its hairline edge (D-037) keeps within contrast limits.
  float peak = max(dark.r, max(dark.g, dark.b));
  if (peak > 0.56) dark *= (0.56 + 0.26 * (1.0 - exp((0.56 - peak) / 0.26))) / peak;
  vec3 tint = glow / max(cover, 1e-4);
  vec3 light = mix(base, tint, clamp(cover * uIntensity, 0.0, 0.6));
  gl_FragColor = vec4(mix(dark, light, uLight), 1.0);
}
`;

/** Upscales the aurora, adds the cursor halo and dithers to avoid banding. */
export const COMPOSITE_FRAGMENT = `${PRECISION}
uniform sampler2D uTex;
uniform vec2 uRes;
uniform vec2 uHalo;
uniform float uHaloStrength;
uniform vec3 uHaloColor;
uniform float uLight;
uniform float uSeed;
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec3 c = texture2D(uTex, uv).rgb;
  vec2 d = (gl_FragCoord.xy - uHalo) / uRes.y;
  float halo = exp(-dot(d, d) * 12.0) * uHaloStrength;
  c = mix(c + uHaloColor * halo, mix(c, uHaloColor, halo), uLight);
  float n = fract(sin(dot(gl_FragCoord.xy + uSeed, vec2(12.9898, 78.233))) * 43758.5453);
  gl_FragColor = vec4(c + (n - 0.5) / 255.0, 1.0);
}
`;

/**
 * Particles are a static buffer of seeds; all motion happens on the GPU so
 * there is no per-particle CPU work. One draw call renders them all.
 */
export const PARTICLE_VERTEX = `${PRECISION}
attribute vec4 aSeed;   // x, y, depth (0 far – 1 near), phase
attribute vec4 aProps;  // size, speed, shimmer, rank
uniform float uTime;
uniform vec2 uRes;
uniform vec2 uPointer;
uniform vec2 uCursor;
uniform float uCursorActive;
uniform float uVisible;
uniform float uPixelRatio;
varying float vAlpha;
varying float vDepth;
void main() {
  float depth = aSeed.z;
  float t = uTime;
  float speed = mix(0.0035, 0.014, aProps.y) * mix(0.45, 1.0, depth);
  float y = fract(aSeed.y + t * speed);
  float x = aSeed.x
    + 0.018 * sin(t * 0.13 * (0.5 + aProps.y) + aSeed.w)
    + 0.011 * sin(t * 0.0517 + aSeed.w * 2.3);
  vec2 pos = vec2(x, y) + uPointer * 0.014 * (0.25 + depth);

  vec2 aspect = vec2(uRes.x / uRes.y, 1.0);
  vec2 away = (pos - uCursor) * aspect;
  float dist = length(away);
  float push = uCursorActive * exp(-dist * dist * 40.0) * 0.03 * (0.4 + depth);
  pos += normalize(away + vec2(1e-5)) * push / aspect;

  gl_Position = vec4(pos * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = mix(1.6, 7.5, aProps.x * 0.5 + depth * 0.5) * uPixelRatio;

  float edges = smoothstep(0.0, 0.1, y) * (1.0 - smoothstep(0.82, 1.0, y));
  float shimmer = pow(0.5 + 0.5 * sin(t * (0.21 + aProps.z * 0.6) + aSeed.w * 5.0), 12.0);
  float visible = 1.0 - smoothstep(uVisible - 0.06, uVisible, aProps.w);
  vAlpha = edges * visible * (mix(0.12, 0.5, depth) + shimmer * 0.5 * aProps.z);
  vDepth = depth;
}
`;

export const PARTICLE_FRAGMENT = `${PRECISION}
uniform vec3 uNear;
uniform vec3 uFar;
varying float vAlpha;
varying float vDepth;
void main() {
  float r = length(gl_PointCoord - 0.5) * 2.0;
  float core = 1.0 - smoothstep(0.0, 0.4, r);
  float glow = 1.0 - smoothstep(0.0, 1.0, r);
  float a = (core * 0.55 + glow * glow * 0.45) * vAlpha;
  gl_FragColor = vec4(mix(uFar, uNear, vDepth) * a, a);
}
`;
