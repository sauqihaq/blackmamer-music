package com.blackmamer.music

import android.app.*
import android.content.*
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.os.*
import androidx.core.content.ContextCompat
import androidx.webkit.JavaScriptReplyProxy
import org.json.JSONObject

// The WebView owns the audio and equalizer. The service exposes its real
// playback state to Android without starting a second copy of the song.
class PlaybackService : Service() {
    companion object {
        var port: JavaScriptReplyProxy? = null
        private const val CHANNEL = "playback"
        private const val NOTIFICATION = 37
    }
    private lateinit var session: MediaSession
    private lateinit var wake: PowerManager.WakeLock
    private val timer = Handler(Looper.getMainLooper())
    private val expire = Runnable { stopSelf() }
    private var active = false

    private fun command(value: String) {
        val target = port
        if (target == null) stopSelf()
        else runCatching { target.postMessage(value) }.onFailure { stopSelf() }
    }

    private val unplugged = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) {
            if (active && intent.action == AudioManager.ACTION_AUDIO_BECOMING_NOISY) command("pause")
        }
    }

    override fun onCreate() {
        super.onCreate()
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager::class.java).createNotificationChannel(
                NotificationChannel(CHANNEL, "Pemutar musik", NotificationManager.IMPORTANCE_LOW)
            )
        }
        wake = getSystemService(PowerManager::class.java).newWakeLock(
            PowerManager.PARTIAL_WAKE_LOCK, "Blackmamer:playback"
        ).apply { setReferenceCounted(false) }
        session = MediaSession(this, "Blackmamer Music")
        session.setCallback(object : MediaSession.Callback() {
            override fun onPlay() = command("play")
            override fun onPause() = command("pause")
            override fun onSkipToNext() = command("nexttrack")
            override fun onSkipToPrevious() = command("previoustrack")
            override fun onSeekTo(pos: Long) = command("seekto:" + (pos / 1000.0))
            override fun onStop() { command("stop"); stopSelf() }
        })
        ContextCompat.registerReceiver(this, unplugged, IntentFilter(AudioManager.ACTION_AUDIO_BECOMING_NOISY),
            ContextCompat.RECEIVER_NOT_EXPORTED)
    }

    private fun action(name: String, icon: Int, label: String): Notification.Action {
        val intent = Intent(this, PlaybackService::class.java).setAction(name)
        val pending = PendingIntent.getService(this, 0, intent, PendingIntent.FLAG_IMMUTABLE)
        return Notification.Action.Builder(icon, label, pending).build()
    }

    @Suppress("DEPRECATION")
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        intent?.action?.let { action ->
            if (action == "stop") stopSelf()
            command(action)
            return START_NOT_STICKY
        }
        val data = JSONObject(intent?.getStringExtra("state") ?: "{}")
        val title = data.optString("title", "Blackmamer Music")
        val artist = data.optString("artist")
        active = data.optBoolean("playing")
        session.setMetadata(MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, artist)
            .putLong(MediaMetadata.METADATA_KEY_DURATION, data.optLong("duration")).build())
        session.setPlaybackState(PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY or PlaybackState.ACTION_PAUSE or
                PlaybackState.ACTION_PLAY_PAUSE or PlaybackState.ACTION_SKIP_TO_NEXT or
                PlaybackState.ACTION_SKIP_TO_PREVIOUS or PlaybackState.ACTION_SEEK_TO or PlaybackState.ACTION_STOP)
            .setState(if (active) PlaybackState.STATE_PLAYING else PlaybackState.STATE_PAUSED,
                data.optLong("position"), if (active) 1f else 0f).build())
        session.isActive = true
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE)
        session.setSessionActivity(open)
        val builder = if (Build.VERSION.SDK_INT >= 26) Notification.Builder(this, CHANNEL)
                      else Notification.Builder(this)
        val notice = builder.setContentTitle(title).setContentText(artist)
            .setCategory(Notification.CATEGORY_TRANSPORT).setSmallIcon(android.R.drawable.ic_media_play)
            .setContentIntent(open).setOnlyAlertOnce(true).setShowWhen(false).setOngoing(active)
            .addAction(action("previoustrack", android.R.drawable.ic_media_previous, "Sebelumnya"))
            .addAction(if (active) action("pause", android.R.drawable.ic_media_pause, "Jeda")
                       else action("play", android.R.drawable.ic_media_play, "Putar"))
            .addAction(action("nexttrack", android.R.drawable.ic_media_next, "Berikutnya"))
            .setStyle(Notification.MediaStyle().setMediaSession(session.sessionToken)
                .setShowActionsInCompactView(0, 1, 2)).build()
        startForeground(NOTIFICATION, notice)
        timer.removeCallbacks(expire)
        if (active) {
            // Bound the lock even if the renderer unexpectedly stops responding.
            wake.acquire(data.optLong("duration").coerceIn(300_000L, 7_200_000L) + 60_000L)
        } else {
            if (wake.isHeld) wake.release()
            timer.postDelayed(expire, 60_000L)
        }
        return START_NOT_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null
    override fun onTaskRemoved(rootIntent: Intent?) {
        command("stop")
        stopSelf()
    }

    override fun onDestroy() {
        timer.removeCallbacks(expire)
        if (wake.isHeld) wake.release()
        unregisterReceiver(unplugged)
        session.release()
        stopForeground(STOP_FOREGROUND_REMOVE)
        super.onDestroy()
    }
}
