/**
 * Hourglass shape and sand-volume math (pure, no three.js). The glass is a
 * surface of revolution around the y axis with the neck at y = 0. Sand levels
 * are derived from volume, so the upper chamber drains and the lower one fills
 * at the rates a real hourglass would show for the same elapsed fraction.
 */

/** Half the glass height; the glass spans y ∈ [−HALF_HEIGHT, HALF_HEIGHT]. */
export const HALF_HEIGHT = 1.2;
/** Glass wall thickness. */
export const WALL = 0.032;
/** Inner chamber extent from the neck. */
export const INNER_HEIGHT = HALF_HEIGHT - WALL;
/** Share of one chamber's volume that is sand. */
export const SAND_FRACTION = 0.5;

/** Outer radius of the upper half at height y (mirrored for the lower half). */
const PROFILE: ReadonlyArray<readonly [number, number]> = [
  [0, 0.058],
  [0.05, 0.068],
  [0.16, 0.15],
  [0.32, 0.32],
  [0.52, 0.5],
  [0.74, 0.6],
  [0.94, 0.61],
  [1.08, 0.56],
  [1.16, 0.47],
  [1.2, 0.4],
];

/** Monotone cubic (Fritsch–Carlson) interpolation: smooth, no overshoot. */
function monotoneCubic(points: ReadonlyArray<readonly [number, number]>) {
  const n = points.length;
  const xs = points.map((p) => p[0]);
  const ys = points.map((p) => p[1]);
  const delta: number[] = [];
  for (let i = 0; i < n - 1; i++) delta.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  const m: number[] = [delta[0]];
  for (let i = 1; i < n - 1; i++) {
    m.push(delta[i - 1] * delta[i] <= 0 ? 0 : (delta[i - 1] + delta[i]) / 2);
  }
  m.push(delta[n - 2]);
  for (let i = 0; i < n - 1; i++) {
    if (delta[i] === 0) {
      m[i] = 0;
      m[i + 1] = 0;
      continue;
    }
    const a = m[i] / delta[i];
    const b = m[i + 1] / delta[i];
    const s = a * a + b * b;
    if (s > 9) {
      const t = 3 / Math.sqrt(s);
      m[i] = t * a * delta[i];
      m[i + 1] = t * b * delta[i];
    }
  }
  return (x: number) => {
    if (x <= xs[0]) return ys[0];
    if (x >= xs[n - 1]) return ys[n - 1];
    let i = 0;
    while (x > xs[i + 1]) i++;
    const h = xs[i + 1] - xs[i];
    const t = (x - xs[i]) / h;
    const t2 = t * t;
    const t3 = t2 * t;
    return (
      (2 * t3 - 3 * t2 + 1) * ys[i] +
      (t3 - 2 * t2 + t) * h * m[i] +
      (-2 * t3 + 3 * t2) * ys[i + 1] +
      (t3 - t2) * h * m[i + 1]
    );
  };
}

const outer = monotoneCubic(PROFILE);

export function outerRadius(y: number): number {
  return outer(Math.min(HALF_HEIGHT, Math.abs(y)));
}

export function innerRadius(y: number): number {
  return Math.max(0.012, outerRadius(y) - WALL);
}

/** Widest inner radius (used to scale the sand surface curvature). */
export const MAX_INNER_RADIUS = Math.max(...PROFILE.map(([, r]) => r)) - WALL;

/** [radius, y] pairs from bottom to top for the glass lathe, denser near the neck. */
export function glassProfile(samples = 96): Array<[number, number]> {
  const points: Array<[number, number]> = [];
  for (let i = 0; i <= samples; i++) {
    const u = (i / samples) * 2 - 1;
    const y = Math.sign(u) * Math.abs(u) ** 1.35 * HALF_HEIGHT;
    points.push([outerRadius(y), y]);
  }
  return points;
}

/**
 * Closed [radius, y] profile of the upper inner chamber (neck → top), used for
 * the sand volume mesh. Mirror y for the lower chamber.
 */
