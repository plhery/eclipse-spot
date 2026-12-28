package com.plhery.eclipsespot.times

import kotlin.math.PI
import kotlin.math.atan2

/** Seconds the mean goes back: once somebody has shown the Sun, the phone's own turning is the better half. */
private const val LONG = 6.0
private const val SHOWN = 60.0

/**
 * How the phone is held. Two things are told apart: its own turning, which is smooth but counted from any start, and
 * where magnetic north is in that, which is shaky and taken as the mean of a while. The site does the same in
 * src/compass.ts.
 */
class Compass {
    /** As it is held now, counted from its own start. */
    var own: Held? = null
        private set

    /** Where magnetic north is from there: degrees counter-clockwise. */
    var north: Double? = null
        private set

    /** Degrees the phone says it may be wrong by. */
    var doubt: Double? = null
        private set

    /** Somebody has set it by the Sun since. */
    var shown = false

    private var mass = 0.0
    private var last = 0.0

    /** It says how it turns, and not only where north is. */
    private var turning = false

    /** Nobody listened for a while, and the phone may now count from another start. */
    fun forget() {
        own = null
        north = null
        mass = 0.0
        turning = false
        shown = false
    }

    /** Its own turning. */
    fun turned(now: Held) {
        // From now on the compass only says where north is in this.
        if (!turning) {
            north = null
            mass = 0.0
        }
        turning = true
        own = now
    }

    /** The same, counted from magnetic north, [at] a time in seconds. */
    fun compass(now: Held, doubt: Double?, at: Double) {
        this.doubt = doubt
        val own = own
        if (own != null && turning) {
            var across = 0.0
            var along = 0.0
            for ((a, b) in listOf(own.right to now.right, own.top to now.top, own.face to now.face)) {
                across += a.north * b.west - a.west * b.north
                along += a.north * b.north + a.west * b.west
            }
            lean(atan2(across, along) * 180 / PI, at)
        } else {
            this.own = if (own == null) now else calm(own, now)
            north = 0.0
        }
    }

    private fun lean(to: Double, at: Double) {
        val some = (at - last).coerceIn(0.004, 0.1)
        last = at
        mass = minOf(mass + some, if (shown) SHOWN else LONG)
        north = north?.let { it + some / mass * turn(to - it) } ?: to
    }

    /** Without a smooth half, the shaky one is calmed. */
    private fun calm(old: Held, now: Held): Held {
        fun mix(a: Ray, b: Ray) = a + (b - a) * 0.15
        fun Ray.unit() = this * (1 / long)
        val top = mix(old.top, now.top).unit()
        val mixed = mix(old.face, now.face)
        val face = (mixed - top * (mixed * top)).unit()
        return Held(top cross face, top, face)
    }
}
