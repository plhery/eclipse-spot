package com.plhery.eclipsespot.times

import java.time.Instant
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.asin
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.sqrt
import kotlin.math.tan

private const val RAD = PI / 180

/** Degrees from there to here, the shorter way round. */
internal fun turn(degrees: Double) = (degrees + 180).mod(360.0) - 180

/** A place in the sky, in degrees: azimuth clockwise from true north, altitude up from the horizon. */
data class Bearing(val azimuth: Double, val altitude: Double) {
    internal val ray: Ray
        get() {
            val a = azimuth * RAD
            val h = altitude * RAD
            return Ray(cos(h) * cos(a), -cos(h) * sin(a), sin(h))
        }
}

/** A way in the world: north, west, up. */
data class Ray(val north: Double, val west: Double, val up: Double) {
    val long get() = sqrt(this * this)
    val bearing get() = Bearing((atan2(-west, north) / RAD).mod(360.0), asin((up / long).coerceIn(-1.0, 1.0)) / RAD)

    operator fun plus(b: Ray) = Ray(north + b.north, west + b.west, up + b.up)
    operator fun minus(b: Ray) = this + -b
    operator fun unaryMinus() = this * -1.0
    operator fun times(by: Double) = Ray(north * by, west * by, up * by)
    operator fun times(b: Ray) = north * b.north + west * b.west + up * b.up
    infix fun cross(b: Ray) = Ray(west * b.up - up * b.west, up * b.north - north * b.up, north * b.west - west * b.north)
}

/** Where the screen's right, its top, and what comes out of it towards the face point to. */
data class Held(val right: Ray, val top: Ray, val face: Ray) {
    /** From the phone's own three to the screen's, when it has been turned to the right by so many quarters. */
    fun turned(quarters: Int) = when (quarters and 3) {
        1 -> Held(top, -right, face)
        2 -> Held(-right, -top, face)
        3 -> Held(-top, right, face)
        else -> this
    }

    companion object {
        /** Held upright and looking there. */
        fun towards(b: Bearing): Held {
            val top = Bearing(b.azimuth, b.altitude + 90).ray
            val face = -b.ray
            return Held(top cross face, top, face)
        }

        /** From the phone's three to east, north and up, as Android writes them: row by row. */
        fun of(turning: FloatArray): Held {
            fun way(i: Int) = Ray(turning[3 + i].toDouble(), -turning[i].toDouble(), turning[6 + i].toDouble())
            return Held(way(0), way(1), way(2))
        }
    }
}

/** On the screen, from its upper left. */
data class Point(val x: Double, val y: Double)

/** Where the Sun stands on any day, to a few hundredths of a degree: good for setting a compass by it, not for an eclipse. */
fun sun(from: Place, at: Instant): Bearing {
    val n = at.toEpochMilli() / 864e5 + 2440587.5 - 2451545
    val g = (357.528 + 0.9856003 * n) * RAD
    val long = (280.46 + 0.9856474 * n + 1.915 * sin(g) + 0.02 * sin(2 * g)) * RAD
    val tilt = (23.439 - 0.0000004 * n) * RAD
    val right = atan2(cos(tilt) * sin(long), cos(long))
    val up = asin(sin(tilt) * sin(long))
    val turned = (280.46061837 + 360.98564736629 * n + from.lon) * RAD - right
    val lat = from.lat * RAD
    return Ray(
        cos(lat) * sin(up) - sin(lat) * cos(up) * cos(turned),
        cos(up) * sin(turned),
        sin(lat) * sin(up) + cos(lat) * cos(up) * cos(turned),
    ).bearing
}

/**
 * What the phone's camera looks at, and where on the screen a place in the sky is then.
 *
 * @param off degrees from the north of [held] to the true one.
 * @param focal how far on the screen a slope of one goes.
 * @param middle of the picture.
 */
data class Gaze(val held: Held, val off: Double, val focal: Double, val middle: Point) {
    private fun seen(b: Bearing) = b.copy(azimuth = b.azimuth - off).ray.let { Ray(held.right * it, held.top * it, held.face * it) }

    /** Nothing for what is behind, or almost beside. */
    fun point(b: Bearing): Point? {
        val (x, y, z) = seen(b)
        return if (z < -0.1) Point(middle.x - focal * x / z, middle.y + focal * y / z) else null
    }
    fun bearing(p: Point): Bearing {
        val b = (held.right * ((p.x - middle.x) / focal) + held.top * ((middle.y - p.y) / focal) - held.face).bearing
        return b.copy(azimuth = (b.azimuth + off).mod(360.0))
    }

    /** Which way to turn the phone for it: clockwise from the top of the screen, in radians. */
    fun way(b: Bearing) = seen(b).let { (x, y) -> atan2(x, y) }

    /**
     * Degrees the compass is wrong by when the Sun stands at [sun], and on the screen at [p]. Nothing if that cannot be
     * the Sun, for the height above the horizon needs no compass and is right within a few degrees.
     *
     * @param already what it was corrected by before.
     */
    fun wrongBy(sun: Bearing, p: Point, already: Double = 0.0): Double? {
        val there = bearing(p)
        if (abs(there.altitude - sun.altitude) >= 6) return null
        // Compasses are bad, but not that bad.
        return (already + turn(sun.azimuth - there.azimuth)).takeIf { abs(it) < 50 }
    }

    companion object {
        /**
         * For a picture that fills the screen, whichever way it is held.
         *
         * @param wide degrees along its longer side.
         * @param slim how much longer that is than the other.
         */
        fun focal(width: Double, height: Double, wide: Double, slim: Double) =
            maxOf(width, height, minOf(width, height) * slim) / 2 / tan(wide / 2 * RAD)
    }
}
