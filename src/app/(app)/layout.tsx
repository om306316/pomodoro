"use client";

import type { ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { AuthGate } from "@/features/auth/auth-gate";
import { EmulatorBadge } from "@/features/auth/emulator-badge";
import { UserMenu } from "@/features/auth/user-menu";
import { CategoriesProvider } from "@/features/categories/categories-provider";
import { AmbientAudioRuntime } from "@/features/audio/ambient-runtime";
import { ProductivityNotifications } from "@/features/notifications/productivity-notifications";
import { SettingsProvider } from "@/features/settings/settings-provider";
import { SummariesProvider } from "@/features/stats/summaries-provider";
import { MiniTimer } from "@/features/timer/mini-timer";
import { TimerProvider } from "@/features/timer/timer-provider";

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <SettingsProvider>
        <SummariesProvider>
          <CategoriesProvider>
            <TimerProvider>
              <AmbientAudioRuntime />
              <ProductivityNotifications />
              <AppShell
                banner={<EmulatorBadge />}
                floating={<MiniTimer />}
                sidebarFooter={(collapsed) => (
                  <div
                    className={
                      collapsed
                        ? "flex flex-col items-center gap-1"
                        : "flex items-center gap-1"
                    }
                  >
                    <div className="min-w-0 flex-1">
                      <UserMenu collapsed={collapsed} />
                    </div>
                    <ThemeToggle align="start" />
                  </div>
                )}
                mobileEnd={
                  <>
                    <ThemeToggle />
                    <UserMenu compact />
                  </>
                }
              >
                {children}
              </AppShell>
            </TimerProvider>
          </CategoriesProvider>
        </SummariesProvider>
      </SettingsProvider>
    </AuthGate>
  );
}
