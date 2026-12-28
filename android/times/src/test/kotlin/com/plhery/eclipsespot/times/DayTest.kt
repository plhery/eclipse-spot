package com.plhery.eclipsespot.times

import java.time.Instant
import java.time.ZoneId
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class DayTest {
    private val malaga = on("2027-08-02").local(Place(36.7195, -4.4072))
    private val madrid = ZoneId.of("Europe/Madrid")
    private fun left(iso: String) = malaga.left(Instant.parse(iso), madrid)

    @Test fun `days are counted as people do`() {
        // Dark there at 10:45 on 2 August.
        assertEquals(Left.Days(219), left("2026-12-26T20:00:00Z"))
        // The evening of 30 July and the morning after are a day apart, however few the hours.
        assertEquals(Left.Days(3), left("2027-07-30T21:59:00Z"))
        assertEquals(Left.Days(2), left("2027-07-30T22:01:00Z"))
        assertEquals(Left.Days(1), left("2027-08-01T08:00:00Z"))
        assertEquals(Left.Hours(malaga.start), left("2027-08-01T09:00:00Z"))
        assertEquals(Left.Ending, malaga.left(malaga.start, madrid))
        assertEquals(Left.Over, malaga.left(malaga.last, madrid))
    }

    @Test fun `it changes when it says so`() {
        val nows = listOf("2026-12-26T20:00:00Z", "2027-07-29T12:00:00Z", "2027-08-01T08:00:00Z", "2027-08-02T06:00:00Z")
        for (now in nows.map(Instant::parse)) {
            val turns = malaga.turns(now, madrid, 7)
            assertTrue(turns == turns.sorted() && turns.all { it > now })
            (listOf(now) + turns).zip(turns) { from, to ->
                val before = malaga.left(from, madrid)
                assertEquals(before, malaga.left(to - 1.0, madrid))
                assertNotEquals(before, malaga.left(to, madrid))
            }
        }
    }
}
