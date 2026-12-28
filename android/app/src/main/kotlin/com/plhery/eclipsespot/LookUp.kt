package com.plhery.eclipsespot

import android.location.Location
import android.view.Surface
import androidx.camera.compose.CameraXViewfinder
import androidx.camera.core.Preview.STREAM_STATE_STREAMING
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.withFrameNanos
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Rect
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.ClipOp
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.drawscope.clipPath
import androidx.compose.ui.graphics.drawscope.rotateRad
import androidx.compose.ui.graphics.drawscope.translate
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.rememberTextMeasurer
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.LifecycleStartEffect
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.plhery.eclipsespot.times.Bearing
import com.plhery.eclipsespot.times.Gaze
import com.plhery.eclipsespot.times.Glasses
import com.plhery.eclipsespot.times.Local
import com.plhery.eclipsespot.times.Point
import com.plhery.eclipsespot.times.Sight
import com.plhery.eclipsespot.times.Sky
import com.plhery.eclipsespot.times.Trail
import com.plhery.eclipsespot.times.isOn
import java.time.Instant
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sin
import kotlin.math.tan
import kotlinx.coroutines.delay

/** At the edge a finger only holds the phone. */
private val EDGE = 24.dp

/**
 * What is behind the phone, and over it the way the Sun takes that day.
 *
 * @param camera whether it may be used. Somebody is asked, and once more when they want it after all.
 * @param where the phone is.
 */
@Composable
fun LookUp(
    spot: Spot, app: EclipseSpot, camera: suspend (again: Boolean) -> Boolean, where: suspend () -> Location?, onClose: () -> Unit,
) {
    val eclipse = spot.eclipse ?: return
    val local = spot.local ?: return
    val context = LocalContext.current
    val view = LocalView.current
    val owner = LocalLifecycleOwner.current
    val trail = remember(spot) { Trail(eclipse, spot.at, local) }
    val eyes = remember(spot) { Eyes(context, trail.best.bearing) }
    val now by app.clock.ticking()

    /** How often the camera was wanted, and how often somebody has said that something else is the Sun. */
    var wanted by remember { mutableIntStateOf(0) }
    var missed by remember { mutableIntStateOf(0) }
    var isWrong by remember { mutableStateOf(false) }
    LaunchedEffect(wanted) {
        eyes.refused = !camera(wanted > 0)
        if (!eyes.refused) eyes.look(owner)
    }
    LaunchedEffect(eyes.refused, eyes.picture != null) {
        // One question at a time.
        if (eyes.here == null && (eyes.refused || eyes.picture != null)) eyes.here = where()
    }
    LaunchedEffect(missed) {
        if (missed == 0) return@LaunchedEffect
        isWrong = true
        delay(2500)
        isWrong = false
    }
    LifecycleStartEffect(eyes) {
        eyes.feel()
        onStopOrDispose { eyes.rest() }
    }
    DisposableEffect(Unit) {
        app.awake.need("camera", true)
        onDispose { app.awake.need("camera", false) }
    }
    var frame by remember { mutableLongStateOf(0) }
    LaunchedEffect(Unit) { while (true) withFrameNanos { frame = it } }

    /** Quarters of a turn the phone has been turned to the right, seen from the front. */
    fun quarters() = when (view.display?.rotation) {
        Surface.ROTATION_270 -> 1
        Surface.ROTATION_180 -> 2
        Surface.ROTATION_90 -> 3
        else -> 0
    }

    Box(Modifier.fillMaxSize().background(Look.black).solid()) {
        eyes.picture?.let {
            CameraXViewfinder(it, Modifier.fillMaxSize(), onStreamStateChanged = { state -> eyes.sees = state == STREAM_STATE_STREAMING })
        }
        val letters = rememberTextMeasurer()
        val sides = WindowInsets.safeDrawing
        Canvas(
            Modifier.fillMaxSize().clearAndSetSemantics {}
                .pointerInput(eyes) {
                    detectTapGestures { p ->
                        val edge = EDGE.toPx()
                        if (!Rect(Offset.Zero, Size(size.width.toFloat(), size.height.toFloat())).deflate(edge).contains(p)) return@detectTapGestures
                        val sun = eyes.sun(app.clock.now)?.takeIf { it.altitude > 3 && eyes.sees && !eyes.byHand } ?: return@detectTapGestures
                        val gaze = eyes.gaze(size.width.toDouble(), size.height.toDouble(), quarters()) ?: return@detectTapGestures
                        if (eyes.set(sun, Point(p.x.toDouble(), p.y.toDouble()), gaze)) isWrong = false else missed++
                    }
                }
                .pointerInput(eyes) {
                    detectDragGestures { _, by ->
                        val each = max(size.width, size.height) / 69.0
                        val from = eyes.turned
                        eyes.turned = Bearing((from.azimuth - by.x / each).mod(360.0), (from.altitude + by.y / each).coerceIn(-20.0, 80.0))
                    }
                },
        ) {
            // A new one every time the phone draws.
            frame
            val gaze = eyes.gaze(size.width.toDouble(), size.height.toDouble(), quarters())
            if (!eyes.sees) {
                drawRect(Brush.verticalGradient(listOf(Color(0xFF4FA9D6), Color(0xFFCFE9EA))))
                gaze?.let { ground(it) }
            } else {
                gaze?.let { with(Tries) { scene(it) } }
            }
            // The words up there can be read over a white sky too.
            val dusk = sides.getTop(this) + 110.dp.toPx()
            drawRect(Brush.verticalGradient(listOf(Look.ink.copy(alpha = 0.6f), Color.Transparent), endY = dusk), size = Size(size.width, dusk))
            gaze?.let {
                way(it, trail, eyes.doubt, letters, if (local.kind == Sight.Partial || local.edge) local.middle else local.start) { at ->
                    clock(context, at, spot.clocks)
                }
            }
        }
        Title(spot, local, eyes, Modifier.windowInsetsPadding(WindowInsets.safeDrawing))
        Note(
            spot, local, eyes, now, isWrong, onCamera = { wanted++ },
            Modifier.align(Alignment.BottomCenter).windowInsetsPadding(WindowInsets.safeDrawing),
        )
        Cross(Modifier.align(Alignment.TopEnd).windowInsetsPadding(WindowInsets.safeDrawing).padding(16.dp), onClose)
    }
}

