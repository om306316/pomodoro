import { describe, expect, it } from "vitest";
import { resolveBackgroundMode, sceneForPath } from "./config";

const on = { enabled: true, motion: "full", webgl: "hardware", failed: false } as const;

describe("resolveBackgroundMode", () => {
  it("animates only with full motion on a hardware GPU", () => {
    expect(resolveBackgroundMode(on)).toBe("animated");
  });

  it("draws a single still frame for reduced motion or software rendering", () => {
    expect(resolveBackgroundMode({ ...on, motion: "reduced" })).toBe("still");
    expect(resolveBackgroundMode({ ...on, webgl: "software" })).toBe("still");
  });

  it("falls back to the CSS gradient when off, unsupported or failed", () => {
    expect(resolveBackgroundMode({ ...on, enabled: false })).toBe("static");
    expect(resolveBackgroundMode({ ...on, motion: "off" })).toBe("static");
    expect(resolveBackgroundMode({ ...on, webgl: "none" })).toBe("static");
    expect(resolveBackgroundMode({ ...on, failed: true })).toBe("static");
  });
});

describe("sceneForPath", () => {
  it("raises intensity from dashboard pages to the timer and focus mode", () => {
    expect(sceneForPath("/dashboard/")).toBe("dashboard");
    expect(sceneForPath("/settings/")).toBe("dashboard");
    expect(sceneForPath("/timer/")).toBe("timer");
    expect(sceneForPath("/")).toBe("timer");
    expect(sceneForPath("/focus/")).toBe("focus");
  });
});
