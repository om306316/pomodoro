"use client";

import { PageHeader } from "@/components/shell/page-header";
import { AccountSettings } from "./account-settings";
import { AppearanceSettings } from "./appearance-settings";
import { DataSettings } from "./data-settings";
import { SoundSettings } from "./sound-settings";

export function SettingsScreen() {
  return (
    <>
      <PageHeader
        title="Settings"
        description="Appearance, timer, sounds, goals and your account. Changes save automatically."
      />
      <div className="grid max-w-3xl grid-cols-1 gap-6">
        <AppearanceSettings />
        <SoundSettings />
        <DataSettings />
        <AccountSettings />
      </div>
    </>
  );
}
