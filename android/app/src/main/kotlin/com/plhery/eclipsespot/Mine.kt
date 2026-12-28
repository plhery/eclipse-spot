package com.plhery.eclipsespot

import android.content.SharedPreferences
import com.plhery.eclipsespot.times.DAY
import com.plhery.eclipsespot.times.minus
import java.time.Instant
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow

/**
 * The spots chosen, one for each eclipse, kept on the phone.
 *
 * @param hasLand whether what was looked at is on this phone: a new one has the spots, not their land.
 */
class Mine(
    private val kept: SharedPreferences,
    private val ringer: Ringer,
    private val now: () -> Instant,
    hasLand: Boolean,
) {
    private val spots = MutableStateFlow(kept.spots.mapValues { (_, spot) -> if (hasLand) spot else spot.copy(whole = false) })
    private val bells = MutableStateFlow(emptySet<String>())
    val all: StateFlow<Map<String, Spot>> get() = spots

    /** The eclipses it will ring for: those somebody wants it to, as long as the phone lets it. */
    val rings: StateFlow<Set<String>> get() = bells

    /** The one on the screen. On the day itself there is nothing else to see. */
    val shown = MutableStateFlow(
        all.value.values.firstOrNull {
            val local = it.local ?: return@firstOrNull false
            now() > local.first - DAY / 2 && now() < local.until
        }?.date,
    )

    /** Where the pages should go next. */
    val wanted = MutableStateFlow<String?>(null)

    /**
     * The one whose day comes first. Until it is over everywhere: the phone may be further along the path than the
     * spot.
     */
    fun next() = all.value.values.filter { it.eclipse?.isAhead(now()) == true }.minByOrNull { it.date }

    fun choose(spot: Spot) {
        keep(all.value + (spot.date to spot))
        shown.value = spot.date
        // Somewhere else it starts at another time.
        if (wants(spot.date)) ringer.on(spot)
        look()
    }
    fun remove(spot: Spot) {
        shown.value = null
        ring(spot, false)
        keep(all.value - spot.date)
    }

    /** Whether somebody wants to be woken for it. Only they change that: not the last bell, nor the phone. */
    fun wants(date: String) = date in kept.rings

    /** Somebody turns it on or off. Whether it will ring. */
    fun ring(spot: Spot, on: Boolean): Boolean {
        val will = on && ringer.on(spot)
        if (!will) ringer.off(spot)
        kept.rings = if (will) kept.rings + spot.date else kept.rings - spot.date
        look()
        return will
    }

    /**
     * Sets them once more: the phone was off, or its clock was wrong.
     *
     * @param all also those that are set already. While nobody knows the time they may be right, and better than now.
     */
    fun ringAgain(all: Boolean) {
        for (spot in spots.value.values) if (wants(spot.date)) ringer.on(spot, all)
        look()
    }
    private fun look() {
        bells.value = if (ringer.can) kept.rings else emptySet()
    }

    private fun keep(all: Map<String, Spot>) {
        spots.value = all
        kept.spots = all
    }
}
