package com.om306316.focusflow

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.os.SystemClock
import android.text.format.DateUtils
import android.view.View
import android.widget.RemoteViews
import androidx.core.app.NotificationCompat

internal fun timerNotification(
    context: Context, state: TimerSnapshot, now: Long, open: PendingIntent, control: PendingIntent
): Notification {
    // Both views use one monotonic deadline. System UI ticks the clocks, not the app.
    val remaining = if (state.running) state.timeMs - now else state.timeMs
    val base = SystemClock.elapsedRealtime() + remaining
    val phase = context.getString(state.label)
    val status = context.getString(if (state.running) R.string.timer_left else R.string.timer_paused)
    fun content(layout: Int) = RemoteViews(context.packageName, layout).apply {
        setTextViewText(R.id.notification_phase, phase)
        setTextViewText(R.id.notification_status, status)
        setViewVisibility(R.id.notification_countdown, if (state.running) View.VISIBLE else View.GONE)
        setViewVisibility(R.id.notification_frozen, if (state.running) View.GONE else View.VISIBLE)
        setChronometerCountDown(R.id.notification_countdown, true)
        setChronometer(R.id.notification_countdown, base, null, state.running)
        if (!state.running) {
            setTextViewText(R.id.notification_frozen, DateUtils.formatElapsedTime((remaining + 999) / 1000))
        }
    }
    val compact = content(R.layout.timer_notification)
    val expanded = content(R.layout.timer_notification_expanded).apply {
        setViewVisibility(R.id.notification_category, if (state.categoryNames.isEmpty()) View.GONE else View.VISIBLE)
        setTextViewText(R.id.notification_category, state.categoryNames.joinToString(" \u203A "))
        // A pre-upgrade snapshot has no replay key until the app first opens.
        setViewVisibility(R.id.notification_control, if (state.key.isEmpty()) View.GONE else View.VISIBLE)
        val label = if (state.running) R.string.timer_pause else R.string.timer_resume
        setTextViewText(R.id.notification_control, context.getString(label))
        setOnClickPendingIntent(R.id.notification_control, control)
    }
    val title = if (state.running) R.string.timer_running else R.string.timer_on_hold
    val builder = NotificationCompat.Builder(context, TimerSurfaces.RUNNING_CHANNEL)
        .setSmallIcon(R.drawable.ic_notification)
        .setContentTitle(context.getString(title, phase))
        .setStyle(NotificationCompat.DecoratedCustomViewStyle())
        .setShowWhen(false)
        .setContentIntent(open)
        .setCategory(NotificationCompat.CATEGORY_STOPWATCH)
        .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
        .setOngoing(true)
        .setOnlyAlertOnce(true)
        .setSilent(true)
    if (state.running) builder.setTimeoutAfter(remaining)
    if (state.categoryNames.isNotEmpty()) {
        // Keep the clock, but never category details, on a redacted lock screen.
        val redacted = builder.setCustomContentView(content(R.layout.timer_notification)).build()
        builder.setVisibility(NotificationCompat.VISIBILITY_PRIVATE).setPublicVersion(redacted)
        val detail = context.getString(R.string.timer_category, status, state.categoryNames.last())
        compact.setTextViewText(R.id.notification_status, detail)
    }
    return builder.setCustomContentView(compact).setCustomBigContentView(expanded).build()
}
