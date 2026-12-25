"use client";

import { MotionConfig } from "motion/react";
import { ThemeProvider, useTheme } from "next-themes";
import { useEffect, type ReactNode } from "react";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { LivingAuroraBackground } from "@/components/ambient/living-aurora-background";
import { AuthProvider } from "@/features/auth/auth-provider";
import { THEME_STORAGE_KEY } from "@/features/settings/appearance";
import { useAppearance, useEffectiveMotion } from "@/features/settings/appearance-store";
import { useHydrated } from "@/hooks/use-hydrated";
import { androidRequest, isAndroid } from "@/lib/android";

const toastOffset = isAndroid
  ? {
      bottom: "calc(var(--safe-bottom) + 1rem)",
      right: "calc(var(--safe-right) + 1rem)",
      left: "calc(var(--safe-left) + 1rem)",
    }
  : undefined;

/** Keeps next-themes in sync with the appearance store (single source of truth). */
function ThemeSync() {
  const hydrated = useHydrated();
  const { theme } = useAppearance();
  const { theme: activeTheme, resolvedTheme, setTheme } = useTheme();
  useEffect(() => {
    if (hydrated && activeTheme !== theme) setTheme(theme);
  }, [hydrated, theme, activeTheme, setTheme]);
  useEffect(() => {
    if (!isAndroid || !resolvedTheme) return;
    void androidRequest({ action: "systemBars", light: resolvedTheme === "light" }).catch(
      (error: unknown) =>
        console.error("FocusFlow: Android system bars unavailable", error),
    );
  }, [resolvedTheme]);
  return null;
}

function MotionPolicy({ children }: { children: ReactNode }) {
  const motion = useEffectiveMotion();
  return (
    <MotionConfig reducedMotion={motion === "full" ? "never" : "always"}>
      {children}
    </MotionConfig>
  );
}

export function AppProviders({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider
      attribute="class"
      defaultTheme="dark"
      enableSystem
      storageKey={THEME_STORAGE_KEY}
      disableTransitionOnChange
    >
      <ThemeSync />
      <LivingAuroraBackground />
      <MotionPolicy>
        <AuthProvider>
          <TooltipProvider delayDuration={250}>
            {children}
            <Toaster
              position="bottom-right"
              offset={toastOffset}
              mobileOffset={toastOffset}
              closeButton
            />
          </TooltipProvider>
        </AuthProvider>
      </MotionPolicy>
    </ThemeProvider>
  );
}
