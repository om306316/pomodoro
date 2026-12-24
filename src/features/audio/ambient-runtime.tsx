"use client";

import { useEffect } from "react";
import { useSettings } from "@/features/settings/settings-provider";
import { startAmbient, unlockAudio } from "./chimes";

export function AmbientAudioRuntime() {
  const { settings } = useSettings();
  const { enabled, kind, volume } = settings.sound.ambient;

  useEffect(() => {
    if (!enabled) return;
    let stop = startAmbient(kind, volume);
    const unlock = () => {
      unlockAudio();
      stop();
      stop = startAmbient(kind, volume);
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
    };
    window.addEventListener("pointerdown", unlock, true);
    window.addEventListener("keydown", unlock, true);
    return () => {
      window.removeEventListener("pointerdown", unlock, true);
      window.removeEventListener("keydown", unlock, true);
      stop();
    };
  }, [enabled, kind, volume]);

  return null;
}