// MARK: Words

@Composable
private fun Title(spot: Spot, local: Local, eyes: Eyes, modifier: Modifier) =
    Column(modifier.padding(start = 22.dp, end = 76.dp, top = 16.dp), Arrangement.spacedBy(1.dp)) {
        val context = LocalContext.current
        val shade = Shadow(Look.ink.copy(alpha = 0.7f), blurRadius = 16f)
        Text(spot.name, color = Look.paper, style = Look.text(22, 700).copy(shadow = shade))
        val small = Look.text(15, 500).copy(shadow = shade)
        Text(day(context, local.middle, spot.clocks), color = Look.paper, style = small)
        // What is behind the phone is not what one will see there.
        eyes.here?.let { here ->
            val metres = here.metresTo(spot)
            if (metres - here.accuracy > 1000) Text(stringResource(R.string.away, context.road(metres)), color = Look.paper, style = small)
        }
    }

private fun Location.metresTo(spot: Spot) = FloatArray(1).also { Location.distanceBetween(latitude, longitude, spot.lat, spot.lon, it) }[0]

@Composable
private fun Note(spot: Spot, local: Local, eyes: Eyes, now: Instant, isWrong: Boolean, onCamera: () -> Unit, modifier: Modifier) {
    val during = local.isOn(now)
    val sun = eyes.sun(now)
    // Whether the Sun has set for sure where the phone is.
    val night = sun != null && sun.altitude < -1
    val hint = when {
        during || eyes.refused -> null
        isWrong -> R.string.wrong
        eyes.exact || eyes.byHand -> null
        sun != null && sun.altitude > 3 && eyes.sees -> R.string.tap
        else -> R.string.rough
    }
    if (!during && hint == null && !eyes.refused && night) return
    Column(
        modifier.padding(horizontal = 22.dp, vertical = 14.dp).widthIn(max = 520.dp)
            .clip(RoundedCornerShape(22.dp)).background(Look.paper).padding(horizontal = 20.dp, vertical = 14.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        Arrangement.spacedBy(8.dp), Alignment.CenterHorizontally,
    ) {
        if (during) {
            val there = eyes.here?.let { it.metresTo(spot) + it.accuracy <= 1000 } == true
            // They only come off where it gets dark.
            Sign(Signs.glasses, if (Glasses.off(local) == null) R.string.wear_always else if (there) R.string.wear_off else R.string.wear_on)
        }
        if (eyes.refused) {
            Box(Modifier.heightIn(min = 48.dp).clickable(role = Role.Button, onClick = onCamera), Alignment.Center) {
                Text(stringResource(R.string.camera), style = Look.text(17, 600), textDecoration = TextDecoration.Underline)
            }
        }
        hint?.let { Text(stringResource(it), style = Look.text(17, 600), textAlign = TextAlign.Center) }
        if (!during && !night) Sign(Signs.noEyes, R.string.never, 700)
    }
}

@Composable
private fun Sign(sign: ImageVector, words: Int, weight: Int = 600) = Row(
    Modifier, Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
) {
    Icon(sign, null, Modifier.size(22.dp))
    Text(stringResource(words), style = Look.text(17, weight))
}

// MARK: Pictures

private val shade = Look.ink.copy(alpha = 0.35f)
private val Point.offset get() = Offset(x.toFloat(), y.toFloat())
private fun Gaze.at(b: Bearing) = point(b)?.offset
private fun path(all: List<Offset>) = Path().apply {
    all.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) }
}

