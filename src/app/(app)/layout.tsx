"use client";

import { Fragment, type ReactNode } from "react";
import { AppShell } from "@/components/shell/app-shell";
import { ThemeToggle } from "@/components/shell/theme-toggle";
import { AuthGate } from "@/features/auth/auth-gate";
import { useUser } from "@/features/auth/auth-provider";
import { EmulatorBadge } from "@/features/auth/emulator-badge";
import { UserMenu } from "@/features/auth/user-menu";
import { CategoriesProvider } from "@/features/categories/categories-provider";
import { AmbientAudioRuntime } from "@/features/audio/ambient-runtime";
import { Hourglass3DPreload, HourglassHost } from "@/features/hourglass/hourglass";
import { ProductivityNotifications } from "@/features/notifications/productivity-notifications";
import { SettingsProvider } from "@/features/settings/settings-provider";
import { SummariesProvider } from "@/features/stats/summaries-provider";
import { MiniTimer } from "@/features/timer/mini-timer";
import { TimerProvider } from "@/features/timer/timer-provider";

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  return (
    <AuthGate>
      <UserScope>
        <SettingsProvider>
          <SummariesProvider>
            <CategoriesProvider>
              <TimerProvider>
                <AmbientAudioRuntime />
                <ProductivityNotifications />
                <Hourglass3DPreload />
                <HourglassHost>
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
                </HourglassHost>
              </TimerProvider>
            </CategoriesProvider>
          </SummariesProvider>
        </SettingsProvider>
      </UserScope>
    </AuthGate>
  );
}

/**
 * Remounts every per-user provider when the signed-in account changes without
 * a sign-out in between, so one account's timer, outbox and data can never be
 * shown to, or written into, another account.
 */
function UserScope({ children }: { children: ReactNode }) {
  const user = useUser();
  return <Fragment key={user.uid}>{children}</Fragment>;
}
