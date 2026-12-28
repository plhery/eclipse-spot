package com.plhery.eclipsespot.times

import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch

/** Where the phone is, as long as it is asked to look. */
interface Steps {
    var on: Boolean

    /** The newest place, once, if it is good enough to take one's glasses off, and for how many seconds it is old. */
    fun next(): Step?
}

data class Step(val at: Place, val age: Double)

/** Who needs the screen to stay on. One that no longer does takes it from nobody else. */
class Awake {
    private val by = mutableSetOf<String>()
    private val any = MutableStateFlow(false)
    val on: StateFlow<Boolean> get() = any

    fun need(who: String, does: Boolean) {
        if (does) by += who else by -= who
        any.value = by.isNotEmpty()
    }
}

/**
 * Says when the glasses come off and when they have to be on again, by where the phone really is.
 *
 * @param open whether the app is on the screen. Behind another one, or locked, a phone stops an app whenever it likes:
 * then nobody hears that the glasses come off.
 * @param speaks whether this phone can say it: then one can count on it.
 * @param loud whether anybody would hear it.
 * @param say aloud.
 */
class Today(
    private val clock: Clock,
    private val running: () -> Double,
    private val steps: Steps,
    private val awake: Awake,
    private val open: StateFlow<Boolean>,
    private val speaks: () -> Boolean = { true },
    private val loud: () -> Boolean = { true },
    private val say: (Word) -> Unit,
) {
    private val bare = MutableStateFlow<Span?>(null)
    private val sure = MutableStateFlow(false)
    private val hushed = MutableStateFlow(false)

    /** From when to when they are off, while they are. Until it is over the app has to go on, open or not. */
    val off: StateFlow<Span?> get() = bare

    /** It will say so, as long as the app stays open. */
    val ready: StateFlow<Boolean> get() = sure

    /** It would, with the sound turned up. */
    val mute: StateFlow<Boolean> get() = hushed

    /** Until it is over. */
    suspend fun go(eclipse: Eclipse, spot: Local) = coroutineScope {
        do {
            open.first { it }
            // In steps: the clock may be set right in between.
            val early = clock.now < spot.from - 1800.0
            if (early) delay(5000)
        } while (early)
        // By a clock that is an hour fast it would be over already.
        if (!clock.sure) clock.ask()
        val guide = Guide(spot)
        val begun = running()
        val asking = launch {
            var answered = Double.NEGATIVE_INFINITY
            while (true) {
                open.first { it }
                // An answer is good for ten minutes, unless somebody sets the phone's clock.
                if ((!clock.sure || running() - answered > 600) && clock.ask()) answered = running()
                delay(30_000)
            }
        }
        try {
            while (true) {
                val now = clock.now
                val here = open.value
                steps.on = here && guide.looks(now)
                if (here && clock.sure) steps.next()?.let { guide.saw(eclipse.local(it.at), now - it.age) }
                val loud = loud()
                val word = if (here || guide.off != null) guide.tick(now, loud) else null
                bare.value = guide.off
                val can = here && clock.sure && guide.ready(now) && speaks()
                sure.value = can && loud
                hushed.value = can && !loud
                awake.need("today", guide.awake(now))
                word?.let(say)
                // Opened late, and perhaps further along the path: only once one knows where, or cannot find out. By a
                // clock that is hours fast it is over before it has begun.
                if (guide.done(now) && clock.sure && (guide.placed || running() - begun > 600)) break
                if (here || guide.off != null) delay(250) else open.first { it }
            }
        } finally {
            // Whatever ends this, nobody is left without a word.
            if (guide.off != null) say(Word.On)
            asking.cancel()
            steps.on = false
            bare.value = null
            sure.value = false
            hushed.value = false
            awake.need("today", false)
        }
    }
}
