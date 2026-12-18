package com.blackmamer.music

import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.webkit.WebView
import androidx.activity.enableEdgeToEdge
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONObject

class MainActivity : TauriActivity() {
    private var web: WebView? = null
    private var playing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        web = webView
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        // Only the app's main frame can publish a media session. No native API
        // is exposed to third-party players or to external navigations.
        WebViewCompat.addWebMessageListener(
            webView, "BlackmamerPlayback", setOf("https://tauri.localhost", "http://tauri.localhost")
        ) { _, message, _, mainFrame, reply ->
            if (!mainFrame) return@addWebMessageListener
            val body = message.data ?: return@addWebMessageListener
            if (body == "stop") {
                endSession()
                return@addWebMessageListener
            }
            if (body.length > 4096) return@addWebMessageListener
            val data = runCatching { JSONObject(body) }.getOrNull() ?: return@addWebMessageListener
            playing = data.optBoolean("playing")
            if (!playing && PlaybackService.port == null) return@addWebMessageListener
            PlaybackService.port = reply
            val service = Intent(this, PlaybackService::class.java).putExtra("state", body)
            try {
                if (playing) ContextCompat.startForegroundService(this, service)
                else startService(service)
            } catch (e: IllegalStateException) {
                // Some Android versions disallow starting services from a hidden activity.
                Log.w("Blackmamer", "Playback notification unavailable", e)
                endSession()
            }
        }
    }

    private fun endSession() {
        playing = false
        PlaybackService.port = null
        stopService(Intent(this, PlaybackService::class.java))
    }

    override fun onPause() {
        super.onPause()
        // Wry pauses the WebView on activity pause. Keep only an active
        // media session running. The page's visibility state stays unchanged.
        if (playing) web?.onResume()
    }

    override fun onResume() {
        super.onResume()
    }

    override fun onDestroy() {
        endSession()
        web = null
        super.onDestroy()
    }
}
