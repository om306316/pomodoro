import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthStatus } from "./auth-provider";

const replace = vi.fn();
let status: AuthStatus = "loading";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/history/",
}));

vi.mock("./auth-provider", () => ({
  useAuth: () => ({ status }),
}));

const { AuthGate, POST_LOGIN_KEY } = await import("./auth-gate");

describe("AuthGate", () => {
  beforeEach(() => {
    replace.mockReset();
    sessionStorage.clear();
  });

  it("renders the app only for a signed-in user", () => {
    status = "signed-in";
    render(<AuthGate>secret dashboard</AuthGate>);
    expect(screen.getByText("secret dashboard")).toBeInTheDocument();
    expect(replace).not.toHaveBeenCalled();
  });

  it("shows a loading skeleton while the session is restored", () => {
    status = "loading";
    render(<AuthGate>secret dashboard</AuthGate>);
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
    expect(screen.getByLabelText("Loading FocusFlow")).toBeInTheDocument();
  });

  it("redirects signed-out users to the landing page and remembers the route", () => {
    status = "signed-out";
    render(<AuthGate>secret dashboard</AuthGate>);
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
    expect(replace).toHaveBeenCalledWith("/");
    expect(sessionStorage.getItem(POST_LOGIN_KEY)).toBe("/history/");
  });

  it("shows setup instructions when Firebase is not configured", () => {
    status = "unconfigured";
    render(<AuthGate>secret dashboard</AuthGate>);
    expect(screen.queryByText("secret dashboard")).not.toBeInTheDocument();
    expect(screen.getByText("Connect Firebase to start")).toBeInTheDocument();
  });
});
