import { useId } from "react";
import { cn } from "@/lib/utils";
import type { HourglassFrame } from "./frame";
import {
  HALF_HEIGHT,
  INNER_HEIGHT,
  glassProfile,
  innerRadius,
  sandLevels,
} from "./geometry";

/** 1 world unit = 100 SVG units; the neck sits at (100, 150). */
const S = 100;
const CX = 100;
const CY = 150;
const px = (r: number) => r * S;
const py = (y: number) => CY - y * S;

function outline(): string {
  const points = glassProfile(64);
  const right = points.map(([r, y]) => `${CX + px(r)},${py(y)}`);
  const left = [...points].reverse().map(([r, y]) => `${CX - px(r)},${py(y)}`);
  return `M${right.join(" L")} L${left.join(" L")} Z`;
}

function chamber(sign: 1 | -1): string {
  const steps = 40;
  const right: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const y = (i / steps) * INNER_HEIGHT * sign;
    right.push(`${CX + px(innerRadius(y))},${py(y)}`);
  }
  const left = right
    .map((p) => p.split(",").map(Number))
    .reverse()
    .map(([x, y]) => `${2 * CX - x},${y}`);
  return `M${CX},${py(0)} L${right.join(" L")} L${left.join(" L")} Z`;
}

const GLASS = outline();
const UPPER = chamber(1);
const LOWER = chamber(-1);
const CAP = py(HALF_HEIGHT) - 12;

/**
 * Lightweight hourglass for devices without (fast) WebGL, reduced motion or
 * 3D turned off. Same volume math as the 3D scene, drawn in SVG.
 */
export function Hourglass2D({
  frame,
  className,
  label,
}: {
  frame: HourglassFrame;
  className?: string;
  label?: string;
}) {
  const levels = sandLevels(frame.progress);
  const topY = py(levels.top);
  const dip = -px(levels.topCurve) / 2;
  const bottomY = py(levels.bottom);
  const mound = px(levels.bottomCurve) / 2;
  const pileTop = py(levels.pileTop);
  const width = px(innerRadius(levels.bottom)) + 4;
  const topWidth = px(innerRadius(levels.top)) + 4;
  const tone = frame.tone === "break" ? "hg-break" : "hg-focus";
  const id = useId().replace(/:/g, "");

  return (
    <svg
      viewBox="0 0 200 300"
      className={cn("hg2d", tone, className)}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      data-flowing={frame.flowing}
    >
      <defs>
        <clipPath id={`${id}-upper`}>
          <path d={UPPER} />
        </clipPath>
        <clipPath id={`${id}-lower`}>
          <path d={LOWER} />
        </clipPath>
        <linearGradient id={`${id}-sand`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" className="hg2d-sand-hi" />
          <stop offset="1" className="hg2d-sand-lo" />
        </linearGradient>
        <linearGradient id={`${id}-glass`} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="currentColor" stopOpacity="0.18" />
          <stop offset="0.35" stopColor="currentColor" stopOpacity="0.04" />
          <stop offset="0.8" stopColor="currentColor" stopOpacity="0.1" />
        </linearGradient>
      </defs>

      <ellipse
        cx={CX}
        cy={CY + px(HALF_HEIGHT) + 26}
        rx="70"
        ry="8"
        className="hg2d-shadow"
      />

      <path d={GLASS} fill={`url(#${id}-glass)`} />

      {!levels.topEmpty && (
        <g clipPath={`url(#${id}-upper)`}>
          <path
            d={`M${CX - topWidth},${topY} Q${CX},${topY + 2 * dip} ${CX + topWidth},${topY} L${CX + topWidth},${py(0)} L${CX - topWidth},${py(0)} Z`}
            fill={`url(#${id}-sand)`}
          />
        </g>
      )}
      {!levels.bottomEmpty && (
        <g clipPath={`url(#${id}-lower)`}>
          <path
            d={`M${CX - width},${bottomY + mound} Q${CX},${bottomY - 3 * mound} ${CX + width},${bottomY + mound} L${CX + width},${py(-INNER_HEIGHT)} L${CX - width},${py(-INNER_HEIGHT)} Z`}
            fill={`url(#${id}-sand)`}
          />
        </g>
      )}
      {frame.flowing && !levels.topEmpty && (
        <line x1={CX} y1={py(0)} x2={CX} y2={pileTop} className="hg2d-stream" />
      )}

      <path d={GLASS} className="hg2d-outline" />
      {[CAP, py(-HALF_HEIGHT) + 2].map((y) => (
        <rect
          key={y}
          x={CX - 80}
          y={y}
          width="160"
          height="10"
          rx="5"
          className="hg2d-cap"
        />
      ))}
      {[-69, 69].map((x) => (
        <line
          key={x}
          x1={CX + x}
          y1={CAP + 10}
          x2={CX + x}
          y2={py(-HALF_HEIGHT) + 2}
          className="hg2d-pillar"
        />
      ))}
    </svg>
  );
}
