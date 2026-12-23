"use client";

import { format } from "date-fns";
import { LogOut, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useAuth, useUser } from "@/features/auth/auth-provider";
import { UserAvatar } from "@/features/auth/user-menu";
import { useFirebaseEmulators } from "@/lib/firebase/config";
import { SettingsRow, SettingsSection } from "./settings-ui";

function formatAuthTime(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : format(date, "PPP");
}

export function AccountSettings({ extra }: { extra?: React.ReactNode }) {
  const user = useUser();
  const { signOut } = useAuth();
  return (
    <SettingsSection
      id="account"
      icon={UserRound}
      title="Account"
      description="Signed in with Google. Your data is private to this account."
    >
      <div className="flex items-center gap-4 px-5 py-5 md:px-6">
        <UserAvatar user={user} className="size-14" />
        <div className="min-w-0 flex-1">
          <p className="truncate text-base font-semibold">
            {user.displayName ?? "Unnamed"}
          </p>
          <p className="truncate text-sm text-muted-foreground">{user.email}</p>
        </div>
        <Button variant="outline" onClick={() => void signOut()}>
          <LogOut />
          Sign out
        </Button>
      </div>
      <SettingsRow label="Member since">
        <span className="text-sm text-muted-foreground">
          {formatAuthTime(user.creationTime)}
        </span>
      </SettingsRow>
      <SettingsRow label="Last sign-in">
        <span className="text-sm text-muted-foreground">
          {formatAuthTime(user.lastSignInTime)}
        </span>
      </SettingsRow>
      <SettingsRow label="Data storage">
        <span className="text-sm text-muted-foreground">
          {useFirebaseEmulators
            ? "Local Firebase emulator (test data)"
            : "Cloud Firestore"}
        </span>
      </SettingsRow>
      {extra}
    </SettingsSection>
  );
}
