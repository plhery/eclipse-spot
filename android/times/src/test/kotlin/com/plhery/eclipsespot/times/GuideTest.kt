package com.plhery.eclipsespot.times

import java.time.Instant
import kotlin.math.abs
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private val eclipse = on("2027-08-02")
private val malaga = Place(36.7196, -4.4115)
private val cadiz = Place(36.5297, -6.2926)
private val sevilla = Place(37.3891, -5.9845)

/**
 * Two hours with the app open, a quarter of a second at a time: what it said, and when it really was.
 *
 * @param place where the phone is, if it can tell.
 * @param fast how far ahead of the time its clock is.
 * @param asleep when it is.
 */
private class Day(
    chosen: Place = malaga,
    truly: ((Instant) -> Place)? = null,
    fast: (Instant) -> Double = { 0.0 },
    asleep: (Instant) -> Boolean = { false },
    place: (Instant) -> Place?,
) {
    val words = mutableListOf<Pair<Word, Instant>>()

    /** For how many seconds they were off in the light, or less than so many seconds from it. */
    var hurt = 0.0

    init {
        val spot = eclipse.local(chosen)
        val guide = Guide(spot)
        var asked = Instant.EPOCH
        for (i in 0 until 4 * 7200) {
            val real = spot.start + (i / 4.0 - 5400)
            if (asleep(real)) continue
            val clock = real + fast(real)
            if (real - asked >= 1 && guide.looks(clock)) {
                place(real)?.let {
                    asked = real
                    guide.saw(eclipse.local(it), clock)
                }
            }
            guide.tick(clock)?.let { words += it to real }
            if (guide.off != null) {
                val there = truly?.invoke(real) ?: place(real) ?: chosen
                if (!listOf(-2.0, 0.0, 2.0).all { eclipse.isDark(there, real + it) }) hurt += 0.25
            }
            if (guide.done(clock)) break
        }
    }

    fun both(off: Instant? = null, on: Instant? = null, harm: Double = 0.0) {
        assertEquals(listOf(Word.Off, Word.On), words.map { it.first })
        assertTrue("$hurt", hurt <= harm)
        off?.let { assertEquals(0.0, words[0].second - it, 0.5) }
        on?.let { assertEquals(0.0, words[1].second - it, 0.5) }
    }
    fun silent() = assertEquals(emptyList<Any>(), words)
}

class GuideTest {
    private val there = eclipse.local(malaga)
    private val window = Glasses.off(there)!!

    @Test fun `whoever stays hears both`() = Day { malaga }.both(window.start, window.end)

    @Test fun `elsewhere by its own times`() {
        // Two minutes earlier than at the spot, and longer.
        val own = Glasses.off(eclipse.local(cadiz))!!
        Day { cadiz }.both(own.start, own.end)
    }

    @Test fun `out of the path nothing is said`() {
        Day { sevilla }.silent()
        // Gone from the path by train, however late one leaves.
        for (minutes in 5..60 step 5) {
            val leaves = there.start - minutes * 60.0
            val day = Day {
                val s = ((it - leaves) / 2400).coerceIn(0.0, 1.0)
                Place(malaga.lat + (38 - malaga.lat) * s, malaga.lon + (-4.6 - malaga.lon) * s)
            }
            assertEquals("$minutes", 0.0, day.hurt, 0.0)
        }
    }

    @Test fun `into the path at the last minute`() {
        Day { if (it < there.start - 60.0) sevilla else malaga }.both()
        // Even when it has begun.
        Day { if (it < there.start + 30.0) sevilla else malaga }.both()
        // But not for a few seconds.
        Day { if (it < window.end - 9.0) sevilla else malaga }.silent()
    }

    @Test fun `out of the path in the dark`() =
        Day { if (it < there.start + 40.0) malaga else sevilla }.both(harm = 1.5)

