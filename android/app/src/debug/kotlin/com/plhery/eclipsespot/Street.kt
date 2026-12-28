package com.plhery.eclipsespot

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import com.plhery.eclipsespot.times.Bearing
import com.plhery.eclipsespot.times.Gaze
import kotlin.math.cos
import kotlin.math.sin

private class House(val from: Double, val to: Double, val wall: Double, val roof: Double, val colour: Long, val shutters: Long)

/** What an emulator's camera cannot show: a street by the sea in the east, in degrees. */
private val HOUSES = listOf(
    House(28.0, 46.0, 13.0, 3.5, 0xFFF3E3C8, 0xFF5B8C93),
    House(46.0, 60.0, 19.0, 0.0, 0xFFE9B98F, 0xFF7A4B3A),
    House(60.0, 78.0, 15.0, 4.0, 0xFFFBF3E2, 0xFF4F7F9B),
    House(78.0, 89.0, 16.5, 3.0, 0xFFEFC59A, 0xFF5F7D5A),
    House(89.0, 104.0, 14.5, 0.0, 0xFFFDF6E8, 0xFF4F7F9B),
    House(104.0, 116.0, 18.0, 3.5, 0xFFE3A889, 0xFF6B3F3A),
    House(116.0, 134.0, 12.0, 3.0, 0xFFF6E6C6, 0xFF5B8C93),
    House(134.0, 152.0, 18.0, 0.0, 0xFFEFD2AE, 0xFF7A4B3A),
)

/** For the pictures in the store. */
internal fun DrawScope.street(gaze: Gaze) {
    fun at(azimuth: Double, altitude: Double) = gaze.point(Bearing(azimuth.mod(360.0), altitude))?.let { Offset(it.x.toFloat(), it.y.toFloat()) }
    fun shape(colour: Color, corners: List<Offset?>) {
        if (null in corners) return
        val all = Path()
        corners.filterNotNull().forEachIndexed { i, p -> if (i == 0) all.moveTo(p.x, p.y) else all.lineTo(p.x, p.y) }
        drawPath(all.apply { close() }, colour)
    }
    fun box(a: Double, b: Double, low: Double, high: Double, colour: Color) = shape(colour, listOf(at(a, low), at(a, high), at(b, high), at(b, low)))
    drawRect(Brush.verticalGradient(listOf(Color(0xFF6FA9D2), Color(0xFFA9CFE0), Color(0xFFF1EBDD)), endY = size.height * 0.85f))
    for ((a, h, r) in listOf(Triple(70.0, 47.0, 3.2), Triple(74.0, 48.5, 4.2), Triple(79.0, 47.2, 3.0), Triple(121.0, 33.0, 2.6), Triple(125.0, 34.2, 3.6), Triple(130.0, 33.0, 2.8))) {
        at(a, h)?.let { p ->
            val wide = (gaze.focal * r / 57.3).toFloat()
            drawOval(Color.White.copy(alpha = 0.55f), Offset(p.x - wide * 1.5f, p.y - wide * 0.55f), Size(wide * 3, wide * 1.1f))
        }
    }
    for (it in HOUSES) {
        val wall = Color(it.colour)
        box(it.from, it.to + 0.05, -40.0, it.wall, wall)
        // A side in the shade.
        box(it.to - 1.2, it.to + 0.05, -40.0, it.wall, Color(0x18201030))
        if (it.roof > 0) {
            shape(Color(0xFFC8663F), listOf(at(it.from - 0.6, it.wall), at(it.from + 2.2, it.wall + it.roof), at(it.to - 2.2, it.wall + it.roof), at(it.to + 0.6, it.wall)))
            shape(Color(0xFFA9502F), listOf(at(it.from - 0.6, it.wall), at(it.from - 0.6, it.wall - 0.5), at(it.to + 0.6, it.wall - 0.5), at(it.to + 0.6, it.wall)))
        } else {
            box(it.from - 0.4, it.to + 0.4, it.wall - 0.1, it.wall + 0.9, Color(it.colour).copy(red = Color(it.colour).red * 0.92f, green = Color(it.colour).green * 0.9f, blue = Color(it.colour).blue * 0.88f))
        }
        val columns = ((it.to - it.from - 2) / 4.6).toInt()
        val each = (it.to - it.from) / columns
        for (r in 0..6) for (c in 0 until columns) {
            val x = it.from + each * (c + 0.5)
            val y = it.wall - 4.4 - r * 5.2
            box(x - 1.75, x - 0.85, y - 0.1, y + 2.9, Color(it.shutters))
            box(x + 0.85, x + 1.75, y - 0.1, y + 2.9, Color(it.shutters))
            box(x - 0.85, x + 0.85, y, y + 2.8, Color(0xFF47596B))
            box(x - 0.08, x + 0.08, y, y + 2.8, wall)
            box(x - 1.9, x + 1.9, y - 0.45, y - 0.1, Color(0x33201030))
        }
    }
    // A palm tree.
    val trunk = (0..12).mapNotNull { at(114.6 - 1.6 * sin(it / 12.0 * 1.5), -30 + it * 4.6) }
    val bark = Path().apply { trunk.forEachIndexed { i, p -> if (i == 0) moveTo(p.x, p.y) else lineTo(p.x, p.y) } }
    fun wide(degrees: Double) = Stroke((gaze.focal * degrees / 57.3).toFloat(), cap = StrokeCap.Round, join = StrokeJoin.Round)
    drawPath(bark, Color(0xFF8A6A4C), style = wide(1.1))
    for (k in 0..8) {
        val turn = Math.toRadians(-20.0 + k * 27.5)
        val leaf = Path()
        val back = mutableListOf<Offset>()
        for (i in 0..10) {
            val far = i / 10.0 * 7.6
            val drop = far * far * 0.085
            val x = 113.0 + cos(turn) * far
            val y = 25.2 + sin(turn) * far - drop
            val half = 0.95 * sin(Math.PI * (0.12 + i / 10.0 * 0.88))
            at(x, y + half)?.let { if (i == 0) leaf.moveTo(it.x, it.y) else leaf.lineTo(it.x, it.y) }
            at(x, y - half * 0.6)?.let(back::add)
        }
        back.asReversed().forEach { leaf.lineTo(it.x, it.y) }
        drawPath(leaf.apply { close() }, if (k % 2 == 0) Color(0xFF3F7A56) else Color(0xFF548F62))
    }
}
