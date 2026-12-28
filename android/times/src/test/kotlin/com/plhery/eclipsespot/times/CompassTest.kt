package com.plhery.eclipsespot.times

import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The Android half of the site's own, in tests/compass.test.ts. */
class CompassTest {
    /** The same phone, for one that counts from [by] degrees elsewhere. */
    private fun Held.from(by: Double): Held {
        val a = Math.toRadians(by)
        fun Ray.on() = Ray(north * cos(a) - west * sin(a), north * sin(a) + west * cos(a), up)
        return Held(right.on(), top.on(), face.on())
    }
    private fun held(azimuth: Double, altitude: Double) = Held.towards(Bearing(azimuth, altitude))
    private fun Compass.tell(at: Double, azimuth: Double, altitude: Double, start: Double, wrong: Double = 0.0) {
        turned(held(azimuth, altitude).from(start))
        compass(held(azimuth + wrong, altitude), 10.0, at + 0.003)
    }

    /** How far it is off, for a camera that looks there. */
    private fun Compass.off(azimuth: Double, altitude: Double): Double {
        val said = Gaze(own!!, -north!!, 1.0, Point(0.0, 0.0)).bearing(Point(0.0, 0.0))
        assertEquals(altitude, said.altitude, 1e-6)
        return abs(turn(said.azimuth - azimuth))
    }

    @Test fun `north comes from the compass, the rest from the phone's own turning`() {
        val c = Compass()
        for (i in 0 until 200) c.tell(i / 60.0, 140 + i / 10.0, 10 + i / 4.0, start = 33.0)
        assertTrue(c.off(159.9, 59.75) < 0.001)
        assertEquals(10.0, c.doubt!!, 0.0)
    }

    @Test fun `it is calmer than what it hears`() {
        val c = Compass()
        for (i in 0 until 360) c.tell(i / 60.0, 300.0, 20.0, start = 5.0, wrong = 6 * sin(i / 1.5))
        assertTrue(c.off(300.0, 20.0) < 0.7)
    }

    @Test fun `without the smooth half, and when that comes late`() {
        val c = Compass()
        for (i in 0 until 120) c.compass(held(250.0, 10.0), null, i / 60.0)
        assertEquals(0.0, c.north!!, 0.0)
        assertNull(c.doubt)
        assertTrue(c.off(250.0, 10.0) < 0.1)
        for (i in 0 until 60) c.tell(2 + i / 60.0, 250.0, 10.0, start = 101.0)
        assertTrue(c.off(250.0, 10.0) < 0.1)
    }

    @Test fun `north is looked for again when nobody listened for a while`() {
        val c = Compass()
        for (i in 0 until 200) c.tell(i / 60.0, 140.0, 30.0, start = 33.0)
        c.shown = true
        c.forget()
        assertNull(c.north)
        for (i in 0 until 10) c.tell(60 + i / 60.0, 140.0, 30.0, start = 96.0)
        assertTrue(c.off(140.0, 30.0) < 0.001)
        assertFalse(c.shown)
    }

    @Test fun `once somebody has shown the Sun, a car that passes counts for little`() {
        val c = Compass()
        for (i in 0 until 600) c.tell(i / 60.0, 140.0, 30.0, start = 33.0)
        c.shown = true
        for (i in 0 until 3000) c.tell(10 + i / 60.0, 140.0, 30.0, start = 33.0)
        for (i in 0 until 120) c.tell(60 + i / 60.0, 140.0, 30.0, start = 33.0, wrong = 40.0)
        assertTrue(c.off(140.0, 30.0) < 2)
    }

    @Test fun `a phone without a compass has no north`() {
        val c = Compass()
        repeat(60) { c.turned(held(20.0, 10.0)) }
        assertNotNull(c.own)
        assertNull(c.north)
    }
}
