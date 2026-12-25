package com.om306316.focusflow

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.webkit.WebView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts.RequestPermission
import androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult
import androidx.core.app.NotificationCompat
import androidx.core.graphics.Insets
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat.Type
import androidx.core.view.WindowInsetsControllerCompat
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import androidx.lifecycle.lifecycleScope
import androidx.webkit.JavaScriptReplyProxy
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject
import java.io.IOException

internal class AndroidBridge(private val activity: ComponentActivity, private val view: WebView) {
    private val credentials by lazy { CredentialManager.create(activity) }
    private val notifications = activity.getSystemService(NotificationManager::class.java)
    private val channel = "focusflow-alerts"
    private var safeArea = Insets.NONE
    private var insetsPort: JavaScriptReplyProxy? = null

    fun updateInsets(insets: Insets) {
        if (safeArea == insets) return
        safeArea = insets
        sendInsets()
    }

    // Reuse the trusted main frame's port for rotation, IME and immersive-mode changes.
    @SuppressLint("RequiresFeature")
    private fun sendInsets() {
        val port = insetsPort ?: return
        val edges = JSONObject().put("top", safeArea.top).put("right", safeArea.right)
            .put("bottom", safeArea.bottom).put("left", safeArea.left)
        port.postMessage(JSONObject().put("insets", edges).toString())
    }

    @Suppress("DEPRECATION")
    private fun setBarAppearance(light: Boolean) {
        val window = activity.window
        val bars = WindowCompat.getInsetsController(window, view)
        bars.isAppearanceLightStatusBars = light
        if (Build.VERSION.SDK_INT >= 26) {
            bars.isAppearanceLightNavigationBars = light
        } else {
            // Android 7 only has white navigation buttons, even over a light surface.
            window.navigationBarColor = if (light) 0x80000000.toInt() else Color.TRANSPARENT
        }
    }

    private class Reply(val id: Int, val port: JavaScriptReplyProxy) {
        // A reply proxy only exists after MainActivity verifies WEB_MESSAGE_LISTENER support.
        @SuppressLint("RequiresFeature")
        fun send(value: String = "", error: String? = null) {
            port.postMessage(JSONObject().put("id", id).put("value", value).put("error", error).toString())
        }
    }

    private var export: Pair<String, Reply>? = null
    private val saveDocument = activity.registerForActivityResult(StartActivityForResult()) { result ->
        val (text, reply) = export ?: return@registerForActivityResult
        export = null
        val uri = result.data?.data
        if (result.resultCode != Activity.RESULT_OK || uri == null) {
            reply.send(error = "Save cancelled.")
            return@registerForActivityResult
        }
        activity.lifecycleScope.launch {
            try {
                withContext(Dispatchers.IO) {
                    val stream = activity.contentResolver.openOutputStream(uri)
                        ?: throw IOException("Cannot open document")
                    stream.bufferedWriter(Charsets.UTF_8).use { it.write(text) }
                }
                reply.send()
            } catch (e: IOException) {
                reply.send(error = "Couldn't write this file. Choose a different location.")
            } catch (e: SecurityException) {
                reply.send(error = "Access to this location was denied.")
            }
        }
    }

    private var permissionReply: Reply? = null
    private val askPermission = activity.registerForActivityResult(RequestPermission()) { granted ->
        permissionReply?.send(if (granted) "granted" else "denied")
        permissionReply = null
    }

    fun receive(message: String, port: JavaScriptReplyProxy) {
        val data = try {
            JSONObject(message)
        } catch (e: JSONException) {
            Reply(-1, port).send(error = "Invalid Android request.")
            return
        }
        val reply = Reply(data.optInt("id", -1), port)
        when (data.optString("action")) {
            "systemBars" -> {
                setBarAppearance(data.optBoolean("light"))
                insetsPort = port
                sendInsets()
                reply.send()
            }
            "signIn" -> signIn(reply)
            "signOut" -> activity.lifecycleScope.launch {
                try {
                    credentials.clearCredentialState(ClearCredentialStateRequest())
                    reply.send()
                } catch (e: ClearCredentialException) {
                    reply.send(error = "Couldn't clear the Android account selection.")
                }
            }
            "save" -> {
                val filename = data.optString("filename")
                if (export != null || !filename.matches(Regex("focusflow-(sessions|backup)-[0-9-]+\\.(csv|json)"))) {
                    reply.send(error = "Invalid or concurrent export.")
                    return
                }
                export = data.optString("content") to reply
                val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                    addCategory(Intent.CATEGORY_OPENABLE)
                    type = if (filename.endsWith(".csv")) "text/csv" else "application/json"
                    putExtra(Intent.EXTRA_TITLE, filename)
                }
                try {
                    saveDocument.launch(intent)
                } catch (e: ActivityNotFoundException) {
                    export = null
                    reply.send(error = activity.getString(R.string.no_picker))
                }
            }
            "fullscreen" -> {
                val active = data.optBoolean("active")
                val bars = WindowCompat.getInsetsController(activity.window, view)
                bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                if (active) bars.hide(Type.systemBars()) else bars.show(Type.systemBars())
                view.keepScreenOn = active
                reply.send()
            }
            "permission", "requestPermission" -> {
                if (notifications.areNotificationsEnabled()) {
                    reply.send("granted")
                } else if (Build.VERSION.SDK_INT < 33) {
                    reply.send("denied")
                } else if (data.optString("action") == "permission") {
                    reply.send("default")
                } else if (permissionReply != null) {
                    reply.send(error = "Permission request already open.")
                } else {
                    permissionReply = reply
                    askPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                }
            }
            "notify" -> {
                if (!notifications.areNotificationsEnabled() ||
                    (Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(
                        Manifest.permission.POST_NOTIFICATIONS
                    ) != PackageManager.PERMISSION_GRANTED)) {
                    reply.send("denied")
                    return
                }
                if (Build.VERSION.SDK_INT >= 26) {
                    notifications.createNotificationChannel(NotificationChannel(
                        channel, activity.getString(R.string.alerts), NotificationManager.IMPORTANCE_DEFAULT
                    ))
                }
                val open = PendingIntent.getActivity(
                    activity, 0, Intent(activity, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE
                )
                val alert = NotificationCompat.Builder(activity, channel)
                    .setSmallIcon(R.drawable.ic_notification)
                    .setContentTitle(data.optString("title"))
                    .setContentText(data.optString("body"))
                    .setContentIntent(open)
                    .setAutoCancel(true)
                    .build()
                notifications.notify(data.optString("tag"), 1, alert)
                reply.send("granted")
            }
            else -> reply.send(error = "Unknown Android request.")
        }
    }

    private fun signIn(reply: Reply) = activity.lifecycleScope.launch {
        val option = GetSignInWithGoogleOption.Builder(
            activity.getString(R.string.google_web_client_id)
        ).build()
        val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
        try {
            val credential = credentials.getCredential(activity, request).credential
            if (credential.type != GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                reply.send(error = "Google didn't return an ID token.")
                return@launch
            }
            reply.send(GoogleIdTokenCredential.createFrom(credential.data).idToken)
        } catch (e: GetCredentialCancellationException) {
            reply.send()
        } catch (e: NoCredentialException) {
            reply.send(error = "Add a Google account to this device and try again.")
        } catch (e: GetCredentialException) {
            reply.send(error = "Google sign-in failed. Check Google Play services and your connection.")
        } catch (e: GoogleIdTokenParsingException) {
            reply.send(error = "Couldn't read the Google sign-in response.")
        }
    }
}
