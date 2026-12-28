package com.plhery.eclipsespot

import android.content.Intent
import androidx.compose.ui.graphics.drawscope.DrawScope
import com.plhery.eclipsespot.times.Gaze

/** Only a build for trying things can be told that it is another day, or that there is no signal. */
object Tries {
    const val SERVER = "https://eclipsespot.com/"
    const val shift = 0.0
    const val noSignal = false
    fun read(@Suppress("unused") intent: Intent) = Unit
    fun DrawScope.scene(@Suppress("unused") gaze: Gaze) = Unit
}
