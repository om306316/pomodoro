import { androidRequest, isAndroid } from "@/lib/android";

export async function androidNotificationPermission(
  request = false,
  running = false,
): Promise<NotificationPermission> {
  const result = await androidRequest({
    action: request ? "requestPermission" : "permission",
    running,
  });
  if (result === "granted" || result === "default" || result === "denied") return result;
  throw new Error("Android did not return a notification permission.");
}

export function showBrowserNotification(
  title: string,
  options: Pick<NotificationOptions, "body" | "tag">,
): boolean {
  if (isAndroid) {
    void androidRequest({ action: "notify", title, ...options }).catch((error: unknown) =>
      console.error("FocusFlow: Android notification failed", error),
    );
    return true;
  }
  if (
    typeof window === "undefined" ||
    !("Notification" in window) ||
    Notification.permission !== "granted"
  ) {
    return false;
  }
  const notification = new Notification(title, { ...options, icon: "/icon.svg" });
  notification.onclick = () => window.focus();
  return true;
}
