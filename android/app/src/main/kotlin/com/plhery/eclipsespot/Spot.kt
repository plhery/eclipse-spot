package com.plhery.eclipsespot

import android.content.SharedPreferences
import android.net.Uri
import androidx.core.content.edit
import com.plhery.eclipsespot.times.Eclipse
import com.plhery.eclipsespot.times.Local
import com.plhery.eclipsespot.times.Place
import java.time.ZoneId
import java.time.ZoneOffset
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/** The site's own list, packed as it is. */
lateinit var coming: List<Eclipse>

internal val json = Json { ignoreUnknownKeys = true }

/** The spot somebody has chosen for an eclipse. */
@Serializable
data class Spot(
    val date: String,
    val lat: Double,
    val lon: Double,
    /** As the site calls it: "Playa de La Malagueta", and with its town and country. */
    val name: String,
    val place: String,
    /** Whose clocks are right there. */
    val zone: String,
    /** The site's answer: "You’ll see it." */
    val says: String,
    /** How long it is dark or a ring there, as the site says it: "1 min 55". */
    val lasts: String,
    /** All its land is on the phone. */
    val whole: Boolean,
) {
    val at get() = Place(lat, lon)
    val eclipse: Eclipse? get() = coming.firstOrNull { it.date == date }
    val local: Local? get() = eclipse?.local(at)
    val clocks: ZoneId get() = runCatching { ZoneId.of(zone) }.getOrDefault(ZoneOffset.UTC)

    /** Where the site shows it. */
    val page get() = "#$date/${plain(lat)},${plain(lon)}/${Uri.encode(name)}"
    private fun plain(degrees: Double) = degrees.toBigDecimal().toPlainString()
}

/** What the app remembers, and its widget reads too. */
var SharedPreferences.spots: Map<String, Spot>
    get() = getString("mine", null)?.let { runCatching { json.decodeFromString<Map<String, Spot>>(it) }.getOrNull() }.orEmpty()
    set(all) = edit { putString("mine", json.encodeToString(all)) }

/** The eclipses to ring for. */
var SharedPreferences.rings: Set<String>
    get() = getStringSet("rings", null).orEmpty().toSet()
    set(all) = edit { putStringSet("rings", all) }
