"use client";

import { Plus, Timer, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { LIMITS } from "./defaults";
import { useSettings } from "./settings-provider";
import { SettingsRow, SettingsSection } from "./settings-ui";
import type { TimerPreset } from "./types";

type PresetDraft = Omit<TimerPreset, "minutes"> & { minutes: string };
type TimerDraft = {
  focusMinutes: string;
  shortBreakMinutes: string;
  longBreakMinutes: string;
  longBreakInterval: string;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  presets: PresetDraft[];
};

function draftFromSettings(
  timer: ReturnType<typeof useSettings>["settings"]["timer"],
): TimerDraft {
  return {
    focusMinutes: String(timer.focusMinutes),
    shortBreakMinutes: String(timer.shortBreakMinutes),
    longBreakMinutes: String(timer.longBreakMinutes),
    longBreakInterval: String(timer.longBreakInterval),
    autoStartBreaks: timer.autoStartBreaks,
    autoStartFocus: timer.autoStartFocus,
    presets: timer.presets.map((preset) => ({
      ...preset,
      minutes: String(preset.minutes),
    })),
  };
}

export function TimerPreferences() {
  const { settings, updateSettings, loading, error: settingsError } = useSettings();
  const [draftState, setDraftState] = useState<{
    values: TimerDraft;
    saved: boolean;
    baseSignature: string;
  } | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const settingsDraft = draftFromSettings(settings.timer);
  const settingsSignature = JSON.stringify(settingsDraft);
  const baseSignature =
    draftState?.saved && settingsSignature !== draftState.baseSignature
      ? settingsSignature
      : (draftState?.baseSignature ?? settingsSignature);
  const draft =
    draftState && (!draftState.saved || settingsSignature === draftState.baseSignature)
      ? draftState.values
      : settingsDraft;
  const dirty = Boolean(draftState && !draftState.saved);

  function setNumber(
    key: keyof Pick<
      TimerDraft,
      "focusMinutes" | "shortBreakMinutes" | "longBreakMinutes" | "longBreakInterval"
    >,
    value: string,
  ) {
    setDraftState({
      values: { ...draft, [key]: value },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  function setPreset(index: number, patch: Partial<PresetDraft>) {
    setDraftState({
      values: {
        ...draft,
        presets: draft.presets.map((preset, currentIndex) =>
          currentIndex === index ? { ...preset, ...patch } : preset,
        ),
      },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const focusMinutes = Number(draft.focusMinutes);
    const shortBreakMinutes = Number(draft.shortBreakMinutes);
    const longBreakMinutes = Number(draft.longBreakMinutes);
    const longBreakInterval = Number(draft.longBreakInterval);
    const presets: TimerPreset[] = [];

    if (
      !Number.isInteger(focusMinutes) ||
      focusMinutes < LIMITS.focusMinutes[0] ||
      focusMinutes > LIMITS.focusMinutes[1] ||
      !Number.isInteger(shortBreakMinutes) ||
      shortBreakMinutes < LIMITS.breakMinutes[0] ||
      shortBreakMinutes > LIMITS.breakMinutes[1] ||
      !Number.isInteger(longBreakMinutes) ||
      longBreakMinutes < LIMITS.breakMinutes[0] ||
      longBreakMinutes > LIMITS.breakMinutes[1] ||
      !Number.isInteger(longBreakInterval) ||
      longBreakInterval < LIMITS.longBreakInterval[0] ||
      longBreakInterval > LIMITS.longBreakInterval[1]
    ) {
      setError("Enter whole-minute durations within the allowed ranges.");
      return;
    }

    if (draft.presets.length > LIMITS.maxPresets) {
      setError(`Keep your list to ${LIMITS.maxPresets} presets or fewer.`);
      return;
    }
    for (const preset of draft.presets) {
      const label = preset.label.trim();
      const minutes = Number(preset.minutes);
      if (
        !label ||
        label.length > 40 ||
        !Number.isInteger(minutes) ||
        minutes < LIMITS.presetMinutes[0] ||
        minutes > LIMITS.presetMinutes[1]
      ) {
        setError("Each preset needs a name and a whole-minute duration from 1 to 240.");
        return;
      }
      presets.push({ ...preset, label, minutes });
    }

    setSaving(true);
    setError("");
    try {
      await updateSettings({
        timer: {
          focusMinutes,
          shortBreakMinutes,
          longBreakMinutes,
          longBreakInterval,
          autoStartBreaks: draft.autoStartBreaks,
          autoStartFocus: draft.autoStartFocus,
          presets,
        },
      });
      setDraftState((current) =>
        current ? { ...current, values: draft, saved: true } : current,
      );
      toast.success("Timer preferences saved");
    } catch (cause) {
      console.error("FocusFlow: could not save timer preferences", cause);
      setError(
        "Your timer preferences could not be saved. Check your connection and try again.",
      );
    } finally {
      setSaving(false);
    }
  }

  function addPreset() {
    if (draft.presets.length >= LIMITS.maxPresets) return;
    setDraftState({
      values: {
        ...draft,
        presets: [
          ...draft.presets,
          {
            id: crypto.randomUUID(),
            label: "New preset",
            minutes: "45",
            categoryId: null,
          },
        ],
      },
      saved: false,
      baseSignature,
    });
    setError("");
  }

  function setAutoStart(key: "autoStartBreaks" | "autoStartFocus", value: boolean) {
    setDraftState({
      values: { ...draft, [key]: value },
      saved: false,
      baseSignature,
    });
  }

  return (
    <form onSubmit={(event) => void save(event)}>
      <SettingsSection
        id="timer-settings"
        icon={Timer}
        title="Timer"
        description="Set your default Pomodoro rhythm, auto-start behavior and quick presets."
      >
        <SettingsRow label="Focus duration" htmlFor="timer-focus-minutes">
          <div className="flex items-center gap-2">
            <Input
              id="timer-focus-minutes"
              type="number"
              min={LIMITS.focusMinutes[0]}
              max={LIMITS.focusMinutes[1]}
              step={1}
              value={draft.focusMinutes}
              onChange={(event) => setNumber("focusMinutes", event.target.value)}
              className="w-24"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
        </SettingsRow>
        <SettingsRow label="Short break" htmlFor="timer-short-break-minutes">
          <div className="flex items-center gap-2">
            <Input
              id="timer-short-break-minutes"
              type="number"
              min={LIMITS.breakMinutes[0]}
              max={LIMITS.breakMinutes[1]}
              step={1}
              value={draft.shortBreakMinutes}
              onChange={(event) => setNumber("shortBreakMinutes", event.target.value)}
              className="w-24"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
        </SettingsRow>
        <SettingsRow label="Long break" htmlFor="timer-long-break-minutes">
          <div className="flex items-center gap-2">
            <Input
              id="timer-long-break-minutes"
              type="number"
              min={LIMITS.breakMinutes[0]}
              max={LIMITS.breakMinutes[1]}
              step={1}
              value={draft.longBreakMinutes}
              onChange={(event) => setNumber("longBreakMinutes", event.target.value)}
              className="w-24"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">minutes</span>
          </div>
        </SettingsRow>
        <SettingsRow
          label="Long break interval"
          description="Completed focus sessions between long breaks."
          htmlFor="timer-long-break-interval"
        >
          <div className="flex items-center gap-2">
            <Input
              id="timer-long-break-interval"
              type="number"
              min={LIMITS.longBreakInterval[0]}
              max={LIMITS.longBreakInterval[1]}
              step={1}
              value={draft.longBreakInterval}
              onChange={(event) => setNumber("longBreakInterval", event.target.value)}
              className="w-24"
              disabled={loading || saving}
            />
            <span className="text-sm text-muted-foreground">sessions</span>
          </div>
        </SettingsRow>
        <SettingsRow
          label="Auto-start breaks"
          description="Start the next break as soon as a focus session ends."
          htmlFor="timer-auto-start-breaks"
        >
          <Switch
            id="timer-auto-start-breaks"
            checked={draft.autoStartBreaks}
            onCheckedChange={(autoStartBreaks) =>
              setAutoStart("autoStartBreaks", autoStartBreaks)
            }
            disabled={loading || saving}
          />
        </SettingsRow>
        <SettingsRow
          label="Auto-start focus"
          description="Start focus automatically when a break ends."
          htmlFor="timer-auto-start-focus"
        >
          <Switch
            id="timer-auto-start-focus"
            checked={draft.autoStartFocus}
            onCheckedChange={(autoStartFocus) =>
              setAutoStart("autoStartFocus", autoStartFocus)
            }
            disabled={loading || saving}
          />
        </SettingsRow>
        <SettingsRow
          label="Quick presets"
          description={`Shown on the Timer page. Up to ${LIMITS.maxPresets} presets, 1–240 minutes each.`}
          stack
        >
          <div className="w-full space-y-2">
            {draft.presets.map((preset, index) => (
              <div
                key={preset.id}
                className="grid gap-2 rounded-xl border border-border/70 bg-surface-1/60 p-3 sm:grid-cols-[minmax(0,1fr)_8rem_auto] sm:items-end"
              >
                <div className="space-y-1">
                  <Label htmlFor={`timer-preset-name-${preset.id}`}>Name</Label>
                  <Input
                    id={`timer-preset-name-${preset.id}`}
                    value={preset.label}
                    maxLength={40}
                    onChange={(event) => setPreset(index, { label: event.target.value })}
                    disabled={loading || saving}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor={`timer-preset-minutes-${preset.id}`}>Minutes</Label>
                  <Input
                    id={`timer-preset-minutes-${preset.id}`}
                    type="number"
                    min={LIMITS.presetMinutes[0]}
                    max={LIMITS.presetMinutes[1]}
                    step={1}
                    value={preset.minutes}
                    onChange={(event) =>
                      setPreset(index, { minutes: event.target.value })
                    }
                    disabled={loading || saving}
                  />
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove ${preset.label || `preset ${index + 1}`}`}
                  onClick={() => {
                    setDraftState({
                      values: {
                        ...draft,
                        presets: draft.presets.filter(
                          (_, currentIndex) => currentIndex !== index,
                        ),
                      },
                      saved: false,
                      baseSignature,
                    });
                  }}
                  disabled={loading || saving}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={addPreset}
              disabled={loading || saving || draft.presets.length >= LIMITS.maxPresets}
            >
              <Plus />
              Add preset
            </Button>
          </div>
        </SettingsRow>
        {(error || settingsError) && (
          <p className="px-5 pb-3 text-sm text-destructive md:px-6" role="alert">
            {error || "Timer preferences could not be loaded."}
          </p>
        )}
        <div className="flex justify-end border-t border-border/70 px-5 py-4 md:px-6">
          <Button
            type="submit"
            disabled={loading || saving || !dirty || Boolean(settingsError)}
          >
            {saving ? "Saving…" : "Save timer preferences"}
          </Button>
        </div>
      </SettingsSection>
    </form>
  );
}
