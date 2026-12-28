package com.plhery.eclipsespot

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.Manifest.permission.ACCESS_FINE_LOCATION
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.location.LocationRequest
import android.os.SystemClock
import com.plhery.eclipsespot.times.Place
import com.plhery.eclipsespot.times.Step
import com.plhery.eclipsespot.times.Steps
import com.plhery.eclipsespot.times.plus
import java.time.Instant
import kotlinx.coroutines.channels.awaitClose
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.callbackFlow
import kotlinx.coroutines.flow.firstOrNull
import kotlinx.coroutines.withTimeoutOrNull

/** For how many seconds that is old. */
private val Location.age get() = (SystemClock.elapsedRealtimeNanos() - elapsedRealtimeNanos) / 1e9

/** Where the phone is, every second while it is on: one that lies still says so too. */
class Walk(private val context: Context) : Steps {
    private val manager = context.getSystemService(LocationManager::class.java)
    private var last: Location? = null
    private var since = 0L
    private val looks = MutableStateFlow(false)

    /** It looks, or would if it might: the screen asks for that. */
    val wants: StateFlow<Boolean> get() = looks

    private fun may(what: String) = context.checkSelfPermission(what) == PERMISSION_GRANTED
    /** To the metre, and not only to the town. */
    val precise get() = may(ACCESS_FINE_LOCATION)
    val allowed get() = precise || may(ACCESS_COARSE_LOCATION)

    private val listener = LocationListener { place ->
        since = SystemClock.elapsedRealtime()
        // It may begin with where the phone was yesterday, or with a guess.
        if (place.age < 10 && place.hasAccuracy() && place.accuracy < 300) {
            last = place
            found = true
        }
    }
    /** Whether it has found the phone since it was started. Far from any signal the first time takes a minute. */
    private var found = false
    private var running = false
    private var roughly = false

    override var on = false
        set(value) {
            field = value
            looks.value = value
            if (value && allowed) start() else stop()
        }

    @SuppressLint("MissingPermission")
    private fun start() {
        // It has fallen silent, or may say more now: once more.
        val patience = if (found) 10_000 else 90_000
        if (running && (SystemClock.elapsedRealtime() - since > patience || roughly == precise)) stop()
        if (running) return
        running = true
        roughly = !precise
        found = false
        since = SystemClock.elapsedRealtime()
        manager.requestLocationUpdates(source ?: return, EVERY_SECOND, context.mainExecutor, listener)
    }
    private fun stop() {
        if (running) manager.removeUpdates(listener)
        running = false
    }

    /** What time it is by the satellites, if the phone has heard them within the hour. They come with their own clock. */
    @SuppressLint("MissingPermission")
    fun time(): Instant? {
        if (!precise || !manager.hasProvider(LocationManager.GPS_PROVIDER)) return null
        val place = manager.getLastKnownLocation(LocationManager.GPS_PROVIDER)?.takeIf { it.age < 3600 && !it.isMock } ?: return null
        return Instant.ofEpochMilli(place.time) + place.age
    }

    override fun next(): Step? = last?.let { Step(Place(it.latitude, it.longitude), it.age) }.also { last = null }

    private val source
        get() = listOf(LocationManager.FUSED_PROVIDER, LocationManager.GPS_PROVIDER).firstOrNull(manager::hasProvider)

    @SuppressLint("MissingPermission")
    private fun places(): Flow<Location> = callbackFlow {
        val listener = LocationListener { trySend(it) }
        source?.let { manager.requestLocationUpdates(it, EVERY_SECOND, context.mainExecutor, listener) } ?: close()
        awaitClose { manager.removeUpdates(listener) }
    }

    /** Where the phone is, as well as it can tell within a few seconds. Nothing if it cannot say. */
    suspend fun here(): Location? {
        if (!allowed || !manager.isLocationEnabled) return null
        // Sometimes it begins with where the phone was yesterday.
        var best = withTimeoutOrNull(60_000) { places().firstOrNull { it.age < 120 } } ?: return null
        // The first one is often a guess: a few seconds make it better.
        if (best.accuracy >= 20) {
            withTimeoutOrNull(4_000) {
                places().firstOrNull {
                    if (it.accuracy < best.accuracy) best = it
                    best.accuracy < 20
                }
            }
        }
        return best
    }

    private companion object {
        val EVERY_SECOND = LocationRequest.Builder(1000).setQuality(LocationRequest.QUALITY_HIGH_ACCURACY).build()
    }
}
