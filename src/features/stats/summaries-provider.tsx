"use client";

import { collection, onSnapshot } from "firebase/firestore";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { useUser } from "@/features/auth/auth-provider";
import { requireFirebase } from "@/lib/firebase/client";
import { parseSummary, type DailySummary } from "./summaries";

interface SummariesContextValue {
  /** One document per day with recorded focus time, in no particular order. */
  summaries: DailySummary[];
  loading: boolean;
  error: Error | null;
}

const SummariesContext = createContext<SummariesContextValue | null>(null);

/** Subscribes once to the user's daily summaries (about one small document per active day). */
export function SummariesProvider({ children }: { children: ReactNode }) {
  const user = useUser();
  const [state, setState] = useState<SummariesContextValue>({
    summaries: [],
    loading: true,
    error: null,
  });

  useEffect(() => {
    const ref = collection(requireFirebase().db, "users", user.uid, "dailySummaries");
    return onSnapshot(
      ref,
      (snapshot) =>
        setState({
          summaries: snapshot.docs.map((snap) => parseSummary(snap.id, snap.data())),
          loading: false,
          error: null,
        }),
      (error) => setState((prev) => ({ ...prev, loading: false, error })),
    );
  }, [user.uid]);

  return <SummariesContext.Provider value={state}>{children}</SummariesContext.Provider>;
}

export function useSummaries(): SummariesContextValue {
  const ctx = useContext(SummariesContext);
  if (!ctx) throw new Error("useSummaries must be used inside <SummariesProvider>");
  return ctx;
}
