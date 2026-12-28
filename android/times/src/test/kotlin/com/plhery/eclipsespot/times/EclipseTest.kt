package com.plhery.eclipsespot.times

import java.io.File
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneOffset
import kotlin.math.abs
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.double
import kotlinx.serialization.json.jsonArray
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** The site's own files: nothing is copied. */
internal fun file(path: String) = File(System.getProperty("repo"), path).readText()
internal val json = Json { ignoreUnknownKeys = true }
internal val eclipses = Eclipse.all(file("src/data/coming.json"))
internal fun on(date: String) = eclipses.first { it.date == date }
private fun apart(a: Double, b: Double) = abs((a - b + 540) % 360 - 180)
private fun utc(time: String) = LocalDateTime.parse(time).toInstant(ZoneOffset.UTC)

class EclipseTest {
    @Serializable
    private class Same(
        val date: String,
        val lat: Double,
        val lon: Double,
        val kind: String,
        val edge: Boolean,
        val cover: Double,
        val dark: Double,
        val times: List<Double>,
        val sun: List<Double>,
        val early: List<Double>,
    )

    @Test fun `the same as the site`() {
        val rows = json.decodeFromString<List<Same>>(file("ios/EclipseTimes/Tests/EclipseTimesTests/same.json"))
        assertEquals(eclipses.size * 9 + 2, rows.size)
        for (r in rows) {
            val at = Place(r.lat, r.lon)
            val e = on(r.date)
            val l = e.local(at)
            val what = "${r.date} ${r.lat},${r.lon}"
            assertEquals(what, r.kind, l.kind.name.lowercase())
            assertEquals(what, r.edge, l.edge)
            assertEquals(what, r.cover, l.cover, 1e-5)
            assertEquals(what, r.dark, l.dark, 0.01)
            listOf(l.first, l.start, l.middle, l.end, l.last).zip(r.times) { ours, theirs ->
                assertEquals(what, theirs, ours - Instant.EPOCH, 0.05)
            }
            assertEquals(what, r.sun[0], l.sky.altitude, 0.001)
            assertTrue(what, apart(l.sky.azimuth, r.sun[1]) < 0.001)
            val s = e.sky(at, Instant.EPOCH + (r.times[0] + 600))
            listOf(s.x, s.y, s.moon, s.cover, s.altitude).zip(r.early) { ours, theirs ->
                assertEquals(what, theirs, ours, 0.001)
            }
            assertTrue(what, apart(s.azimuth, r.early[5]) < 0.001)
            // What is under the horizon is not seen.
            assertTrue(what, l.first <= l.from && l.from <= l.start && l.end <= l.until && l.until <= l.last)
            if (l.cover > 0) {
                for ((seen, all) in listOf(l.from to l.first, l.until to l.last)) {
                    val altitude = e.sky(at, seen).altitude
                    assertTrue(what, if (seen == all) altitude > -0.81 else abs(altitude + 0.8) < 0.01)
                }
            }
        }
    }

    @Test fun `it ends at sunset`() {
        val ibadan = on("2027-02-06").local(Place(7.3775, 3.947))
        assertEquals(Sight.Ring, ibadan.kind)
        assertTrue(ibadan.dark > 60 && ibadan.dark < 180)
        assertTrue(ibadan.end == ibadan.until && ibadan.until < ibadan.last)
    }

    @Serializable private class Table(val deltaT: Double, val rows: List<JsonArray>)

    @Test fun `the middle of the path, by NASA`() {
        for ((date, table) in json.decodeFromString<Map<String, Table>>(file("tests/nasa.json"))) {
            // NASA guessed long ago how much the Earth would slow down: compare with that guess.
            val eclipse = on(date).with(table.deltaT)
            for (r in table.rows) {
                val time = LocalDate.parse(date).atTime(LocalTime.parse(r[0].jsonPrimitive.content))
                val what = "$date ${r[0]}"
                fun number(i: Int) = r[i].jsonPrimitive.double
                val l = eclipse.local(Place(number(5), number(6)))
                val late = l.middle - time.toInstant(ZoneOffset.UTC)
                assertEquals(what, 0.0, (late + 1.5 * DAY) % DAY - DAY / 2, 1.5)
                assertEquals(what, number(8), l.dark, 0.3)
                assertEquals(what, number(7), l.sky.altitude, 0.6)
            }
        }
    }

