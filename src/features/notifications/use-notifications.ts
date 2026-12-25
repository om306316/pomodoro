import { useEffect, useState } from "react";
import { toast } from "sonner";
import { useSettings } from "@/features/settings/settings-provider";
import { androidRequest, isAndroid } from "@/lib/android";
import { androidNotificationPermission } from "./browser";

export function useNotifications({ running = false } = {}) {
  const { settings, updateSettings } = useSettings();
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">(
    "default",
  );

  useEffect(() => {
    if (isAndroid) {
      const readPermission = () => {
        void androidNotificationPermission(false, running)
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
  }, [running]);

  const saveNotifications = (patch: Partial<typeof settings.notifications>) => {
    void updateSettings({ notifications: patch })
      .then(() => {
        if (running && patch.browser)
          toast.success("Running timers will appear when you leave the app");
      })
      .catch((error: unknown) => {
        toast.error("Notification settings couldn’t be saved", {
          description:
            error instanceof Error
              ? error.message
              : "Check your connection and try again.",
        });
      });
  };

  const openSettings = () => {
    void androidRequest({ action: "notificationSettings" }).catch((error: unknown) =>
      toast.error(error instanceof Error ? error.message : "Open Android settings."),
    );
  };

  const setEnabled = async (enabled: boolean) => {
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
        ? await androidNotificationPermission(true, running)
        : Notification.permission === "granted"
          ? "granted"
          : await Notification.requestPermission();
      setPermission(result);
      if (result === "granted") {
        saveNotifications({ browser: true });
      } else {
        if (!isAndroid) saveNotifications({ browser: false });
        toast("Notifications weren’t enabled", {
          description: isAndroid
            ? "Allow notifications in Android settings, then enable alerts."
            : "You can allow them later in your browser’s site settings.",
          action: isAndroid ? { label: "Settings", onClick: openSettings } : undefined,
        });
      }
    } catch (error) {
      toast.error("Notification permission couldn’t be requested", {
        description:
          error instanceof Error
            ? error.message
            : isAndroid
              ? "Try again from notification settings."
              : "Try again from your browser settings.",
      });
    }
  };

  return {
    permission,
    enabled: settings.notifications.browser && permission === "granted",
    saveNotifications,
    setEnabled,
    openSettings,
  };
}
