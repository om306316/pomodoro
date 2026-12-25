"use client";

import { useTheme } from "next-themes";
import {
  Component,
  Suspense,
  createContext,
  lazy,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { createPortal } from "react-dom";
import { useVisualMode } from "@/components/three/visual-mode";
import { useEffectiveMotion } from "@/features/settings/appearance-store";
import { useTimerNow } from "@/features/timer/clock";
import type { TimerState } from "@/features/timer/engine";
import { useTimer, useTimerState } from "@/features/timer/timer-provider";
import { cn } from "@/lib/utils";
import { hourglassFrame } from "./frame";
import { Hourglass2D } from "./hourglass-2d";

type Hourglass3DComponent = (typeof import("./hourglass-3d"))["default"];

let hourglass3DModule: Promise<{ default: Hourglass3DComponent }> | null = null;
let loadedHourglass3D: Hourglass3DComponent | null = null;

/** Starts (once) loading the 3D hourglass code; later mounts render it at once. */
export function preloadHourglass3D() {
  hourglass3DModule ??= import("./hourglass-3d").then(
    (module) => {
      loadedHourglass3D = module.default;
      return module;
    },
    (error: unknown) => {
      // Not cached: a later visit (e.g. back online) tries the download again.
      hourglass3DModule = null;
      throw error;
    },
  );
  return hourglass3DModule;
}

/** Shows the SVG hourglass if the 3D code can't be downloaded (e.g. offline). */
class LoadFailureBoundary extends Component<
  { fallback: ReactNode; onError?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.props.onError?.();
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

const LABEL = "Hourglass showing how much of the current phase has passed";

/** SVG hourglass that repaints once per displayed second. */
function LiveHourglass2D({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const now = useTimerNow(state);
  return (
    <Hourglass2D
      frame={hourglassFrame(state, Math.max(now, state.segmentStartedAt ?? 0))}
      className={className}
      label={LABEL}
    />
  );
}

const Scene3D = memo(function Scene3D({
  state,
  className,
  active = true,
  placement,
  onFailure,
}: {
  state: TimerState;
  className?: string;
  active?: boolean;
  placement?: number;
  onFailure?: () => void;
}) {
  const { store } = useTimer();
  const motion = useEffectiveMotion();
  const { resolvedTheme } = useTheme();
  const read = useCallback(() => hourglassFrame(store.getState(), Date.now()), [store]);
  // Chosen once per mount so the canvas is never remounted mid-session. Once
  // the code is loaded it renders synchronously; otherwise a fresh lazy
  // wrapper (React caches a failed one for good) waits for the download.
  const [Hourglass3D] = useState(() => loadedHourglass3D ?? lazy(preloadHourglass3D));
  // The SVG is only for real failures (no WebGL, lost context); while the 3D
  // code loads the same box stays empty rather than flashing another drawing.
  // A parked scene shows nothing, so a failed one doesn't keep ticking.
  const failure = active ? <LiveHourglass2D state={state} className={className} /> : null;
  return (
    <LoadFailureBoundary fallback={failure} onError={onFailure}>
      <Suspense fallback={<div className={className} aria-hidden="true" />}>
        <Hourglass3D
          read={read}
          fallback={failure}
          version={state.rev}
          running={state.status === "running"}
          ambient={motion === "full"}
          light={resolvedTheme === "light"}
          active={active}
          placement={placement}
          className={className}
          label={LABEL}
          onFailure={onFailure}
        />
      </Suspense>
    </LoadFailureBoundary>
  );
});

type AttachHourglass = (slot: HTMLElement) => () => void;

const HourglassHostContext = createContext<AttachHourglass | null>(null);

/**
 * Keeps one 3D hourglass for the whole signed-in session. Creating a WebGL
 * scene (context, shaders, environment map) takes hundreds of milliseconds, so
 * instead of a new one on every Timer or Focus Mode visit the same canvas is
 * moved into whichever of them is showing. Moving a canvas keeps its context.
 * While neither is showing the scene is parked off the page and draws nothing;
 * a failed scene is rebuilt on the next visit.
 */
export function HourglassHost({ children }: { children: ReactNode }) {
  const mode = useVisualMode();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [attached, setAttached] = useState(false);
  const [placement, setPlacement] = useState(0);
  const [generation, setGeneration] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const slotRef = useRef<HTMLElement | null>(null);
  const failed = useRef(false);

  const attach = useCallback<AttachHourglass>((slot) => {
    let node = containerRef.current;
    if (!node) {
      // Created once: a portal into a different node would rebuild the scene.
      node = document.createElement("div");
      node.className = "size-full";
      containerRef.current = node;
      setContainer(node);
    }
    slotRef.current = slot;
    slot.appendChild(node);
    if (failed.current) {
      failed.current = false;
      setGeneration((value) => value + 1);
    }
    setAttached(true);
    setPlacement((value) => value + 1);
    const owned = node;
    return () => {
      // Another view may already have taken the scene over.
      if (slotRef.current !== slot) return;
      slotRef.current = null;
      owned.remove();
      setAttached(false);
    };
  }, []);
  const markFailed = useCallback(() => {
    failed.current = true;
  }, []);

  return (
    <HourglassHostContext.Provider value={attach}>
      {children}
      {mode === "3d" &&
        container &&
        createPortal(
          <HostedScene
            key={generation}
            active={attached}
            placement={placement}
            onFailure={markFailed}
          />,
          container,
        )}
    </HourglassHostContext.Provider>
  );
}

function HostedScene({
  active,
  placement,
  onFailure,
}: {
  active: boolean;
  placement: number;
  onFailure: () => void;
}) {
  const state = useTimerState();
  return (
    <Scene3D
      state={state}
      className="size-full"
      active={active}
      placement={placement}
      onFailure={onFailure}
    />
  );
}

/** Where the hosted hourglass is shown while this view is on the page. */
function HourglassSlot({
  attach,
  className,
}: {
  attach: AttachHourglass;
  className?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  // Before paint, so the scene is in place in the view's first frame.
  useLayoutEffect(() => (ref.current ? attach(ref.current) : undefined), [attach]);
  return <div ref={ref} className={className} />;
}

/**
 * The timer's hourglass: real-time 3D when the device and settings allow it,
 * otherwise the SVG version; nothing when the user turned it off. Both only
 * read the timer state; neither affects timing. Inside a HourglassHost the 3D
 * scene is the host's shared one.
 */
export function TimerHourglass({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const mode = useVisualMode();
  const attach = useContext(HourglassHostContext);
  if (mode === null) return <div className={cn(className)} aria-hidden="true" />;
  if (mode === "none") return null;
  if (mode === "2d") return <LiveHourglass2D state={state} className={className} />;
  if (attach) return <HourglassSlot attach={attach} className={className} />;
  return <Scene3D state={state} className={className} />;
}

/**
 * Loads the 3D hourglass in an idle moment after sign-in when it will be
 * used, so opening the timer or Focus Mode doesn't wait for the download.
 */
export function Hourglass3DPreload() {
  const mode = useVisualMode();
  useEffect(() => {
    if (mode !== "3d") return;
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    if (typeof window.requestIdleCallback !== "function") {
      const id = window.setTimeout(() => void preloadHourglass3D().catch(() => {}), 300);
      return () => window.clearTimeout(id);
    }
    const id = window.requestIdleCallback(
      () => void preloadHourglass3D().catch(() => {}),
      { timeout: 2000 },
    );
    return () => window.cancelIdleCallback(id);
  }, [mode]);
  return null;
}
