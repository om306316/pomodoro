"use client";

import { useEffect, useState, type ChangeEvent } from "react";
import { Bell, Music2, Play, Upload, Volume2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { startAmbient, playSound, unlockAudio } from "@/features/audio/chimes";
import { androidNotificationPermission } from "@/features/notifications/browser";
import { isAndroid } from "@/lib/android";
import { useSettings } from "./settings-provider";
import { SettingsRow, SettingsSection } from "./settings-ui";
import { AMBIENT_KINDS, SOUND_IDS, type AmbientKind, type SoundId } from "./types";

const SOUND_LABELS: Record<SoundId, string> = {
  chime: "Glass chime",
  bowl: "Singing bowl",
  marimba: "Marimba",
  bells: "Soft bells",
  custom: "Custom audio",
};

const AMBIENT_LABELS: Record<AmbientKind, string> = {
  rain: "Soft rain",
  fireplace: "Fireplace",
  forest: "Forest wind",
  white: "White noise",
  ocean: "Ocean waves",
};

const MAX_UPLOAD_BYTES = 160_000;

function percentage(value: number) {
  return `${Math.round(value * 100)}%`;
}

export function SoundSettings() {
  const { settings, updateSettings } = useSettings();
  const { sound, notifications } = settings;
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (isAndroid) {
      const readPermission = () => {
        void androidNotificationPermission()
          .then(setPermission)
          .catch((error: unknown) => {
            console.error(
              "FocusFlow: Android notification permission unavailable",
              error,
            );
            setPermission("unsupported");
          });
      };
      readPermission();
      window.addEventListener("focus", readPermission);
      return () => window.removeEventListener("focus", readPermission);
    }
    const timer = window.setTimeout(
      () =>
        setPermission("Notification" in window ? Notification.permission : "unsupported"),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);

  const save = (patch: Partial<typeof sound>) => {
    void updateSettings({ sound: patch }).catch((error: unknown) => {
      toast.error("Sound settings couldn’t be saved", {
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
      });
    });
  };

  const saveNotifications = (patch: Partial<typeof notifications>) => {
    void updateSettings({ notifications: patch }).catch((error: unknown) => {
      toast.error("Notification settings couldn’t be saved", {
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
      });
    });
  };

  const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    if (!file.type.startsWith("audio/")) {
      toast.error("Choose an audio file");
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      toast.error("Custom sounds must be 160 KB or smaller");
      return;
    }

    setUploading(true);
    try {
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
          typeof reader.result === "string"
            ? resolve(reader.result)
            : reject(new Error("The audio file couldn’t be read."));
        reader.onerror = () => reject(new Error("The audio file couldn’t be read."));
        reader.readAsDataURL(file);
      });
      await updateSettings({
        sound: { customSoundDataUrl: dataUrl, customSoundName: file.name.slice(0, 120) },
      });
      toast.success("Custom sound saved");
    } catch (error) {
      toast.error("Custom sound couldn’t be saved", {
        description:
          error instanceof Error ? error.message : "Check your connection and try again.",
      });
    } finally {
      setUploading(false);
    }
  };

  const requestBrowserNotifications = async (enabled: boolean) => {
    if (!enabled) {
      saveNotifications({ browser: false });
      return;
    }
    if (!isAndroid && !("Notification" in window)) {
      setPermission("unsupported");
      toast.error("This browser doesn’t support desktop notifications");
      return;
    }
    try {
      const result = isAndroid
        ? await androidNotificationPermission(true)
        : Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        saveNotifications({ browser: true });
      } else {
        saveNotifications({ browser: false });
        toast("Notifications weren’t enabled", {
          description: isAndroid
            ? "You can allow them later in Android notification settings."
            : "You can allow them later in your browser’s site settings.",
        });
      }
    } catch (error) {
      toast.error("Notification permission couldn’t be requested", {
        description:
          error instanceof Error
            ? error.message
            : "Try again from your browser settings.",
      });
    }
  };

  const preview = (id: SoundId) => {
    unlockAudio();
    const played = playSound(id, sound.volume, sound.customSoundDataUrl);
    if (!played)
      toast.error("Sound preview couldn’t start", {
        description: "Try again after interacting with the page.",
      });
  };

  const previewAmbient = () => {
    unlockAudio();
    const stop = startAmbient(sound.ambient.kind, sound.ambient.volume);
    window.setTimeout(stop, 2500);
  };

  return (
    <>
      <SettingsSection
        id="sound"
        icon={Music2}
        title="Sound"
        description="Completion chimes and soundscapes are generated locally. A custom file you choose is stored in your account settings."
      >
        <SettingsRow
          label="Completion sounds"
          htmlFor="completion-sounds"
          description="Play a soft cue when a focus or break phase ends."
        >
          <Switch
            id="completion-sounds"
            checked={sound.enabled}
            onCheckedChange={(enabled) => save({ enabled })}
          />
        </SettingsRow>
        <SettingsRow label="Master volume" htmlFor="sound-volume">
          <div className="flex w-48 items-center gap-3">
            <Slider
              id="sound-volume"
              aria-label="Completion sound volume"
              value={[sound.volume]}
              min={0}
              max={1}
              step={0.05}
              disabled={!sound.enabled}
              onValueCommit={([volume]) => volume !== undefined && save({ volume })}
            />
            <span className="w-10 text-right text-xs text-muted-foreground">
              {percentage(sound.volume)}
            </span>
          </div>
        </SettingsRow>
        {(["focusSound", "breakSound"] as const).map((field) => (
          <SettingsRow
            key={field}
            label={field === "focusSound" ? "Focus complete" : "Break complete"}
          >
            <div className="flex items-center gap-2">
              <select
                aria-label={
                  field === "focusSound"
                    ? "Focus completion sound"
                    : "Break completion sound"
                }
                className="h-9 max-w-48 rounded-lg border border-border bg-surface-1 px-3 text-sm"
                value={sound[field]}
                disabled={!sound.enabled}
                onChange={(event) => {
                  const value = event.currentTarget.value as SoundId;
                  save({ [field]: value });
                }}
              >
                {SOUND_IDS.map((id) => (
                  <option
                    key={id}
                    value={id}
                    disabled={id === "custom" && !sound.customSoundDataUrl}
                  >
                    {SOUND_LABELS[id]}
                  </option>
                ))}
              </select>
              <Button
                variant="outline"
                size="icon-sm"
                aria-label={`Preview ${field === "focusSound" ? "focus" : "break"} sound`}
                disabled={!sound.enabled}
                onClick={() => preview(sound[field])}
              >
                <Play aria-hidden="true" />
              </Button>
            </div>
          </SettingsRow>
        ))}
        <SettingsRow
          label="Custom sound"
          description={
            sound.customSoundName
              ? `${sound.customSoundName} · stored in this account’s settings (max 160 KB).`
              : "Upload a short audio file (160 KB maximum). The file is stored in your settings."
          }
        >
          <div className="flex flex-wrap items-center gap-2">
            <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-border px-3 text-sm hover:bg-surface-2 has-[:disabled]:cursor-wait has-[:disabled]:opacity-60">
              <Upload className="size-4" aria-hidden="true" />
              {uploading ? "Saving…" : "Choose audio"}
              <input
                type="file"
                accept="audio/*"
                className="sr-only"
                aria-label="Upload custom completion sound"
                disabled={uploading}
                onChange={(event) => void onUpload(event)}
              />
            </label>
            {sound.customSoundDataUrl && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() =>
                  save({
                    customSoundDataUrl: null,
                    customSoundName: null,
                    focusSound:
                      sound.focusSound === "custom" ? "chime" : sound.focusSound,
                    breakSound:
                      sound.breakSound === "custom" ? "marimba" : sound.breakSound,
                  })
                }
              >
                Remove
              </Button>
            )}
          </div>
        </SettingsRow>
        <SettingsRow
          label="Ambient soundscape"
          htmlFor="ambient-sound"
          description="A quiet, locally generated loop. It continues while you study and stops when disabled."
        >
          <Switch
            id="ambient-sound"
            checked={sound.ambient.enabled}
            onCheckedChange={(enabled) => {
              if (enabled) unlockAudio();
              save({ ambient: { ...sound.ambient, enabled } });
            }}
          />
        </SettingsRow>
        <SettingsRow label="Soundscape" htmlFor="ambient-kind">
          <div className="flex items-center gap-3">
            <select
              id="ambient-kind"
              className="h-9 rounded-lg border border-border bg-surface-1 px-3 text-sm"
              value={sound.ambient.kind}
              onChange={(event) =>
                save({
                  ambient: {
                    ...sound.ambient,
                    kind: event.currentTarget.value as AmbientKind,
                  },
                })
              }
            >
              {AMBIENT_KINDS.map((kind) => (
                <option key={kind} value={kind}>
                  {AMBIENT_LABELS[kind]}
                </option>
              ))}
            </select>
            <Button
              variant="outline"
              size="icon-sm"
              aria-label="Preview ambient sound"
              onClick={previewAmbient}
            >
              <Volume2 aria-hidden="true" />
            </Button>
          </div>
        </SettingsRow>
        <SettingsRow label="Ambient volume" htmlFor="ambient-volume">
          <div className="flex w-48 items-center gap-3">
            <Slider
              id="ambient-volume"
              aria-label="Ambient sound volume"
              value={[sound.ambient.volume]}
              min={0}
              max={1}
              step={0.05}
              disabled={!sound.ambient.enabled}
              onValueCommit={([volume]) =>
                volume !== undefined && save({ ambient: { ...sound.ambient, volume } })
              }
            />
            <span className="w-10 text-right text-xs text-muted-foreground">
              {percentage(sound.ambient.volume)}
            </span>
          </div>
        </SettingsRow>
      </SettingsSection>

      <SettingsSection
        id="notifications"
        icon={Bell}
        title="Notifications"
        description={
          isAndroid
            ? "Allow FocusFlow to show alerts on this device."
            : "Desktop alerts are optional and only appear after browser permission is granted."
        }
      >
        <SettingsRow
          label={isAndroid ? "Android notifications" : "Browser notifications"}
          htmlFor="browser-notifications"
          description={
            permission === "denied"
              ? isAndroid
                ? "Allow notifications in Android settings."
                : "Blocked by the browser. Change permission in this site’s browser settings."
              : permission === "unsupported"
                ? "This browser does not support desktop notifications."
                : "Show focus, break, goal and streak alerts when FocusFlow is in the background."
          }
        >
          <div className="flex items-center gap-3">
            <Switch
              id="browser-notifications"
              checked={notifications.browser && permission === "granted"}
              disabled={permission === "unsupported" || permission === "denied"}
              onCheckedChange={(enabled) => void requestBrowserNotifications(enabled)}
            />
            {permission === "default" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => void requestBrowserNotifications(true)}
              >
                Allow
              </Button>
            )}
          </div>
        </SettingsRow>
        <SettingsRow
          label="Goal reached"
          htmlFor="goal-notifications"
          description="Notify when a daily or weekly focus target is reached."
        >
          <Switch
            id="goal-notifications"
            checked={notifications.goalReached}
            disabled={!notifications.browser || permission !== "granted"}
            onCheckedChange={(goalReached) => saveNotifications({ goalReached })}
          />
        </SettingsRow>
        <SettingsRow
          label="Streak milestones"
          htmlFor="streak-notifications"
          description="Celebrate 3, 7, 14, 30, 60 and 100-day streaks."
        >
          <Switch
            id="streak-notifications"
            checked={notifications.streakMilestones}
            disabled={!notifications.browser || permission !== "granted"}
            onCheckedChange={(streakMilestones) =>
              saveNotifications({ streakMilestones })
            }
          />
        </SettingsRow>
      </SettingsSection>
    </>
  );
}
