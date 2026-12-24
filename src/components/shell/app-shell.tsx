"use client";

import type { ReactNode } from "react";
import { AppSidebar } from "./app-sidebar";
import { MobileTabBar, MobileTopBar } from "./mobile-nav";
import { ThemeToggle } from "./theme-toggle";

export function AppShell({
  children,
  banner,
  sidebarFooter,
  sidebarWidget,
  mobileEnd,
  floating,
}: {
  children: ReactNode;
  /** Full-width notice above content (e.g. emulator badge). */
  banner?: ReactNode;
  sidebarFooter?: (collapsed: boolean) => ReactNode;
  sidebarWidget?: (collapsed: boolean) => ReactNode;
  mobileEnd?: ReactNode;
  /** Floating UI such as the compact timer on mobile. */
  floating?: ReactNode;
}) {
  return (
    <div className="relative flex min-h-dvh" data-app-shell>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-primary px-3 py-2 text-primary-foreground focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
      >
        Skip to content
      </a>
      <AppSidebar
        widget={sidebarWidget}
        footer={
          sidebarFooter ??
          ((collapsed) => (
            <div className={collapsed ? "flex justify-center" : "flex justify-end"}>
              <ThemeToggle align="start" />
            </div>
          ))
        }
      />
      <div className="flex min-w-0 flex-1 flex-col">
        <MobileTopBar end={mobileEnd ?? <ThemeToggle />} />
        {banner}
        <main
          id="main"
          className="mx-auto w-full max-w-6xl flex-1 px-4 pt-6 pb-32 sm:px-6 md:px-10 md:pt-10 md:pb-16"
        >
          {children}
        </main>
        {floating && (
          // Zero-height sticky anchor: the floating UI stays centered on the
          // content column (not under the sidebar) and above the mobile tab bar.
          <div className="pointer-events-none sticky bottom-[calc(env(safe-area-inset-bottom)+5rem)] z-40 h-0 md:bottom-6">
            <div className="absolute inset-x-0 bottom-0 flex justify-center px-3">
              {floating}
            </div>
          </div>
        )}
      </div>
      <MobileTabBar />
    </div>
  );
}
