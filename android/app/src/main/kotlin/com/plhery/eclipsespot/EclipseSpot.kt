package com.plhery.eclipsespot

import android.app.Activity
import android.app.Application
import android.content.Context
import android.content.SharedPreferences
import android.os.Bundle
import android.os.SystemClock
import androidx.core.content.edit
import com.plhery.eclipsespot.times.Agreed
import com.plhery.eclipsespot.times.Awake
import com.plhery.eclipsespot.times.Clock
import com.plhery.eclipsespot.times.Eclipse
import com.plhery.eclipsespot.times.Span
import com.plhery.eclipsespot.times.Today
import com.plhery.eclipsespot.times.Word
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.plus
import java.io.FileNotFoundException
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URI
import java.time.Instant
import java.util.concurrent.Executors
import kotlin.math.abs
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.flow.distinctUntilChangedBy
import kotlinx.coroutines.flow.drop
import kotlinx.coroutines.flow.dropWhile
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull

/** For how many seconds the alarm behind the voice waits for it. */
private const val PATIENCE = 4.0

val Context.app get() = applicationContext as EclipseSpot

private var SharedPreferences.agreed: Agreed?
    get() = if (contains("agreed")) Agreed(Instant.ofEpochMilli(getLong("agreed", 0)), getLong("running", 0) / 1e3) else null
    set(it) = edit {
        if (it == null) remove("agreed") else putLong("agreed", it.time.toEpochMilli()).putLong("running", (it.running * 1e3).toLong())
    }

/** What there is one of, on the screen or not: the clock, the spots, the alarms and the voice. */
class EclipseSpot : Application() {
    val scope = MainScope()
    lateinit var clock: Clock
        private set
    lateinit var ringer: Ringer
        private set
    lateinit var mine: Mine
        private set
    lateinit var shelf: Shelf
        private set
    lateinit var today: Today
        private set
    lateinit var walk: Walk
        private set
    val awake = Awake()
    lateinit var voice: Voice
        private set

    private val running = { SystemClock.elapsedRealtimeNanos() / 1e9 }
    private val opened = MutableStateFlow(false)

    /** How often it has learned what time it is: another eclipse may be the next one then. */
    private val asked = MutableStateFlow(0)

    /** Whether the app is on the screen. */
    val open: StateFlow<Boolean> get() = opened

    override fun onCreate() {
        super.onCreate()
        coming = assets.open("coming.json").use { Eclipse.all(it.readBytes().decodeToString()) }
        val kept = getSharedPreferences("mine", MODE_PRIVATE)
        // What another phone would get wrong: it stays out of the backup.
        val here = getSharedPreferences("here", MODE_PRIVATE)
        clock = Clock(
            phone = { Instant.now() + Tries.shift },
            running = running,
            server = ::serverTime,
            // Where the phone is, it only asks while it is on the screen.
            satellites = { if (open.value) walk.time()?.plus(Tries.shift) else null },
            agreed = here.agreed,
            keep = { here.agreed = it },
        )
        ringer = Ringer(this) { clock.now }

        val land = noBackupFilesDir.resolve("land")
        mine = Mine(kept, ringer, { clock.now }, hasLand = land.exists())
        val threads = Executors.newCachedThreadPool()
        val squares = Land(land, running, here.getInt("squares", 0), threads) { here.edit { putInt("squares", it) } }
        threads.execute {
            land.mkdirs()
            squares.tidy()
        }
        shelf = Shelf(::packed, squares, ::fetch, threads)

        voice = Voice(this)
        walk = Walk(this)
        today = Today(clock, running, walk, awake, open, { voice.speaks }, { voice.loud }, ::say)
        registerActivityLifecycleCallbacks(Watch())

        scope.launch {
            // Whatever is on the screen, and on it or not: what happens there then.
            combine(mine.all, open, asked) { _, _, _ -> mine.next() }.distinctUntilChangedBy { it?.run { date to at } }.collectLatest {
                val local = it?.local ?: return@collectLatest
                today.go(it.eclipse!!, local)
            }
        }
        // A step to the side moves its end by a few milliseconds.
        val off = today.off.dropWhile { it == null }.distinctUntilChanged { a, b -> a === b || a != null && b != null && abs(a.end - b.end) < 1 }
        scope.launch { off.collectLatest(::go) }
        scope.launch {
            open.collectLatest {
                if (!it) return@collectLatest
                if (mine.all.value.isNotEmpty()) voice.learn()
                // A new phone has the spots, not the alarms.
                mine.ringAgain(all = clock.sure)
                // While there is a line: on the day there may be none.
                while (!learn()) delay(30_000)
            }
        }
        scope.launch { mine.all.collect { if (it.isNotEmpty() && open.value) voice.learn() } }
        scope.launch { combine(mine.all, asked) { all, _ -> all }.drop(1).collect { Widget.draw(this@EclipseSpot) } }
    }

