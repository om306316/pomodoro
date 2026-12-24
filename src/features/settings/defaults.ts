import {
  ACCENT_COLORS,
  AMBIENT_KINDS,
  HOURGLASS_MODES,
  MOTION_LEVELS,
  REDUCED_MOTION_POLICIES,
  SOUND_IDS,
  THEME_MODES,
  type TimerPreset,
  type UserSettings,
  type WeekStart,
} from "./types";

export const DEFAULT_SETTINGS: UserSettings = {
  appearance: {
    theme: "dark",
    accent: "violet",
    motion: "full",
    reducedMotion: "system",
    hourglass: "auto",
    animatedBackground: true,
  },
  timer: {
    focusMinutes: 25,
    shortBreakMinutes: 5,
    longBreakMinutes: 15,
    longBreakInterval: 4,
    autoStartBreaks: false,
    autoStartFocus: false,
    presets: [
      { id: "deep-45", label: "Deep work", minutes: 45, categoryId: null },
      { id: "deep-60", label: "Long focus", minutes: 60, categoryId: null },
      { id: "deep-90", label: "Deep dive", minutes: 90, categoryId: null },
    ],
  },
  sound: {
    enabled: true,
    volume: 0.6,
    focusSound: "chime",
    breakSound: "marimba",
    customSoundDataUrl: null,
    customSoundName: null,
    ambient: { kind: "rain", enabled: false, volume: 0.35 },
  },
  notifications: {
    browser: false,
    goalReached: true,
    streakMilestones: true,
  },
  productivity: {
    dailyTargetMinutes: 240,
    weeklyTargetMinutes: 1200,
    heatmapThresholdsHours: [1, 2, 4],
    weekStartsOn: 1,
    restDays: [],
  },
};

export const LIMITS = {
  focusMinutes: [1, 240],
  breakMinutes: [1, 120],
  longBreakInterval: [2, 12],
  presetMinutes: [1, 240],
  dailyTargetMinutes: [0, 24 * 60],
  weeklyTargetMinutes: [0, 7 * 24 * 60],
  maxPresets: 12,
} as const;

type Unknown = Record<string, unknown>;

const asObject = (value: unknown): Unknown =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Unknown) : {};

