"use client";

import { Ellipsis, Menu } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState, type ReactNode } from "react";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import {
  ALL_NAV_ITEMS,
  MOBILE_PRIMARY,
  NAV_SECTIONS,
  SETTINGS_ITEM,
  isActivePath,
  type NavItem,
} from "./nav";

export function MobileTopBar({ end }: { end?: ReactNode }) {
  return (
    <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/85 px-4 pt-[env(safe-area-inset-top)] backdrop-blur-xl md:hidden">
      <div className="flex min-w-0 items-center gap-1">
        <MobileMenu />
        <Link href="/dashboard" aria-label="FocusFlow dashboard" className="rounded-lg">
          <Brand />
        </Link>
      </div>
      <div className="flex items-center gap-1">{end}</div>
    </header>
  );
}

/** Hamburger menu with every page, grouped like the desktop sidebar. */
function MobileMenu() {
  const pathname = usePathname();
  // Remembers the page it was opened on, so any navigation closes it.
  const [openOn, setOpenOn] = useState<string | null>(null);
  const open = openOn === pathname;
  const close = () => setOpenOn(null);

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? setOpenOn(pathname) : close())}>
      <SheetTrigger asChild>
        <button
          type="button"
          aria-label="Open menu"
          className="-ml-2 grid size-11 shrink-0 place-items-center rounded-xl text-muted-foreground outline-none transition-colors hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Menu className="size-[22px]" aria-hidden="true" />
        </button>
      </SheetTrigger>
      <SheetContent
        side="left"
        className="w-[min(20rem,85vw)] gap-0 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
      >
        <SheetHeader className="border-b border-border">
          <SheetTitle className="flex items-center">
            <Brand />
            <span className="sr-only">menu</span>
          </SheetTitle>
          <SheetDescription className="sr-only">Every FocusFlow page</SheetDescription>
        </SheetHeader>
        <nav aria-label="All pages" className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
          {NAV_SECTIONS.map((section) => (
            <div key={section.label} className="py-1.5">
              <p className="px-3 pt-1 pb-1.5 text-[11px] font-medium tracking-[0.14em] text-subtle-foreground uppercase">
                {section.label}
              </p>
              <ul className="grid gap-0.5">
                {section.items.map((item) => (
                  <MenuLink
                    key={item.href}
                    item={item}
                    pathname={pathname}
                    onNavigate={close}
                  />
                ))}
              </ul>
            </div>
          ))}
          <ul className="mt-1.5 border-t border-border pt-2">
            <MenuLink item={SETTINGS_ITEM} pathname={pathname} onNavigate={close} />
          </ul>
        </nav>
      </SheetContent>
    </Sheet>
  );
}

function MenuLink({
  item,
  pathname,
  onNavigate,
}: {
  item: NavItem;
  pathname: string;
  onNavigate: () => void;
}) {
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={cn(
          "flex min-h-11 items-center gap-3 rounded-xl px-3 text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring",
          active
            ? "bg-secondary text-foreground ring-1 ring-border"
            : "text-muted-foreground hover:bg-secondary/60 hover:text-foreground",
        )}
      >
        <Icon
          className={cn("size-[18px] shrink-0", active && "text-brand")}
          aria-hidden="true"
        />
        {item.label}
      </Link>
    </li>
  );
}

export function MobileTabBar() {
  const pathname = usePathname();
  const [moreOpen, setMoreOpen] = useState(false);
  const primary = ALL_NAV_ITEMS.filter((item) => MOBILE_PRIMARY.includes(item.href));
  const secondary = ALL_NAV_ITEMS.filter((item) => !MOBILE_PRIMARY.includes(item.href));
  const moreActive = secondary.some((item) => isActivePath(pathname, item.href));

  return (
    <>
      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-border bg-background/80 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <ul className="mx-auto grid h-16 max-w-md grid-cols-5">
          {primary.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex h-full flex-col items-center justify-center gap-1 text-[11px] font-medium transition-colors",
                    active ? "text-brand" : "text-muted-foreground",
                  )}
                >
                  <Icon className="size-5" aria-hidden="true" />
                  {item.short ?? item.label}
                </Link>
              </li>
            );
          })}
          <li>
            <button
              type="button"
              onClick={() => setMoreOpen(true)}
              aria-haspopup="dialog"
              aria-expanded={moreOpen}
              className={cn(
                "flex h-full w-full flex-col items-center justify-center gap-1 text-[11px] font-medium",
                moreActive ? "text-brand" : "text-muted-foreground",
              )}
            >
              <Ellipsis className="size-5" aria-hidden="true" />
              More
            </button>
          </li>
        </ul>
      </nav>

      <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
        <SheetContent
          side="bottom"
          className="rounded-t-2xl pb-[calc(env(safe-area-inset-bottom)+1rem)]"
        >
          <SheetHeader>
            <SheetTitle>More</SheetTitle>
            <SheetDescription className="sr-only">
              All FocusFlow sections
            </SheetDescription>
          </SheetHeader>
          <ul className="grid grid-cols-2 gap-2 px-4">
            {secondary.map((item) => {
              const active = isActivePath(pathname, item.href);
              const Icon = item.icon;
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMoreOpen(false)}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-xl border border-border bg-surface-1 px-3.5 py-3 text-sm font-medium",
                      active && "border-ring/50 text-brand",
                    )}
                  >
                    <Icon className="size-[18px]" aria-hidden="true" />
                    {item.label}
                  </Link>
                </li>
              );
            })}
          </ul>
        </SheetContent>
      </Sheet>
    </>
  );
}
