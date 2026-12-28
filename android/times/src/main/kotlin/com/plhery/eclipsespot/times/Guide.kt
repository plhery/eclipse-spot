package com.plhery.eclipsespot.times

import java.time.Instant
import kotlin.math.abs

/** Said aloud. */
enum class Word { Off, On }

/**
 * Knows when to say that the glasses come off, and when they have to be on again, to somebody who may still be on the
 * way. It goes by where the phone is, never by the place that was chosen: a few kilometres on, the dark starts at
 * another second, or never.
 *
 * @param spot what happens at the chosen place, as long as nobody knows where the phone is.
 */
class Guide(private val spot: Local) {
    private var local: Local? = null
    private var seen: Instant? = null

    /** From when to when they are off, while they are. */
    var off: Span? = null
        private set

    /** Where the phone was at that moment, this happens. */
    fun saw(local: Local, at: Instant) {
        this.local = local
        seen = at
    }

    private fun age(now: Instant) = seen?.let { abs(now - it) } ?: Double.POSITIVE_INFINITY

    /**
     * What to say now, if anything. To be asked more than once a second: the phone may set its clock right at any time.
     *
     * @param loud whether it can be heard. If not, they stay on: nobody would hear either that they have to be on again.
     */
    fun tick(now: Instant, loud: Boolean = true): Word? {
        val was = off != null
        var next = local?.let(Glasses::off)?.takeIf { now in it }
        // Whoever stands in the dark with them off keeps them off, signal or not.
        if (!was && next != null && (!loud || age(now) > FRESH || next.end - now < LEAST)) next = null
        off = next
        if ((next != null) == was) return null
        return if (was) Word.On else Word.Off
    }

    /** Whether to look where the phone is: all the time in the last half hour, and before that every five minutes. */
    fun looks(now: Instant) = now > (local ?: spot).start - 1800.0 || age(now) > 300

    /**
     * Whether one can count on it: where the phone is they will come off, or are off already, it knows where that is,
     * and it stays awake until then.
     */
    fun ready(now: Instant): Boolean {
        if (off != null) return true
        val own = local ?: return false
        val next = Glasses.off(own) ?: return false
        // It has a minute to find the phone when it begins to look all the time.
        val seen = age(now) < if (now > own.start - 1740.0) 60 else 360
        return seen && awake(now) && next.seconds >= LEAST && now < next.end - LEAST
    }

    /** The screen stays on from ten minutes before the dark: a phone that sleeps says nothing. */
    fun awake(now: Instant) = listOf(spot, local ?: spot).any { now > it.start - 600.0 && now < it.end + 15.0 }

    /** Whether it knows where the phone is, or was. */
    val placed get() = local != null

    /** Nothing more to say. */
    fun done(now: Instant) = off == null && listOf(spot, local ?: spot).all { now > it.end + 120.0 }

    private companion object {
        /** For how many seconds one is still where one was seen. */
        const val FRESH = 30.0

        /** Nobody takes them off for less than this. */
        const val LEAST = 10.0
    }
}
