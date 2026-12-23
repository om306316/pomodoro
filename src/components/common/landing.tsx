import {
  ChartPie,
  FolderTree,
  Grid3x3,
  Hourglass,
  ShieldCheck,
  Timer,
  type LucideIcon,
} from "lucide-react";
import type { ReactNode } from "react";
import { Brand } from "@/components/shell/brand";
import { ThemeToggle } from "@/components/shell/theme-toggle";

const FEATURES: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Timer,
    title: "A timer you can trust",
    body: "Timestamp-based, so it stays exact in background tabs, survives refreshes and recovers after sleep.",
  },
  {
    icon: FolderTree,
    title: "Nested study categories",
    body: "Company Preparation › Amazon › DSA. Start a session from any level and keep history intact.",
  },
  {
    icon: Grid3x3,
    title: "A year of focus, at a glance",
    body: "A contribution-style heatmap with per-day breakdowns by category and subcategory.",
  },
  {
    icon: ChartPie,
    title: "Honest analytics",
    body: "Streaks, goals, weekly reports and insights computed only from sessions you actually recorded.",
  },
  {
    icon: Hourglass,
    title: "Ambient focus mode",
    body: "A calm, full-screen space with a 3D hourglass and soft rain, fire or forest soundscapes.",
  },
  {
    icon: ShieldCheck,
    title: "Private by design",
    body: "Your data lives under your Google account in Firestore, guarded by per-user security rules.",
  },
];

export function Landing({ cta }: { cta: ReactNode }) {
  return (
    <div className="relative min-h-dvh overflow-hidden">
      <div className="app-backdrop" aria-hidden="true" />
      <div
        aria-hidden="true"
        className="animate-drift pointer-events-none absolute top-[-18rem] left-1/2 h-[36rem] w-[60rem] -translate-x-1/2 rounded-full opacity-60 blur-3xl"
        style={{
          background:
            "radial-gradient(closest-side, color-mix(in oklch, var(--ring) 28%, transparent), transparent)",
        }}
      />

      <header className="relative mx-auto flex h-16 max-w-6xl items-center justify-between px-5 md:px-8">
        <Brand />
        <ThemeToggle />
      </header>

      <main className="relative mx-auto max-w-6xl px-5 pt-16 pb-24 md:px-8 md:pt-24">
        <section className="mx-auto max-w-3xl text-center">
          <p className="mb-5 inline-flex items-center gap-2 rounded-full border border-border bg-surface-1/60 px-3 py-1 text-xs font-medium text-muted-foreground backdrop-blur">
            <span className="size-1.5 rounded-full bg-sand" aria-hidden="true" />
            Personal study &amp; productivity command center
          </p>
          <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl md:text-6xl">
            Deep work,{" "}
            <span className="font-display font-normal italic text-gradient">
              measured
            </span>{" "}
            honestly.
          </h1>
          <p className="mx-auto mt-6 max-w-xl text-base text-pretty text-muted-foreground md:text-lg">
            FocusFlow pairs a precise Pomodoro timer with nested study categories, a
            year-long focus heatmap and analytics built only from the time you really
            spent.
          </p>
          <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
            {cta}
          </div>
        </section>

        <section
          aria-label="Features"
          className="mx-auto mt-24 grid max-w-5xl gap-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {FEATURES.map(({ icon: Icon, title, body }) => (
            <article
              key={title}
              className="glass group rounded-2xl p-5 transition-transform duration-300 hover:-translate-y-0.5"
            >
              <div className="mb-4 grid size-10 place-items-center rounded-xl border border-border-strong bg-surface-2">
                <Icon className="size-[18px] text-brand" aria-hidden="true" />
              </div>
              <h2 className="text-[15px] font-semibold tracking-tight">{title}</h2>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">
                {body}
              </p>
            </article>
          ))}
        </section>
      </main>

      <footer className="relative border-t border-border py-8 text-center text-xs text-subtle-foreground">
        FocusFlow · Built for focused learners
      </footer>
    </div>
  );
}
