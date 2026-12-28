package com.plhery.eclipsespot.times

import java.time.Instant

private const val MINUTE = 60.0

/** Where the Sun stands from its first bite to the last, as far as it is above the horizon. */
class Trail(eclipse: Eclipse, from: Place, local: Local) {
    /** The Sun as it is then. */
    data class Stop(val at: Instant, val sky: Sky) {
        val bearing get() = Bearing(sky.azimuth, sky.altitude)
    }

    private val stop = { at: Instant -> Stop(at, eclipse.sky(from, at)) }

    /** All the way, a sixtieth at a time. */
    val line = (0..60).map { stop(local.first + (local.last - local.first) * it / 60) }.filter { it.isUp }.map { it.bearing }

    /** Its first bite, every twenty minutes, and the last one. */
    val stops = buildList {
        add(local.first)
        for (i in -9..9) {
            val at = local.middle + i * 20 * MINUTE
            if (i != 0 && at > local.first + 10 * MINUTE && at < local.last - 10 * MINUTE) add(at)
        }
        add(local.last)
    }.map(stop).filter { it.isUp }

    val best = stop(local.middle)

    /** Ten minutes before the best of it, and after. */
    val around = listOf(-10, 10).map { stop(local.middle + it * MINUTE).bearing }

    private val Stop.isUp get() = sky.altitude > -0.8
}
