package com.om306316.focusflow

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.SharedPreferences
import android.net.Uri
import android.os.Bundle
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.addCallback
import androidx.activity.result.contract.ActivityResultContracts.GetContent
import androidx.core.graphics.Insets
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.webkit.WebViewAssetLoader
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

internal const val APP_ORIGIN = "https://${WebViewAssetLoader.DEFAULT_DOMAIN}"

class MainActivity : ComponentActivity() {
    private var webView: WebView? = null
    private lateinit var bridge: AndroidBridge
    private val timer by lazy { TimerSurfaces(applicationContext) }
    private val onTimerAction = SharedPreferences.OnSharedPreferenceChangeListener { prefs, key ->
        if (key == "actions" && prefs.contains(key)) bridge.timerChanged()
    }
    private var audioResult: ValueCallback<Array<Uri>>? = null
    private val chooseAudio = registerForActivityResult(GetContent()) { uri ->
        audioResult?.onReceiveValue(uri?.let { arrayOf(it) })
        audioResult = null
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.enableEdgeToEdge(window)
        val view = WebView(this)
        webView = view
        bridge = AndroidBridge(this, view, timer)
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            WebViewCompat.addWebMessageListener(view, "FocusFlowAndroid", setOf(APP_ORIGIN)) {
                    _, message, origin, mainFrame, reply ->
                if (mainFrame && isLocal(origin)) bridge.receive(message.data.orEmpty(), reply)
            }
        } else {
            setContentView(TextView(this).apply { setText(R.string.update_webview) })
            return
        }
        val container = FrameLayout(this).apply {
            setBackgroundColor(getColor(R.color.background))
            addView(view)
        }
        ViewCompat.setOnApplyWindowInsetsListener(container) { v, insets ->
            // Only the keyboard resizes the viewport. The page draws behind the system
            // bars and protects its controls using the remaining (non-overlapping) insets.
            val keyboard = insets.getInsets(Type.ime())
            val bars = insets.getInsets(Type.systemBars() or Type.displayCutout())
            v.setPadding(keyboard.left, keyboard.top, keyboard.right, keyboard.bottom)
            bridge.updateInsets(Insets.max(Insets.NONE, Insets.subtract(bars, keyboard)))
            WindowInsetsCompat.CONSUMED
        }
        view.setBackgroundColor(getColor(R.color.background))
        timer.observeActions(onTimerAction)
        view.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = false
        }
        view.webViewClient = LocalAppClient(this)
        view.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView,
                callback: ValueCallback<Array<Uri>>,
                params: FileChooserParams
            ): Boolean {
                if (audioResult != null || "audio/*" !in params.acceptTypes) return false
                audioResult = callback
                try {
                    chooseAudio.launch("audio/*")
                } catch (e: ActivityNotFoundException) {
                    audioResult = null
                    callback.onReceiveValue(null)
                    Toast.makeText(this@MainActivity, R.string.no_picker, Toast.LENGTH_LONG).show()
                }
                return true
            }
        }
        onBackPressedDispatcher.addCallback(this) {
            if (view.canGoBack()) view.goBack() else finish()
        }
        setContentView(container)
        // Both routes wait for Firebase to restore the session before showing sign-in.
        val path = if (intent.action == TimerSurfaces.OPEN_TIMER) "/timer/" else "/dashboard/"
        view.loadUrl(APP_ORIGIN + path)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (intent.action == TimerSurfaces.OPEN_TIMER && !bridge.openTimer()) {
            webView?.loadUrl("$APP_ORIGIN/timer/")
        }
    }

    override fun onStart() {
        super.onStart()
        timer.setVisible(true)
    }

    override fun onStop() {
        super.onStop()
        if (!isChangingConfigurations) timer.setVisible(false)
    }

    override fun onDestroy() {
        timer.stopObserving(onTimerAction)
        audioResult?.onReceiveValue(null)
        (webView?.parent as? FrameLayout)?.removeAllViews()
        webView?.destroy()
        super.onDestroy()
    }
}

internal class LocalAppClient(activity: ComponentActivity) : WebViewClient() {
    private val assets = WebViewAssetLoader.AssetsPathHandler(activity)
    private val loader = WebViewAssetLoader.Builder()
        .addPathHandler("/") { path ->
            // Next exports routes as directories. Segment prefetches are individual .txt files.
            val file = when {
                path.isEmpty() || path.endsWith("/") -> "${path}index.html"
                '.' !in path.substringAfterLast('/') -> "$path/index.html"
                else -> path
            }
            assets.handle(file)?.apply {
                if (file.endsWith(".html")) {
                    responseHeaders = mapOf(
                        "Content-Security-Policy" to
                            "script-src 'self' 'unsafe-inline'; worker-src 'self' blob:; " +
                            "frame-src 'none'; object-src 'none'; base-uri 'none'"
                    )
                }
            }
        }.build()

    override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean =
        !isLocal(request.url)

    override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
        if (isLocal(request.url)) return loader.shouldInterceptRequest(request.url)
        // Firebase requests and profile photos use HTTPS. Never load a remote page as the app.
        if (!request.isForMainFrame && request.url.scheme == "https") return null
        return WebResourceResponse(null, null, null)
    }

}

private fun isLocal(url: Uri) =
    url.scheme == "https" && url.authority == WebViewAssetLoader.DEFAULT_DOMAIN
