/** "2h 15m", "45m", "3h", "0m". Rounds down to whole minutes. */
export function formatDuration(ms: number): string {
  const minutes = Math.max(0, Math.floor(ms / 60_000));
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest}m`;
  return rest === 0 ? `${hours}h` : `${hours}h ${rest}m`;
}

/** "10 h", "1.5 h". */
export function formatHours(hours: number): string {
  return `${Number(hours.toFixed(2))} h`;
}
