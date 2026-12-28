package com.plhery.eclipsespot

import androidx.compose.foundation.Canvas
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.FilterQuality
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import com.plhery.eclipsespot.times.Eclipse
import com.plhery.eclipsespot.times.Local
import com.plhery.eclipsespot.times.Place
import com.plhery.eclipsespot.times.Sight
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.plus
import kotlin.math.pow
import kotlin.math.roundToInt

private object Day {
    val top = Color(0xFF4FA9D6)
    val low = Color(0xFFCFE9EA)
}

private object Night {
    val top = Color(0xFF1D1747)
    val middle = Color(0xFF49306F)
    val low = Color(0xFFF0935A)
}

private val glow = Color(0xFFFFF3C8)

/** The Sun and the Moon as they stand at one moment, and the light they leave. */
@Composable
fun SkyPicture(eclipse: Eclipse, at: Place, local: Local, modifier: Modifier = Modifier, second: () -> Double) {
    val resources = LocalResources.current
    val corona = remember(resources) { ImageBitmap.imageResource(resources, R.drawable.crown) }
    Canvas(modifier) { sky(eclipse, at, local, second(), corona) }
}

/**
 * @param second from the middle of it.
 * @param high where the Sun is, from the top, and [large] how much of the shorter side goes from its middle to its edge.
 */
fun DrawScope.sky(
    eclipse: Eclipse, at: Place, local: Local, second: Double, corona: ImageBitmap, high: Float = 0.46f, large: Float = 0.16f,
) {
    val moment = local.middle + second
    val sky = eclipse.sky(at, moment)
    val total = local.kind == Sight.Total
    // Seconds until the dark, or since.
    val gap = if (total) maxOf(local.start - moment, moment - local.end, 0.0) else Double.POSITIVE_INFINITY
    val fall = maxOf(0.0, 1 - gap / 24).pow(2).toFloat()
    val dim = ((sky.cover - 0.86) * 3).coerceIn(0.0, if (total) 0.42 else 0.2).toFloat()
    val night = dim + (1 - dim) * fall
    drawRect(
        Brush.verticalGradient(
            0f to lerp(Day.top, Night.top, night),
            0.6f to lerp(lerp(Day.top, Day.low, 0.5f), Night.middle, night),
            1f to lerp(Day.low, Night.low, night),
        ),
    )

    val r = size.minDimension * large
    val sun = Offset(size.width * 0.5f, size.height * high)
    if (fall < 1) {
        val shine = (1 - fall) * (1 - 0.7f * sky.cover.pow(3).toFloat())
        val edge = 0.6f / 2.6f
        drawCircle(
            Brush.radialGradient(
                edge to glow.copy(alpha = 0.67f * shine), 1f to glow.copy(alpha = 0f),
                center = sun, radius = r * 2.6f,
            ),
            r * 2.6f, sun,
        )
        // What is left of it.
        val moon = Offset(sun.x + sky.x.toFloat() * r, sun.y - sky.y.toFloat() * r)
        val hidden = Path().apply { addOval(Rect(moon, sky.moon.toFloat() * r)) }
        clipPath(hidden, ClipOp.Difference) { drawCircle(Look.sun, r, sun) }
    }
    val crown = maxOf(0.0, 1 - gap / 9).toFloat()
    if (crown > 0) {
        val side = (10 * r).roundToInt()
        drawImage(
            corona, dstOffset = IntOffset((sun.x - 5 * r).roundToInt(), (sun.y - 5 * r).roundToInt()),
            dstSize = IntSize(side, side), alpha = crown, filterQuality = FilterQuality.Medium,
        )
        drawCircle(Look.black, r, sun, alpha = crown)
    }
}
