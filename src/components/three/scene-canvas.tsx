"use client";

import { PerformanceMonitor } from "@react-three/drei";
import {
  Canvas,
  advance,
  useFrame,
  useStore,
  useThree,
  type CanvasProps,
} from "@react-three/fiber";
import { useInView } from "motion/react";
import {
  Component,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
  type RefObject,
} from "react";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { useDocumentVisible } from "@/hooks/use-document-visible";
import { cn } from "@/lib/utils";
import { setGpuDegraded } from "@/lib/webgl";

export interface SceneQuality {
  /** Ambient motion (floating, rotation, parallax) allowed. */
  ambientMotion: boolean;
  /** Adaptive quality factor from 0 (lowest) to 1 (highest). */
  factor: number;
  /** Whether the canvas is currently rendering continuously. */
  live: boolean;
  /** False while the scene is parked off the page (nothing renders then). */
  active: boolean;
}

const SceneQualityContext = createContext<SceneQuality>({
  ambientMotion: true,
  factor: 1,
  live: true,
  active: true,
});

/** Quality hints for components rendered inside a SceneCanvas. */
export function useSceneQuality() {
  return useContext(SceneQualityContext);
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; onError?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.warn("3D scene failed, showing fallback", error, info.componentStack);
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const MIN_DPR = 0.75;
/**
 * Consecutive low-frame-rate verdicts (~2.5 s each) at the lowest resolution
 * before Auto gives up on 3D. drei's own lipflops counts every verdict,
 * including good ones, so it would also trip on fast GPUs.
 */
const DEGRADE_AFTER = 4;

/** Drives an on-demand canvas at a capped frame rate. */
function FrameLimiter({ fps }: { fps: number }) {
  const invalidate = useThree((s) => s.invalidate);
  useEffect(() => {
    const interval = 1000 / fps;
    let last = 0;
    let id = 0;
    const loop = (time: number) => {
      id = requestAnimationFrame(loop);
      if (time - last >= interval - 2) {
        last = time;
        invalidate();
      }
    };
    id = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(id);
  }, [fps, invalidate]);
  return null;
}

/**
 * Holds the first draw until every shader in the scene has compiled. Drawing
 * straight away would block the page while the GPU compiles the programs;
 * compileAsync uses KHR_parallel_shader_compile to wait without blocking. A
 * positive-priority frame subscriber takes over rendering from R3F, so the
 * frames in between draw nothing (the canvas is still transparent).
 */
function PrecompileGate({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useFrame(() => {}, 1);
  useEffect(() => {
    let done = false;
    const finish = () => {
      if (done) return;
      done = true;
      onReady();
    };
    // Never hold the scene back for long if the status checks stall.
    const timeout = window.setTimeout(finish, 2500);
    gl.compileAsync(scene, camera).then(finish, finish);
    return () => {
      done = true;
      window.clearTimeout(timeout);
    };
  }, [gl, scene, camera, onReady]);
  return null;
}

type RootStore = ReturnType<typeof useStore>;

/** Hands the canvas's store to SceneCanvas, which lives outside the canvas. */
function StoreHandle({ storeRef }: { storeRef: RefObject<RootStore | null> }) {
  const store = useStore();
  useEffect(() => {
    storeRef.current = store;
    return () => {
      storeRef.current = null;
    };
  }, [storeRef, store]);
  return null;
}

/**
 * Reports once the first frame has been drawn. The canvas stays transparent
 * until then instead of showing an empty or partly built scene.
 */
function FirstPaint({ onPaint }: { onPaint: () => void }) {
  const reported = useRef(false);
  const invalidate = useThree((s) => s.invalidate);
  // Requests the first draw in on-demand mode too.
  useEffect(() => invalidate(), [invalidate]);
  useFrame(() => {
    if (reported.current) return;
    reported.current = true;
    // useFrame runs just before the draw; report on the next animation frame.
    requestAnimationFrame(onPaint);
  });
  return null;
}

/**
 * Shared React Three Fiber canvas: renders continuously only while `animate`
 * is set, the tab is visible and the canvas is on screen; otherwise it renders
 * on demand. Resolution adapts to the measured frame rate, a sustained low
 * frame rate marks the GPU as degraded (Auto then switches to 2D), and WebGL
 * errors or context loss show `fallback` (and call `onFailure`). The canvas
 * fades in briefly once its first frame is drawn; nothing stands in for it
 * while it starts. A scene that is moved between places on the page can be
 * parked with `active={false}`: it then draws nothing at all. Each move (a new
 * `placement`) redraws it at its new size before that frame is painted.
 */
export function SceneCanvas({
  children,
  fallback,
  className,
  animate = true,
  active = true,
  placement,
  maxDpr = 2,
  maxFps,
  camera,
  label,
  onFailure,
}: {
  children: ReactNode;
  fallback: ReactNode;
  className?: string;
  animate?: boolean;
  /** False while the canvas is parked off the page. */
  active?: boolean;
  /** Changes whenever the canvas is moved to another place on the page. */
  placement?: number;
  maxDpr?: number;
  /** Caps the frame rate while animating (long-running scenes). */
  maxFps?: number;
  camera?: CanvasProps["camera"];
  /** Accessible description; omit for purely decorative scenes. */
  label?: string;
  /** Called when the scene fails or loses its WebGL context. */
  onFailure?: () => void;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const storeRef = useRef<RootStore | null>(null);
  const onFailureRef = useRef(onFailure);
  useEffect(() => {
    onFailureRef.current = onFailure;
  }, [onFailure]);
  const reportFailure = useCallback(() => onFailureRef.current?.(), []);
  const inView = useInView(wrapperRef, { margin: "120px" });
  const documentVisible = useDocumentVisible();
  const motion = useEffectiveMotion();
  const [factor, setFactor] = useState(1);
  const [contextLost, setContextLost] = useState(false);
  const [painted, setPainted] = useState(false);
  const [compiled, setCompiled] = useState(false);
  // The scene is built one task after the WebGL context is created, so the
  // two don't add up to one long main-thread stall.
  const [built, setBuilt] = useState(false);
  const markCompiled = useCallback(() => setCompiled(true), []);
  const markPainted = useCallback(() => setPainted(true), []);
  const lowStreak = useRef(0);

  const live = active && animate && inView && documentVisible;
  const deviceDpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const ceiling = Math.max(MIN_DPR, Math.min(deviceDpr, maxDpr));
  const dpr = Math.round((MIN_DPR + (ceiling - MIN_DPR) * factor) * 4) / 4;

  // Moved to another place: the canvas still holds the frame (and the size) of
  // its previous place, and the resize observer only reports the new size after
  // this frame is painted. Draw the current state at the new size now, so the
  // first painted frame is already right.
  const placed = useRef(placement);
  useLayoutEffect(() => {
    const moved = placed.current !== placement;
    placed.current = placement;
    const store = storeRef.current;
    const wrapper = wrapperRef.current;
    if (!moved || !active || !store || !wrapper) return;
    const state = store.getState();
    const { width, height, top, left } = wrapper.getBoundingClientRect();
    if (width > 0 && height > 0) state.setSize(width, height, top, left);
    // No timestamp: a parked ("never") root keeps its own clock.
    advance(undefined as unknown as number, false, state);
  }, [active, placement]);

  if (contextLost) return <>{fallback}</>;

  return (
    <div
      ref={wrapperRef}
      className={cn("relative", className)}
      data-scene-state={live ? "running" : active ? "paused" : "parked"}
      data-scene-painted={painted && active}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <SceneErrorBoundary fallback={fallback} onError={reportFailure}>
        <SceneQualityContext.Provider
          value={{ ambientMotion: motion === "full", factor, live, active }}
        >
          <Canvas
            frameloop={!active ? "never" : live && !maxFps ? "always" : "demand"}
            dpr={dpr}
            camera={camera}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            style={{ opacity: painted ? 1 : 0, transition: "opacity 180ms ease-out" }}
            onCreated={({ gl }) => {
              // Reading every shader's info log is a synchronous GPU round
              // trip (~5–10 ms each on some drivers); keep it for development.
              gl.debug.checkShaderErrors = process.env.NODE_ENV !== "production";
              window.setTimeout(() => setBuilt(true), 0);
              gl.domElement.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
                setContextLost(true);
                reportFailure();
              });
            }}
          >
            {live && maxFps && <FrameLimiter fps={maxFps} />}
            {live && (
              <PerformanceMonitor
                factor={factor}
                // Judge the frame rate against the cap, not the display refresh rate.
                bounds={maxFps ? () => [maxFps * 0.6, maxFps * 0.9] : undefined}
                onChange={({ factor: next }) => setFactor(next)}
                onIncline={() => {
                  lowStreak.current = 0;
                }}
                onDecline={({ factor: next }) => {
                  lowStreak.current = next > 0 ? 0 : lowStreak.current + 1;
                  if (lowStreak.current >= DEGRADE_AFTER) setGpuDegraded(true);
                }}
              />
            )}
            <StoreHandle storeRef={storeRef} />
            {built && children}
            {/* After the children, so the whole scene is mounted when it compiles. */}
            {built && !compiled && <PrecompileGate onReady={markCompiled} />}
            {compiled && !painted && <FirstPaint onPaint={markPainted} />}
          </Canvas>
        </SceneQualityContext.Provider>
      </SceneErrorBoundary>
    </div>
  );
}
