package com.om306316.focusflow

import android.Manifest
import android.app.Activity
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.os.Looper
import android.os.SystemClock
import android.view.View
import android.widget.Button
import android.widget.Chronometer
import android.widget.FrameLayout
import android.widget.TextView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode
import org.robolectric.shadows.ShadowAlarmManager
import java.time.Duration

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
    private val start = System.currentTimeMillis() - 30_000

    @Before fun allowAlerts() {
        shadowOf(app).grantPermissions(Manifest.permission.POST_NOTIFICATIONS)
        notifications.setNotificationsEnabled(true)
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
    }

    private fun state(time: Long, status: String = "running", phase: String = "focus", alerts: Boolean = true) =
        JSONObject().put("id", 7).put("action", "timer").put("phase", phase)
            .put("key", "account:$phase:$start").put("segment", start)
            .put("status", status).put("timeMs", time).put("alerts", alerts)

    private fun notice() = requireNotNull(notifications.getNotification(TimerSurfaces.RUNNING_ID))

    private fun content(expanded: Boolean = false, notification: Notification = notice()): View {
        val builder = Notification.Builder.recoverBuilder(app, notification)
        val views = if (expanded) builder.createBigContentView() else builder.createContentView()
        return requireNotNull(views).apply(app, FrameLayout(app))
    }

    private fun clock(view: View = content()) = view.findViewById<Chronometer>(R.id.notification_countdown)

    private fun button(view: View = content(expanded = true)) = view.findViewById<Button>(R.id.notification_control)

    private fun tapControl(expected: String): Intent {
        val action = button()
        assertEquals(expected, action.text.toString())
        shadowOf(app).clearBroadcastIntents()
        assertTrue(action.performClick())
        return shadowOf(app).broadcastIntents.single { it.component?.className == TimerWidget::class.java.name }
    }

    @Test fun backgroundShowsOneCountdownAndTappingReturnsToTheTimer() {
        Robolectric.buildActivity(MainActivity::class.java).use { controller ->
            controller.setup()
            var opened = false
            var changed = false
            val port = object : JavaScriptReplyProxy() {
                override fun postMessage(message: String) {
                    val data = JSONObject(message)
                    assertFalse(data.has("error"))
                    if (data.optBoolean("openTimer")) opened = true
                    if (data.optBoolean("timerChanged")) changed = true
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
            assertFalse(running.extras.getBoolean(Notification.EXTRA_SHOW_CHRONOMETER))
            assertFalse(running.extras.getBoolean(Notification.EXTRA_SHOW_WHEN))
            assertTrue(clock().isCountDown)
            assertEquals(clock().base, clock(content(expanded = true)).base)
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
            TimerWidget().onReceive(app, tapControl("Pause"))
            assertTrue(changed)
            assertEquals("Resume", button().text.toString())
            assertTrue(alarms.scheduledAlarms.isEmpty())
            send(state(42_001, "paused"))
            assertEquals("Resume", button().text.toString())
            assertTrue(alarms.scheduledAlarms.isEmpty())
            send(state(deadline, phase = "long"))
            assertEquals("Long break running", notifications.allNotifications.single().extras.getString(Notification.EXTRA_TITLE))
            send(state(300_000, "idle", "short"))
            assertEquals(0, notifications.size())
            assertTrue(alarms.scheduledAlarms.isEmpty())
        }
    }

    @Test fun pauseAndResumeWorkWithoutAnActivityAndSurviveStaleTapsAndWebViewRestarts() {
        val id = host.createWidget(TimerWidget::class.java, R.layout.timer_widget)
        val due = deadline
        val original = state(due)
        val key = original.getString("key")
        timer.sync(original)
        val intent = tapControl("Pause")
        assertEquals(TimerWidget::class.java.name, intent.component?.className)
        timer.control(intent, due - 62_001)
        TimerWidget().onReceive(app, intent)
        assertEquals(1, notifications.size())
        assertEquals("Focus paused", notice().extras.getString(Notification.EXTRA_TITLE))
        assertEquals(0L, notice().timeoutAfter)
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertEquals("01:03", host.getViewFor(id).findViewById<TextView>(R.id.widget_time).text)
        val restored = TimerSurfaces(app)
        restored.sync(original)
        restored.refresh(due + 60_000)
        val paused = content(expanded = true)
        assertEquals(View.GONE, clock(paused).visibility)
        assertEquals("01:03", paused.findViewById<TextView>(R.id.notification_frozen).text)
        assertEquals("Paused", paused.findViewById<TextView>(R.id.notification_status).text)
        val resumeIntent = tapControl("Resume")
        restored.control(resumeIntent, due + 60_000)
        TimerWidget().onReceive(app, resumeIntent)
        TimerWidget().onReceive(app, intent)
        val newDue = due + 60_000 + 62_001
        assertEquals("Pause", button().text.toString())
        assertEquals(newDue, alarms.scheduledAlarms.single().triggerAtMs)
        assertEquals(62_001L, notice().timeoutAfter)
        assertEquals(View.VISIBLE, host.getViewFor(id).findViewById<Chronometer>(R.id.widget_countdown).visibility)
        assertNull(shadowOf(app).nextStartedActivity)
        val actions = JSONArray(restored.pendingActions(key))
        assertEquals(2, actions.length())
        assertEquals(due - 62_001, actions.getJSONObject(0).getLong("at"))
        assertEquals(due + 60_000, actions.getJSONObject(1).getLong("at"))
        assertEquals("[]", restored.pendingActions("other"))
        restored.sync(state(newDue).put("segment", due + 60_000))
        assertEquals("[]", restored.pendingActions(key))
        restored.refresh(newDue)
        assertEquals("Focus session complete", notifications.allNotifications.single().extras.getString(Notification.EXTRA_TITLE))
    }

    @Test fun categoryStaysOnPrivateTimerAcrossShadeActionsButNotOnRedactedClockOrWidget() {
        val id = host.createWidget(TimerWidget::class.java, R.layout.timer_widget)
        val data = state(deadline, phase = "long")
        val path = JSONArray(listOf("Study", "Mathematics", "Algebra"))
        timer.sync(data.put("categoryNames", path))
        for (action in listOf("Pause", "Resume")) {
            TimerSurfaces(app).refresh()
            val expanded = content(expanded = true)
            val category = expanded.findViewById<TextView>(R.id.notification_category)
            assertEquals(View.VISIBLE, category.visibility)
            assertEquals("Study \u203A Mathematics \u203A Algebra", category.text.toString())
            val status = if (action == "Pause") "Time left" else "Paused"
            assertEquals("$status \u00B7 Algebra", content().findViewById<TextView>(R.id.notification_status).text)
            assertEquals(Notification.VISIBILITY_PRIVATE, notice().visibility)
            val redacted = content(notification = requireNotNull(notice().publicVersion))
            assertEquals(status, redacted.findViewById<TextView>(R.id.notification_status).text)
            assertNull(redacted.findViewById<View>(R.id.notification_category))
            assertEquals("Long break", host.getViewFor(id).findViewById<TextView>(R.id.widget_phase).text)
            TimerWidget().onReceive(app, tapControl(action))
        }
        val actions = JSONArray(timer.pendingActions(data.getString("key")))
        data.put("segment", actions.getJSONObject(1).getLong("at"))
        timer.sync(data.put("categoryNames", JSONArray(listOf("Reading"))))
        assertEquals("Reading", content(true).findViewById<TextView>(R.id.notification_category).text)
        data.remove("categoryNames")
        timer.sync(data)
        assertEquals("Time left", content().findViewById<TextView>(R.id.notification_status).text)
        assertEquals(View.GONE, content(true).findViewById<View>(R.id.notification_category).visibility)
        timer.sync(data.put("categoryNames", path))
        timer.clear()
        assertFalse(app.getSharedPreferences("timer-surfaces", 0).contains("categoryNames"))
        assertEquals(0, notifications.size())
    }

    @Test fun resetSignOutAndDeadlinesInvalidateOldControls() {
        val due = deadline
        timer.sync(state(due))
        val pause = tapControl("Pause")
        timer.sync(state(90_000, "idle"))
        timer.sync(state(due + 1234))
        TimerWidget().onReceive(app, pause)
        val current = tapControl("Pause")
        timer.control(current, due + 1234)
        assertNull(notifications.getNotification(TimerSurfaces.RUNNING_ID))
        timer.sync(state(due + 30_000))
        TimerWidget().onReceive(app, tapControl("Pause"))
        val resume = tapControl("Resume")
        timer.clear()
        TimerWidget().onReceive(app, resume)
        assertTrue(alarms.scheduledAlarms.isEmpty())
        assertEquals(0, notifications.size())
        assertEquals("[]", timer.pendingActions("account:focus:$start"))
    }

    @Test fun liveTimeAdvancesInTheHostWithoutReposting() {
        timer.sync(state(deadline, phase = "short"))
        val notification = notice()
        Robolectric.buildActivity(Activity::class.java).use { controller ->
            val view = content()
            controller.create().get().setContentView(view)
            controller.start().resume().visible()
            val clock = clock(view)
            assertTrue("The host must show its native countdown", clock.isShown)
            view.dispatchWindowVisibilityChanged(View.VISIBLE)
            val before = clock.text.toString()
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(2))
            assertNotEquals(before, clock.text.toString())
            assertSame(notification, notice())
        }
    }

    @Test
    @GraphicsMode(GraphicsMode.Mode.NATIVE)
    @Config(qualifiers = "mdpi")
    fun bothNotificationSizesFitLongDurationsAndLargeFonts() {
        RuntimeEnvironment.setFontScale(2f)
        timer.sync(state(System.currentTimeMillis() + 7_560_000, phase = "custom"))
        fun measure(expanded: Boolean): View {
            val view = content(expanded)
            view.measure(View.MeasureSpec.makeMeasureSpec(252, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(if (expanded) 300 else 80, View.MeasureSpec.AT_MOST))
            view.layout(0, 0, view.measuredWidth, view.measuredHeight)
            return view
        }
        for (expanded in listOf(false, true)) {
            val view = measure(expanded)
            val phase = view.findViewById<TextView>(R.id.notification_phase)
            val status = view.findViewById<TextView>(R.id.notification_status)
            val time = clock(view)
            assertEquals("Custom focus", phase.text)
            assertEquals("Time left", status.text)
            assertTrue(time.text.toString().matches(Regex("""\d:\d{2}:\d{2}""")))
            for (line in listOf(phase, status, time)) {
                val label = "${line.text}: ${line.width}x${line.height}, size=${line.textSize}"
                assertTrue(label, line.paint.measureText(line.text.toString()) <= line.width - line.paddingLeft - line.paddingRight + 1)
                assertTrue(label, line.layout.height <= line.height + 1)
                assertEquals(label, 1, line.lineCount)
            }
            if (!expanded) {
                assertNull(view.findViewById<Button>(R.id.notification_control))
                assertTrue(time.height <= 48)
                assertTrue(time.left + time.paddingLeft >= phase.right + 8)
                assertTrue(time.textSize > phase.textSize)
            }
        }
        val longName = "Mathematics ".repeat(5).trim()
        timer.sync(state(System.currentTimeMillis() + 7_560_000, phase = "custom")
            .put("categoryNames", JSONArray(List(4) { longName })))
        for (label in listOf("Pause", "Resume")) {
            assertTrue(notice().actions.isNullOrEmpty())
            val compact = measure(false)
            val detail = compact.findViewById<TextView>(R.id.notification_status)
            val time = if (label == "Pause") clock(compact) else compact.findViewById<TextView>(R.id.notification_frozen)
            assertTrue(detail.layout.getEllipsisCount(0) > 0)
            assertEquals(1, detail.lineCount)
            assertTrue(time.paint.measureText(time.text.toString()) <= time.width - time.paddingLeft + 1)
            val view = measure(true)
            val path = view.findViewById<TextView>(R.id.notification_category)
            assertEquals(1, path.lineCount)
            assertTrue(path.layout.getEllipsisCount(0) > 0)
            val control = button(view)
            assertEquals(label, control.text.toString())
            assertEquals(View.VISIBLE, control.visibility)
            assertTrue(control.hasOnClickListeners())
            assertEquals((control.parent as View).width, control.width)
            assertEquals((control.parent as View).height, control.bottom)
            assertTrue(control.height >= 48)
            assertTrue(control.layout.getEllipsisCount(0) == 0)
            assertTrue(control.layout.height <= control.height)
            assertTrue(control.paint.measureText(label) < control.width)
            TimerWidget().onReceive(app, tapControl(label))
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
        assertEquals(due + 120_000, alarms.scheduledAlarms.single().triggerAtMs)
        assertEquals("Short break running", notice().extras.getString(Notification.EXTRA_TITLE))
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
