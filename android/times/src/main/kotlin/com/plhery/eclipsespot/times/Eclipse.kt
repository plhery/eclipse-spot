// The same sums as src/eclipse.ts and ios/EclipseTimes, for what runs without the site: the alarm, the voice and the widget.
// Change one and change the others: data/agree.ts writes what all have to agree on.
package com.plhery.eclipsespot.times

import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset
import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.acos
import kotlin.math.asin
import kotlin.math.atan
import kotlin.math.atan2
import kotlin.math.cos
import kotlin.math.hypot
import kotlin.math.sin
import kotlin.math.tan
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive

/** One of the eclipses worth travelling for, as the site keeps them in src/data/coming.json. */
class Eclipse internal constructor(
    /** "2027-08-02" */
    val date: String,
    /** Dark, or a ring of fire around a Moon too small to cover the Sun. */
    val isTotal: Boolean,
    internal val elements: Elements,
    /** Terrestrial Time minus Universal Time, in seconds. */
    internal val deltaT: Double = deltaT(date.take(4).toDouble()),
) {
    internal class Elements(
        /** Hour of day (Terrestrial Time) the polynomials are centred on. */
        val t0: Double,
        val x: DoubleArray,
        val y: DoubleArray,
        val d: DoubleArray,
        val mu: DoubleArray,
        val l1: DoubleArray,
        val l2: DoubleArray,
        val tanF1: Double,
        val tanF2: Double,
    )

    /** The day it starts on, in Universal Time. */
    private val midnight = LocalDate.parse(date).atStartOfDay(ZoneOffset.UTC).toInstant()

    private fun time(hours: Double) = midnight + ((elements.t0 + hours) * 3600 - deltaT)
    private fun hours(at: Instant) = (at - midnight + deltaT) / 3600 - elements.t0

    fun isAhead(now: Instant) = now < time(3.5)

    fun sky(from: Place, at: Instant) = Moment(this, from, hours(at)).sky

    /** Whether the dark, or the ring, is on a place at that very moment. */
    fun isDark(there: Place, at: Instant) =
        Moment(this, there, hours(at)).let { it.covered && it.altitude > HORIZON }

    /** Time (hours from t0) when the shadow axis passes closest. */
    private fun closest(at: Place): Double {
        var t = 0.0
        repeat(12) {
            val a = Moment(this, at, t - 0.01)
            val b = Moment(this, at, t + 0.01)
            val du = (b.u - a.u) / 0.02
            val dv = (b.v - a.v) / 0.02
            val step = -(((a.u + b.u) / 2) * du + ((a.v + b.v) / 2) * dv) / (du * du + dv * dv)
            t += step.coerceIn(-1.0, 1.0)
            if (abs(step) < 1e-7) return t.coerceIn(-3.6, 3.6)
        }
        return t.coerceIn(-3.6, 3.6)
    }

    fun local(at: Place): Local {
        val mid = closest(at)
        val o = Moment(this, at, mid)

        /** Walks from the middle until `inside` stops being true. */
        fun edge(reach: Double, inside: (Moment) -> Boolean): Double {
            var a = mid
            var b = mid + reach
            repeat(40) {
                val c = (a + b) / 2
                if (inside(Moment(this, at, c))) a = c else b = c
            }
            return (a + b) / 2
        }
        var first = if (o.bitten) edge(-2.5) { it.bitten } else mid
        var last = if (o.bitten) edge(2.5) { it.bitten } else mid
        var best = mid
        var cover = if (o.bitten) o.sky.cover else 0.0
        if (cover > 0 && o.altitude < HORIZON) {
            // The middle happens below the horizon: keep the best moment with the Sun up, if any.
            cover = 0.0
            for (i in 0..400) {
                val t = first + ((last - first) * i) / 400
                val m = Moment(this, at, t)
                if (m.altitude < HORIZON) continue
                val c = m.sky.cover
                if (c > cover) {
                    cover = c
                    best = t
                }
            }
        }
        val central = o.covered && o.altitude >= HORIZON
        val total = central && o.l2 < 0
        if (cover < 0.0005) cover = 0.0
        if (cover == 0.0) {
            first = mid
            last = mid
        }
        val start = if (central) edge(-0.15) { it.dim } else best
        val end = if (central) edge(0.15) { it.dim } else best
        val dark = if (central) (end - start) * 3600 else 0.0

        /** From the best of it, when the Sun is up, to where it rises or sets. */
        fun seen(t: Double): Double {
            if (cover == 0.0 || Moment(this, at, t).up) return t
            var a = best
            var b = t
            repeat(40) {
                val c = (a + b) / 2
                if (Moment(this, at, c).up) a = c else b = c
            }
            return a
        }

        /** Where the Sun rises or sets in the dark, the two are one moment. */
        fun Instant.or(that: Instant) = if (abs(this - that) < 0.001) that else this
        return Local(
            kind = if (total) Sight.Total else if (central) Sight.Ring else if (cover > 0) Sight.Partial else Sight.None,
            cover = if (total) 1.0 else cover,
            dark = dark,
            edge = central && dark < 60 && abs(o.l2) - o.m < BRINK,
            first = time(first),
            start = time(start),
            middle = time(best),
            end = time(end),
            last = time(last),
            from = time(seen(first)).or(time(start)),
            until = time(seen(last)).or(time(end)),
            sky = Moment(this, at, best).sky,
        )
    }

    /** The same one, had the Earth turned that much slower. */
    internal fun with(deltaT: Double) = Eclipse(date, isTotal, elements, deltaT)

    companion object {
        /** Every eclipse of the site's list, the oldest first. */
        fun all(file: String): List<Eclipse> = Json.parseToJsonElement(file).jsonArray.map { read(it) }

        private fun read(json: JsonElement): Eclipse {
            val row = json.jsonObject.getValue("elements") as JsonArray
            fun number(i: Int) = row[i].jsonPrimitive.double
            fun part(i: Int) = row[i].jsonArray.map { it.jsonPrimitive.double }.toDoubleArray()
            return Eclipse(
                date = json.jsonObject.getValue("date").jsonPrimitive.content,
                isTotal = json.jsonObject.getValue("kind").jsonPrimitive.content == "total",
                elements = Elements(
                    number(0), part(1), part(2), part(3), part(4), part(5), part(6), number(7), number(8),
                ),
            )
        }

        /** Measured every ten years from 1900 to 2020, then a guess: the Earth has been keeping good time lately. */
        private val measured =
            doubleArrayOf(-2.8, 10.5, 21.2, 24.0, 24.3, 29.1, 33.1, 40.2, 50.5, 56.9, 63.8, 66.1, 69.4)

        private fun deltaT(year: Double): Double {
            val i = (year - 1900) / 10
            if (i < 0) return measured[0]
            if (i < measured.size - 1) {
                val n = i.toInt()
                return measured[n] + (i - n) * (measured[n + 1] - measured[n])
            }
            val past = maxOf(0.0, year - 2028)
            return 69.2 + 0.2 * past + 0.0035 * past * past
        }
    }
}

