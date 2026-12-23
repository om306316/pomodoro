"use client";

import { LogOut, Settings } from "lucide-react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { useAuth, type AuthUser } from "./auth-provider";

export function initials(name: string | null | undefined, email?: string | null) {
  const source = name?.trim() || email?.split("@")[0] || "?";
  const parts = source.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "") + (parts.length > 1 ? (parts.at(-1)?.[0] ?? "") : ""))
    .toUpperCase()
    .slice(0, 2);
}

export function UserAvatar({ user, className }: { user: AuthUser; className?: string }) {
  return (
    <Avatar className={cn("size-8 ring-1 ring-border-strong", className)}>
      {user.photoURL && (
        <AvatarImage src={user.photoURL} alt="" referrerPolicy="no-referrer" />
      )}
      <AvatarFallback className="bg-surface-3 text-xs font-semibold">
        {initials(user.displayName, user.email)}
      </AvatarFallback>
    </Avatar>
  );
}

export function UserMenu({
  collapsed = false,
  compact = false,
}: {
  collapsed?: boolean;
  /** Avatar-only trigger (mobile top bar). */
  compact?: boolean;
}) {
  const { user, signOut } = useAuth();
  if (!user) return null;
  const iconOnly = collapsed || compact;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          aria-label={`Account menu for ${user.displayName ?? user.email ?? "you"}`}
          className={cn(
            "h-auto gap-2.5 rounded-xl p-1.5 text-left",
            iconOnly ? "mx-auto size-10 justify-center p-0" : "w-full justify-start",
          )}
        >
          <UserAvatar user={user} />
          {!iconOnly && (
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-medium">
                {user.displayName ?? "Signed in"}
              </span>
              <span className="block truncate text-xs text-muted-foreground">
                {user.email}
              </span>
            </span>
          )}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align={compact ? "end" : "start"}
        side={compact ? "bottom" : "top"}
        className="w-60"
      >
        <DropdownMenuLabel className="font-normal">
          <span className="block truncate text-sm font-medium">{user.displayName}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {user.email}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <Settings />
            Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => void signOut()}>
          <LogOut />
          Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