    /** Asks what time it is, and sets the alarms by it: the phone's own clock may be wrong. In less than ten seconds. */
    suspend fun learn(): Boolean {
        if (!clock.ask()) return false
        asked.update { it + 1 }
        mine.ringAgain(all = true)
        return true
    }

    private fun say(word: Word) = voice.say(word) {
        // Neither on the screen nor kept going, the app is mute.
        if (word == Word.On && (open.value || Keeper.on)) back(null)
    }

    /**
     * It rings if nobody has heard by then that the glasses have to be on: eight seconds before the light. Here, and by
     * the phone, should the app be gone.
     *
     * @param left for how many seconds they are off.
     */
    private fun back(left: Double?) {
        ringing?.cancel()
        val then = left?.plus(PATIENCE)
        ringer.back(then)
        ringing = then?.let {
            scope.launch {
                delay((it * 1000).toLong())
                ringBack()
            }
        }
    }
    private var ringing: Job? = null

    /** @return what still has to be done, if the phone may not ring. */
    fun ringBack(): Job? {
        ringing?.cancel()
        if (ringer.allowed) {
            ringer.ringBack(mine.next())
            return null
        }
        return scope.launch {
            // Behind others it is mute, unless it is kept going.
            if (!open.value && !Keeper.on) {
                Keeper.start(this@EclipseSpot, 0.0)
                withTimeoutOrNull(2000) { while (!Keeper.on) delay(50) }
            }
            voice.say(Word.On)
            delay(6000)
            if (today.off.value == null) Keeper.stop(this@EclipseSpot)
        }
    }

    /** While the glasses are off the phone may not stop the app, whatever else is opened. */
    private suspend fun go(off: Span?) {
        if (off == null) {
            back(0.0)
            if (Keeper.on) ringer.keepsOn()
            // Until it has been said that they have to be on.
            delay(6000)
            return Keeper.stop(this)
        }
        var set = Double.NEGATIVE_INFINITY
        while (true) {
            val left = off.end - clock.now
            // The clock may be set right in the dark.
            if (abs(running() + left - set) > 1) {
                set = running() + left
                back(left)
                Keeper.start(this, left)
            }
            delay(1000)
        }
    }

    /** What our server's clock says, in whole seconds. On its own: a line that hangs holds nobody who has given it up. */
    private suspend fun serverTime(): Instant = scope.async(Dispatchers.IO) {
        val said = connect("robots.txt", 3).run {
            requestMethod = "HEAD"
            try {
                responseCode
                date
            } catch (e: RuntimeException) {
                // Some phones' own library has faults. Nobody may stay without a word for that.
                throw IOException(e)
            } finally {
                disconnect()
            }
        }
        if (said == 0L) throw IOException("No date")
        Instant.ofEpochMilli(said) + Tries.shift
    }.await()
    private fun fetch(path: String, patience: Int): Answer = connect(path, patience).run {
        try {
            val status = responseCode
            val body = (if (status < 400) inputStream else errorStream)?.use { it.readBytes() } ?: ByteArray(0)
            Answer(status, contentType, body, half = getHeaderField("Cache-Control")?.contains("no-store") == true)
        } finally {
            disconnect()
        }
    }
    private fun connect(path: String, patience: Int): HttpURLConnection {
        if (Tries.noSignal) throw IOException("No signal")
        return (URI(Tries.SERVER + path).toURL().openConnection() as HttpURLConnection).apply {
            useCaches = false
            connectTimeout = patience * 1000
            readTimeout = patience * 1000
        }
    }
    private fun packed(name: String) = try {
        assets.open("site/$name")
    } catch (_: FileNotFoundException) {
        null
    }

    private inner class Watch : ActivityLifecycleCallbacks {
        private var shown = 0
        override fun onActivityStarted(activity: Activity) {
            shown++
            opened.value = true
        }
        override fun onActivityStopped(activity: Activity) {
            shown--
            opened.value = shown > 0
        }
        override fun onActivityCreated(activity: Activity, state: Bundle?) = Unit
        override fun onActivityResumed(activity: Activity) = Unit
        override fun onActivityPaused(activity: Activity) = Unit
        override fun onActivitySaveInstanceState(activity: Activity, state: Bundle) = Unit
        override fun onActivityDestroyed(activity: Activity) = Unit
    }
}
