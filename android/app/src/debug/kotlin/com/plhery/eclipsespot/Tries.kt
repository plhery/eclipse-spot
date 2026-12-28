package com.plhery.eclipsespot

import android.content.Intent
import androidx.compose.ui.graphics.drawscope.DrawScope
import com.plhery.eclipsespot.times.Gaze
import com.plhery.eclipsespot.times.minus
import java.time.Instant

/**
 * To try the day before it comes: `am start -n com.plhery.eclipsespot/.MainActivity --es now 2027-08-02T08:44:00Z`.
 * Far from any signal: `--ez nosignal true`. A drawn street in place of the camera's picture: `--ez street true`.
 */
object Tries {
    const val SERVER = "https://eclipsespot.com/"
    var shift = 0.0
        private set
    var noSignal = false
        internal set

    private var isDrawn = false

    fun read(intent: Intent) {
        intent.getStringExtra("now")?.let { shift = Instant.parse(it) - Instant.now() }
        if (intent.hasExtra("nosignal")) noSignal = intent.getBooleanExtra("nosignal", false)
        if (intent.hasExtra("street")) isDrawn = intent.getBooleanExtra("street", false)
    }
    fun DrawScope.scene(gaze: Gaze) = if (isDrawn) street(gaze) else Unit
}
