package com.plhery.eclipsespot.times

import java.time.Instant

/**
 * What to wear on one's eyes. They come off in full darkness and at no other time: never for a ring, never outside the
 * path.
 */
object Glasses {
    /** Seconds left after the dark begins, and before it ends. Our end is up to six seconds late: the Moon has valleys. */
    const val EARLY = 5.0
    const val LATE = 12.0

    /**
     * From when to when they may be off, if ever: not at a ring, nor at the edge of the path, where nobody is sure of
     * the dark.
     */
    fun off(local: Local): Span? {
        if (local.kind != Sight.Total || local.edge || local.dark <= EARLY + LATE) return null
        val start = local.start + EARLY
        return Span(start, start + (local.dark - EARLY - LATE))
    }

    fun mayBeOff(at: Instant, local: Local) = off(local)?.contains(at) ?: false
}
