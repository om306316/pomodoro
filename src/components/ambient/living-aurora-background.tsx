"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { useWebGLInfo } from "@/components/three/visual-mode";
import { useAppearance, useEffectiveMotion } from "@/features/settings/appearance-store";
import { useDocumentVisible } from "@/hooks/use-document-visible";
import { useFirebaseEmulators } from "@/lib/firebase/config";
import { cn } from "@/lib/utils";
import {
  pickQualityTier,
  resolveBackgroundMode,
  sceneForPath,
  type BackgroundMode,
} from "./living-aurora/config";
import { LivingAuroraRenderer, type AuroraStats } from "./living-aurora/renderer";
import { useAuroraSceneOverride } from "./living-aurora/scene-store";

declare global {
  interface Window {
    __livingAurora?: AuroraStats;
    __livingAuroraSeek?: (time: number) => void;
  }
}

export type { BackgroundMode };

/** How the background renders for the current settings and device (see resolveBackgroundMode). */
export function useBackgroundMode(failed = false): BackgroundMode | null {
  const { animatedBackground } = useAppearance();
  const motion = useEffectiveMotion();
  const webgl = useWebGLInfo();
  if (!webgl) return null;
  return resolveBackgroundMode({
    enabled: animatedBackground,
    motion,
    webgl: webgl.tier,
    failed,
  });
}

/**
 * One persistent background for the whole app, mounted once in the root
 * providers. Route changes only change the scene uniforms, so the WebGL
 * context and animation never restart between pages.
 */
export function LivingAuroraBackground() {
  const pathname = usePathname();
  const override = useAuroraSceneOverride();
  const scene = override ?? sceneForPath(pathname);
  const [failed, setFailed] = useState(false);
  const mode = useBackgroundMode(failed);
  const visible = useDocumentVisible();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const rendererRef = useRef<LivingAuroraRenderer | null>(null);
  const sceneRef = useRef(scene);
  const [ready, setReady] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  /** Bumped when the browser restores a lost WebGL context, to rebuild GPU resources. */
  const [generation, setGeneration] = useState(0);
  const useCanvas = mode === "animated" || mode === "still";

  useEffect(() => {
    sceneRef.current = scene;
    rendererRef.current?.setScene(scene);
  }, [scene]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!useCanvas || !canvas) return;
    let renderer: LivingAuroraRenderer;
    const onRestored = () => {
      setContextLost(false);
      setGeneration((value) => value + 1);
    };
    try {
      renderer = new LivingAuroraRenderer(canvas, {
        scene: sceneRef.current,
        tier: pickQualityTier(),
        // GPU resets, driver updates or sleep can drop the context during long
        // sessions: show the CSS layer until the browser restores it.
        onContextLost: () => {
          setContextLost(true);
          canvas.addEventListener("webglcontextrestored", onRestored, { once: true });
        },
      });
    } catch (error) {
      console.warn("Living aurora unavailable, using the CSS background", error);
      queueMicrotask(() => setFailed(true));
      return;
    }
    rendererRef.current = renderer;
    window.__livingAurora = renderer.stats;
    // Emulator builds only: lets automated contrast checks sample the whole motion cycle.
    if (useFirebaseEmulators) window.__livingAuroraSeek = (time) => renderer.seek(time);
    const frame = requestAnimationFrame(() => setReady(true));
    return () => {
      cancelAnimationFrame(frame);
      canvas.removeEventListener("webglcontextrestored", onRestored);
      renderer.destroy();
      rendererRef.current = null;
      delete window.__livingAurora;
      delete window.__livingAuroraSeek;
      setReady(false);
    };
  }, [useCanvas, generation]);

  useEffect(() => {
    const renderer = rendererRef.current;
    if (!renderer || !mode) return;
    if (mode === "animated") renderer.setMode(visible ? "animated" : "paused");
    else if (mode === "still") renderer.setMode("still");
  }, [mode, visible, useCanvas, generation]);

  return (
    <>
      <div
        className="app-backdrop"
        data-background={contextLost ? "context-lost" : (mode ?? "pending")}
        aria-hidden="true"
      />
      {useCanvas && (
        <canvas
          ref={canvasRef}
          aria-hidden="true"
          data-aurora-scene={scene}
          className={cn(
            "pointer-events-none fixed inset-0 -z-1 block h-full w-full transition-opacity duration-1000 ease-out",
            ready && !contextLost ? "opacity-100" : "opacity-0",
          )}
        />
      )}
    </>
  );
}
