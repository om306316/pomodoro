import {
  ChartPie,
  FileChartColumn,
  FolderTree,
  Grid3x3,
  History,
  LayoutDashboard,
  NotebookPen,
  Settings,
  Timer,
  type LucideIcon,
} from "lucide-react";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  /** Shorter label for the mobile tab bar. */
  short?: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const NAV_SECTIONS: NavSection[] = [
  {
    label: "Focus",
    items: [
      { href: "/dashboard", label: "Dashboard", short: "Home", icon: LayoutDashboard },
      { href: "/timer", label: "Focus Timer", short: "Timer", icon: Timer },
      { href: "/categories", label: "Categories", icon: FolderTree },
    ],
  },
  {
    label: "Insights",
    items: [
      { href: "/heatmap", label: "Heatmap", icon: Grid3x3 },
      { href: "/analytics", label: "Analytics", icon: ChartPie },
      {
        href: "/reports",
        label: "Weekly Report",
        short: "Report",
        icon: FileChartColumn,
      },
      { href: "/history", label: "Session History", short: "History", icon: History },
    ],
  },
  {
    label: "Reflect",
    items: [
      { href: "/journal", label: "Daily Journal", short: "Journal", icon: NotebookPen },
    ],
  },
];

export const SETTINGS_ITEM: NavItem = {
  href: "/settings",
  label: "Settings",
  icon: Settings,
};

/** Items pinned to the mobile bottom bar; the rest live in the "More" sheet. */
export const MOBILE_PRIMARY = ["/dashboard", "/timer", "/categories", "/history"];

export const ALL_NAV_ITEMS: NavItem[] = [
  ...NAV_SECTIONS.flatMap((section) => section.items),
  SETTINGS_ITEM,
];

export function isActivePath(pathname: string, href: string) {
  const normalized =
    pathname.endsWith("/") && pathname !== "/" ? pathname.slice(0, -1) : pathname;
  return normalized === href || normalized.startsWith(`${href}/`);
}
