package com.plhery.eclipsespot.times

import java.time.Duration
import java.time.Instant
import kotlin.math.roundToLong

// Moments are moved, and compared, in seconds and parts of them.
operator fun Instant.plus(seconds: Double): Instant = plusNanos((seconds * 1e9).roundToLong())
operator fun Instant.minus(seconds: Double): Instant = plus(-seconds)
operator fun Instant.minus(other: Instant): Double = Duration.between(other, this).toNanos() / 1e9

/** From one moment to another, without the two themselves. */
data class Span(val start: Instant, val end: Instant) {
    val seconds get() = end - start
    operator fun contains(now: Instant) = start < now && now < end
}