export function chamberProfile(samples = 64): Array<[number, number]> {
  const points: Array<[number, number]> = [[0, 0]];
  for (let i = 0; i <= samples; i++) {
    const y = (i / samples) ** 1.3 * INNER_HEIGHT;
    points.push([innerRadius(y), y]);
  }
  points.push([0, INNER_HEIGHT]);
  return points;
}

/* ------------------------------------------------------------------------ */
/* Volumes                                                                  */
/* ------------------------------------------------------------------------ */

const STEPS = 600;
const STEP = INNER_HEIGHT / STEPS;
/** cumulative[i] = chamber volume between the neck and y = i * STEP. */
const cumulative: number[] = [0];
for (let i = 1; i <= STEPS; i++) {
  const a = innerRadius((i - 1) * STEP);
  const b = innerRadius(i * STEP);
  cumulative.push(cumulative[i - 1] + (Math.PI * (a * a + b * b) * STEP) / 2);
}

export const CHAMBER_VOLUME = cumulative[STEPS];
export const SAND_VOLUME = CHAMBER_VOLUME * SAND_FRACTION;

/** Chamber volume between the neck and height h (0 ≤ h ≤ INNER_HEIGHT). */
export function volumeFromNeck(h: number): number {
  const x = Math.min(STEPS, Math.max(0, h / STEP));
  const i = Math.min(STEPS - 1, Math.floor(x));
  return cumulative[i] + (cumulative[i + 1] - cumulative[i]) * (x - i);
}

/** Inverse of volumeFromNeck. */
export function heightFromNeck(volume: number): number {
  if (volume <= 0) return 0;
  if (volume >= CHAMBER_VOLUME) return INNER_HEIGHT;
  let lo = 0;
  let hi = STEPS;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (cumulative[mid] < volume) lo = mid;
    else hi = mid;
  }
  const span = cumulative[hi] - cumulative[lo];
  return (lo + (span > 0 ? (volume - cumulative[lo]) / span : 0)) * STEP;
}

/** Height above the chamber's far end that holds `volume`. */
export function heightFromEnd(volume: number): number {
  return INNER_HEIGHT - heightFromNeck(CHAMBER_VOLUME - Math.min(volume, CHAMBER_VOLUME));
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export interface SandLevels {
  /** Upper sand surface height at the glass wall side of the average level. */
  top: number;
  /** Surface bend: negative = funnel dip in the centre. */
  topCurve: number;
  topRadius: number;
  topEmpty: boolean;
  bottom: number;
  /** Surface bend: positive = mound in the centre. */
  bottomCurve: number;
  bottomRadius: number;
  bottomEmpty: boolean;
  /** Height of the lower pile's peak (where falling grains land). */
  pileTop: number;
}

const EMPTY = 1e-5;

/**
 * Sand surfaces for an elapsed fraction `progress` (0 = all sand on top).
 * Surfaces bend as `level + curve · (0.5 − ρ²/R²)`, which keeps the volume
 * under a bent surface equal to the volume under the flat level.
 */
export function sandLevels(progress: number): SandLevels {
  const p = Math.min(1, Math.max(0, progress));
  const topVolume = SAND_VOLUME * (1 - p);
  const bottomVolume = SAND_VOLUME * p;

  const top = heightFromNeck(topVolume);
  const topRadius = innerRadius(top);
  const flowing = smoothstep(0, 0.04, p) * smoothstep(0, 0.08, 1 - p);
  const topCurve = -0.16 * flowing * (topRadius / MAX_INNER_RADIUS);

  const bottom = -INNER_HEIGHT + heightFromEnd(bottomVolume);
  const bottomRadius = innerRadius(bottom);
  const bottomCurve = 0.2 * smoothstep(0, 0.15, p) * (bottomRadius / MAX_INNER_RADIUS);

  const bottomEmpty = bottomVolume <= SAND_VOLUME * EMPTY;
  return {
    top,
    topCurve,
    topRadius,
    topEmpty: topVolume <= SAND_VOLUME * EMPTY,
    bottom,
    bottomCurve,
    bottomRadius,
    bottomEmpty,
    pileTop: bottomEmpty ? -INNER_HEIGHT : bottom + bottomCurve / 2,
  };
}