function pick<T extends string>(options: readonly T[], value: unknown, fallback: T): T {
  return typeof value === "string" && (options as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

function num(
  value: unknown,
  fallback: number,
  [min, max]: readonly [number, number],
): number {
  if (typeof value !== "number" || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

const bool = (value: unknown, fallback: boolean): boolean =>
  typeof value === "boolean" ? value : fallback;

function normalizePresets(value: unknown, fallback: TimerPreset[]): TimerPreset[] {
  if (!Array.isArray(value)) return fallback;
  const presets: TimerPreset[] = [];
  for (const raw of value.slice(0, LIMITS.maxPresets)) {
    const p = asObject(raw);
    if (typeof p.id !== "string" || typeof p.label !== "string") continue;
    const minutes = num(p.minutes, NaN, LIMITS.presetMinutes);
    if (Number.isNaN(minutes)) continue;
    presets.push({
      id: p.id,
      label: p.label.slice(0, 40),
      minutes: Math.round(minutes),
      categoryId: typeof p.categoryId === "string" ? p.categoryId : null,
    });
  }
  return presets;
}

function normalizeThresholds(value: unknown): [number, number, number] {
  const fallback = DEFAULT_SETTINGS.productivity.heatmapThresholdsHours;
  if (!Array.isArray(value) || value.length !== 3) return [...fallback];
  const t = value.map((v) => (typeof v === "number" && Number.isFinite(v) ? v : NaN));
  if (t.some(Number.isNaN) || !(t[0] > 0 && t[0] < t[1] && t[1] < t[2] && t[2] <= 24)) {
    return [...fallback];
  }
  return [t[0], t[1], t[2]];
}

/** Merges a possibly partial / outdated settings object with defaults. */
export function normalizeSettings(input: unknown): UserSettings {
  const d = DEFAULT_SETTINGS;
  const root = asObject(input);
  const appearance = asObject(root.appearance);
  const timer = asObject(root.timer);
  const sound = asObject(root.sound);
  const ambient = asObject(sound.ambient);
  const customSoundDataUrl =
    typeof sound.customSoundDataUrl === "string" &&
    sound.customSoundDataUrl.length <= 250_000 &&
    /^data:audio\/[^;,]+;base64,/.test(sound.customSoundDataUrl)
      ? sound.customSoundDataUrl
      : null;
  const notifications = asObject(root.notifications);
  const productivity = asObject(root.productivity);

  const weekStartsOn = [0, 1, 6].includes(productivity.weekStartsOn as number)
    ? (productivity.weekStartsOn as WeekStart)
    : d.productivity.weekStartsOn;

  return {
    appearance: {
      theme: pick(THEME_MODES, appearance.theme, d.appearance.theme),
      accent: pick(ACCENT_COLORS, appearance.accent, d.appearance.accent),
      motion: pick(MOTION_LEVELS, appearance.motion, d.appearance.motion),
      reducedMotion: pick(
        REDUCED_MOTION_POLICIES,
        appearance.reducedMotion,
        d.appearance.reducedMotion,
      ),
      hourglass: pick(HOURGLASS_MODES, appearance.hourglass, d.appearance.hourglass),
      animatedBackground: bool(
        appearance.animatedBackground,
        d.appearance.animatedBackground,
      ),
    },
    timer: {
      focusMinutes: Math.round(
        num(timer.focusMinutes, d.timer.focusMinutes, LIMITS.focusMinutes),
      ),
      shortBreakMinutes: Math.round(
        num(timer.shortBreakMinutes, d.timer.shortBreakMinutes, LIMITS.breakMinutes),
      ),
      longBreakMinutes: Math.round(
        num(timer.longBreakMinutes, d.timer.longBreakMinutes, LIMITS.breakMinutes),
      ),
      longBreakInterval: Math.round(
        num(timer.longBreakInterval, d.timer.longBreakInterval, LIMITS.longBreakInterval),
      ),
      autoStartBreaks: bool(timer.autoStartBreaks, d.timer.autoStartBreaks),
      autoStartFocus: bool(timer.autoStartFocus, d.timer.autoStartFocus),
      presets: normalizePresets(timer.presets, d.timer.presets),
    },
    sound: {
      enabled: bool(sound.enabled, d.sound.enabled),
      volume: num(sound.volume, d.sound.volume, [0, 1]),
      focusSound: pick(SOUND_IDS, sound.focusSound, d.sound.focusSound),
      breakSound: pick(SOUND_IDS, sound.breakSound, d.sound.breakSound),
      customSoundDataUrl,
      customSoundName:
        customSoundDataUrl && typeof sound.customSoundName === "string"
          ? sound.customSoundName.slice(0, 120)
          : null,
      ambient: {
        kind: pick(AMBIENT_KINDS, ambient.kind, d.sound.ambient.kind),
        enabled: bool(ambient.enabled, d.sound.ambient.enabled),
        volume: num(ambient.volume, d.sound.ambient.volume, [0, 1]),
      },
    },
    notifications: {
      browser: bool(notifications.browser, d.notifications.browser),
      goalReached: bool(notifications.goalReached, d.notifications.goalReached),
      streakMilestones: bool(
        notifications.streakMilestones,
        d.notifications.streakMilestones,
      ),
    },
    productivity: {
      dailyTargetMinutes: Math.round(
        num(
          productivity.dailyTargetMinutes,
          d.productivity.dailyTargetMinutes,
          LIMITS.dailyTargetMinutes,
        ),
      ),
      weeklyTargetMinutes: Math.round(
        num(
          productivity.weeklyTargetMinutes,
          d.productivity.weeklyTargetMinutes,
          LIMITS.weeklyTargetMinutes,
        ),
      ),
      heatmapThresholdsHours: normalizeThresholds(productivity.heatmapThresholdsHours),
      weekStartsOn,
      restDays: Array.isArray(productivity.restDays)
        ? [...new Set(productivity.restDays)]
            .filter((v): v is number => Number.isInteger(v) && v >= 0 && v <= 6)
            .sort()
        : [...d.productivity.restDays],
    },
  };
}
