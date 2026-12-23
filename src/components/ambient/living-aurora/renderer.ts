import {
  buildPalette,
  DARK_SCENES,
  LIGHT_SCENES,
  LOWER_TIER,
  QUALITY,
  type AuroraScene,
  type Palette,
  type QualityTier,
  type Rgb,
  type SceneParams,
} from "./config";
import {
  AURORA_FRAGMENT,
  COMPOSITE_FRAGMENT,
  FULLSCREEN_VERTEX,
  PARTICLE_FRAGMENT,
  PARTICLE_VERTEX,
} from "./shaders";

export type AuroraRunState = "animated" | "still" | "paused";

/** Live numbers for diagnostics and the sustained-run check (`window.__livingAurora`). */
export interface AuroraStats {
  state: AuroraRunState;
  scene: AuroraScene;
  quality: QualityTier;
  frames: number;
  /** Smoothed interval between drawn frames (ms). */
  frameIntervalMs: number;
  /** Smoothed main-thread time spent issuing a frame (ms). */
  cpuMs: number;
  canvas: [number, number];
  aurora: [number, number];
  particles: number;
  downgrades: number;
}

const STILL_TIME = 47;
const PALETTE_KEYS = [
  "base0",
  "base1",
  "violet",
  "blue",
  "cyan",
  "pink",
  "particleNear",
  "particleFar",
  "halo",
] as const;

let colorContext: CanvasRenderingContext2D | null = null;

/** Normalizes any CSS color to 0–1 sRGB using a 1×1 canvas. */
function cssColor(value: string, fallback: Rgb): Rgb {
  if (!colorContext) {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    colorContext = canvas.getContext("2d", { willReadFrequently: true });
  }
  if (!colorContext || !value.trim()) return fallback;
  colorContext.clearRect(0, 0, 1, 1);
  colorContext.fillStyle = "#000";
  colorContext.fillStyle = value.trim();
  colorContext.fillRect(0, 0, 1, 1);
  const [r, g, b] = colorContext.getImageData(0, 0, 1, 1).data;
  return [r / 255, g / 255, b / 255];
}

function compile(gl: WebGLRenderingContext, type: number, source: string) {
  const shader = gl.createShader(type);
  if (!shader) throw new Error("createShader failed");
  gl.shaderSource(shader, source);
  gl.compileShader(shader);
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    throw new Error(gl.getShaderInfoLog(shader) ?? "shader compile failed");
  }
  return shader;
}

interface Program {
  program: WebGLProgram;
  u: Record<string, WebGLUniformLocation | null>;
}

function link(
  gl: WebGLRenderingContext,
  vertex: string,
  fragment: string,
  attributes: string[],
  uniforms: string[],
): Program {
  const program = gl.createProgram();
  if (!program) throw new Error("createProgram failed");
  gl.attachShader(program, compile(gl, gl.VERTEX_SHADER, vertex));
  gl.attachShader(program, compile(gl, gl.FRAGMENT_SHADER, fragment));
  attributes.forEach((name, index) => gl.bindAttribLocation(program, index, name));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) ?? "program link failed");
  }
  const u: Program["u"] = {};
  for (const name of uniforms) u[name] = gl.getUniformLocation(program, name);
  return { program, u };
}

