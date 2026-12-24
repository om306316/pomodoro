import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DataSettings } from "./data-settings";

const mocks = vi.hoisted(() => ({
  getFirebase: vi.fn(),
  rebuildDailySummaries: vi.fn(),
  toastSuccess: vi.fn(),
  toastError: vi.fn(),
}));

vi.mock("@/features/auth/auth-provider", () => ({
  useUser: () => ({ uid: "test-user" }),
}));

vi.mock("@/features/sessions/repository", () => ({
  rebuildDailySummaries: mocks.rebuildDailySummaries,
}));

vi.mock("@/lib/firebase/client", () => ({
  getFirebase: mocks.getFirebase,
}));

vi.mock("sonner", () => ({
  toast: {
    success: mocks.toastSuccess,
    error: mocks.toastError,
  },
}));

describe("data settings", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getFirebase.mockReturnValue({ db: "firestore" });
  });

  afterEach(cleanup);

  it("rebuilds summaries for the signed-in user and confirms the result", async () => {
    mocks.rebuildDailySummaries.mockResolvedValue(2);
    const user = userEvent.setup();
    render(<DataSettings />);

    await user.click(screen.getByRole("button", { name: "Rebuild statistics" }));

    expect(mocks.rebuildDailySummaries).toHaveBeenCalledWith("firestore", "test-user");
    expect(mocks.toastSuccess).toHaveBeenCalledWith("Statistics rebuilt", {
      description: "Rebuilt 2 daily summaries from your sessions.",
    });
  });

  it("surfaces rebuild failures", async () => {
    mocks.rebuildDailySummaries.mockRejectedValue(new Error("Please try again."));
    const user = userEvent.setup();
    render(<DataSettings />);

    await user.click(screen.getByRole("button", { name: "Rebuild statistics" }));

    expect(mocks.toastError).toHaveBeenCalledWith("Couldn't rebuild statistics", {
      description: "Please try again.",
    });
  });
});
