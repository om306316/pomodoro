"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, useFrame, useThree, type CanvasProps } from "@react-three/fiber";
import { AnimatePresence, motion as Motion, useInView } from "motion/react";
import {
  Component,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ErrorInfo,
  type ReactNode,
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
}

const SceneQualityContext = createContext<SceneQuality>({
  ambientMotion: true,
  factor: 1,
  live: true,
});

/** Quality hints for components rendered inside a SceneCanvas. */
export function useSceneQuality() {
  return useContext(SceneQualityContext);
}

class SceneErrorBoundary extends Component<
  { fallback: ReactNode; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown, info: ErrorInfo) {
    console.warn("3D scene failed, showing fallback", error, info.componentStack);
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
 * Reports once the first frame has been drawn. The first render compiles the
 * shaders and can take a few hundred milliseconds, so the fallback stays
 * visible until then instead of leaving an empty canvas.
 */
function FirstPaint({ onPaint }: { onPaint: () => void }) {
  const reported = useRef(false);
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
 * errors or context loss show `fallback`. The fallback also covers the canvas
 * until its first frame is drawn, then fades out.
 */
export function SceneCanvas({
  children,
  fallback,
  className,
  animate = true,
  maxDpr = 2,
  maxFps,
  camera,
  label,
}: {
  children: ReactNode;
  fallback: ReactNode;
  className?: string;
  animate?: boolean;
  maxDpr?: number;
  /** Caps the frame rate while animating (long-running scenes). */
  maxFps?: number;
  camera?: CanvasProps["camera"];
  /** Accessible description; omit for purely decorative scenes. */
  label?: string;
}) {
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inView = useInView(wrapperRef, { margin: "120px" });
  const documentVisible = useDocumentVisible();
  const motion = useEffectiveMotion();
  const [factor, setFactor] = useState(1);
  const [contextLost, setContextLost] = useState(false);
  const [painted, setPainted] = useState(false);
  const lowStreak = useRef(0);

  const live = animate && inView && documentVisible;
  const deviceDpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
  const ceiling = Math.max(MIN_DPR, Math.min(deviceDpr, maxDpr));
  const dpr = Math.round((MIN_DPR + (ceiling - MIN_DPR) * factor) * 4) / 4;

  if (contextLost) return <>{fallback}</>;

  return (
    <div
      ref={wrapperRef}
      className={cn("relative", className)}
      data-scene-state={live ? "running" : "paused"}
      data-scene-painted={painted}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <SceneErrorBoundary fallback={fallback}>
        <SceneQualityContext.Provider
          value={{ ambientMotion: motion === "full", factor, live }}
        >
          <Canvas
            frameloop={live && !maxFps ? "always" : "demand"}
            dpr={dpr}
            camera={camera}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            style={{ opacity: painted ? 1 : 0, transition: "opacity 450ms ease-out" }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
                setContextLost(true);
              });
            }}
          >
            {!painted && <FirstPaint onPaint={() => setPainted(true)} />}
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
            {children}
          </Canvas>
        </SceneQualityContext.Provider>
        <AnimatePresence>
          {!painted && (
            <Motion.div
              key="scene-fallback"
              aria-hidden="true"
              className="pointer-events-none absolute inset-0"
              exit={{ opacity: 0, transition: { duration: 0.45, ease: "easeOut" } }}
            >
              {fallback}
            </Motion.div>
          )}
        </AnimatePresence>
      </SceneErrorBoundary>
    </div>
  );
}