/** Deterministic pseudo-random sequence so particle layouts are stable. */
function seeded(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ease = (current: number, target: number, rate: number, dt: number) =>
  current + (target - current) * (1 - Math.exp(-dt * rate));

/**
 * Living aurora: a low-resolution aurora pass rendered to a texture, a
 * full-resolution composite (cursor halo, dithering) and GPU-animated
 * particles. Runs outside React; the component only toggles modes.
 */
export class LivingAuroraRenderer {
  private gl: WebGLRenderingContext;
  private aurora: Program;
  private composite: Program;
  private particles: Program;
  private triangle: WebGLBuffer;
  private particleBuffer: WebGLBuffer;
  private particleCount = 0;
  private texture: WebGLTexture;
  private framebuffer: WebGLFramebuffer;

  private tier: QualityTier;
  private scene: AuroraScene;
  private paletteTarget: Palette;
  private palette: Palette;
  private params: SceneParams;

  private mode: AuroraRunState | null = null;
  private raf = 0;
  private lastTick = 0;
  private lastDraw = 0;
  private time = STILL_TIME;
  private slowFrames = 0;
  private interactive: boolean;

  private pointerTarget = { x: 0, y: 0 };
  private pointer = { x: 0, y: 0 };
  private cursorTarget = { x: 0.5, y: 0.5 };
  private cursor = { x: 0.5, y: 0.5 };
  private haloTarget = 0;
  private halo = 0;
  private lastPointerMove = 0;

  private observer: MutationObserver;
  private onContextLost: (event: Event) => void;
  private contextLost = false;
  readonly stats: AuroraStats;

  constructor(
    private canvas: HTMLCanvasElement,
    options: { scene: AuroraScene; tier: QualityTier; onContextLost: () => void },
  ) {
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      premultipliedAlpha: true,
      preserveDrawingBuffer: false,
      powerPreference: "low-power",
    });
    if (!gl) throw new Error("WebGL unavailable");
    this.gl = gl;
    this.tier = options.tier;
    this.scene = options.scene;
    this.interactive =
      window.matchMedia?.("(hover: hover) and (pointer: fine)").matches ?? false;

    this.aurora = link(
      gl,
      FULLSCREEN_VERTEX,
      AURORA_FRAGMENT,
      ["aPos"],
      [
        "uRes",
        "uTime",
        "uPointer",
        "uBase0",
        "uBase1",
        "uViolet",
        "uBlue",
        "uCyan",
        "uPink",
        "uIntensity",
        "uSpread",
        "uRays",
        "uVeil",
        "uLight",
      ],
    );
    this.composite = link(
      gl,
      FULLSCREEN_VERTEX,
      COMPOSITE_FRAGMENT,
      ["aPos"],
      ["uTex", "uRes", "uHalo", "uHaloStrength", "uHaloColor", "uLight", "uSeed"],
    );
    this.particles = link(
      gl,
      PARTICLE_VERTEX,
      PARTICLE_FRAGMENT,
      ["aSeed", "aProps"],
      [
        "uTime",
        "uRes",
        "uPointer",
        "uCursor",
        "uCursorActive",
        "uVisible",
        "uPixelRatio",
        "uNear",
        "uFar",
      ],
    );

    const triangle = gl.createBuffer();
    const particleBuffer = gl.createBuffer();
    const texture = gl.createTexture();
    const framebuffer = gl.createFramebuffer();
    if (!triangle || !particleBuffer || !texture || !framebuffer) {
      throw new Error("WebGL resource allocation failed");
    }
    this.triangle = triangle;
    this.particleBuffer = particleBuffer;
    this.texture = texture;
    this.framebuffer = framebuffer;
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    this.paletteTarget = this.readPalette();
    this.palette = structuredClone(this.paletteTarget);
    this.params = { ...this.sceneTarget() };

    this.stats = {
      state: "still",
      scene: this.scene,
      quality: this.tier,
      frames: 0,
      frameIntervalMs: 0,
      cpuMs: 0,
      canvas: [0, 0],
      aurora: [0, 0],
      particles: 0,
      downgrades: 0,
    };

    this.buildParticles();
    this.resize();

    this.observer = new MutationObserver(() => {
      this.paletteTarget = this.readPalette();
      if (this.mode !== "animated") {
        this.palette = structuredClone(this.paletteTarget);
        this.params = { ...this.sceneTarget() };
        this.drawStill();
      }
    });
    this.observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["class", "data-accent"],
    });
    window.addEventListener("resize", this.onResize);
    window.addEventListener("pointermove", this.onPointerMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", this.onPointerLeave);
    this.onContextLost = (event: Event) => {
      event.preventDefault();
      this.contextLost = true;
      this.stopLoop();
      options.onContextLost();
    };
    canvas.addEventListener("webglcontextlost", this.onContextLost);
  }

  /* ------------------------------------------------------------------ */
  /* Public controls                                                     */
  /* ------------------------------------------------------------------ */

  setScene(scene: AuroraScene) {
    if (scene === this.scene) return;
    this.scene = scene;
    this.stats.scene = scene;
    if (this.mode !== "animated") {
      this.params = { ...this.sceneTarget() };
      this.drawStill();
    }
  }

  /** animated: continuous loop · still: one frame · paused: keep last frame (hidden tab). */
  setMode(mode: AuroraRunState) {
    if (mode === this.mode && (mode !== "animated" || this.raf)) return;
    this.mode = mode;
    this.stats.state = mode;
    this.canvas.dataset.aurora = mode;
    if (mode === "animated") {
      this.lastTick = 0;
      this.lastDraw = 0;
      this.raf = requestAnimationFrame(this.tick);
      return;
    }
    this.stopLoop();
    if (mode === "still") {
      this.palette = structuredClone(this.paletteTarget);
      this.params = { ...this.sceneTarget() };
      this.drawStill();
    }
  }

  destroy() {
    this.stopLoop();
    this.observer.disconnect();
    this.canvas.removeEventListener("webglcontextlost", this.onContextLost);
    window.removeEventListener("resize", this.onResize);
    window.removeEventListener("pointermove", this.onPointerMove);
    document.documentElement.removeEventListener("pointerleave", this.onPointerLeave);
    // Objects from a lost context are already gone; deleting them on the restored context warns.
    if (this.contextLost) return;
    const { gl } = this;
    gl.deleteBuffer(this.triangle);
    gl.deleteBuffer(this.particleBuffer);
    gl.deleteTexture(this.texture);
    gl.deleteFramebuffer(this.framebuffer);
    for (const p of [this.aurora, this.composite, this.particles])
      gl.deleteProgram(p.program);
  }

  /* ------------------------------------------------------------------ */
  /* Setup                                                               */
  /* ------------------------------------------------------------------ */

  private sceneTarget(): SceneParams {
    return (this.paletteTarget.light ? LIGHT_SCENES : DARK_SCENES)[this.scene];
  }

  private readPalette(): Palette {
    const root = document.documentElement;
    const styles = getComputedStyle(root);
    const light = !root.classList.contains("dark");
    const accent = cssColor(styles.getPropertyValue("--ring"), [0.55, 0.42, 1]);
    const secondary = cssColor(styles.getPropertyValue("--brand-2"), [0.31, 0.55, 1]);
    return buildPalette(accent, secondary, light);
  }

  private buildParticles() {
    const count = QUALITY[this.tier].particles;
    const random = seeded(20_240_917);
    const data = new Float32Array(count * 8);
    for (let i = 0; i < count; i++) {
      const o = i * 8;
      data[o] = random();
      data[o + 1] = random();
      data[o + 2] = random() ** 1.6;
      data[o + 3] = random() * Math.PI * 2;
      data[o + 4] = random();
      data[o + 5] = random();
      data[o + 6] = random() < 0.35 ? 0.5 + random() * 0.5 : random() * 0.2;
      data[o + 7] = (i + 0.5) / count;
    }
    const { gl } = this;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    this.particleCount = count;
    this.stats.particles = count;
  }

  private resize() {
    const quality = QUALITY[this.tier];
    const cssWidth = Math.max(1, window.innerWidth);
    const cssHeight = Math.max(1, window.innerHeight);
    const dpr = Math.min(window.devicePixelRatio || 1, quality.dprCap);
    const width = Math.round(cssWidth * dpr);
    const height = Math.round(cssHeight * dpr);
    if (this.canvas.width !== width || this.canvas.height !== height) {
      this.canvas.width = width;
      this.canvas.height = height;
    }
    const auroraWidth = Math.max(
      2,
      Math.round(Math.min(cssWidth * quality.auroraScale, quality.auroraMaxWidth)),
    );
    const auroraHeight = Math.max(2, Math.round((auroraWidth * cssHeight) / cssWidth));
    const { gl } = this;
    if (this.stats.aurora[0] !== auroraWidth || this.stats.aurora[1] !== auroraHeight) {
      gl.bindTexture(gl.TEXTURE_2D, this.texture);
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        auroraWidth,
        auroraHeight,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        null,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
      gl.framebufferTexture2D(
        gl.FRAMEBUFFER,
        gl.COLOR_ATTACHMENT0,
        gl.TEXTURE_2D,
        this.texture,
        0,
      );
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    }
    this.stats.canvas = [width, height];
    this.stats.aurora = [auroraWidth, auroraHeight];
  }

  /* ------------------------------------------------------------------ */
  /* Input                                                               */
  /* ------------------------------------------------------------------ */

  private onResize = () => {
    this.resize();
    if (this.mode !== "animated") this.drawStill();
  };

  private onPointerMove = (event: PointerEvent) => {
    if (!this.interactive || event.pointerType === "touch") return;
    const x = event.clientX / Math.max(1, window.innerWidth);
    const y = 1 - event.clientY / Math.max(1, window.innerHeight);
    this.pointerTarget.x = x * 2 - 1;
    this.pointerTarget.y = y * 2 - 1;
    this.cursorTarget.x = x;
    this.cursorTarget.y = y;
    this.haloTarget = 1;
    this.lastPointerMove = performance.now();
  };

  private onPointerLeave = () => {
    this.haloTarget = 0;
    this.pointerTarget.x = 0;
    this.pointerTarget.y = 0;
  };

  /* ------------------------------------------------------------------ */
  /* Loop                                                                */
  /* ------------------------------------------------------------------ */

  private stopLoop() {
    cancelAnimationFrame(this.raf);
    this.raf = 0;
  }

  private tick = (now: number) => {
    this.raf = requestAnimationFrame(this.tick);
    const quality = QUALITY[this.tier];
    const interval = 1000 / quality.fps;
    if (this.lastDraw && now - this.lastDraw < interval - 2) return;
    const dt = this.lastTick
      ? Math.min(0.1, (now - this.lastTick) / 1000)
      : 1 / quality.fps;
    if (this.lastDraw) {
      const drawn = now - this.lastDraw;
      this.stats.frameIntervalMs = this.stats.frameIntervalMs
        ? this.stats.frameIntervalMs * 0.95 + drawn * 0.05
        : drawn;
      this.slowFrames =
        drawn > interval * 1.6 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
      if (this.slowFrames > quality.fps * 4) this.downgrade();
    }
    this.lastTick = now;
    this.lastDraw = now;
    const started = performance.now();
    this.update(dt, now);
    this.render();
    const cpu = performance.now() - started;
    this.stats.cpuMs = this.stats.cpuMs ? this.stats.cpuMs * 0.95 + cpu * 0.05 : cpu;
    this.stats.frames += 1;
  };

  private downgrade() {
    this.slowFrames = 0;
    const lower = LOWER_TIER[this.tier];
    if (!lower) return;
    this.tier = lower;
    this.stats.quality = lower;
    this.stats.downgrades += 1;
    this.buildParticles();
    this.resize();
  }

  private update(dt: number, now: number) {
    const target = this.sceneTarget();
    const p = this.params;
    p.intensity = ease(p.intensity, target.intensity, 1.4, dt);
    p.spread = ease(p.spread, target.spread, 1.2, dt);
    p.speed = ease(p.speed, target.speed, 1.2, dt);
    p.particles = ease(p.particles, target.particles, 1.2, dt);
    p.rays = ease(p.rays, target.rays, 1.2, dt);
    p.veil = ease(p.veil, target.veil, 1.2, dt);
    p.halo = ease(p.halo, target.halo, 2, dt);
    for (const key of PALETTE_KEYS) {
      const from = this.palette[key];
      const to = this.paletteTarget[key];
      for (let i = 0; i < 3; i++) from[i] = ease(from[i], to[i], 3, dt);
    }
    this.palette.light = ease(this.palette.light, this.paletteTarget.light, 3, dt);

    this.time += dt * p.speed;
    if (this.time > 7200) this.time = STILL_TIME;

    if (this.interactive) {
      if (now - this.lastPointerMove > 4000) this.haloTarget = 0;
    } else {
      // No hover-capable pointer: very slow automatic drift instead of cursor input.
      this.pointerTarget.x = Math.sin(this.time * 0.05) * 0.35;
      this.pointerTarget.y = Math.sin(this.time * 0.037 + 1.3) * 0.25;
    }
    this.pointer.x = ease(this.pointer.x, this.pointerTarget.x, 1.6, dt);
    this.pointer.y = ease(this.pointer.y, this.pointerTarget.y, 1.6, dt);
    this.cursor.x = ease(this.cursor.x, this.cursorTarget.x, 5, dt);
    this.cursor.y = ease(this.cursor.y, this.cursorTarget.y, 5, dt);
    this.halo = ease(
      this.halo,
      this.haloTarget,
      this.haloTarget > this.halo ? 3 : 1.2,
      dt,
    );
  }

  private drawStill() {
    this.pointer.x = this.pointer.y = 0;
    this.halo = 0;
    this.time = STILL_TIME;
    this.render();
  }

  /** Test hook: jump to a point in the aurora's motion with settled scene and palette. */
  seek(time: number) {
    this.time = time;
    this.params = { ...this.sceneTarget() };
    this.palette = structuredClone(this.paletteTarget);
    this.render();
  }

  private render() {
    const { gl, palette, params } = this;
    const [width, height] = this.stats.canvas;
    const [auroraWidth, auroraHeight] = this.stats.aurora;

    gl.bindBuffer(gl.ARRAY_BUFFER, this.triangle);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disableVertexAttribArray(1);

    // 1. Aurora into the low-resolution texture.
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.framebuffer);
    gl.viewport(0, 0, auroraWidth, auroraHeight);
    const a = this.aurora.u;
    gl.useProgram(this.aurora.program);
    gl.uniform2f(a.uRes, auroraWidth, auroraHeight);
    gl.uniform1f(a.uTime, this.time);
    gl.uniform2f(a.uPointer, this.pointer.x, this.pointer.y);
    gl.uniform3fv(a.uBase0, palette.base0);
    gl.uniform3fv(a.uBase1, palette.base1);
    gl.uniform3fv(a.uViolet, palette.violet);
    gl.uniform3fv(a.uBlue, palette.blue);
    gl.uniform3fv(a.uCyan, palette.cyan);
    gl.uniform3fv(a.uPink, palette.pink);
    gl.uniform1f(a.uIntensity, params.intensity);
    gl.uniform1f(a.uSpread, params.spread);
    gl.uniform1f(a.uRays, params.rays);
    gl.uniform1f(a.uVeil, params.veil);
    gl.uniform1f(a.uLight, palette.light);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 2. Composite at full resolution with the cursor halo.
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, width, height);
    const c = this.composite.u;
    gl.useProgram(this.composite.program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.texture);
    gl.uniform1i(c.uTex, 0);
    gl.uniform2f(c.uRes, width, height);
    gl.uniform2f(c.uHalo, this.cursor.x * width, this.cursor.y * height);
    gl.uniform1f(c.uHaloStrength, this.halo * params.halo);
    gl.uniform3fv(c.uHaloColor, palette.halo);
    gl.uniform1f(c.uLight, palette.light);
    gl.uniform1f(c.uSeed, (this.stats.frames % 61) * 1.37);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // 3. Particles, premultiplied alpha over the aurora.
    if (params.particles > 0.01) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.particleBuffer);
      gl.enableVertexAttribArray(0);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 32, 0);
      gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 32, 16);
      const pu = this.particles.u;
      gl.useProgram(this.particles.program);
      gl.uniform1f(pu.uTime, this.time);
      gl.uniform2f(pu.uRes, width, height);
      gl.uniform2f(pu.uPointer, this.pointer.x, this.pointer.y);
      gl.uniform2f(pu.uCursor, this.cursor.x, this.cursor.y);
      gl.uniform1f(pu.uCursorActive, this.halo);
      gl.uniform1f(pu.uVisible, params.particles);
      gl.uniform1f(pu.uPixelRatio, width / Math.max(1, window.innerWidth));
      gl.uniform3fv(pu.uNear, palette.particleNear);
      gl.uniform3fv(pu.uFar, palette.particleFar);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.drawArrays(gl.POINTS, 0, this.particleCount);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(1);
    }
  }
}
