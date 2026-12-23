/**
 * WebGL capability detection used to choose between the 3D scenes and their
 * lightweight fallbacks. Detection runs once per page load (client only).
 */

export type GpuTier = "none" | "software" | "hardware";

export interface WebGLInfo {
  tier: GpuTier;
  webgl2: boolean;
  /** Unmasked renderer string when the browser exposes it (e.g. "ANGLE (Qualcomm, Adreno …)"). */
  renderer: string | null;
}

const SOFTWARE_RENDERER =
  /swiftshader|llvmpipe|softpipe|lavapipe|software|basic render|microsoft basic|mesa offscreen/i;

const NO_WEBGL: WebGLInfo = { tier: "none", webgl2: false, renderer: null };

let cached: WebGLInfo | null = null;

function release(gl: WebGLRenderingContext | WebGL2RenderingContext | null) {
  gl?.getExtension("WEBGL_lose_context")?.loseContext();
}

export function isSoftwareRenderer(renderer: string | null): boolean {
  return renderer !== null && SOFTWARE_RENDERER.test(renderer);
}

export function detectWebGL(): WebGLInfo {
  if (cached) return cached;
  if (typeof document === "undefined") return NO_WEBGL;
  let info = NO_WEBGL;
  try {
    const canvas = document.createElement("canvas");
    const gl2 = canvas.getContext("webgl2");
    const gl = gl2 ?? canvas.getContext("webgl");
    if (gl) {
      const debug = gl.getExtension("WEBGL_debug_renderer_info");
      const renderer = String(
        gl.getParameter(debug ? debug.UNMASKED_RENDERER_WEBGL : gl.RENDERER) ?? "",
      );
      // Browsers refuse this flag when they would fall back to a slow software path.
      const probe = document
        .createElement("canvas")
        .getContext(gl2 ? "webgl2" : "webgl", { failIfMajorPerformanceCaveat: true });
      const software = !probe || isSoftwareRenderer(renderer);
      release(probe as WebGLRenderingContext | null);
      release(gl);
      info = {
        tier: software ? "software" : "hardware",
        webgl2: gl2 !== null,
        renderer: renderer || null,
      };
    }
  } catch {
    info = NO_WEBGL;
  }
  cached = info;
  return info;
}

/* -------------------------------------------------------------------------- */
/* Runtime downgrade: set when a 3D scene cannot hold a usable frame rate.     */
/* -------------------------------------------------------------------------- */

const DEGRADED_KEY = "ff:gpu-degraded";
const degradedListeners = new Set<() => void>();

export function isGpuDegraded(): boolean {
  try {
    return sessionStorage.getItem(DEGRADED_KEY) === "1";
  } catch {
    return false;
  }
}

export function setGpuDegraded(value: boolean) {
  try {
    if (value) sessionStorage.setItem(DEGRADED_KEY, "1");
    else sessionStorage.removeItem(DEGRADED_KEY);
  } catch {
    // sessionStorage unavailable: the downgrade still applies to listeners below.
  }
  for (const listener of degradedListeners) listener();
}

export function subscribeGpuDegraded(listener: () => void) {
  degradedListeners.add(listener);
  return () => {
    degradedListeners.delete(listener);
  };
}
