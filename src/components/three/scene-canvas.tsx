"use client";

import { PerformanceMonitor } from "@react-three/drei";
import { Canvas, type CanvasProps } from "@react-three/fiber";
import { useInView } from "motion/react";
import {
  Component,
  createContext,
  useContext,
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
 * Shared React Three Fiber canvas: renders continuously only while `animate`
 * is set, the tab is visible and the canvas is on screen; otherwise it renders
 * on demand. Resolution adapts to the measured frame rate, a sustained low
 * frame rate marks the GPU as degraded (Auto then switches to 2D), and WebGL
 * errors or context loss show `fallback`.
 */
export function SceneCanvas({
  children,
  fallback,
  className,
  animate = true,
  maxDpr = 2,
  camera,
  label,
}: {
  children: ReactNode;
  fallback: ReactNode;
  className?: string;
  animate?: boolean;
  maxDpr?: number;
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
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
    >
      <SceneErrorBoundary fallback={fallback}>
        <SceneQualityContext.Provider
          value={{ ambientMotion: motion === "full", factor, live }}
        >
          <Canvas
            frameloop={live ? "always" : "demand"}
            dpr={dpr}
            camera={camera}
            gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
            onCreated={({ gl }) => {
              gl.domElement.addEventListener("webglcontextlost", (event) => {
                event.preventDefault();
                setContextLost(true);
              });
            }}
          >
            {live && (
              <PerformanceMonitor
                flipflops={4}
                onChange={({ factor: next }) => setFactor(next)}
                onFallback={() => {
                  setFactor(0);
                  setGpuDegraded(true);
                }}
              />
            )}
            {children}
          </Canvas>
        </SceneQualityContext.Provider>
      </SceneErrorBoundary>
    </div>
  );
}
