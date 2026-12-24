export function showBrowserNotification(
  title: string,
  options: Pick<NotificationOptions, "body" | "tag">,
): boolean {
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
