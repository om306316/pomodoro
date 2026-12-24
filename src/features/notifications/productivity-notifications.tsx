"use client";

import { endOfWeek, startOfWeek } from "date-fns";
import { useEffect, useRef } from "react";
import { useUser } from "@/features/auth/auth-provider";
import { streakStats } from "@/features/analytics/metrics";
import { useSettings } from "@/features/settings/settings-provider";
import { useSummaries } from "@/features/stats/summaries-provider";
import { toDateKey } from "@/lib/dates";
import { showBrowserNotification } from "./browser";

const STREAK_MILESTONES = [3, 7, 14, 30, 60, 100];

export function ProductivityNotifications() {
  const user = useUser();
  const { summaries, loading } = useSummaries();
  const { settings, loading: settingsLoading } = useSettings();
  const previous = useRef<typeof summaries | null>(null);
  const notified = useRef(new Set<string>());

  useEffect(() => {
    if (loading || settingsLoading) return;
    const before = previous.current;
    previous.current = summaries;
    if (
      !before ||
      !settings.notifications.browser ||
      (!settings.notifications.goalReached && !settings.notifications.streakMilestones)
    )
      return;

    const now = new Date();
    const todayKey = toDateKey(now);
    const weekStart = startOfWeek(now, {
      weekStartsOn: settings.productivity.weekStartsOn,
    });
    const weekEnd = endOfWeek(now, {
      weekStartsOn: settings.productivity.weekStartsOn,
    });
    const weekStartKey = toDateKey(weekStart);
    const weekEndKey = toDateKey(weekEnd);
    const sum = (items: typeof summaries, start: string, end: string) =>
      items.reduce(
        (total, item) =>
          item.dateKey >= start && item.dateKey <= end ? total + item.focusMs : total,
        0,
      );
    const notifyOnce = (key: string, title: string, body: string) => {
      if (notified.current.has(key)) return;
      if (showBrowserNotification(title, { body, tag: `focusflow-${user.uid}-${key}` })) {
        notified.current.add(key);
      }
    };

    if (settings.notifications.goalReached) {
      const dailyTarget = settings.productivity.dailyTargetMinutes * 60_000;
      if (
        dailyTarget > 0 &&
        sum(before, todayKey, todayKey) < dailyTarget &&
        sum(summaries, todayKey, todayKey) >= dailyTarget
      ) {
        notifyOnce(
          `daily-goal-${todayKey}`,
          "Daily focus goal reached",
          "You met today’s focus target.",
        );
      }

      const weeklyTarget = settings.productivity.weeklyTargetMinutes * 60_000;
      if (
        weeklyTarget > 0 &&
        sum(before, weekStartKey, weekEndKey) < weeklyTarget &&
        sum(summaries, weekStartKey, weekEndKey) >= weeklyTarget
      ) {
        notifyOnce(
          `weekly-goal-${weekStartKey}`,
          "Weekly focus goal reached",
          "You met this week’s focus target.",
        );
      }
    }

    if (settings.notifications.streakMilestones) {
      const beforeStreak = streakStats(
        before,
        now,
        settings.productivity.restDays,
      ).current;
      const currentStreak = streakStats(
        summaries,
        now,
        settings.productivity.restDays,
      ).current;
      const milestone = STREAK_MILESTONES.filter(
        (days) => days > beforeStreak && days <= currentStreak,
      ).at(-1);
      if (milestone) {
        notifyOnce(
          `streak-${todayKey}-${milestone}`,
          `${milestone}-day focus streak`,
          "Your consistency is adding up. Keep your rhythm going.",
        );
      }
    }
  }, [loading, settings, settingsLoading, summaries, user.uid]);

  return null;
}
