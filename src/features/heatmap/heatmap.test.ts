import { describe, expect, it } from "vitest";
import { buildYearGrid, heatLevel } from "./heatmap";

describe("year heatmap grid", () => {
  it.each([
    [0, "2025-01-01", 3],
    [1, "2025-01-01", 2],
    [6, "2025-01-01", 4],
  ] as const)("covers the year once for week start %i", (weekStartsOn, firstDay, row) => {
    const grid = buildYearGrid(2025, weekStartsOn);
    const days = grid.weeks.flat().filter((day): day is string => day !== null);
    expect(days).toHaveLength(365);
    expect(new Set(days).size).toBe(365);
    expect(days[0]).toBe(firstDay);
    expect(grid.weeks[0]?.indexOf(firstDay)).toBe(row);
    expect(grid.months).toHaveLength(12);
  });

  it("includes leap day and aligns the final partial week", () => {
    const grid = buildYearGrid(2024, 1);
    const days = grid.weeks.flat().filter((day) => day !== null);
    expect(days).toContain("2024-02-29");
    expect(days.at(-1)).toBe("2024-12-31");
    expect(grid.weeks.at(-1)?.filter(Boolean)).toHaveLength(2);
  });
});

describe("heatmap intensity thresholds", () => {
  const thresholds = [1, 2, 4] as const;

  it("uses configured upper bounds, including exact threshold values", () => {
    expect(heatLevel(0, thresholds)).toBe(0);
    expect(heatLevel(3_600_000, thresholds)).toBe(1);
    expect(heatLevel(3_600_001, thresholds)).toBe(2);
    expect(heatLevel(7_200_000, thresholds)).toBe(2);
    expect(heatLevel(7_200_001, thresholds)).toBe(3);
    expect(heatLevel(14_400_000, thresholds)).toBe(3);
    expect(heatLevel(14_400_001, thresholds)).toBe(4);
  });

  it("treats invalid and negative focus durations as no activity", () => {
    expect(heatLevel(-1, thresholds)).toBe(0);
    expect(heatLevel(Number.NaN, thresholds)).toBe(0);
  });
});
