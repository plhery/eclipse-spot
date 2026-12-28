package com.plhery.eclipsespot.times

import java.io.IOException
import java.time.Instant
import java.time.temporal.ChronoUnit
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.TestScope
import kotlinx.coroutines.test.currentTime
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

private val eclipse = on("2027-08-02")
private val malaga = Place(36.7196, -4.4115)
private val sevilla = Place(37.3891, -5.9845)

/** A phone, where it is, and what it says: from forty minutes before the dark, unless told otherwise. */
@OptIn(ExperimentalCoroutinesApi::class)
private class Phone(private val test: TestScope, val spot: Local = eclipse.local(malaga), early: Double = 2400.0) {
    private val since = spot.start - early
    private val running = { test.currentTime / 1000.0 }

    /** The time it really is. */
    val real get() = since + running()
    var place: Place? = malaga
    var line = true

    /** How long an answer takes. */
    var slow = 0.1

    /** How many seconds ahead of the time its own clock is. */
    var fast = 0.0
    var agreed: Agreed? = null

    /** How far off the satellites are, if it hears them. */
    var above: Double? = null
    val clock by lazy {
        Clock({ real + fast }, running, {
            delay((slow * 500).toLong())
            if (!line) throw IOException("no line")
            real.truncatedTo(ChronoUnit.SECONDS).also { delay((slow * 500).toLong()) }
        }, { above?.let { real + it } }, agreed, { agreed = it })
    }
    var looks = 0
    val steps = object : Steps {
        private var last = 0.0
        override var on = false
        override fun next(): Step? {
            if (!on || running() - last < 1) return null
            last = running()
            looks++
            return place?.let { Step(it, 0.4) }
        }
    }
    val awake = Awake()
    val open = MutableStateFlow(true)
    var speaks = true
    var loud = true
    val words = mutableListOf<Pair<Word, Instant>>()
    val today by lazy { Today(clock, running, steps, awake, open, { speaks }, { loud }) { words += it to real } }

    /** Goes there: they are never off in the light, nor for whoever cannot be told that they have to be on. */
    fun go(): Job {
        val day = test.backgroundScope.launch { today.go(eclipse, spot) }
        test.backgroundScope.launch {
            while (true) {
                delay(125)
                if (today.off.value != null) {
                    assertTrue("$real", listOf(-2.0, 0.0, 2.0).all { eclipse.isDark(place ?: malaga, real + it) })
                }
            }
        }
        return day
    }
    suspend fun until(then: Instant) = delay(((then - real) * 1000).toLong())

    fun said(off: Instant, on: Instant) {
        assertEquals(listOf(Word.Off, Word.On), words.map { it.first })
        assertEquals(0.0, words[0].second - off, 1.0)
        assertEquals(0.0, words[1].second - on, 0.8)
    }
}

/** What the voice must never get wrong. */
class TodayTest {
    private val there = eclipse.local(malaga)
    private val window = Glasses.off(there)!!

    @Test fun `glasses are on again before the Sun is back`() {
        for (town in shadowed) runTest {
            val phone = Phone(this, eclipse.local(town.at)).apply { place = town.at }
            phone.go().join()
            assertEquals(town.name, listOf(Word.Off, Word.On), phone.words.map { it.first })
            assertTrue(town.name, phone.words[0].second > town.dark && phone.words[1].second + 4.0 < town.light)
        }
    }

    @Test fun `whoever has left the path keeps them on`() = runTest {
        val phone = Phone(this)
        val day = phone.go()
        phone.until(there.start - 90.0)
        assertTrue(phone.today.ready.value)
        phone.place = sevilla
        day.join()
        assertEquals(emptyList<Any>(), phone.words)
    }

    @Test fun `whoever comes into the path late hears it too`() = runTest {
        val phone = Phone(this).apply { place = sevilla }
        val day = phone.go()
        phone.until(there.start - 40.0)
        assertFalse(phone.today.ready.value)
        phone.place = malaga
        day.join()
        phone.said(window.start, window.end)
    }

    @Test fun `a clock set right in the last minutes`() {
        // Eight seconds in five days are few enough to believe it, until there is a line.
        for (wrong in listOf(8.0, -8.0, 40.0, -40.0, 300.0)) runTest {
            // It was right five days ago, and there has been no line since.
            val phone = Phone(this).apply { line = false; fast = wrong; agreed = Agreed(real - 5 * DAY, -5 * DAY) }
            val day = phone.go()
            phone.until(there.start - 180.0 - maxOf(0.0, wrong))
            phone.line = true
            day.join()
            phone.said(window.start, window.end)
        }
        // The phone finds it by itself.
        runTest {
            val phone = Phone(this).apply { line = false; fast = 40.0; agreed = Agreed(real - 5 * DAY, -5 * DAY) }
            val day = phone.go()
            phone.until(there.start - 180.0)
            phone.fast = 0.0
            day.join()
            phone.said(window.start, window.end)
        }
    }

