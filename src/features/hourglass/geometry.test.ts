import { describe, expect, it } from "vitest";
import {
  CHAMBER_VOLUME,
  INNER_HEIGHT,
  SAND_VOLUME,
  heightFromEnd,
  heightFromNeck,
  innerRadius,
  outerRadius,
  sandLevels,
  volumeFromNeck,
} from "./geometry";

describe("hourglass geometry", () => {
  it("is narrow at the neck, wide in the bulbs and symmetric", () => {
    expect(outerRadius(0)).toBeLessThan(0.07);
    expect(outerRadius(0.85)).toBeGreaterThan(0.58);
    expect(outerRadius(-0.5)).toBe(outerRadius(0.5));
    expect(innerRadius(0.5)).toBeLessThan(outerRadius(0.5));
  });

  it("inverts volume ↔ height", () => {
    for (const h of [0.1, 0.4, 0.8, 1.1]) {
      expect(heightFromNeck(volumeFromNeck(h))).toBeCloseTo(h, 4);
    }
    expect(heightFromNeck(0)).toBe(0);
    expect(heightFromNeck(CHAMBER_VOLUME * 2)).toBe(INNER_HEIGHT);
    expect(volumeFromNeck(INNER_HEIGHT - heightFromEnd(0.2))).toBeCloseTo(
      CHAMBER_VOLUME - 0.2,
      4,
    );
  });

  it("conserves sand between the chambers at every progress", () => {
    for (const p of [0, 0.1, 0.25, 0.5, 0.75, 0.9, 1]) {
      const levels = sandLevels(p);
      const top = volumeFromNeck(levels.top);
      const bottom = CHAMBER_VOLUME - volumeFromNeck(-levels.bottom);
      expect(top + bottom).toBeCloseTo(SAND_VOLUME, 4);
    }
  });

  it("drains the top and fills the bottom monotonically", () => {
    let prev = sandLevels(0);
    expect(prev.topEmpty).toBe(false);
    expect(prev.bottomEmpty).toBe(true);
    for (let i = 1; i <= 20; i++) {
      const next = sandLevels(i / 20);
      expect(next.top).toBeLessThanOrEqual(prev.top);
      expect(next.bottom).toBeGreaterThanOrEqual(prev.bottom);
      prev = next;
    }
    expect(prev.topEmpty).toBe(true);
    expect(prev.bottomEmpty).toBe(false);
  });

  it("dips the draining surface and mounds the pile only while sand moves", () => {
    expect(sandLevels(0).topCurve).toBeCloseTo(0, 6);
    expect(sandLevels(0.5).topCurve).toBeLessThan(0);
    expect(sandLevels(0.5).bottomCurve).toBeGreaterThan(0);
    expect(sandLevels(0.5).pileTop).toBeGreaterThan(sandLevels(0.5).bottom);
  });

  it("the upper chamber starts about half full", () => {
    const { top } = sandLevels(0);
    expect(top / INNER_HEIGHT).toBeGreaterThan(0.55);
    expect(top / INNER_HEIGHT).toBeLessThan(0.8);
  });
});
