"use client";

import { PanelLeftClose, PanelLeftOpen } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useLocalStorage } from "@/hooks/use-local-storage";
import { cn } from "@/lib/utils";
import { Brand } from "./brand";
import { NAV_SECTIONS, SETTINGS_ITEM, isActivePath, type NavItem } from "./nav";

function SidebarLink({ item, collapsed }: { item: NavItem; collapsed: boolean }) {
  const pathname = usePathname();
  const active = isActivePath(pathname, item.href);
  const Icon = item.icon;
  const link = (
    <Link
      href={item.href}
      aria-current={active ? "page" : undefined}
      className={cn(
        "group relative flex h-9 items-center gap-3 rounded-lg px-2.5 text-[13.5px] font-medium outline-none transition-colors",
        "text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
        active && "text-foreground",
        collapsed && "justify-center px-0",
      )}
    >
      {active && (
        <motion.span
          layoutId="sidebar-active"
          className="absolute inset-0 rounded-lg bg-sidebar-accent ring-1 ring-border"
          transition={{ type: "spring", stiffness: 500, damping: 40 }}
        />
      )}
      {active && (
        <span className="absolute top-2 bottom-2 left-0 w-[3px] rounded-full bg-linear-to-b from-brand to-brand-2" />
      )}
      <Icon
        className={cn(
          "relative size-[18px] shrink-0 transition-colors",
          active ? "text-brand" : "group-hover:text-foreground",
        )}
        aria-hidden="true"
      />
      {!collapsed && <span className="relative truncate">{item.label}</span>}
    </Link>
  );
  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">{item.label}</TooltipContent>
    </Tooltip>
  );
}

export function AppSidebar({
  footer,
  widget,
}: {
  /** Rendered at the bottom (user menu, theme toggle). Receives collapsed state. */
  footer?: (collapsed: boolean) => ReactNode;
  /** Optional widget above the footer (e.g. the compact timer). */
  widget?: (collapsed: boolean) => ReactNode;
}) {
  const [state, setState] = useLocalStorage("ff:sidebar", "expanded");
  const collapsed = state === "collapsed";

  return (
    <aside
      className={cn(
        "sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar/90 backdrop-blur-xl md:flex",
        "transition-[width] duration-300 ease-(--ease-out-soft)",
        collapsed ? "w-[72px]" : "w-[252px]",
      )}
      aria-label="Primary"
    >
      <div
        className={cn(
          "flex h-16 items-center px-4",
          collapsed ? "justify-center" : "justify-between",
        )}
      >
        <Link
          href="/dashboard"
          className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
          aria-label="FocusFlow dashboard"
        >
          <Brand collapsed={collapsed} />
        </Link>
        {!collapsed && (
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-muted-foreground"
            aria-label="Collapse sidebar"
            onClick={() => setState("collapsed")}
          >
            <PanelLeftClose />
          </Button>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 pt-2 pb-4 scrollbar-none">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            {!collapsed ? (
              <p className="mb-1.5 px-2.5 text-[11px] font-medium tracking-[0.14em] text-subtle-foreground uppercase">
                {section.label}
              </p>
            ) : (
              <div className="mx-auto mb-2 h-px w-6 bg-border" aria-hidden="true" />
            )}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.href}>
                  <SidebarLink item={item} collapsed={collapsed} />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="space-y-2 border-t border-sidebar-border p-3">
        {widget?.(collapsed)}
        <SidebarLink item={SETTINGS_ITEM} collapsed={collapsed} />
        {footer?.(collapsed)}
        {collapsed && (
          <Button
            variant="ghost"
            size="icon"
            className="mx-auto flex text-muted-foreground"
            aria-label="Expand sidebar"
            onClick={() => setState("expanded")}
          >
            <PanelLeftOpen />
          </Button>
        )}
      </div>
    </aside>
  );
}
