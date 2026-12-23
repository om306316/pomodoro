"use client";

import { BookmarkPlus, Minus, Plus, X } from "lucide-react";
import { motion } from "motion/react";
import {
  useId,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Kbd } from "@/components/ui/kbd";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { LIMITS } from "@/features/settings/defaults";
import { useSettings } from "@/features/settings/settings-provider";
import type { TimerPreset } from "@/features/settings/types";
import { useSummaries } from "@/features/stats/summaries-provider";
import { toDateKey } from "@/lib/dates";
import { formatDuration } from "@/lib/format";
import { springs } from "@/lib/motion";
import { cn } from "@/lib/utils";
import { CategoryPicker } from "./category-picker";
import {
  TIMER_PHASES,
  isFocusInProgress,
  type TimerPhase,
  type TimerState,
} from "./engine";
import { PHASE_LABEL } from "./format";
import { randomId } from "./store";
import { useTimer } from "./timer-provider";

interface SegmentOption<T extends string> {
  value: T;
  label: ReactNode;
  hint?: ReactNode;
}

/** Radio-style segmented control with a sliding indicator and arrow-key support. */
export function Segmented<T extends string>({
  value,
  options,
  onChange,
  label,
  disabled,
  className,
}: {
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const layoutId = useId();
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const onKeyDown = (event: KeyboardEvent, index: number) => {
    const delta = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (!delta) return;
    event.preventDefault();
    const next = (index + delta + options.length) % options.length;
    refs.current[next]?.focus();
    onChange(options[next].value);
  };
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className={cn(
        "relative flex rounded-full border border-border bg-[var(--glass-bg)] p-1 backdrop-blur-xl",
        disabled && "opacity-60",
        className,
      )}
    >
      {options.map((option, index) => {
        const active = option.value === value;
        return (
          <button
            key={option.value}
            ref={(el) => {
              refs.current[index] = el;
            }}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            disabled={disabled}
            onClick={() => onChange(option.value)}
            onKeyDown={(event) => onKeyDown(event, index)}
            className={cn(
              "relative flex-1 rounded-full px-3 py-1.5 text-[13px] font-medium whitespace-nowrap outline-none transition-colors",
              "focus-visible:ring-2 focus-visible:ring-ring",
              active ? "text-foreground" : "text-muted-foreground hover:text-foreground",
            )}
          >
            {active && (
              <motion.span
                layoutId={layoutId}
                className="absolute inset-0 rounded-full bg-secondary shadow-sm ring-1 ring-border"
                transition={springs.snappy}
              />
            )}
            <span className="relative">
              {option.label}
              {option.hint && (
                <span className="ml-1.5 font-mono text-[11px] text-muted-foreground tabular">
                  {option.hint}
                </span>
              )}
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function PhaseTabs({
  state,
  onSelect,
  className,
}: {
  state: TimerState;
  onSelect: (phase: TimerPhase) => void;
  className?: string;
}) {
  const { config } = useTimer();
  const minutes = (phase: TimerPhase) =>
    Math.round(
      (phase === "focus"
        ? state.mode === "custom"
          ? state.customMs
          : config.focusMs
        : phase === "short"
          ? config.shortMs
          : config.longMs) / 60_000,
    );
  return (
    <Segmented
      label="Timer phase"
      value={state.phase}
      onChange={onSelect}
      className={className}
      options={TIMER_PHASES.map((phase) => ({
        value: phase,
        label: PHASE_LABEL[phase],
        hint: `${minutes(phase)}m`,
      }))}
    />
  );
}

function Section({
  title,
  children,
  aside,
}: {
  title: string;
  children: ReactNode;
  aside?: ReactNode;
}) {
  return (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-[11px] font-medium tracking-[0.16em] text-muted-foreground uppercase">
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

function SavePresetButton({
  minutes,
  categoryId,
}: {
  minutes: number;
  categoryId: string | null;
}) {
  const { settings, updateSettings } = useSettings();
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState("");
  const presets = settings.timer.presets;
  const full = presets.length >= LIMITS.maxPresets;

  const save = () => {
    const name = label.trim() || `${minutes}-minute session`;
    const preset: TimerPreset = {
      id: randomId(),
      label: name.slice(0, 40),
      minutes,
      categoryId,
    };
    updateSettings({ timer: { presets: [...presets, preset] } }).catch(() =>
      toast.error("Couldn't save the preset"),
    );
    toast.success(`Saved “${preset.label}”`);
    setLabel("");
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          className="text-muted-foreground"
          disabled={full}
        >
          <BookmarkPlus />
          Save preset
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-72 space-y-3">
        <p className="text-sm font-medium">
          Save {minutes} min{categoryId ? " with this category" : ""}
        </p>
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <Input
            autoFocus
            value={label}
            maxLength={40}
            placeholder="e.g. LLD deep dive"
            aria-label="Preset name"
            onChange={(event) => setLabel(event.target.value)}
          />
          <Button type="submit">Save</Button>
        </form>
      </PopoverContent>
    </Popover>
  );
}

function CustomDuration({ state, locked }: { state: TimerState; locked: boolean }) {
  const { actions } = useTimer();
  const { settings, updateSettings } = useSettings();
  const minutes = Math.round(state.customMs / 60_000);
  const [draft, setDraft] = useState<string | null>(null);
  const [min, max] = LIMITS.presetMinutes;

  const commit = (value: number) => {
    setDraft(null);
    if (!Number.isFinite(value)) return;
    void actions.setCustomDuration(Math.min(max, Math.max(min, Math.round(value))));
  };
  const step = (delta: number) => {
    const next =
      delta > 0 ? Math.floor(minutes / 5) * 5 + 5 : Math.ceil(minutes / 5) * 5 - 5;
    commit(next);
  };
  const pick = (preset: TimerPreset) => {
    void actions.setCustomDuration(preset.minutes, preset.id);
    if (preset.categoryId) void actions.setCategory(preset.categoryId);
  };
  const remove = (preset: TimerPreset) => {
    const presets = settings.timer.presets.filter((p) => p.id !== preset.id);
    updateSettings({ timer: { presets } }).catch(() =>
      toast.error("Couldn't remove the preset"),
    );
    toast(`Removed “${preset.label}”`, {
      action: {
        label: "Undo",
        onClick: () =>
          void updateSettings({ timer: { presets: settings.timer.presets } }),
      },
    });
  };

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="icon"
          className="size-10 rounded-full"
          aria-label="5 minutes less"
          disabled={locked || minutes <= min}
          onClick={() => step(-1)}
        >
          <Minus />
        </Button>
        <label className="relative flex-1">
          <span className="sr-only">Custom focus minutes</span>
          <Input
            type="number"
            inputMode="numeric"
            min={min}
            max={max}
            disabled={locked}
            value={draft ?? String(minutes)}
            onChange={(event) => setDraft(event.target.value)}
            onBlur={() => draft !== null && commit(Number(draft))}
            onKeyDown={(event) => {
              if (event.key === "Enter") commit(Number(draft ?? minutes));
            }}
            className="h-10 rounded-full pr-14 text-center font-mono text-base tabular"
          />
          <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-xs text-muted-foreground">
            min
          </span>
        </label>
        <Button
          variant="outline"
          size="icon"
          className="size-10 rounded-full"
          aria-label="5 minutes more"
          disabled={locked || minutes >= max}
          onClick={() => step(1)}
        >
          <Plus />
        </Button>
      </div>
      {settings.timer.presets.length > 0 && (
        <ul className="flex flex-wrap gap-2" aria-label="Presets">
          {settings.timer.presets.map((preset) => {
            const active = state.presetId === preset.id && minutes === preset.minutes;
            return (
              <li key={preset.id} className="group relative">
                <button
                  type="button"
                  disabled={locked}
                  aria-pressed={active}
                  onClick={() => pick(preset)}
                  className={cn(
                    "rounded-full border px-3 py-1.5 pr-7 text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60",
                    active
                      ? "border-ring/60 bg-secondary text-foreground"
                      : "border-border text-muted-foreground hover:border-ring/40 hover:text-foreground",
                  )}
                >
                  {preset.label}
                  <span className="ml-1.5 font-mono text-[11px] tabular opacity-80">
                    {preset.minutes}m
                  </span>
                </button>
                <button
                  type="button"
                  aria-label={`Remove preset ${preset.label}`}
                  onClick={() => remove(preset)}
                  className="absolute top-1/2 right-1.5 grid size-5 -translate-y-1/2 place-items-center rounded-full text-muted-foreground opacity-0 transition-opacity outline-none group-hover:opacity-100 hover:text-foreground focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:opacity-100"
                >
                  <X className="size-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

function CycleDots({ state }: { state: TimerState }) {
  const { config } = useTimer();
  const total = config.longBreakInterval;
  const filled = Math.min(total, state.cycle);
  const current = state.phase === "focus" && state.status !== "idle" ? filled : -1;
  return (
    <div
      className="flex items-center gap-1.5"
      role="img"
      aria-label={`${filled} of ${total} Pomodoros before the long break`}
    >
      {Array.from({ length: total }, (_, i) => (
        <span
          key={i}
          className={cn(
            "size-2.5 rounded-full border transition-colors duration-500",
            i < filled
              ? "border-transparent bg-linear-to-br from-brand to-brand-2 shadow-[0_0_10px_-2px_var(--brand)]"
              : "border-border",
            i === current && "animate-pulse-soft border-brand",
          )}
        />
      ))}
    </div>
  );
}

function TodayStats() {
  const { summaries } = useSummaries();
  const today = useMemo(() => {
    const key = toDateKey(new Date());
    return summaries.find((summary) => summary.dateKey === key) ?? null;
  }, [summaries]);
  const pomodoros = today?.completedPomodoros ?? 0;
  return (
    <dl className="grid grid-cols-2 gap-3">
      <div className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5">
        <dt className="text-xs text-muted-foreground">Pomodoros today</dt>
        <dd className="mt-0.5 font-mono text-lg font-medium tabular">{pomodoros}</dd>
      </div>
      <div className="rounded-xl border border-border/70 bg-background/40 px-3 py-2.5">
        <dt className="text-xs text-muted-foreground">Focused today</dt>
        <dd className="mt-0.5 font-mono text-lg font-medium tabular">
          {formatDuration(today?.focusMs ?? 0)}
        </dd>
      </div>
    </dl>
  );
}

const SHORTCUTS: Array<[string, string]> = [
  ["Space", "Start · pause · resume"],
  ["R", "Reset"],
  ["S", "Skip / end session"],
  ["1 2 3", "Focus · short · long break"],
];

/** Mode, duration, category and progress for the current session. */
export function SessionPanel({
  state,
  className,
}: {
  state: TimerState;
  className?: string;
}) {
  const { actions, config } = useTimer();
  const locked = isFocusInProgress(state);
  const minutes = Math.round(state.customMs / 60_000);

  return (
    <aside
      className={cn("glass space-y-6 rounded-2xl p-5", className)}
      aria-label="Session setup"
    >
      <Section title="Mode">
        <Segmented
          label="Timer mode"
          value={state.mode}
          disabled={locked}
          onChange={(mode) => void actions.setMode(mode)}
          options={[
            { value: "pomodoro", label: "Pomodoro" },
            { value: "custom", label: "Custom" },
          ]}
        />
        {state.mode === "pomodoro" ? (
          <p className="text-xs text-muted-foreground">
            {Math.round(config.focusMs / 60_000)} min focus, long break after every{" "}
            {config.longBreakInterval} sessions. Change the defaults in Settings.
          </p>
        ) : (
          <CustomDuration state={state} locked={locked} />
        )}
      </Section>

      <Section
        title="Category"
        aside={
          state.mode === "custom" && !locked ? (
            <SavePresetButton minutes={minutes} categoryId={state.categoryId} />
          ) : undefined
        }
      >
        <CategoryPicker
          value={state.categoryId}
          onChange={(id) => void actions.setCategory(id)}
          disabled={locked}
        />
        {locked && (
          <p className="text-xs text-muted-foreground">
            The category is fixed while this focus session runs.
          </p>
        )}
      </Section>

      <Section
        title="Progress"
        aside={state.mode === "pomodoro" ? <CycleDots state={state} /> : undefined}
      >
        <TodayStats />
      </Section>

      <Section title="Shortcuts">
        <ul className="grid gap-1.5 text-xs text-muted-foreground">
          {SHORTCUTS.map(([keys, label]) => (
            <li key={keys} className="flex items-center justify-between gap-3">
              <span>{label}</span>
              <span className="flex gap-1">
                {keys.split(" ").map((key) => (
                  <Kbd key={key}>{key}</Kbd>
                ))}
              </span>
            </li>
          ))}
        </ul>
      </Section>
    </aside>
  );
}
