package com.om306316.focusflow

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.os.SystemClock
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import java.util.Locale

class TimerWidget : AppWidgetProvider() {
    override fun onReceive(context: Context, intent: Intent) {
        when (intent.action) {
            TimerSurfaces.PAUSE, TimerSurfaces.RESUME -> TimerSurfaces(context).control(intent)
            TimerSurfaces.EXPIRE, Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_MY_PACKAGE_REPLACED, AlarmManager.ACTION_SCHEDULE_EXACT_ALARM_PERMISSION_STATE_CHANGED ->
                TimerSurfaces(context).refresh()
            else -> super.onReceive(context, intent)
        }
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) =
        TimerSurfaces(context).refresh()

    override fun onAppWidgetOptionsChanged(
        context: Context, manager: AppWidgetManager, id: Int, options: Bundle
    ) = TimerSurfaces(context).refresh()

    companion object {
        internal fun render(context: Context, state: TimerSnapshot, width: Int, open: PendingIntent) =
            RemoteViews(context.packageName, R.layout.timer_widget).apply {
                val wide = width >= 220
                val remaining = if (state.running) state.timeMs - System.currentTimeMillis() else state.timeMs
                val seconds = (remaining.coerceAtLeast(0) + 999) / 1000
                val hasHours = seconds >= 3600
                val size = when {
                    wide -> if (hasHours) 36f else 40f
                    hasHours -> 21f
                    else -> 30f
                }
                setOnClickPendingIntent(R.id.widget_panel, open)
                setTextViewText(R.id.widget_phase, context.getString(state.label))
                val status = when (state.status) {
                    "running" -> R.string.timer_left
                    "paused" -> R.string.timer_paused
                    "complete" -> R.string.timer_done
                    else -> R.string.timer_ready
                }
                setTextViewText(R.id.widget_status, context.getString(status))
                setViewVisibility(R.id.widget_countdown, if (state.running) View.VISIBLE else View.GONE)
                setViewVisibility(R.id.widget_time, if (state.running) View.GONE else View.VISIBLE)
                setTextViewTextSize(R.id.widget_countdown, TypedValue.COMPLEX_UNIT_SP, size)
                setChronometerCountDown(R.id.widget_countdown, true)
                setChronometer(R.id.widget_countdown, SystemClock.elapsedRealtime() + remaining, null, state.running)
                if (!state.running) {
                    val minutes = String.format(Locale.ROOT, "%02d:%02d", seconds / 60 % 60, seconds % 60)
                    val clock = if (hasHours) "${seconds / 3600}:$minutes" else minutes
                    val empty = state.status.isEmpty()
                    setTextViewTextSize(R.id.widget_time, TypedValue.COMPLEX_UNIT_SP, if (empty) 16f else size)
                    setTextViewText(R.id.widget_time, if (empty) context.getString(R.string.timer_open) else clock)
                }
            }
    }
}
