import { act, renderHook } from "@testing-library/react";
import { FirebaseError } from "firebase/app";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "./auth-provider";

const mocks = vi.hoisted(() => ({
  android: false,
  androidRequest: vi.fn(),
  auth: {},
  redirectResult: vi.fn(),
  popup: vi.fn(),
  redirect: vi.fn(),
  credential: vi.fn(),
  signOut: vi.fn(),
}));

vi.mock("@/lib/android", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/android")>()),
  androidRequest: mocks.androidRequest,
  get isAndroid() {
    return mocks.android;
  },
}));
vi.mock("@/lib/firebase/client", () => ({ getFirebase: () => ({ auth: mocks.auth }) }));
vi.mock("firebase/auth", async (importOriginal) => ({
  ...(await importOriginal<typeof import("firebase/auth")>()),
  getRedirectResult: mocks.redirectResult,
  onAuthStateChanged: () => () => {},
  signInWithPopup: mocks.popup,
  signInWithRedirect: mocks.redirect,
  signInWithCredential: mocks.credential,
  signOut: mocks.signOut,
}));

describe("Google sign-in", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.redirectResult.mockResolvedValue(null);
  });

  it("exchanges the native Google ID token with the existing Firebase session", async () => {
    mocks.android = true;
    mocks.androidRequest.mockResolvedValueOnce("test-id-token");
    const { result } = renderHook(useAuth, { wrapper: AuthProvider });
    await act(() => result.current.signIn());
    expect(mocks.androidRequest).toHaveBeenCalledWith({ action: "signIn" });
    expect(mocks.credential).toHaveBeenCalledWith(
      mocks.auth,
      expect.objectContaining({ providerId: "google.com", idToken: "test-id-token" }),
    );
    expect(mocks.redirectResult).not.toHaveBeenCalled();
    expect(mocks.popup).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
    mocks.androidRequest.mockResolvedValueOnce("");
    await act(() => result.current.signOut());
    expect(mocks.signOut).toHaveBeenCalledWith(mocks.auth);
    expect(mocks.androidRequest).toHaveBeenLastCalledWith({ action: "signOut" });
  });

  it("leaves the user signed out after cancelling the Android account picker", async () => {
    mocks.android = true;
    mocks.androidRequest.mockResolvedValueOnce("");
    const { result } = renderHook(useAuth, { wrapper: AuthProvider });
    await act(() => result.current.signIn());
    expect(mocks.credential).not.toHaveBeenCalled();
    expect(mocks.popup).not.toHaveBeenCalled();
    expect(mocks.redirect).not.toHaveBeenCalled();
    expect(result.current.error).toBeNull();
    expect(result.current.signingIn).toBe(false);
  });

  it("retains the popup and redirect fallback on the website", async () => {
    mocks.android = false;
    mocks.popup.mockRejectedValueOnce(new FirebaseError("auth/popup-blocked", "Blocked"));
    const { result } = renderHook(useAuth, { wrapper: AuthProvider });
    await act(() => result.current.signIn());
    expect(mocks.redirectResult).toHaveBeenCalledWith(mocks.auth);
    expect(mocks.popup).toHaveBeenCalledOnce();
    expect(mocks.redirect).toHaveBeenCalledOnce();
    expect(mocks.credential).not.toHaveBeenCalled();
  });
});
