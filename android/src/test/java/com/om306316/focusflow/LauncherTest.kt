package com.om306316.focusflow

import android.net.Uri
import android.webkit.WebResourceRequest
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.annotation.Implementation
import org.robolectric.annotation.Implements
import java.io.File
import java.util.Properties

class ApkRunner(testClass: Class<*>) : RobolectricTestRunner(testClass) {
    override fun getBuildSystemApiProperties(): Properties =
        Properties(super.getBuildSystemApiProperties()).apply {
            System.getenv("FOCUSFLOW_APK")?.let {
                setProperty("android_resource_apk", File(it).toURI().toString())
            }
        }
}

// Robolectric has no Chromium engine. Capture only the WebView provider's bridge registration.
@Implements(WebViewFeature::class, isInAndroidSdk = false)
class SupportedWebView {
    companion object {
        @JvmStatic @Implementation
        fun isFeatureSupported(feature: String) = feature == WebViewFeature.WEB_MESSAGE_LISTENER
    }
}

@Implements(WebViewCompat::class, isInAndroidSdk = false)
class MessageBridge {
    companion object {
        lateinit var view: WebView
        lateinit var listener: WebViewCompat.WebMessageListener

        @JvmStatic @Implementation
        fun addWebMessageListener(
            webView: WebView, name: String, origins: Set<String>, callback: WebViewCompat.WebMessageListener
        ) {
            assertEquals("FocusFlowAndroid", name)
            assertEquals(setOf("https://appassets.androidplatform.net"), origins)
            view = webView
            listener = callback
        }
    }
}

@RunWith(ApkRunner::class)
@Config(sdk = [35], shadows = [SupportedWebView::class, MessageBridge::class])
class LauncherTest {
    @Test
    fun launcherUsesOnlyBundledPagesAndRestrictsTheNativeBridge() {
        val app = RuntimeEnvironment.getApplication()
        System.getenv("FOCUSFLOW_APK")?.let {
            assertEquals(File(it), File(app.applicationInfo.sourceDir))
        }
        val launch = requireNotNull(app.packageManager.getLaunchIntentForPackage("com.om306316.focusflow"))
        assertEquals(MainActivity::class.java.name, launch.component?.className)

        Robolectric.buildActivity(MainActivity::class.java, launch).use { controller ->
            controller.setup()
            val view = MessageBridge.view
            assertEquals("$APP_ORIGIN/", shadowOf(view).lastLoadedUrl)
            assertNull(shadowOf(app).nextStartedActivity)
            val client = view.webViewClient
            assertTrue(client.shouldOverrideUrlLoading(view, Request("https://pomodoro-23910.web.app/")))
            for (path in listOf("/", "/dashboard/", "/timer/", "/focus/", "/settings")) {
                val request = Request(APP_ORIGIN + path)
                assertFalse(client.shouldOverrideUrlLoading(view, request))
                val response = requireNotNull(client.shouldInterceptRequest(view, request))
                assertEquals("text/html", response.mimeType)
                assertTrue(response.data.bufferedReader().use { it.readText() }.contains("/_next/static/"))
            }
            val segment = Request("$APP_ORIGIN/timer/index.txt?_rsc=abc")
            assertNotNull(client.shouldInterceptRequest(view, segment)?.data)

            var result: String? = null
            val reply = object : JavaScriptReplyProxy() {
                override fun postMessage(message: String) { result = message }
                override fun postMessage(message: ByteArray) = fail("Expected a JSON string")
            }
            val message = WebMessageCompat("""{"id":4,"action":"fullscreen","active":true}""")
            val listener = MessageBridge.listener
            listener.onPostMessage(view, message, Uri.parse("https://other.example"), true, reply)
            listener.onPostMessage(view, message, Uri.parse(APP_ORIGIN), false, reply)
            assertNull(result)
            listener.onPostMessage(view, message, Uri.parse(APP_ORIGIN), true, reply)
            assertEquals(4, JSONObject(requireNotNull(result)).getInt("id"))
            assertTrue(view.keepScreenOn)
        }
    }

    private class Request(val address: String) : WebResourceRequest {
        override fun getUrl() = Uri.parse(address)
        override fun isForMainFrame() = true
        override fun isRedirect() = false
        override fun hasGesture() = false
        override fun getMethod() = "GET"
        override fun getRequestHeaders() = emptyMap<String, String>()
    }
}
