import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ProductivityPreferences } from "./productivity-preferences";
import { TimerPreferences } from "./timer-preferences";

const mocks = vi.hoisted(() => ({
  updateSettings: vi.fn(),
  toastSuccess: vi.fn(),
}));

vi.mock("./settings-provider", async () => {
  const { DEFAULT_SETTINGS } = await import("./defaults");
  return {
    useSettings: () => ({
      settings: DEFAULT_SETTINGS,
      loading: false,
      error: null,
      updateSettings: mocks.updateSettings,
    }),
  };
});

vi.mock("sonner", () => ({
  toast: { success: mocks.toastSuccess },
}));

describe("settings preferences", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.updateSettings.mockResolvedValue(undefined);
  });

  afterEach(cleanup);

  it("saves a validated timer duration", async () => {
    const user = userEvent.setup();
    render(<TimerPreferences />);
    const focusDuration = screen.getByLabelText("Focus duration");
    await user.clear(focusDuration);
    await user.type(focusDuration, "40");
    await user.click(screen.getByRole("button", { name: "Save timer preferences" }));

    expect(mocks.updateSettings).toHaveBeenCalledWith({
      timer: expect.objectContaining({ focusMinutes: 40 }),
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Timer preferences saved");
  });

  it("saves productivity targets without changing unrelated settings", async () => {
    const user = userEvent.setup();
    render(<ProductivityPreferences />);
    const target = screen.getByLabelText("Daily focus target");
    await user.clear(target);
    await user.type(target, "300");
    expect(target).toHaveValue(300);
    const saveButton = screen.getByRole("button", {
      name: "Save productivity preferences",
    });
    expect(saveButton).toBeEnabled();
    await user.click(saveButton);

    expect(mocks.updateSettings).toHaveBeenCalledWith({
      productivity: expect.objectContaining({ dailyTargetMinutes: 300 }),
    });
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Productivity preferences saved");
  });
});
