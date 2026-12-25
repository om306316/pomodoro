package com.om306316.focusflow

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.widget.Chronometer
import android.widget.TextView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowAlarmManager

@RunWith(ApkRunner::class)
@Config(sdk = [35], shadows = [SupportedWebView::class, MessageBridge::class])
class TimerSurfacesTest {
    private val app = RuntimeEnvironment.getApplication()
    private val timer = TimerSurfaces(app)
    private val notifications = shadowOf(app.getSystemService(NotificationManager::class.java))
    private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
    private val widgets = AppWidgetManager.getInstance(app)
    private val host = shadowOf(widgets)
    private val deadline get() = System.currentTimeMillis() + 90_000

    @Before fun allowAlerts() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        notifications.setNotificationsEnabled(true)
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
    }

    private fun state(time: Long, status: String = "running", phase: String = "focus", alerts: Boolean = true) =
        JSONObject().put("id", 7).put("action", "timer").put("phase", phase)
            .put("status", status).put("timeMs", time).put("alerts", alerts)

    @Test fun backgroundShowsOneCountdownAndTappingReturnsToTheTimer() {
        Robolectric.buildActivity(MainActivity::class.java).use { controller ->
            controller.setup()
            var opened = false
            val port = object : JavaScriptReplyProxy() {
                override fun postMessage(message: String) {
                    val data = JSONObject(message)
                    assertFalse(data.has("error"))
                    if (data.optBoolean("openTimer")) opened = true
                }
                override fun postMessage(message: ByteArray) = fail("Expected JSON")
            }
            fun send(data: JSONObject) = MessageBridge.listener.onPostMessage(
                MessageBridge.view, WebMessageCompat(data.toString()), Uri.parse(APP_ORIGIN), true, port
            )
            send(JSONObject("""{"id":3,"action":"systemBars","light":false}"""))
            val due = deadline
            send(state(due, phase = "custom"))
            controller.pause()
            assertEquals(0, notifications.size())
            controller.stop()
            val running = requireNotNull(notifications.getNotification(TimerSurfaces.RUNNING_ID))
            assertEquals("Custom focus running", running.extras.getString(Notification.EXTRA_TITLE))
            assertTrue(running.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
            assertTrue(running.extras.getBoolean(Notification.EXTRA_CHRONOMETER_COUNT_DOWN))
            assertEquals(due, running.`when`)
            assertTrue(running.timeoutAfter in 1..90_000)
            assertTrue(running.flags and Notification.FLAG_ONGOING_EVENT != 0)
            assertTrue(running.flags and Notification.FLAG_ONLY_ALERT_ONCE != 0)
            val tap = shadowOf(running.contentIntent).savedIntent
            assertEquals(TimerSurfaces.OPEN_TIMER, tap.action)
            send(state(due, phase = "custom"))
            assertEquals(1, notifications.size())
            controller.restart().start().newIntent(tap).resume()
            assertTrue(opened)
            assertEquals(0, notifications.size())
            controller.pause().stop()
            assertEquals(1, notifications.size())
            send(state(42_001, "paused"))
            assertEquals(0, notifications.size())
            send(state(deadline, phase = "long"))
            assertEquals("Long break running", notifications.allNotifications.single().extras.getString(Notification.EXTRA_TITLE))
            send(state(300_000, "idle", "short"))
            assertEquals(0, notifications.size())
            assertTrue(alarms.scheduledAlarms.isEmpty())
        }
    }

    @Test fun widgetUsesElapsedTimeAndClearsOnSignOutWithoutNotificationPermission() {
        shadowOf(app).denyPermissions(Manifest.permission.POST_NOTIFICATIONS)
        val id = host.createWidget(TimerWidget::class.java, R.layout.timer_widget)
        fun text(viewId: Int) = host.getViewFor(id).findViewById<TextView>(viewId).text.toString()
        fun clock() = host.getViewFor(id).findViewById<Chronometer>(R.id.widget_countdown)
        assertEquals("Open timer", text(R.id.widget_time))
        timer.sync(state(deadline, phase = "short"))
        assertEquals(0, notifications.size())
        assertEquals("Short break", text(R.id.widget_phase))
        assertTrue(clock().isCountDown)
        assertEquals(View.VISIBLE, clock().visibility)
        assertEquals(90_000.0, (clock().base - SystemClock.elapsedRealtime()).toDouble(), 100.0)
        val compact = clock().textSize
        widgets.updateAppWidgetOptions(id, Bundle().apply { putInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 260) })
        TimerSurfaces(app).refresh()
        assertTrue(clock().textSize > compact)
        timer.sync(state(65_130, "paused"))
        assertEquals("Paused", text(R.id.widget_status))
        assertEquals("01:06", text(R.id.widget_time))
        assertEquals(View.GONE, clock().visibility)
        timer.sync(state(4_500_000, "idle", "custom"))
        assertEquals("Ready", text(R.id.widget_status))
        assertEquals("1:15:00", text(R.id.widget_time))
        timer.sync(state(deadline))
        timer.clear()
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertEquals("Open timer", text(R.id.widget_time))
        assertEquals(View.GONE, clock().visibility)
        assertTrue(host.getViewFor(id).performClick())
        val open = shadowOf(app).nextStartedActivity
        Robolectric.buildActivity(MainActivity::class.java, open).use { controller ->
            controller.setup()
            assertEquals("$APP_ORIGIN/timer/", shadowOf(MessageBridge.view).lastLoadedUrl)
        }
    }

    @Test fun oneShotExpiryWorksAfterRestoreAndDoesNotRepeatTheWebAlert() {
        val id = host.createWidget(TimerWidget::class.java, R.layout.timer_widget)
        val due = deadline
        timer.sync(state(due))
        val alarm = alarms.scheduledAlarms.single()
        assertEquals(due, alarm.triggerAtMs)
        assertTrue(alarm.isAllowWhileIdle)
        assertEquals(0L, alarm.windowLengthMs)
        val receiver = TimerWidget()
        receiver.onReceive(app, Intent(Intent.ACTION_BOOT_COMPLETED))
        assertEquals(due, alarms.scheduledAlarms.single().triggerAtMs)
        assertEquals(TimerSurfaces.EXPIRE, shadowOf(alarm.operation).savedIntent.action)
        // Robolectric's elapsed clock does not advance the JVM wall clock.
        TimerSurfaces(app).refresh(now = due)
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertNull(notifications.getNotification(TimerSurfaces.RUNNING_ID))
        assertEquals("Complete", host.getViewFor(id).findViewById<TextView>(R.id.widget_status).text)
        assertEquals("Focus session complete", notifications.allNotifications.single().extras.getString(Notification.EXTRA_TITLE))
        app.getSystemService(NotificationManager::class.java).cancelAll()
        TimerSurfaces(app).alert("focusflow-phase-$due", "Repeated completion", "")
        receiver.onReceive(app, Intent(TimerSurfaces.EXPIRE))
        assertEquals(0, notifications.size())
    }

    @Test fun disabledAlertsAndStaleAlarmsCannotRestartOrFinishTheWrongTimer() {
        val due = deadline
        timer.sync(state(due, alerts = false))
        assertEquals(0, notifications.size())
        notifications.setNotificationsEnabled(false)
        timer.sync(state(due))
        assertEquals(0, notifications.size())
        notifications.setNotificationsEnabled(true)
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        timer.refresh()
        assertNotEquals(0L, alarms.scheduledAlarms.single().windowLengthMs)
        timer.sync(state(due + 120_000, phase = "short"))
        timer.refresh(now = due)
        TimerWidget().onReceive(app, Intent(TimerSurfaces.EXPIRE))
        assertEquals(due + 120_000, notifications.allNotifications.single().`when`)
        timer.sync(state(60_000, "idle"))
        TimerWidget().onReceive(app, Intent(TimerSurfaces.EXPIRE))
        assertEquals(0, notifications.size())
        assertTrue(alarms.scheduledAlarms.isEmpty())
    }

    @Test fun blockingTheRunningChannelLeavesCompletionAlertsAvailable() {
        val manager = app.getSystemService(NotificationManager::class.java)
        manager.createNotificationChannel(NotificationChannel(
            "focusflow-running", "Running timer", NotificationManager.IMPORTANCE_NONE
        ))
        val due = deadline
        timer.sync(state(due, phase = "long"))
        assertFalse(timer.runningChannelEnabled())
        assertEquals(0, notifications.size())
        timer.refresh(now = due)
        val alert = notifications.allNotifications.single()
        assertEquals("Break complete", alert.extras.getString(Notification.EXTRA_TITLE))
        assertEquals("focusflow-alerts", alert.channelId)
    }
}