    @Test fun `a clock set right`() {
        // Three minutes before it, as soon as there is a signal.
        for (fast in listOf(40.0, -40.0, 150.0, -600.0)) {
            Day(fast = { if (it < there.start - 180.0) fast else 0.0 }) { malaga }.both(window.start, window.end)
        }
    }

    @Test fun `a clock set right in the dark`() {
        val day = Day(fast = { if (it < there.start + 20.0) -10.0 else 0.0 }) { malaga }
        assertEquals(Word.On, day.words.last().first)
        assertEquals(0.0, day.words.last().second - window.end, 0.5)
        assertEquals(0.0, day.hurt, 0.0)
    }

    @Test fun `without knowing where nothing is said`() {
        Day { null }.silent()
        // Last seen in the path, and then no more.
        Day(truly = { sevilla }) { if (it < there.start - 120.0) malaga else null }.silent()
        // Once they are off, it still says when they have to be on.
        Day { if (it < there.start + 20.0) malaga else null }.both()
    }

    @Test fun `a phone that sleeps`() {
        // Woken in the dark, it says how long is left; woken after it, that they have to be on.
        Day(asleep = { it > there.start - 300.0 && it < there.start + 40.0 }) { malaga }.both()
        Day(asleep = { it > there.start + 30.0 && it < there.end + 20.0 }) { malaga }.both(harm = 0.25)
    }

    @Test fun `never for a ring`() {
        val local = on("2027-02-06").local(Place(-31.3, -48.48))
        val guide = Guide(local)
        for (i in 0 until 1200) {
            val now = local.start + (i - 300.0)
            guide.saw(local, now)
            assertNull(guide.tick(now))
            assertFalse(guide.ready(now))
        }
    }

    @Test fun `the screen stays on`() {
        val own = eclipse.local(cadiz)
        val guide = Guide(there)
        guide.saw(own, there.start - 900.0)
        assertTrue(own.start < there.start)
        assertFalse(guide.awake(own.start - 700.0))
        var now = own.start - 590.0
        while (now < there.end + 10.0) {
            assertTrue(guide.awake(now))
            now += 5.0
        }
        assertFalse(guide.awake(there.end + 20.0))
        // It promises to tell only while it is awake for it.
        guide.saw(own, own.start - 701.0)
        assertFalse(guide.ready(own.start - 700.0))
        guide.saw(own, own.start - 1.0)
        assertTrue(guide.ready(own.start) && !guide.ready(own.end))
        // And only as long as it knows where the phone is.
        guide.saw(own, own.start - 400.0)
        assertTrue(guide.ready(own.start - 350.0) && !guide.ready(own.start - 330.0))
    }

    /** In and out of the path, no signal, a clock that jumps ahead: never off in the light, and never left without a word. */
    @Test fun `whatever happens`() {
        var seed = 20_270_802uL
        fun dice(): Double {
            seed = seed xor (seed shl 13)
            seed = seed xor (seed shr 7)
            seed = seed xor (seed shl 17)
            return (seed % 1_000_000uL).toDouble() / 1_000_000
        }
        val places = listOf(malaga, cadiz, sevilla, Place(36.9, -4.9), Place(36.01, -5.6))
        val locals = places.map(eclipse::local)
        repeat(300) {
            val guide = Guide(locals[(dice() * 5).toInt()])
            var at = (dice() * 5).toInt()
            var signal = true
            var last = Word.On
            var now = there.start - 900.0
            while (now < there.end + 400.0) {
                if (dice() < 0.002) at = (dice() * 5).toInt()
                if (dice() < 0.003) signal = !signal
                if (dice() < 0.001) now += dice() * 300
                if (signal && guide.looks(now)) guide.saw(locals[at], now)
                guide.tick(now)?.let {
                    assertNotEquals(last, it)
                    last = it
                }
                if (guide.off != null && signal) assertTrue(eclipse.isDark(places[at], now))
                now += 0.5
            }
            assertEquals(Word.On, last)
        }
    }
}