/** Without a camera there is at least a horizon. */
private fun DrawScope.ground(gaze: Gaze) {
    val ahead = gaze.bearing(gaze.middle).azimuth
    val along = (-60..60 step 4).map { ahead + it }
    val edge = along.mapNotNull { gaze.at(Bearing(it, 0.0)) }
    val below = along.reversed().mapNotNull { gaze.at(Bearing(it, -50.0)) }
    drawPath(path(edge + below), Color(0xFF7FA98B))
}

/**
 * The way the Sun takes.
 *
 * @param doubt degrees it may as well be to either side, for all the compass knows.
 * @param start what the large label says: dark from then on, or as little Sun as it gets.
 */
private fun DrawScope.way(gaze: Gaze, trail: Trail, doubt: Double, letters: TextMeasurer, start: Instant, clock: (Instant) -> String) {
    fun beside(by: Double) = trail.line.mapNotNull { gaze.at(it.copy(azimuth = it.azimuth + by)) }
    if (doubt > 0) for (k in 1..4) drawPath(path(beside(-doubt * k / 4) + beside(doubt * k / 4).reversed()), Look.sun.copy(alpha = 0.1f))
    val line = Path().apply {
        var open = false
        for (b in trail.line) {
            val p = gaze.at(b)
            if (p != null) if (open) lineTo(p.x, p.y) else moveTo(p.x, p.y)
            open = p != null
        }
    }
    fun wide(width: Float) = Stroke(width.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round)
    drawPath(line, shade, style = wide(5f))
    drawPath(line, Look.sun, style = wide(2.5f))

    for (stop in trail.stops) {
        val p = gaze.at(stop.bearing) ?: continue
        face(stop.sky, p, 9.dp.toPx(), gaze.up(stop.bearing, p))
        if (trail.line.size < 3) continue
        // Past the end of the line.
        val inner = when (stop) {
            trail.stops.first() -> trail.line[2]
            trail.stops.last() -> trail.line[trail.line.size - 3]
            else -> continue
        }
        time(letters, clock(stop.at), p, 9.dp.toPx(), p - (gaze.at(inner) ?: p))
    }
    val best = trail.best.bearing
    val p = gaze.at(best)
    if (p == null || p !in Rect(Offset.Zero, size).deflate(10.dp.toPx())) return arrow(gaze.way(best).toFloat())
    // As big as it really is, with room around it: what stands there stays in sight.
    face(trail.best.sky, p, (gaze.focal * tan(0.2666 * PI / 180)).toFloat(), gaze.up(best, p))
    drawCircle(shade, 24.dp.toPx(), p, style = Stroke(7.dp.toPx()))
    drawCircle(Look.sun, 24.dp.toPx(), p, style = Stroke(4.dp.toPx()))
    // Beside the line, on the right as long as there is room.
    val ends = trail.around.mapNotNull(gaze::at)
    val to = if (ends.size == 2) Offset(ends[1].y - ends[0].y, ends[0].x - ends[1].x) else Offset(0f, 1f)
    val turns = (to.x < 0) != (p.x > size.width - 130.dp.toPx())
    time(letters, clock(start), p, 24.dp.toPx(), if (turns) -to else to, big = true)
}