    @Serializable
    private class Town(
        val name: String,
        val lat: Double,
        val lon: Double,
        val cover: Double,
        val events: JsonObject,
    )

    @Test fun `towns, by the Paris Observatory`() {
        for ((date, towns) in json.decodeFromString<Map<String, List<Town>>>(file("tests/imcce.json"))) {
            // They follow the Moon's mountains, we take it for round. Past 2035 the two guesses about the Earth part.
            val far = date.take(4).toInt() > 2035
            for (t in towns) {
                val l = on(date).local(Place(t.lat, t.lon))
                val what = "$date ${t.name}"
                fun check(ours: Instant, name: String, most: Double) {
                    val cell = (t.events[name] as? JsonArray)?.get(0) as? JsonPrimitive ?: return
                    assertEquals("$what $name", 0.0, ours - utc(cell.content), most)
                }
                assertEquals(what, t.cover, l.cover * 100, 0.4)
                assertEquals(what, "U1" in t.events, l.dark > 0)
                check(l.middle, "greatest", if (far) 8.0 else 4.0)
                check(l.first, "P1", if (far) 8.0 else 4.0)
                check(l.start, "U1", if (far) 13.0 else 9.0)
                check(l.end, "U4", if (far) 13.0 else 9.0)
            }
        }
    }
}

/** Where it gets dark on 2 August 2027, and from when to when, by the Paris Observatory. */
internal class Shadowed(val name: String, val at: Place, val dark: Instant, val light: Instant)

internal val shadowed: List<Shadowed> by lazy {
    fun rows(json: JsonElement) = json.jsonArray.map { it.jsonObject }
    fun JsonObject.text(name: String) = getValue(name).jsonPrimitive.content
    fun JsonObject.town(dark: String, light: String) =
        Shadowed(text("name"), Place(text("lat").toDouble(), text("lon").toDouble()), utc(dark), utc(light))
    val more = rows(json.parseToJsonElement(file("tests/imcce-more.json"))).map { it.town(it.text("U1"), it.text("U4")) }
    val days = json.parseToJsonElement(file("tests/imcce.json")).jsonObject
    val towns = rows(days.getValue("2027-08-02")).mapNotNull { t ->
        fun time(name: String) = (t.getValue("events").jsonObject[name] as? JsonArray)?.get(0)?.jsonPrimitive?.content
        t.town(time("U1") ?: return@mapNotNull null, time("U4") ?: return@mapNotNull null)
    }
    (more + towns).also { check(more.size == 9 && it.size > 15) }
}

class GlassesTest {
    private val at = Place(36.4234, -5.1472)
    private val estepona = on("2027-08-02").local(at)

    @Test fun `off only while it is fully dark`() {
        val e = on("2027-08-02")
        var off = 0
        for (half in -8000..10000) {
            val now = estepona.middle + half / 2.0
            if (!Glasses.mayBeOff(now, estepona)) continue
            off++
            // And still for the five seconds before and after.
            for (by in listOf(-4.9, 0.0, 4.9)) assertTrue(e.isDark(at, now + by))
        }
        assertEquals(estepona.dark - 17, off / 2.0, 1.0)
    }

    /** The Paris Observatory knows the Moon's valleys: the Sun may be back six seconds before our end. */
    @Test fun `on again before the Sun is back`() {
        for (t in shadowed) {
            val off = Glasses.off(on("2027-08-02").local(t.at))!!
            assertTrue(t.name, off.start > t.dark && off.end + 5.0 <= t.light)
        }
    }

    @Test fun `never off anywhere else`() {
        val never = listOf(
            // A ring, on its middle line.
            on("2027-02-06").local(Place(-31.3, -48.48)),
            // The edge of the path, half a minute of dark that nobody is sure of.
            on("2026-08-12").local(Place(43.263, -2.935)),
            // Nearly all of it, and none.
            on("2027-08-02").local(Place(37.3891, -5.9845)),
            on("2027-08-02").local(Place(-33.87, 151.21)),
        )
        assertEquals(listOf(Sight.Ring, Sight.Total, Sight.Partial, Sight.None), never.map { it.kind })
        for (l in never) {
            assertNull(Glasses.off(l))
            assertFalse(Glasses.mayBeOff(l.middle, l))
        }
    }
}