    @Test fun `a clock set wrong at the worst moment, without a line`() {
        for (wrong in listOf(3600.0, -3600.0, 60.0, -60.0)) for (then in listOf(-20.0, 20.0)) runTest {
            val phone = Phone(this).apply { line = false; agreed = Agreed(real - DAY, -DAY) }
            phone.go()
            phone.until(there.start + then)
            phone.fast = wrong
            phone.until(there.end)
            phone.said(window.start, window.end)
        }
    }

    @Test fun `they stay on for whoever would not hear that they have to be on again`() = runTest {
        val phone = Phone(this).apply { loud = false }
        val day = phone.go()
        phone.until(there.start - 90.0)
        assertFalse(phone.today.ready.value)
        assertTrue(phone.today.mute.value)
        phone.until(there.start + 30.0)
        assertEquals(emptyList<Any>(), phone.words)
        // Turned up in the dark: for what is left of it. Down again, they still have to be on in time.
        phone.loud = true
        delay(1000)
        assertTrue(phone.today.ready.value)
        phone.loud = false
        day.join()
        phone.said(there.start + 30.0, window.end)
        assertFalse(phone.today.mute.value)
    }

    @Test fun `the screen stays on, whoever else needed it`() = runTest {
        val phone = Phone(this)
        val day = phone.go()
        phone.until(there.start - 660.0)
        assertFalse(phone.awake.on.value)
        // The camera is opened, and closed again.
        phone.awake.need("camera", true)
        phone.until(there.start - 300.0)
        phone.awake.need("camera", false)
        assertTrue(phone.awake.on.value)
        phone.until(there.end + 5.0)
        assertTrue(phone.awake.on.value)
        day.join()
        assertFalse(phone.awake.on.value)
    }

    @Test fun `behind another app nobody hears that they come off`() = runTest {
        val phone = Phone(this)
        val day = phone.go()
        phone.until(there.start - 30.0)
        phone.open.value = false
        phone.until(there.start - 20.0)
        assertFalse(phone.steps.on || phone.today.ready.value)
        phone.until(there.start + 30.0)
        assertEquals(emptyList<Any>(), phone.words)
        // Back in the dark: for what is left of it.
        phone.open.value = true
        day.join()
        phone.said(there.start + 30.0, window.end)
    }

    @Test fun `whoever has them off hears that they have to be on, whatever is open`() = runTest {
        val phone = Phone(this)
        phone.go()
        phone.until(there.start + 20.0)
        assertNotNull(phone.today.off.value)
        phone.open.value = false
        phone.place = null
        phone.line = false
        phone.until(there.end)
        phone.said(window.start, window.end)
        assertNull(phone.today.off.value)
    }

    @Test fun `whatever ends it, nobody is left without a word`() = runTest {
        val phone = Phone(this)
        val day = phone.go()
        phone.until(there.start + 20.0)
        day.cancel()
        phone.until(there.start + 21.0)
        phone.said(window.start, there.start + 20.0)
        assertFalse(phone.steps.on || phone.awake.on.value)
    }

    @Test fun `nothing is said by a clock that nobody has checked`() {
        runTest {
            val phone = Phone(this).apply { line = false }
            phone.go()
            phone.until(there.end + 60.0)
            assertEquals(emptyList<Any>(), phone.words)
        }
        runTest {
            val phone = Phone(this).apply { line = false; agreed = Agreed(real - 8 * DAY, -8 * DAY) }
            phone.go()
            phone.until(there.end + 60.0)
            assertEquals(emptyList<Any>(), phone.words)
        }
        // It was off in between, and its clock may have been set since.
        runTest {
            val phone = Phone(this).apply { line = false; fast = 120.0; agreed = Agreed(real - DAY, 50_000.0) }
            val day = phone.go()
            phone.until(there.start - 90.0)
            assertFalse(phone.today.ready.value)
            phone.until(there.start - 60.0)
            assertEquals(emptyList<Any>(), phone.words)
            // Until it hears the satellites.
            phone.above = 0.0
            day.join()
            phone.said(window.start, window.end)
        }
    }

    @Test fun `it promises only what it can do`() = runTest {
        val phone = Phone(this)
        phone.go()
        phone.until(there.start - 500.0)
        assertTrue(phone.today.ready.value)
        phone.speaks = false
        delay(1000)
        assertFalse(phone.today.ready.value)
        phone.speaks = true
        // It no longer knows where it is.
        phone.place = null
        phone.until(there.start - 420.0)
        assertFalse(phone.today.ready.value)
        phone.place = malaga
        delay(2000)
        assertTrue(phone.today.ready.value)
    }

    @Test fun `an hour fast, it still waits for the dark`() = runTest {
        val phone = Phone(this).apply { fast = 3600.0 }
        phone.go().join()
        phone.said(window.start, window.end)
    }

    @Test fun `hours fast and without a line, it does not think that it is over`() = runTest {
        val phone = Phone(this).apply { fast = 3 * 3600.0; line = false }
        val day = phone.go()
        phone.until(there.start - 120.0)
        assertTrue(day.isActive)
        phone.line = true
        day.join()
        phone.said(window.start, window.end)
    }

