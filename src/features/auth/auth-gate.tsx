"use client";

import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { AppSkeleton } from "@/components/common/app-skeleton";
import { Brand } from "@/components/shell/brand";
import { useAuth } from "./auth-provider";
import { EmulatorBadge } from "./emulator-badge";
import { FirebaseSetupNotice } from "./firebase-setup-notice";

export const POST_LOGIN_KEY = "ff:post-login";

/**
 * Client-side route guard for the authenticated app. This is a UX guard only:
 * data access is enforced by Firestore security rules.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const { status } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status !== "signed-out") return;
    try {
      sessionStorage.setItem(POST_LOGIN_KEY, pathname);
    } catch {
      // ignore
    }
    router.replace("/");
  }, [status, pathname, router]);

  if (status === "signed-in") return <>{children}</>;
  if (status === "unconfigured") {
    return (
      <div className="relative flex min-h-dvh flex-col">
        <div className="app-backdrop" aria-hidden="true" />
        <EmulatorBadge />
        <div className="flex h-16 items-center px-5 md:px-8">
          <Brand />
        </div>
        <div className="flex flex-1 items-center px-5 pb-16">
          <FirebaseSetupNotice />
        </div>
      </div>
    );
  }
  return <AppSkeleton />;
}
