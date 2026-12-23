"use client";

import { Check, Cpu, Monitor, Moon, Palette, Sun } from "lucide-react";
import { useBackgroundMode } from "@/components/ambient/living-aurora-background";
import {
  useGpuDegraded,
  useVisualMode,
  useWebGLInfo,
  type VisualMode,
} from "@/components/three/visual-mode";
import { Switch } from "@/components/ui/switch";
import { updateAppearance, useAppearance, useEffectiveMotion } from "./appearance-store";
import { Segmented, SettingsRow, SettingsSection } from "./settings-ui";
import {
  ACCENT_COLORS,
  type AccentColor,
  type HourglassMode,
  type MotionLevel,
  type ReducedMotionPolicy,
  type ThemeMode,
} from "./types";

export const ACCENT_SWATCHES: Record<AccentColor, { label: string; color: string }> = {
  violet: { label: "Violet", color: "#8b6cff" },
  blue: { label: "Electric blue", color: "#4f8cff" },
  emerald: { label: "Emerald", color: "#3cc48f" },
  rose: { label: "Rose", color: "#f0678f" },
  amber: { label: "Amber", color: "#efb45c" },
  cyan: { label: "Cyan", color: "#3cc0e3" },
};

export function AppearanceSettings() {
  const appearance = useAppearance();
  return (
    <SettingsSection
      id="appearance"
      icon={Palette}
      title="Appearance"
      description="Theme, accent color, animation and 3D effects."
    >
      <SettingsRow label="Theme">
        <Segmented<ThemeMode>
          label="Theme"
          value={appearance.theme}
          onChange={(theme) => updateAppearance({ theme })}
          options={[
            { value: "dark", label: "Dark", icon: Moon },
            { value: "light", label: "Light", icon: Sun },
            { value: "system", label: "System", icon: Monitor },
          ]}
        />
      </SettingsRow>
      <SettingsRow label="Accent color">
        <div role="radiogroup" aria-label="Accent color" className="flex flex-wrap gap-2">
          {ACCENT_COLORS.map((accent) => {
            const swatch = ACCENT_SWATCHES[accent];
            const active = appearance.accent === accent;
            return (
              <button
                key={accent}
                type="button"
                role="radio"
                aria-checked={active}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => updateAppearance({ accent })}
                className="grid size-8 place-items-center rounded-full ring-offset-2 ring-offset-background transition-transform hover:scale-110 focus-visible:ring-2 focus-visible:ring-ring aria-checked:ring-2 aria-checked:ring-foreground/60"
                style={{ backgroundColor: swatch.color }}
              >
                {active && (
                  <Check className="size-4 text-white drop-shadow" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </SettingsRow>
      <SettingsRow
        label="Animation intensity"
        description="Reduced keeps essential feedback but removes ambient motion. Off disables animations."
      >
        <Segmented<MotionLevel>
          label="Animation intensity"
          value={appearance.motion}
          onChange={(motion) => updateAppearance({ motion })}
          options={[
            { value: "full", label: "Full" },
            { value: "reduced", label: "Reduced" },
            { value: "off", label: "Off" },
          ]}
        />
      </SettingsRow>
      <SettingsRow
        label="Reduced motion"
        description="Follow your operating system's “reduce motion” setting, or override it."
      >
        <Segmented<ReducedMotionPolicy>
          label="Reduced motion"
          value={appearance.reducedMotion}
          onChange={(reducedMotion) => updateAppearance({ reducedMotion })}
          options={[
            { value: "system", label: "System" },
            { value: "always", label: "Always" },
            { value: "never", label: "Never" },
          ]}
        />
      </SettingsRow>
      <SettingsRow
        label="Animated background"
        htmlFor="animated-background"
        description="The living aurora behind the app. Turn off for a static gradient that uses no GPU time."
      >
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Switch
            id="animated-background"
            checked={appearance.animatedBackground}
            onCheckedChange={(animatedBackground) =>
              updateAppearance({ animatedBackground })
            }
          />
          <BackgroundStatus />
        </div>
      </SettingsRow>
      <SettingsRow
        label="3D effects"
        description="Auto uses the 3D hourglass when your device handles it well and a lighter 2D version otherwise."
      >
        <div className="flex flex-col items-start gap-2 sm:items-end">
          <Segmented<HourglassMode>
            label="3D effects"
            value={appearance.hourglass}
            onChange={(hourglass) => updateAppearance({ hourglass })}
            options={[
              { value: "auto", label: "Auto" },
              { value: "3d", label: "3D" },
              { value: "2d", label: "2D" },
              { value: "off", label: "Off" },
            ]}
          />
          <GraphicsStatus />
        </div>
      </SettingsRow>
    </SettingsSection>
  );
}

const MODE_LABEL: Record<VisualMode, string> = {
  "3d": "Real-time 3D",
  "2d": "Lightweight 2D",
  none: "Hidden",
};

function BackgroundStatus() {
  const mode = useBackgroundMode();
  const motion = useEffectiveMotion();
  const webgl = useWebGLInfo();
  const { animatedBackground } = useAppearance();
  if (!mode || !webgl) return null;
  let text = "Animated living aurora";
  if (mode === "still") {
    text =
      motion !== "full"
        ? "Still aurora frame (reduced motion)"
        : "Still aurora frame (software rendering detected)";
  } else if (mode === "static") {
    text = !animatedBackground
      ? "Static gradient"
      : motion === "off"
        ? "Static gradient (animations off)"
        : "Static gradient (WebGL unavailable)";
  }
  return <p className="text-xs text-subtle-foreground sm:text-right">{text}</p>;
}

/** Shows what the device reported so the Auto choice is explainable. */
function GraphicsStatus() {
  const webgl = useWebGLInfo();
  const mode = useVisualMode();
  const degraded = useGpuDegraded();
  if (!webgl || !mode) return null;
  const gpu =
    webgl.tier === "none"
      ? "WebGL unavailable"
      : `${webgl.tier === "hardware" ? "Hardware" : "Software"} WebGL ${webgl.webgl2 ? "2" : "1"}`;
  return (
    <p className="flex max-w-xs items-center gap-1.5 text-xs text-subtle-foreground sm:text-right">
      <Cpu className="size-3.5 shrink-0" aria-hidden="true" />
      <span>
        Using: {MODE_LABEL[mode]} · {gpu}
        {degraded && " · lowered after slow frames"}
      </span>
    </p>
  );
}
