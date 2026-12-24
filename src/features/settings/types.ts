export const ACCENT_COLORS = [
  "violet",
  "blue",
  "emerald",
  "rose",
  "amber",
  "cyan",
] as const;
export type AccentColor = (typeof ACCENT_COLORS)[number];

export const THEME_MODES = ["dark", "light", "system"] as const;
export type ThemeMode = (typeof THEME_MODES)[number];

/** Animation intensity chosen by the user. */
export const MOTION_LEVELS = ["full", "reduced", "off"] as const;
export type MotionLevel = (typeof MOTION_LEVELS)[number];

/** Whether to follow the OS "reduce motion" preference. */
export const REDUCED_MOTION_POLICIES = ["system", "always", "never"] as const;
export type ReducedMotionPolicy = (typeof REDUCED_MOTION_POLICIES)[number];

export const HOURGLASS_MODES = ["auto", "3d", "2d", "off"] as const;
export type HourglassMode = (typeof HOURGLASS_MODES)[number];

export const SOUND_IDS = ["chime", "bowl", "marimba", "bells", "custom"] as const;
export type SoundId = (typeof SOUND_IDS)[number];

export const AMBIENT_KINDS = ["rain", "fireplace", "forest", "white", "ocean"] as const;
export type AmbientKind = (typeof AMBIENT_KINDS)[number];

export type WeekStart = 0 | 1 | 6;

export interface TimerPreset {
  id: string;
  label: string;
  minutes: number;
  categoryId: string | null;
}

export interface AppearanceSettings {
  theme: ThemeMode;
  accent: AccentColor;
  motion: MotionLevel;
  reducedMotion: ReducedMotionPolicy;
  hourglass: HourglassMode;
  /** Living aurora background; when false a static CSS gradient is used. */
  animatedBackground: boolean;
}

export interface TimerSettings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakInterval: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  presets: TimerPreset[];
}

export interface SoundSettings {
  enabled: boolean;
  volume: number;
  focusSound: SoundId;
  breakSound: SoundId;
  customSoundDataUrl: string | null;
  customSoundName: string | null;
  ambient: { kind: AmbientKind; enabled: boolean; volume: number };
}

export interface NotificationSettings {
  browser: boolean;
  goalReached: boolean;
  streakMilestones: boolean;
}

export interface ProductivitySettings {
  dailyTargetMinutes: number;
  weeklyTargetMinutes: number;
  /** Upper bounds (hours) for heatmap levels 1, 2 and 3; above the last is level 4. */
  heatmapThresholdsHours: [number, number, number];
  weekStartsOn: WeekStart;
  /** Days of week (0 = Sunday) that neither break nor are required for a streak. */
  restDays: number[];
}

export interface UserSettings {
  appearance: AppearanceSettings;
  timer: TimerSettings;
  sound: SoundSettings;
  notifications: NotificationSettings;
  productivity: ProductivitySettings;
}
