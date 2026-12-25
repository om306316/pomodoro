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
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.content.edit
import androidx.core.net.toUri
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

/** An opaque local key, not a Firebase UID or session ID. Only the web timer advances phases. */
internal data class TimerSnapshot(
    val phase: String, val status: String, val timeMs: Long, val key: String, val segment: Long,
    val categoryNames: List<String>
) {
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
        const val PAUSE = "com.om306316.focusflow.PAUSE"
        const val RESUME = "com.om306316.focusflow.RESUME"
        const val RUNNING_ID = 2
        const val RUNNING_CHANNEL = "focusflow-running"
        private const val ALERT_CHANNEL = "focusflow-alerts"
        // A process started by an alarm or a widget has no visible activity.
        private var visible = false
    }

    private fun categoryNames(names: JSONArray?): List<String> {
        if (names == null) return emptyList()
        return List(names.length()) { index ->
            val name = (names.opt(index) as? String)?.trim()
            if (name.isNullOrEmpty()) return emptyList()
            name
        }
    }

    private fun snapshot() = TimerSnapshot(
        prefs.getString("phase", "").orEmpty(),
        prefs.getString("status", "").orEmpty(),
        prefs.getLong("time", 0),
        prefs.getString("key", "").orEmpty(),
        prefs.getLong("segment", 0),
        categoryNames(prefs.getString("categoryNames", null)?.let { JSONArray(it) })
    )

    private fun SharedPreferences.Editor.save(state: TimerSnapshot) {
        putString("phase", state.phase)
        putString("status", state.status)
        putLong("time", state.timeMs)
        putString("key", state.key)
        putLong("segment", state.segment)
        if (state.categoryNames.isEmpty()) remove("categoryNames")
        else putString("categoryNames", JSONArray(state.categoryNames).toString())
        remove("control")
    }

    fun pendingActions(key: String): String =
        if (key.isNotEmpty() && key == prefs.getString("key", null)) prefs.getString("actions", null) ?: "[]"
        else "[]"

    // A stale WebView can send its old segment on startup, before it has replayed shade actions.
    private fun awaitingReplay(state: TimerSnapshot): Boolean {
        val actions = JSONArray(pendingActions(state.key))
        for (i in 0 until actions.length()) {
            val action = actions.getJSONObject(i)
            if (action.getLong("segment") == state.segment && action.getString("status") == state.status) return true
        }
        return false
    }

    fun sync(data: JSONObject): Boolean {
        val state = TimerSnapshot(
            data.optString("phase"), data.optString("status"), data.optLong("timeMs", -1),
            data.optString("key"), data.optLong("segment"), categoryNames(data.optJSONArray("categoryNames"))
        )
        if (state.phase !in setOf("focus", "short", "long", "custom") ||
            state.status !in setOf("idle", "running", "paused") || state.timeMs < 0 ||
            (state.status != "idle" && (state.key.isBlank() || state.segment <= 0))) return false
        val current = snapshot()
        val enabled = prefs.getBoolean("alerts", false)
        val sameAccount = state.key.substringBefore(':') == current.key.substringBefore(':')
        val alerts = data.optBoolean("alerts", enabled && sameAccount)
        val replaying = awaitingReplay(state)
        val changed = !replaying && state != current
        prefs.edit {
            if (!replaying) remove("actions")
            if (changed) save(state)
            if (alerts != enabled) {
                putBoolean("alerts", alerts)
                remove("control")
            }
        }
        if (changed || alerts != enabled) refresh()
        return true
    }

    fun control(intent: Intent, now: Long = System.currentTimeMillis()) {
        val token = prefs.getString("control", null) ?: return
        val state = snapshot()
        if (visible || token != intent.data?.lastPathSegment || !prefs.getBoolean("alerts", false) ||
            !canNotify() || !runningChannelEnabled()) return
        val pause = when (intent.action) {
            PAUSE -> if (state.running) true else return
            RESUME -> if (state.status == "paused") false else return
            else -> return
        }
        if (pause && now >= state.timeMs) {
            refresh(now)
            return
        }
        val next = if (pause) {
            state.copy(status = "paused", timeMs = state.timeMs - maxOf(now, state.segment), segment = now)
        } else {
            state.copy(status = "running", timeMs = now + state.timeMs, segment = now)
        }
        val actions = JSONArray(pendingActions(state.key)).put(
            JSONObject().put("segment", state.segment).put("status", state.status).put("at", now)
        )
        prefs.edit {
            save(next)
            putString("actions", actions.toString())
        }
        refresh(now)
    }

    fun observeActions(listener: SharedPreferences.OnSharedPreferenceChangeListener) =
        prefs.registerOnSharedPreferenceChangeListener(listener)

    fun stopObserving(listener: SharedPreferences.OnSharedPreferenceChangeListener) =
        prefs.unregisterOnSharedPreferenceChangeListener(listener)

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
            state = state.copy(status = "complete", timeMs = 0, categoryNames = emptyList())
            prefs.edit { save(state) }
        }
        val manager = AppWidgetManager.getInstance(context)
        val widgets = manager.getAppWidgetIds(ComponentName(context, TimerWidget::class.java))
        for (id in widgets) {
            val width = manager.getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            manager.updateAppWidget(id, TimerWidget.render(context, state, width, openTimer()))
        }
        schedule(if (state.running && (enabled || widgets.isNotEmpty())) state.timeMs else null)
        if ((state.running || state.status == "paused") && enabled && !visible && runningChannelEnabled()) {
            showTimer(state, now)
        } else {
            if (prefs.contains("control")) prefs.edit { remove("control") }
            notifications.cancel(RUNNING_ID)
        }
    }

    fun runningChannelEnabled() = Build.VERSION.SDK_INT < 26 ||
        notifications.getNotificationChannel(RUNNING_CHANNEL)?.importance != NotificationManager.IMPORTANCE_NONE

    private fun showTimer(state: TimerSnapshot, now: Long) {
        if (Build.VERSION.SDK_INT >= 26) {
            notifications.createNotificationChannel(NotificationChannel(
                RUNNING_CHANNEL, context.getString(R.string.timer_channel), NotificationManager.IMPORTANCE_LOW
            ))
        }
        // The data URI makes each immutable action unique, even across pause/resume cycles.
        val token = prefs.getString("control", null) ?: UUID.randomUUID().toString().also {
            prefs.edit { putString("control", it) }
        }
        val intent = Intent(context, TimerWidget::class.java)
            .setAction(if (state.running) PAUSE else RESUME)
            .setData("focusflow://timer/$token".toUri())
        val control = PendingIntent.getBroadcast(context, 0, intent, PendingIntent.FLAG_IMMUTABLE)
        notifications.notify(RUNNING_ID, timerNotification(context, state, now, openTimer(), control))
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
