/**
 * Shader materials for the 3D hourglass sand. Each chamber's sand is one
 * closed mesh of the inner glass shape; the fragment shader cuts it at the
 * (bent) sand surface and shades the back faces seen through the cut as the
 * surface itself, so filling and draining cost no geometry updates.
 * Falling grains are a single instanced draw whose motion is computed on the
 * GPU from a shared clock.
 */
import * as THREE from "three";

export interface SandPalette {
  deep: THREE.Color;
  glow: THREE.Color;
  hot: THREE.Color;
}

export const FOCUS_SAND: SandPalette = {
  deep: new THREE.Color("#3b1585"),
  glow: new THREE.Color("#a684ff"),
  hot: new THREE.Color("#efe7ff"),
};

/** Breaks use a softer, cooler sand. */
export const BREAK_SAND: SandPalette = {
  deep: new THREE.Color("#22396f"),
  glow: new THREE.Color("#8fb6ff"),
  hot: new THREE.Color("#e7f0ff"),
};

const SAND_VERTEX = /* glsl */ `
varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;

void main() {
  vLocal = position;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  mat3 m = mat3(modelMatrix);
  vNormalW = normalize(m * normal);
  vAxisX = normalize(m[0]);
  vAxisY = normalize(m[1]);
  vAxisZ = normalize(m[2]);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

const SAND_FRAGMENT = /* glsl */ `
uniform float uLevel;
uniform float uCurve;
uniform float uRadius;
uniform float uDir;
uniform float uTime;
uniform float uFlow;
uniform float uHighlight;
uniform vec3 uDeep;
uniform vec3 uGlow;
uniform vec3 uHot;

varying vec3 vLocal;
varying vec3 vWorld;
varying vec3 vNormalW;
varying vec3 vAxisX;
varying vec3 vAxisY;
varying vec3 vAxisZ;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}

void main() {
  float rho2 = dot(vLocal.xz, vLocal.xz);
  float r2 = max(uRadius * uRadius, 1e-4);
  float bend = 0.5 - min(rho2 / r2, 1.0);
  float surface = uLevel + uDir * uCurve * bend;
  // uDir = 1: sand rests towards -y (surface on top); -1: towards +y.
  if (uDir * (surface - vLocal.y) < 0.0) discard;

  vec3 n;
  float cap = gl_FrontFacing ? 0.0 : 1.0;
  if (cap > 0.5) {
    // Seen through the cut: shade as the sand surface (gradient of the bend).
    vec3 g = vec3(2.0 * uCurve * vLocal.x / r2, 1.0, 2.0 * uCurve * vLocal.z / r2);
    vec3 local = normalize(vec3(g.x, uDir, g.z));
    n = normalize(local.x * vAxisX + local.y * vAxisY + local.z * vAxisZ);
  } else {
    n = normalize(vNormalW);
  }

  vec3 viewDir = normalize(cameraPosition - vWorld);
  vec3 keyDir = normalize(vec3(0.45, 0.9, 0.55));
  float diffuse = max(dot(n, keyDir), 0.0);
  float fresnel = pow(1.0 - max(dot(n, viewDir), 0.0), 2.5);

  // Grains: fine static speckle, plus sparkle that drifts only while flowing.
  float grain = hash(floor(vLocal * 220.0));
  float sparkle = step(0.985, hash(floor(vLocal * 120.0) + floor(uTime * 6.0) * uFlow));

  vec3 color = uDeep * (0.55 + 0.6 * diffuse);
  color += uGlow * (0.32 + 0.45 * fresnel + 0.25 * cap);
  color = mix(color, color * (0.82 + 0.36 * grain), 0.7);
  color += uHot * sparkle * (0.35 + 0.4 * cap);
  color += uGlow * uHighlight * 0.25;
  gl_FragColor = vec4(color, 1.0);
  #include <colorspace_fragment>
}
`;

export function createSandMaterial(palette: SandPalette): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    vertexShader: SAND_VERTEX,
    fragmentShader: SAND_FRAGMENT,
    side: THREE.DoubleSide,
    uniforms: {
      uLevel: { value: 0 },
      uCurve: { value: 0 },
      uRadius: { value: 0.5 },
      uDir: { value: 1 },
      uTime: { value: 0 },
      uFlow: { value: 0 },
      uHighlight: { value: 0 },
      uDeep: { value: palette.deep.clone() },
      uGlow: { value: palette.glow.clone() },
      uHot: { value: palette.hot.clone() },
    },
  });
}

const GRAIN_VERTEX = /* glsl */ `
attribute float aSeed;
uniform float uTime;
uniform float uFlowStart;
uniform float uFlowStop;
uniform float uTop;
uniform float uBottom;
uniform float uPeriod;
uniform float uGravity;
varying float vFade;

void main() {
  float phase = fract(uTime / uPeriod + aSeed);
  float age = phase * uPeriod;
  float spawned = uTime - age;
  float y = uTop - 0.5 * uGravity * age * age;
  float visible = step(uFlowStart, spawned) * step(spawned, uFlowStop) * step(uBottom, y);
  float spread = 0.004 + 0.012 * age;
  vec3 offset = vec3(
    (fract(aSeed * 91.7) - 0.5) * spread,
    y,
    (fract(aSeed * 37.3) - 0.5) * spread
  );
  float size = visible * mix(0.006, 0.012, fract(aSeed * 13.1));
  vFade = visible * (0.55 + 0.45 * fract(aSeed * 7.7));
  vec4 mv = modelViewMatrix * vec4(position * size + offset, 1.0);
  gl_Position = projectionMatrix * mv;
}
`;

const GRAIN_FRAGMENT = /* glsl */ `
uniform vec3 uGlow;
uniform vec3 uHot;
uniform vec3 uDeep;
uniform float uInk;
varying float vFade;
void main() {
  if (vFade <= 0.0) discard;
  // Dark theme: glowing grains, added to the scene. Light theme (uInk = 1):
  // darker grains with normal blending, since added light vanishes on white.
  vec3 glow = mix(uGlow, uHot, 0.35);
  gl_FragColor = uInk > 0.5 ? vec4(uDeep, vFade) : vec4(glow * vFade, vFade);
  #include <colorspace_fragment>
}
`;

/** Seconds for a grain to fall from the neck to the far end of the lower chamber. */
export const FALL_PERIOD = 0.62;

export function createGrainMaterial(palette: SandPalette, fallDistance: number) {
  return new THREE.ShaderMaterial({
    vertexShader: GRAIN_VERTEX,
    fragmentShader: GRAIN_FRAGMENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uFlowStart: { value: 1e9 },
      uFlowStop: { value: 1e9 },
      uTop: { value: 0 },
      uBottom: { value: -1 },
      uPeriod: { value: FALL_PERIOD },
      uGravity: { value: (2 * fallDistance) / (FALL_PERIOD * FALL_PERIOD) },
      uGlow: { value: palette.glow.clone() },
      uHot: { value: palette.hot.clone() },
      uDeep: { value: palette.deep.clone() },
      uInk: { value: 0 },
    },
  });
}

/** Soft radial sprite used for glows and the contact shadow. */
export function radialTexture(inner: string, outer: string, size = 128): THREE.Texture {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d");
  if (ctx) {
    const g = ctx.createRadialGradient(
      size / 2,
      size / 2,
      0,
      size / 2,
      size / 2,
      size / 2,
    );
    g.addColorStop(0, inner);
    g.addColorStop(1, outer);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
  }
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  return texture;
}