data class Place(val lat: Double, val lon: Double)

/** What the sky looks like at one instant. Offsets are in Sun radii, x right and y up, zenith on top. */
class Sky internal constructor(
    val x: Double,
    val y: Double,
    /** How big the Moon is, in Sun radii. */
    val moon: Double,
    /** Share of the Sun's face that is covered. */
    val cover: Double,
    /** Degrees above the horizon, and from north, clockwise. */
    val altitude: Double,
    val azimuth: Double,
)

enum class Sight { Total, Ring, Partial, None }

/** What one gets to see from a place. */
class Local internal constructor(
    val kind: Sight,
    /** Most of the Sun covered while it is up, 0 to 1. */
    val cover: Double,
    /** Seconds of darkness, or of the ring. */
    val dark: Double,
    /** Under a minute of it, and too near the edge of the path to be sure of any. */
    val edge: Boolean,
    /** First bite, darkness or ring starts, middle, it ends, last bite. */
    val first: Instant,
    val start: Instant,
    val middle: Instant,
    val end: Instant,
    val last: Instant,
    /** The part of it with the Sun up: from the first bite or sunrise to the last bite or sunset. */
    val from: Instant,
    val until: Instant,
    /** The Sun and the Moon in the middle of it. */
    val sky: Sky,
)

private const val RAD = PI / 180
private const val FLATTENING = 0.99664719

/** Altitude of the Sun's centre when its top edge touches the horizon. */
private const val HORIZON = -0.8

/** Our edge of the path is good to about a kilometre: the Moon's mountains and valleys move it. In Earth radii. */
private const val BRINK = 3.0 / 6371

private fun poly(c: DoubleArray, t: Double) = c.foldRight(0.0) { part, sum -> sum * t + part }

/** Share of the Sun's face covered, for radii s (Sun) and k (Moon) and centre distance d. */
private fun coverage(s: Double, k: Double, d: Double): Double {
    if (d >= s + k) return 0.0
    if (d <= k - s) return 1.0
    if (d <= s - k) return (k * k) / (s * s)
    val a = acos((s * s + d * d - k * k) / (2 * s * d))
    val b = acos((k * k + d * d - s * s) / (2 * k * d))
    return (s * s * (a - sin(2 * a) / 2) + k * k * (b - sin(2 * b) / 2)) / (PI * s * s)
}

private class Moment(eclipse: Eclipse, at: Place, t: Double) {
    /** Shadow axis seen from the observer, in Earth radii: east, north. */
    val u: Double
    val v: Double

    /** Radii of the penumbra and umbra at the observer. */
    val l1: Double
    val l2: Double
    val altitude: Double
    private val h: Double
    private val d: Double
    private val phi = at.lat * RAD

    init {
        val e = eclipse.elements
        val reduced = atan(FLATTENING * tan(phi))
        val rs = FLATTENING * sin(reduced)
        val rc = cos(reduced)
        d = poly(e.d, t) * RAD
        h = (poly(e.mu, t) + at.lon - 0.00417807 * eclipse.deltaT) * RAD
        val zeta = rs * sin(d) + rc * cos(h) * cos(d)
        u = poly(e.x, t) - rc * sin(h)
        v = poly(e.y, t) - (rs * cos(d) - rc * cos(h) * sin(d))
        l1 = poly(e.l1, t) - zeta * e.tanF1
        l2 = poly(e.l2, t) - zeta * e.tanF2
        altitude = asin(sin(phi) * sin(d) + cos(phi) * cos(d) * cos(h)) / RAD
    }

    val m get() = hypot(u, v)
    val bitten get() = m < l1
    val covered get() = m < abs(l2)
    val up get() = altitude >= HORIZON

    /** What is under the horizon is not seen: the dark, or the ring, starts at sunrise and ends at sunset. */
    val dim get() = covered && up

    val sky: Sky
        get() {
            val s = (l1 + l2) / 2
            val k = (l1 - l2) / 2
            val z = atan2(u, v) - atan2(sin(h), tan(phi) * cos(d) - sin(d) * cos(h))
            val azimuth = atan2(sin(h), cos(h) * sin(phi) - tan(d) * cos(phi))
            return Sky(
                x = -sin(z) * m / s,
                y = cos(z) * m / s,
                moon = k / s,
                cover = coverage(s, k, m),
                altitude = altitude,
                azimuth = (azimuth / RAD + 540) % 360,
            )
        }
}
