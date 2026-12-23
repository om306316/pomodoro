"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Magnet } from "@/components/reactbits/magnet";
import { Button } from "@/components/ui/button";
import { useAuth } from "./auth-provider";
import { POST_LOGIN_KEY } from "./auth-gate";
import { FirebaseSetupNotice } from "./firebase-setup-notice";
import { SignInButton } from "./sign-in-button";

function takePostLoginPath() {
  try {
    const path = sessionStorage.getItem(POST_LOGIN_KEY);
    sessionStorage.removeItem(POST_LOGIN_KEY);
    return path && path.startsWith("/") && !path.startsWith("//") ? path : null;
  } catch {
    return null;
  }
}

/** Landing-page call to action: sign in, continue, or Firebase setup steps. */
export function LandingAuthCta() {
  const { status, error } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (status === "signed-in") router.replace(takePostLoginPath() ?? "/dashboard");
  }, [status, router]);

  if (status === "unconfigured") return <FirebaseSetupNotice />;
  if (status === "signed-in") {
    return (
      <Button asChild size="lg" className="h-11 rounded-xl px-5 text-[15px]">
        <Link href="/dashboard">
          Open FocusFlow
          <ArrowRight />
        </Link>
      </Button>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3">
      <Magnet>
        <SignInButton />
      </Magnet>
      {error ? (
        <p role="alert" className="max-w-sm text-sm text-destructive">
          {error}
        </p>
      ) : (
        <p className="text-xs text-subtle-foreground">
          Your sessions are private to your Google account.
        </p>
      )}
    </div>
  );
}
