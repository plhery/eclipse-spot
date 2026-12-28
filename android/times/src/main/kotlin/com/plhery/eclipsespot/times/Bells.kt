package com.plhery.eclipsespot.times

import java.time.Instant

/** Rings so many seconds before the best of it. */
data class Bell(val at: Instant, val before: Double)

/** Time to go, and time to look up. */
val BELLS = listOf(1800.0, 300.0)

/** Those still to come. */
fun Local.bells(now: Instant) =
    if (kind == Sight.None) emptyList() else BELLS.map { Bell(start - it, it) }.filter { it.at > now }

/**
 * The day before, at the same hour, the Sun stands almost where it will: whoever has it on the face then sees the
 * eclipse. Told in time to go there.
 */
data class Rehearsal(val at: Instant, val told: Instant)

fun Local.rehearsal(now: Instant): Rehearsal? {
    if (kind == Sight.None) return null
    val at = start - DAY
    return Rehearsal(at, told = at - 7200.0).takeIf { it.told > now }
}
