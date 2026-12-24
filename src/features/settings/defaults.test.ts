import { describe, expect, it } from "vitest";
import { resolveMotion } from "./appearance";
import { DEFAULT_SETTINGS, normalizeSettings } from "./defaults";

describe("normalizeSettings", () => {
  it("returns defaults for missing or malformed input", () => {
    expect(normalizeSettings(undefined)).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings("nope")).toEqual(DEFAULT_SETTINGS);
    expect(normalizeSettings({ timer: [] })).toEqual(DEFAULT_SETTINGS);
  });

  it("keeps valid values and replaces invalid ones field by field", () => {
    const result = normalizeSettings({
      appearance: { theme: "light", accent: "neon" },
      timer: { focusMinutes: 50, shortBreakMinutes: -3, longBreakInterval: 99 },
      sound: { volume: 2 },
    });
    expect(result.appearance.theme).toBe("light");
    expect(result.appearance.accent).toBe("violet");
    expect(result.timer.focusMinutes).toBe(50);
    expect(result.timer.shortBreakMinutes).toBe(1);
    expect(result.timer.longBreakInterval).toBe(12);
    expect(result.sound.volume).toBe(1);
  });

  it("rejects non-increasing heatmap thresholds", () => {
    const result = normalizeSettings({
      productivity: { heatmapThresholdsHours: [2, 1, 4] },
    });
    expect(result.productivity.heatmapThresholdsHours).toEqual([1, 2, 4]);
    const ok = normalizeSettings({
      productivity: { heatmapThresholdsHours: [0.5, 3, 6] },
    });
    expect(ok.productivity.heatmapThresholdsHours).toEqual([0.5, 3, 6]);
  });

  it("drops invalid presets and rest days", () => {
    const result = normalizeSettings({
      timer: {
        presets: [
          { id: "a", label: "LLD", minutes: 45, categoryId: "c1" },
          { id: "b", label: "Bad", minutes: "x" },
          { label: "no id", minutes: 10 },
        ],
      },
      productivity: { restDays: [0, 0, 7, 6, 1.5] },
    });
    expect(result.timer.presets).toEqual([
      { id: "a", label: "LLD", minutes: 45, categoryId: "c1" },
    ]);
    expect(result.productivity.restDays).toEqual([0, 6]);
  });

  it("keeps only bounded audio data URLs for custom sounds", () => {
    const result = normalizeSettings({
      sound: {
        customSoundDataUrl: "data:audio/wav;base64,YQ==",
        customSoundName: "bell.wav",
      },
    });
    expect(result.sound.customSoundDataUrl).toBe("data:audio/wav;base64,YQ==");
    expect(result.sound.customSoundName).toBe("bell.wav");

    const invalid = normalizeSettings({
      sound: {
        customSoundDataUrl: `data:audio/wav;base64,${"a".repeat(250_001)}`,
        customSoundName: "too-large.wav",
      },
    });
    expect(invalid.sound.customSoundDataUrl).toBeNull();
    expect(invalid.sound.customSoundName).toBeNull();
  });
});

describe("resolveMotion", () => {
  it("honours the OS preference only when following the system", () => {
    expect(resolveMotion({ motion: "full", reducedMotion: "system" }, true)).toBe(
      "reduced",
    );
    expect(resolveMotion({ motion: "full", reducedMotion: "never" }, true)).toBe("full");
    expect(resolveMotion({ motion: "full", reducedMotion: "always" }, false)).toBe(
      "reduced",
    );
    expect(resolveMotion({ motion: "off", reducedMotion: "never" }, false)).toBe("off");
  });
});
