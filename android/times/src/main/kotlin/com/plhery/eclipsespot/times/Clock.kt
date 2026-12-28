package com.plhery.eclipsespot.times

import java.io.IOException
import java.time.Instant
import kotlin.math.abs
import kotlinx.coroutines.withTimeoutOrNull

/** When the phone's own clock was last found to be right, and how many seconds the phone had been on by then. */
data class Agreed(val time: Instant, val running: Double) {
    /**
     * Whether it still is, for a week: without any line a phone may lose a second or two a day. Somebody may have set
     * it by hand since, as travellers do: then not as much time has passed on it as on the phone itself. If the phone
     * was off in between, nobody can tell: it has to be asked again.
     */
    fun holds(now: Instant, running: Double): Boolean {
        val passed = now - time
        val on = running - this.running
        return abs(passed) < 7 * DAY && abs(passed - on) < 2 + abs(on) / 50_000
    }
}

/**
 * What time it is. Some set their phone five minutes fast, not to miss a train.
 *
 * @param phone its own clock.
 * @param running seconds since the phone was started, that nobody sets, and that go on while it sleeps.
 * @param server what our server's clock says, in whole seconds. Throws without a line.
 * @param satellites what they say, if the phone has heard them lately.
 * @param agreed as [keep] kept it.
 */
class Clock(
    private val phone: () -> Instant,
    private val running: () -> Double,
    private val server: suspend () -> Instant,
    private val satellites: () -> Instant? = { null },
    private var agreed: Agreed? = null,
    private val keep: (Agreed?) -> Unit = {},
) {
    private class Told(val time: Instant, val at: Double)

    /** The right time, and when it was that, if the phone was wrong. */
    private var told: Told? = null

    /** When it was last sure of the phone's own clock. */
    private var last: Told? = null
    private fun Told.now() = time + (running() - at)

    /** Somebody may set the phone's clock at any moment, also in the dark: then it counts on from what it knew. */
    val now: Instant
        get() {
            told?.let { return it.now() }
            return if (sure) phone().also { last = Told(it, running()) } else last?.now() ?: phone()
        }

    /**
     * Whether it is that time: our server or the satellites said so, now or in the last days. If not, nobody hears
     * that the glasses may come off.
     */
    val sure get() = told != null || agreed?.holds(phone(), running()) ?: false

    /** Asks our server, and without a line, or with one that hangs, the satellites. False if neither says. */
    suspend fun ask() = withTimeoutOrNull(5000) { askServer() } ?: askUp()
    private suspend fun askServer(): Boolean? {
        // The first answer often takes too long to tell the time by. Then there is a line, and the next one is quicker.
        repeat(3) {
            val from = running()
            val second = try {
                server()
            } catch (_: IOException) {
                return null
            }
            val took = running() - from
            // It counts whole seconds.
            if (took <= 2) return compare(second + 0.5, from + took / 2)
        }
        return null
    }

    /** Some receivers begin years ago. */
    private fun askUp(): Boolean {
        val time = satellites()?.takeIf { abs(it - phone()) < 2 * DAY } ?: return false
        return compare(time, running())
    }

    /** It was [time] at that moment. A phone that is right to the second or two is better than that. */
    private fun compare(time: Instant, at: Double): Boolean {
        val right = abs(time + (running() - at) - phone()) < 2
        told = if (right) null else Told(time, at)
        agreed = if (right) Agreed(phone(), running()) else null
        keep(agreed)
        return true
    }
}
