package com.plhery.eclipsespot.times

import com.plhery.eclipsespot.times.Eyes.Bare
import com.plhery.eclipsespot.times.Eyes.Glasses as On
import com.plhery.eclipsespot.times.Eyes.Whatever
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class MomentsTest {
    private val malaga = on("2027-08-02").local(Place(36.7196, -4.4115))
    private val ring = on("2027-02-06").local(Place(-31.3, -48.48))
    private val edge = on("2026-08-12").local(Place(43.263, -2.935))
    private val part = on("2027-08-02").local(Place(37.3891, -5.9845))
    private val none = on("2027-08-02").local(Place(-33.87, 151.21))

    private fun seen(l: Local) = l.moments().map { it.what to it.eyes }

    @Test fun `what one sees that day`() {
        assertEquals(
            listOf(What.First to On, What.Dark to Bare, What.Light to On, What.Last to On),
            seen(malaga),
        )
        // They stay on at a ring, at the edge of the path and outside of it.
        assertEquals(listOf(What.First to On, What.Ring to On, What.Last to On), seen(ring))
        assertEquals(What.Most to On, seen(edge)[1])
        assertEquals(What.Most to On, seen(part)[1])
        assertEquals(emptyList<Any>(), seen(none))
        assertEquals(listOf(Keep.Total, Keep.Ring, Keep.Edge, Keep.None, Keep.None), listOf(malaga, ring, edge, part, none).map { it.keep })
    }

    @Test fun `nobody sees what happens under the horizon`() {
        // The Sun sets in the ring.
        assertEquals(listOf(What.First, What.Ring), seen(on("2028-01-26").local(Place(41.3874, 2.1686))).map { it.first })
        // And in the dark, east of the Balearic Islands: it does not get light again.
        val dusk = (0..40).flatMap { n -> (0..60).map { on("2026-08-12").local(Place(38 + n / 20.0, 3 + it / 15.0)) } }
            .filter { it.kind == Sight.Total && !it.edge && it.until < it.last }
        fun all(some: List<Local>) = some.map { l -> seen(l).map { it.first } }.toSet()
        val (night, light) = dusk.partition { it.end == it.until }
        assertEquals(setOf(listOf(What.First, What.Dark)), all(night))
        assertEquals(setOf(listOf(What.First, What.Dark, What.Light)), all(light))
    }

    @Test fun `bells before the best of it`() {
        val all = malaga.bells(malaga.start - DAY)
        assertEquals(listOf(-1800.0, -300.0), all.map { it.at - malaga.start })
        assertEquals(listOf(What.First, What.Bell, What.Bell, What.Dark), malaga.moments(all).take(4).map { it.what })
        assertEquals(Whatever, malaga.moments(all)[1].eyes)
        assertEquals(listOf(300.0), malaga.bells(malaga.start - 1000.0).map { it.before })
        assertEquals(emptyList<Any>(), malaga.bells(malaga.start))
        assertEquals(emptyList<Any>(), none.bells(malaga.start - DAY))
        // For a ring in its middle line, before the ring.
        assertEquals(-1800.0, ring.bells(ring.start - DAY)[0].at - ring.start, 0.0)
    }

    @Test fun `the day before one goes to look`() {
        val go = malaga.rehearsal(malaga.start - 3 * DAY)!!
        assertEquals(-DAY, go.at - malaga.start, 0.0)
        assertEquals(-7200.0, go.told - go.at, 0.0)
        assertNull(malaga.rehearsal(go.told))
        assertNull(none.rehearsal(malaga.start - 3 * DAY))
    }
}
