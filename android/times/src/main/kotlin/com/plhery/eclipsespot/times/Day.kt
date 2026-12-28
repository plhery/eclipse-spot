package com.plhery.eclipsespot.times

import java.time.Instant
import java.time.ZoneId
import java.time.temporal.ChronoUnit

/** How long until it is dark, or as dark as it gets. */
sealed interface Left {
    data class Days(val n: Int) : Left

    /** Under a day: count down to that moment. */
    data class Hours(val to: Instant) : Left

    /** Between the best of it and the last bite, or sunset. */
    data object Ending : Left
    data object Over : Left
}

const val DAY = 86400.0

/** As people count: from one day to another, wherever in them it is. */
fun Local.left(now: Instant, clocks: ZoneId): Left {
    if (now >= until && now >= start) return Left.Over
    if (now >= start) return Left.Ending
    if (start - now <= DAY) return Left.Hours(start)
    val days = ChronoUnit.DAYS.between(now.atZone(clocks).toLocalDate(), start.atZone(clocks).toLocalDate())
    return Left.Days(days.toInt())
}

/** Every moment from now on when that changes, for at most so many days. */
fun Local.turns(now: Instant, clocks: ZoneId, days: Int): List<Instant> {
    val today = now.atZone(clocks).toLocalDate()
    val nights = (1L..maxOf(1, days)).map { today.plusDays(it).atStartOfDay(clocks).toInstant() }
    val own = listOf(start - DAY, start, until)
    return (nights.filter { it < own[0] } + own).filter { it > now && it <= nights.last() }.sorted()
}

/** From half an hour before the first bite until the last, or until the Sun has set. */
fun Local.isOn(now: Instant) = now > from - 1800.0 && now < until
