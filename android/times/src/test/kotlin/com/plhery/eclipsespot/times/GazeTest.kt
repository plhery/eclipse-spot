package com.plhery.eclipsespot.times

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.tan
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The same as the site's own, in tests/gaze.test.ts. */
class GazeTest {
    /** Held upright and looked through to the south: its right is west, its top is up, and the face is north of it. */
    private val south = Gaze(Held(Ray(0.0, 1.0, 0.0), Ray(0.0, 0.0, 1.0), Ray(1.0, 0.0, 0.0)), 0.0, 1000.0, Point(200.0, 400.0))
    private val ten = 1000 * tan(Math.PI / 18)

    private fun assertAt(x: Double, y: Double, p: Point?) {
        assertNotNull(p)
        assertEquals(x, p!!.x, 1e-6)
        assertEquals(y, p.y, 1e-6)
    }

    @Test fun `the Sun of any day is the Sun of the eclipse`() {
        val places = listOf(Place(36.7, -4.4), Place(-33.9, 18.4), Place(64.1, -21.9), Place(1.3, 103.8))
        for (e in eclipses) for (at in places) for (hour in -2..2) {
            val time = e.local(Place(0.0, 0.0)).middle + hour * 3600.0
            val easy = sun(at, time)
            val exact = e.sky(at, time)
            assertEquals(exact.altitude, easy.altitude, 0.05)
            // Overhead every way is north.
            assertEquals(0.0, turn(easy.azimuth - exact.azimuth) * cos(Math.toRadians(exact.altitude)), 0.05)
        }
    }

    @Test fun `what is where on the screen`() {
        assertAt(200.0, 400.0, south.point(Bearing(180.0, 0.0)))
        assertAt(200 + ten, 400.0, south.point(Bearing(190.0, 0.0)))
        assertAt(200.0, 400 - ten, south.point(Bearing(180.0, 10.0)))
        assertNull(south.point(Bearing(0.0, 10.0)))
        // Behind and to the left, as east is for whoever looks south.
        assertTrue(south.way(Bearing(80.0, 0.0)) < 0)
        assertTrue(south.way(Bearing(280.0, 0.0)) > 0)
    }

    @Test fun `there and back`() {
        val gaze = south.copy(held = Held.towards(Bearing(63.0, 34.0)), off = 12.0)
        for ((x, y) in listOf(200.0 to 400.0, 0.0 to 0.0, 390.0 to 800.0, -50.0 to 300.0)) {
            assertAt(x, y, gaze.point(gaze.bearing(Point(x, y))))
        }
    }

    @Test fun `the compass is set by the Sun, but not by a lamp`() {
        val real = Bearing(172.0, 20.0)
        // The compass is 9 degrees off: the Sun shows elsewhere than where it would be drawn.
        val shown = south.copy(off = 9.0).point(real)!!
        assertTrue(abs(south.point(real)!!.x - shown.x) > 100)
        assertEquals(9.0, south.wrongBy(real, shown)!!, 1e-6)
        // Once more, with what is known by now.
        assertEquals(9.0, south.copy(off = 9.0).wrongBy(real, shown, already = 9.0)!!, 1e-6)
        assertNull(south.wrongBy(real, Point(200.0, 400.0)))
        // And no compass is wrong by a quarter.
        assertNull(south.copy(off = 100.0).wrongBy(real, shown))
    }

    @Test fun `on its side`() {
        val there = Bearing(137.0, 41.0)
        val upright = Held.towards(there)
        // Turned to the right by a quarter, it looks at the same thing: the screen's right is the phone's own top.
        val ways = listOf(upright, upright.run { Held(-top, right, face) }, upright.run { Held(-right, -top, face) }, upright.run { Held(top, -right, face) })
        for ((quarters, own) in ways.withIndex()) {
            val gaze = Gaze(own.turned(quarters), 0.0, 800.0, Point(200.0, 400.0))
            assertAt(200.0, 400.0, gaze.point(there))
            assertTrue(gaze.point(Bearing(137.0, 46.0))!!.y < 340)
            assertTrue(gaze.point(Bearing(142.0, 41.0))!!.x > 240)
        }
    }

    @Test fun `what Android says of a phone`() {
        // Flat on a table with its top to the north: its own three are east, north and up.
        val flat = Held.of(floatArrayOf(1f, 0f, 0f, 0f, 1f, 0f, 0f, 0f, 1f))
        assertEquals(-90.0, south.copy(held = flat).bearing(south.middle).altitude, 1e-6)
        // Stood up from there, the camera looks north: its top is up, and its face to the south.
        val up = Held.of(floatArrayOf(1f, 0f, 0f, 0f, 0f, -1f, 0f, 1f, 0f))
        val ahead = south.copy(held = up).bearing(south.middle)
        assertEquals(0.0, ahead.altitude, 1e-6)
        assertEquals(0.0, turn(ahead.azimuth), 1e-6)
        // Its right is east then.
        assertEquals(90.0, up.right.bearing.azimuth, 1e-6)
    }

    @Test fun `the Sun's way ends at the horizon`() {
        val malaga = Place(36.72, -4.42)
        val all = Trail(on("2027-08-02"), malaga, on("2027-08-02").local(malaga))
        assertEquals(61, all.line.size)
        assertEquals(on("2027-08-02").local(malaga).first, all.stops.first().at)
        assertEquals(on("2027-08-02").local(malaga).last, all.stops.last().at)
        assertTrue(all.stops.size in 7..9)
        // It climbs from the east.
        assertTrue(all.around[0].altitude < all.best.bearing.altitude && all.best.bearing.altitude < all.around[1].altitude)
        // The Sun rises with a bite already gone from it, a long way west.
        val azores = Place(33.0, -40.0)
        val some = Trail(on("2027-08-02"), azores, on("2027-08-02").local(azores))
        assertTrue(some.line.size in 1..60)
        assertTrue((some.line + some.stops.map { it.bearing }).all { it.altitude > -0.8 })
    }
}
