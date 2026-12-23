"use client";

import { doc, onSnapshot, serverTimestamp, setDoc } from "firebase/firestore";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { useUser } from "@/features/auth/auth-provider";
import { requireFirebase } from "@/lib/firebase/client";
import { readLocalAppearance } from "./appearance";
import { replaceAppearance, setAppearancePersistHandler } from "./appearance-store";
import { DEFAULT_SETTINGS, normalizeSettings } from "./defaults";
import type { UserSettings } from "./types";

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[]
    ? U[]
    : T[K] extends object
      ? DeepPartial<T[K]>
      : T[K];
};

interface SettingsContextValue {
  settings: UserSettings;
  /** True until the first snapshot (cache or server) arrives. */
  loading: boolean;
  error: Error | null;
  updateSettings: (patch: DeepPartial<UserSettings>) => Promise<void>;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [settings, setSettings] = useState<UserSettings>(() => ({
    ...DEFAULT_SETTINGS,
    appearance: readLocalAppearance(),
  }));
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<Error | null>(null);
  const createdRef = useRef(false);

  const ref = useMemo(
    () => doc(requireFirebase().db, "users", user.uid, "settings", "preferences"),
    [user.uid],
  );

  const updateSettings = useCallback(
    async (patch: DeepPartial<UserSettings>) => {
      // setDoc+merge deep-merges nested maps; arrays are replaced as a whole.
      await setDoc(ref, { ...patch, updatedAt: serverTimestamp() }, { merge: true });
    },
    [ref],
  );

  useEffect(() => {
    return onSnapshot(
      ref,
      (snap) => {
        setError(null);
        if (!snap.exists()) {
          // First use on this account: seed with defaults plus the appearance the
          // user already chose on this device. Only once, and only from the server.
          if (!snap.metadata.fromCache && !createdRef.current) {
            createdRef.current = true;
            const initial = { ...DEFAULT_SETTINGS, appearance: readLocalAppearance() };
            void setDoc(
              ref,
              { ...initial, updatedAt: serverTimestamp() },
              { merge: true },
            );
          }
          setLoading(snap.metadata.fromCache);
          return;
        }
        const next = normalizeSettings(snap.data());
        setSettings(next);
        replaceAppearance(next.appearance);
        setLoading(false);
      },
      (err) => {
        setError(err);
        setLoading(false);
      },
    );
  }, [ref]);

  useEffect(() => {
    setAppearancePersistHandler((appearance) => {
      void updateSettings({ appearance }).catch((err) =>
        console.warn("FocusFlow: could not save appearance", err),
      );
    });
    return () => setAppearancePersistHandler(null);
  }, [updateSettings]);

  const value = useMemo(
    () => ({ settings, loading, error, updateSettings }),
    [settings, loading, error, updateSettings],
  );
  return <SettingsContext.Provider value={value}>{children}</SettingsContext.Provider>;
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error("useSettings must be used inside <SettingsProvider>");
  return ctx;
}
