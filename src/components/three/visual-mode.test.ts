import { describe, expect, it } from "vitest";
import type { WebGLInfo } from "@/lib/webgl";
import { isSoftwareRenderer } from "@/lib/webgl";
import { resolveVisualMode } from "./visual-mode";

const hardware: WebGLInfo = {
  tier: "hardware",
  webgl2: true,
  renderer: "ANGLE (Adreno)",
};
const software: WebGLInfo = { tier: "software", webgl2: true, renderer: "SwiftShader" };
const none: WebGLInfo = { tier: "none", webgl2: false, renderer: null };

describe("resolveVisualMode", () => {
  it("uses 3D automatically only on healthy hardware WebGL", () => {
    expect(resolveVisualMode("auto", hardware, "full", false)).toBe("3d");
    expect(resolveVisualMode("auto", hardware, "reduced", false)).toBe("3d");
    expect(resolveVisualMode("auto", software, "full", false)).toBe("2d");
    expect(resolveVisualMode("auto", hardware, "full", true)).toBe("2d");
    expect(resolveVisualMode("auto", hardware, "off", false)).toBe("2d");
  });

  it("lets the user force 3D wherever WebGL exists", () => {
    expect(resolveVisualMode("3d", software, "full", true)).toBe("3d");
    expect(resolveVisualMode("3d", none, "full", false)).toBe("2d");
  });

  it("honours 2D and off preferences", () => {
    expect(resolveVisualMode("2d", hardware, "full", false)).toBe("2d");
    expect(resolveVisualMode("off", hardware, "full", false)).toBe("none");
  });
});

describe("isSoftwareRenderer", () => {
  it("recognises common software rasterizers", () => {
    expect(isSoftwareRenderer("ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device))")).toBe(
      true,
    );
    expect(isSoftwareRenderer("llvmpipe (LLVM 15.0.7, 256 bits)")).toBe(true);
    expect(isSoftwareRenderer("ANGLE (Microsoft, Microsoft Basic Render Driver)")).toBe(
      true,
    );
    expect(isSoftwareRenderer("ANGLE (Qualcomm, Adreno (TM) 741, D3D11)")).toBe(false);
    expect(isSoftwareRenderer(null)).toBe(false);
  });
});
