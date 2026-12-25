package com.om306316.focusflow

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.edit
import org.json.JSONObject

/** No category, user or session identifiers. Only the web timer advances phases. */
internal data class TimerSnapshot(val phase: String, val status: String, val timeMs: Long) {
    val running get() = status == "running"
    val label get() = when (phase) {
        "focus" -> R.string.timer_focus
        "short" -> R.string.timer_short
        "long" -> R.string.timer_long
        "custom" -> R.string.timer_custom
        else -> R.string.app_name
    }
}

internal class TimerSurfaces(private val context: Context) {
    private val prefs = context.getSharedPreferences("timer-surfaces", Context.MODE_PRIVATE)
    private val notifications = context.getSystemService(NotificationManager::class.java)
    private val alarms = context.getSystemService(AlarmManager::class.java)

    companion object {
        const val OPEN_TIMER = "com.om306316.focusflow.OPEN_TIMER"
        const val EXPIRE = "com.om306316.focusflow.EXPIRE"
        const val RUNNING_ID = 2
        private const val RUNNING_CHANNEL = "focusflow-running"
        private const val ALERT_CHANNEL = "focusflow-alerts"
        // A process started by an alarm or a widget has no visible activity.
        private var visible = false
    }

    private fun snapshot() = TimerSnapshot(
        prefs.getString("phase", "").orEmpty(),
        prefs.getString("status", "").orEmpty(),
        prefs.getLong("time", 0)
    )

    fun sync(data: JSONObject): Boolean {
        val state = TimerSnapshot(data.optString("phase"), data.optString("status"), data.optLong("timeMs", -1))
        if (state.phase !in setOf("focus", "short", "long", "custom") ||
            state.status !in setOf("idle", "running", "paused") || state.timeMs < 0) return false
        val enabled = prefs.getBoolean("alerts", false)
        val alerts = data.optBoolean("alerts", enabled)
        if (state != snapshot() || alerts != enabled) {
            prefs.edit {
                putString("phase", state.phase)
                putString("status", state.status)
                putLong("time", state.timeMs)
                putBoolean("alerts", alerts)
            }
            refresh()
        }
        return true
    }

    fun clear() {
        prefs.edit { clear() }
        notifications.cancelAll()
        refresh()
    }

    fun setVisible(started: Boolean) {
        visible = started
        refresh()
    }

    fun openTimer(): PendingIntent = PendingIntent.getActivity(
        context, 0, Intent(context, MainActivity::class.java).setAction(OPEN_TIMER)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
        PendingIntent.FLAG_IMMUTABLE
    )

    fun canNotify() = notifications.areNotificationsEnabled() &&
        (Build.VERSION.SDK_INT < 33 ||
            context.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

    // One path for both the native alarm and a phase completion noticed by the WebView.
    fun alert(tag: String, title: String, body: String): Boolean {
        if (!canNotify()) return false
        val phase = tag.startsWith("focusflow-phase-")
        if (phase && prefs.getString("lastCompletion", null) == tag) return true
        if (Build.VERSION.SDK_INT >= 26) {
            notifications.createNotificationChannel(NotificationChannel(
                ALERT_CHANNEL, context.getString(R.string.alerts), NotificationManager.IMPORTANCE_DEFAULT
            ))
        }
        val open = if (phase) openTimer() else PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
        )
        val alert = NotificationCompat.Builder(context, ALERT_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setContentIntent(open)
            .setAutoCancel(true)
            .build()
        notifications.notify(tag, 1, alert)
        if (phase) prefs.edit { putString("lastCompletion", tag) }
        return true
    }

    fun refresh(now: Long = System.currentTimeMillis()) {
        var state = snapshot()
        val enabled = prefs.getBoolean("alerts", false) && canNotify()
        // Always re-read the snapshot: a broadcast can race with pause, reset or a new timer.
        if (state.running && state.timeMs <= now) {
            if (enabled) {
                val title = if (state.phase == "focus" || state.phase == "custom")
                    R.string.timer_focus_done else R.string.timer_break_done
                alert("focusflow-phase-${state.timeMs}", context.getString(title), context.getString(R.string.timer_open))
            }
            state = state.copy(status = "complete", timeMs = 0)
            prefs.edit {
                putString("status", state.status)
                putLong("time", 0)
            }
        }
        val manager = AppWidgetManager.getInstance(context)
        val widgets = manager.getAppWidgetIds(ComponentName(context, TimerWidget::class.java))
        for (id in widgets) {
            val width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            manager.updateAppWidget(id, TimerWidget.render(context, state, width, openTimer()))
        }
        schedule(if (state.running && (enabled || widgets.isNotEmpty())) state.timeMs else null)
        if (state.running && enabled && !visible && runningChannelEnabled()) {
            showRunning(state, now)
        } else {
            notifications.cancel(RUNNING_ID)
        }
    }

    fun runningChannelEnabled() = Build.VERSION.SDK_INT < 26 ||
        notifications.getNotificationChannel(RUNNING_CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE

    private fun showRunning(state: TimerSnapshot, now: Long) {
        if (Build.VERSION.SDK_INT >= 26) {
            notifications.createNotificationChannel(NotificationChannel(
                RUNNING_CHANNEL, context.getString(R.string.timer_channel), NotificationManager.IMPORTANCE_LOW
            ))
        }
        val notification = NotificationCompat.Builder(context, RUNNING_CHANNEL)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(context.getString(R.string.timer_running, context.getString(state.label)))
            .setContentText(context.getString(R.string.timer_remaining))
            .setContentIntent(openTimer())
            .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setSilent(true)
            .setWhen(state.timeMs)
            .setShowWhen(true)
            .setUsesChronometer(true)
            .setChronometerCountDown(true)
            .setTimeoutAfter(state.timeMs - now)
            .build()
        notifications.notify(RUNNING_ID, notification)
    }

    private fun schedule(deadline: Long?) {
        val alarm = PendingIntent.getBroadcast(
            context, 0, Intent(context, TimerWidget::class.java).setAction(EXPIRE), PendingIntent.FLAG_IMMUTABLE
        )
        if (deadline == null) {
            alarms.cancel(alarm)
            return
        }
        // Android 12 users can revoke exact alarm access, even after the permission check.
        if (Build.VERSION.SDK_INT < 31 || alarms.canScheduleExactAlarms()) {
            try {
                alarms.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm)
                return
            } catch (e: SecurityException) {
                Log.w("FocusFlow", "Exact alarm unavailable; timer expiry may be delayed", e)
            }
        }
        alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, deadline, alarm)
    }
}