/** How far the sky there is turned on the screen, in radians. */
private fun Gaze.up(b: Bearing, p: Offset): Float {
    val above = at(b.copy(altitude = b.altitude + 0.5)) ?: return 0f
    return atan2(above.x - p.x, p.y - above.y)
}

/** The Sun with the Moon's bite out of it, on a dark disc. */
private fun DrawScope.face(sky: Sky, p: Offset, r: Float, turned: Float) = translate(p.x, p.y) {
    rotateRad(turned, Offset.Zero) {
        drawCircle(Look.ink, r + 1.5.dp.toPx(), Offset.Zero)
        val moon = Rect(Offset(sky.x.toFloat() * r, -sky.y.toFloat() * r), sky.moon.toFloat() * r)
        clipPath(Path().apply { addOval(moon) }, ClipOp.Difference) { drawCircle(Look.sun, r, Offset.Zero) }
    }
}

/** A time beside it, on that side. */
private fun DrawScope.time(letters: TextMeasurer, said: String, p: Offset, r: Float, to: Offset, big: Boolean = false) {
    val text = letters.measure(said, Look.text(if (big) 19 else 15, 700).copy(color = Look.ink))
    val w = text.size.width + 18.dp.toPx()
    val h = text.size.height + 6.dp.toPx()
    fun box(to: Offset): Offset {
        val long = max(hypot(to.x, to.y), 0.001f)
        val x = to.x / long
        val y = to.y / long
        val far = r + 8.dp.toPx() + abs(x) * w / 2 + abs(y) * h / 2
        return Offset(p.x + x * far, p.y + y * far)
    }
    var at = box(to)
    // At an edge of the screen it goes to the side where there is room.
    val x = (size.width - w) / 2 - 4.dp.toPx()
    val y = (size.height - h) / 2 - 4.dp.toPx()
    if (abs(at.x - center.x) > x || abs(at.y - center.y) > y) {
        at = box(Offset(if (p.x > center.x) -1f else 1f, 0f))
        if (abs(p.y - center.y) < center.y) at = at.copy(y = at.y.coerceIn(center.y - y, max(center.y - y, center.y + y)))
    }
    val corner = Offset(at.x - w / 2, at.y - h / 2)
    drawRoundRect(if (big) Look.sun else Look.paper, corner, Size(w, h), CornerRadius(h / 2))
    drawText(text, topLeft = Offset(at.x - text.size.width / 2f, at.y - text.size.height / 2f))
}

/** Turn the phone this way. */
private fun DrawScope.arrow(to: Float) {
    val far = min(size.width, size.height) / 2 - 56.dp.toPx()
    translate(center.x + sin(to) * far, center.y - cos(to) * far) {
        rotateRad(to, Offset.Zero) {
            drawCircle(Look.sun, 32.dp.toPx(), Offset.Zero)
            val arrow = path(listOf(Offset(-10f, -2f), Offset(0f, -12f), Offset(10f, -2f)).map { it * density })
            arrow.moveTo(0f, 13f * density)
            arrow.lineTo(0f, -12f * density)
            drawPath(arrow, Look.ink, style = Stroke(4.5.dp.toPx(), cap = StrokeCap.Round, join = StrokeJoin.Round))
        }
    }
}
