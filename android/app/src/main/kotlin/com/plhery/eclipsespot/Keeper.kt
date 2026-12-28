package com.plhery.eclipsespot

import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
import android.os.PowerManager
import android.util.Log
import androidx.core.app.ServiceCompat

/**
 * Keeps the app going from "Glasses off!" until it has said that they have to be on again: somebody may open the camera
 * in the dark, or lock the phone.
 */
class Keeper : Service() {
    private var held: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?) = null
    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val left = intent?.getLongExtra("left", 0) ?: 0
        ServiceCompat.startForeground(this, 1, app.ringer.keeps(left), FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK)
        on = true
        // Its end may move.
        val lock = held ?: getSystemService(PowerManager::class.java)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "eclipse:off").apply { setReferenceCounted(false) }.also { held = it }
        lock.acquire(left + 15_000)
        return START_NOT_STICKY
    }
    override fun onDestroy() {
        on = false
        held?.takeIf { it.isHeld }?.release()
    }

    companion object {
        /** While it is, the app is heard whatever is open. */
        var on = false
            private set

        /** @param left for how many seconds they are off. */
        fun start(context: Context, left: Double) {
            try {
                context.startForegroundService(Intent(context, Keeper::class.java).putExtra("left", (left * 1000).toLong()))
            } catch (e: IllegalStateException) {
                // Gone from the screen that very moment: it still says it, if the phone lets it.
                Log.w("Keeper", e)
            }
        }
        fun stop(context: Context) {
            context.stopService(Intent(context, Keeper::class.java))
        }
    }
}