    @Test fun `without knowing where nothing is said`() = runTest {
        val phone = Phone(this).apply { place = null }
        phone.go()
        phone.until(there.end + 60.0)
        assertEquals(emptyList<Any>(), phone.words)
        assertFalse(phone.today.ready.value)
    }

    @Test fun `opened days before`() = runTest {
        val phone = Phone(this, early = 2 * DAY)
        val day = phone.go()
        phone.until(there.from - 1801.0)
        assertEquals(0, phone.looks)
        // Until the last half hour every five minutes will do.
        phone.until(there.start - 1801.0)
        assertTrue("${phone.looks}", phone.looks in 10..20)
        day.join()
        phone.said(window.start, window.end)
        assertTrue(phone.real < there.end + 130.0)
    }

    @Test fun `opened when it is over`() = runTest {
        val phone = Phone(this, early = -600.0)
        phone.go().join()
        assertTrue(phone.real < there.end + 610.0)
        assertEquals(emptyList<Any>(), phone.words)
    }
}

class ClockTest {
    @Test fun `a phone set wrong is told the time`() = runTest {
        val phone = Phone(this).apply { fast = 300.0 }
        assertFalse(phone.clock.sure)
        assertTrue(phone.clock.ask() && phone.clock.sure)
        assertEquals(0.0, phone.clock.now - phone.real, 0.6)
        // By then nobody can set it wrong any more.
        phone.fast = -900.0
        delay(3_600_000)
        assertEquals(0.0, phone.clock.now - phone.real, 0.6)
        assertNull(phone.agreed)
    }

    @Test fun `a right one is believed for a week`() = runTest {
        val phone = Phone(this).apply { fast = 0.7 }
        assertTrue(phone.clock.ask() && phone.clock.sure)
        // It counts more than whole seconds.
        assertEquals(0.7, phone.clock.now - phone.real, 0.001)
        assertNotNull(phone.agreed)
        phone.line = false
        delay(6 * 86_400_000L)
        assertFalse(phone.clock.ask())
        assertTrue(phone.clock.sure)
        delay(2 * 86_400_000L)
        assertFalse(phone.clock.sure)
    }

    @Test fun `one that somebody has set since is not`() = runTest {
        val phone = Phone(this)
        delay(20 * 3_600_000L)
        assertTrue(phone.clock.ask() && phone.clock.sure)
        phone.line = false
        // Every phone's clock is moved a little now and then, by the network.
        delay(2 * 86_400_000L)
        phone.fast = 3.0
        assertTrue(phone.clock.sure)
        assertEquals(3.0, phone.clock.now - phone.real, 0.001)
        for (set in listOf(3600.0, -3600.0, 60.0, -60.0)) {
            phone.fast = set
            assertFalse(phone.clock.sure)
            // It counts on from when it was.
            assertEquals(3.0, phone.clock.now - phone.real, 0.001)
        }
        // Until the server is asked.
        phone.line = true
        assertTrue(phone.clock.ask() && phone.clock.sure)
        assertEquals(0.0, phone.clock.now - phone.real, 0.6)
    }

    @Test fun `a phone that was off in between has to ask again`() {
        val then = Agreed(Instant.EPOCH, 50_000.0)
        assertTrue(then.holds(Instant.EPOCH + 2 * DAY, 50_000.0 + 2 * DAY))
        assertFalse(then.holds(Instant.EPOCH + 2 * DAY, 60.0))
        assertFalse(then.holds(Instant.EPOCH + 2 * DAY, 90_000.0))
        assertFalse(then.holds(Instant.EPOCH + 3600.0, 50_000.0))
    }

    @Test fun `without a line the satellites tell the time`() = runTest {
        val phone = Phone(this).apply { line = false; fast = 300.0 }
        assertFalse(phone.clock.ask() || phone.clock.sure)
        // Some receivers begin twenty years ago.
        phone.above = -7168 * DAY
        assertFalse(phone.clock.ask() || phone.clock.sure)
        phone.above = 0.0
        assertTrue(phone.clock.ask() && phone.clock.sure)
        assertEquals(0.0, phone.clock.now - phone.real, 0.001)
        // A phone that is right stays with its own.
        phone.fast = 0.3
        assertTrue(phone.clock.ask() && phone.clock.sure)
        assertEquals(0.3, phone.clock.now - phone.real, 0.001)
        assertNotNull(phone.agreed)
    }

    @Test fun `nor with one that hangs`() = runTest {
        val phone = Phone(this).apply { slow = 60.0; fast = 300.0; above = 0.0 }
        val from = phone.real
        assertTrue(phone.clock.ask() && phone.clock.sure)
        assertEquals(0.0, phone.clock.now - phone.real, 0.001)
        assertTrue(phone.real - from < 8)
    }

    @Test fun `an answer that took too long tells nothing`() = runTest {
        val phone = Phone(this).apply { fast = 300.0; slow = 9.0 }
        assertFalse(phone.clock.ask())
        assertFalse(phone.clock.sure)
        assertEquals(300.0, phone.clock.now - phone.real, 0.001)
    }
}
