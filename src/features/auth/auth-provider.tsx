"use client";

import { FirebaseError } from "firebase/app";
import {
  GoogleAuthProvider,
  getRedirectResult,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as firebaseSignOut,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AndroidError, androidRequest, isAndroid } from "@/lib/android";
import { getFirebase } from "@/lib/firebase/client";
import { useFirebaseEmulators } from "@/lib/firebase/config";

export type AuthStatus = "loading" | "signed-in" | "signed-out" | "unconfigured";

export interface AuthUser {
  uid: string;
  displayName: string | null;
  email: string | null;
  photoURL: string | null;
  creationTime: string | null;
  lastSignInTime: string | null;
}

interface AuthContextValue {
  status: AuthStatus;
  user: AuthUser | null;
  signingIn: boolean;
  error: string | null;
  signIn: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    displayName: user.displayName,
    email: user.email,
    photoURL: user.photoURL,
    creationTime: user.metadata.creationTime ?? null,
    lastSignInTime: user.metadata.lastSignInTime ?? null,
  };
}

const QUIET_ERRORS = new Set([
  "auth/popup-closed-by-user",
  "auth/cancelled-popup-request",
  "auth/user-cancelled",
]);

const POPUP_FALLBACK_ERRORS = new Set([
  "auth/popup-blocked",
  "auth/operation-not-supported-in-this-environment",
]);

export function describeAuthError(error: unknown): string {
  if (error instanceof AndroidError) return error.message;
  const code = error instanceof FirebaseError ? error.code : "";
  switch (code) {
    case "auth/network-request-failed":
      return "Network error — check your connection and try again.";
    case "auth/unauthorized-domain":
      return "This domain is not authorized for sign-in. Add it under Firebase Authentication → Settings → Authorized domains.";
    case "auth/operation-not-allowed":
      return "Google sign-in is not enabled for this Firebase project.";
    case "auth/too-many-requests":
      return "Too many attempts. Please wait a moment and try again.";
    default:
      return "Sign-in failed. Please try again.";
  }
}

/** Creates the profile document on first sign-in and refreshes it afterwards. */
async function syncProfile(user: User) {
  const fb = getFirebase();
  if (!fb) return;
  const ref = doc(fb.db, "users", user.uid);
  const profile = {
    displayName: user.displayName ?? null,
    email: user.email ?? null,
    photoURL: user.photoURL ?? null,
    lastSignInAt: serverTimestamp(),
  };
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) await updateDoc(ref, profile);
    else await setDoc(ref, { ...profile, createdAt: serverTimestamp() });
  } catch (error) {
    // Offline or transient: the profile is refreshed on the next sign-in.
    console.warn("FocusFlow: could not sync profile", error);
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>("loading");
  const [user, setUser] = useState<AuthUser | null>(null);
  const [signingIn, setSigningIn] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fb = getFirebase();
    if (!fb) {
      // Deferred so the state update happens outside the effect body.
      queueMicrotask(() => setStatus("unconfigured"));
      return;
    }
    if (!isAndroid) {
      getRedirectResult(fb.auth).catch((err: unknown) => {
        if (!(err instanceof FirebaseError && QUIET_ERRORS.has(err.code))) {
          setError(describeAuthError(err));
        }
      });
    }
    return onAuthStateChanged(fb.auth, (next) => {
      setUser(next ? toAuthUser(next) : null);
      setStatus(next ? "signed-in" : "signed-out");
      if (next) void syncProfile(next);
      else if (isAndroid) {
        void androidRequest({ action: "clearTimer" }).catch((error: unknown) =>
          console.error("FocusFlow: could not clear the Android timer", error),
        );
      }
    });
  }, []);

  const signIn = useCallback(async () => {
    const fb = getFirebase();
    if (!fb) return;
    setError(null);
    setSigningIn(true);
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    try {
      if (isAndroid) {
        const token = await androidRequest({ action: "signIn" });
        if (token) {
          await signInWithCredential(fb.auth, GoogleAuthProvider.credential(token));
        }
        return;
      }
      await signInWithPopup(fb.auth, provider);
    } catch (err) {
      if (
        !isAndroid &&
        err instanceof FirebaseError &&
        POPUP_FALLBACK_ERRORS.has(err.code)
      ) {
        await signInWithRedirect(fb.auth, provider);
        return;
      }
      if (!(err instanceof FirebaseError && QUIET_ERRORS.has(err.code))) {
        setError(describeAuthError(err));
      }
    } finally {
      setSigningIn(false);
    }
  }, []);

  const signOut = useCallback(async () => {
    const fb = getFirebase();
    if (!fb) return;
    await firebaseSignOut(fb.auth);
    if (isAndroid) {
      await androidRequest({ action: "signOut" }).catch((err: unknown) =>
        setError(describeAuthError(err)),
      );
    }
  }, []);

  const value = useMemo(
    () => ({ status, user, signingIn, error, signIn, signOut }),
    [status, user, signingIn, error, signIn, signOut],
  );

  useEmulatorTestHooks();

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

/**
 * Emulator-only helper for automated end-to-end tests: signs in with a fake
 * Google identity (the Auth emulator accepts unsigned tokens). Never installed
 * when talking to a real Firebase project.
 */
function useEmulatorTestHooks() {
  useEffect(() => {
    if (!useFirebaseEmulators) return;
    const fb = getFirebase();
    if (!fb) return;
    const w = window as unknown as {
      __focusflowTestSignIn?: (sub: string, name?: string) => Promise<void>;
    };
    w.__focusflowTestSignIn = async (sub, name = "Test Learner") => {
      const credential = GoogleAuthProvider.credential(
        JSON.stringify({ sub, email: `${sub}@example.com`, email_verified: true, name }),
      );
      await signInWithCredential(fb.auth, credential);
    };
    return () => {
      delete w.__focusflowTestSignIn;
    };
  }, []);
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
}

/** The signed-in user; only call below the authenticated layout's gate. */
export function useUser(): AuthUser {
  const { user } = useAuth();
  if (!user) throw new Error("useUser called without a signed-in user");
  return user;
}
