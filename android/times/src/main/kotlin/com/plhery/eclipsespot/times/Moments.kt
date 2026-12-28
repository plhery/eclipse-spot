package com.plhery.eclipsespot.times

import java.time.Instant

/** One thing that happens that day, and what to wear from then on. */
data class Happening(val at: Instant, val what: What, val eyes: Eyes)

enum class What { First, Dark, Ring, Most, Light, Last, Bell }
enum class Eyes { Glasses, Bare, Whatever }

/** What one travels for. At the edge of the path nobody is sure of the dark, or of the ring. */
val Local.best
    get() = when {
        edge -> What.Most
        kind == Sight.Total -> What.Dark
        kind == Sight.Ring -> What.Ring
        else -> What.Most
    }

/** All that one sees, in its order. Nobody sees what happens under the horizon. */
fun Local.moments(bells: List<Bell> = emptyList()): List<Happening> {
    if (kind == Sight.None) return emptyList()
    val all = mutableListOf<Happening>()
    if (from == first) all += Happening(first, What.First, Eyes.Glasses)
    all += when (best) {
        What.Dark -> Happening(start, What.Dark, if (Glasses.off(this) == null) Eyes.Glasses else Eyes.Bare)
        What.Ring -> Happening(start, What.Ring, Eyes.Glasses)
        else -> Happening(middle, What.Most, Eyes.Glasses)
    }
    // Where the Sun sets in the dark it does not get light again.
    if (best == What.Dark && (end != until || until == last)) all += Happening(end, What.Light, Eyes.Glasses)
    if (until == last) all += Happening(last, What.Last, Eyes.Glasses)
    all += bells.map { Happening(it.at, What.Bell, Eyes.Whatever) }
    return all.sortedBy { it.at }
}

/** Which sentence about the glasses holds there. */
enum class Keep { Total, Edge, Ring, None }

val Local.keep
    get() = when (kind) {
        Sight.Total -> if (edge) Keep.Edge else Keep.Total
        Sight.Ring -> Keep.Ring
        else -> Keep.None
    }
