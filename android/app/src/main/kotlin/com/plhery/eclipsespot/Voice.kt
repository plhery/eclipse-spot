package com.plhery.eclipsespot

import android.content.Context
import android.content.res.Configuration
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.ToneGenerator
import android.os.Build
import android.os.Bundle
import android.os.VibrationAttributes
import android.os.VibrationEffect
import android.os.VibratorManager
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.util.Log
import com.plhery.eclipsespot.times.Word
import java.io.File
import java.util.Locale
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Says it aloud, on a silent phone too: nobody looks at a screen then. The phone's own voice speaks it once beforehand,
 * into a file, as on the day it may be slow to wake up, or want a signal.
 */
class Voice(private val context: Context) {
    private val folder = context.noBackupFilesDir.resolve("voice")
    private val audio = context.getSystemService(AudioManager::class.java)
    private val attributes = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build()
    private var speaker: TextToSpeech? = null
    private var playing: MediaPlayer? = null

    /** Both sentences in one language. Other words are another file. */
    private inner class Tongue(context: Context) {
        val tag = context.getString(R.string.tag)
        val words = Word.entries.associateWith { context.getString(if (it == Word.Off) R.string.off else R.string.on) }
        val files = words.mapValues { (word, said) -> File(folder, "$tag-${word.name}-${said.hashCode().toUInt()}.wav") }

        /** One without the other would be worse than none. */
        val spoken get() = files.values.all { it.length() > 1000 }
    }

    /** The phone's language, and English: not every phone speaks every one. */
    private val tongues
        get() = listOf(
            Tongue(context),
            Tongue(context.createConfigurationContext(Configuration().apply { setLocale(Locale.ENGLISH) })),
        )

    /** Whether it can say both. */
    val speaks get() = tongues.any { it.spoken }

    /** Whether anybody would hear it. In "Do not disturb" a phone may keep even its alarms quiet. */
    val loud
        get() = audio.getStreamVolume(AudioManager.STREAM_ALARM).toFloat() / audio.getStreamMaxVolume(AudioManager.STREAM_ALARM) > 0.2f

    /** Has both sentences spoken into their files, unless they are there. */
    fun learn() {
        val tongues = tongues
        if (tongues.first().spoken || speaker != null) return
        folder.mkdirs()
        speaker = TextToSpeech(context) { status ->
            // It may say no before there is anything to close.
            if (status == TextToSpeech.SUCCESS) speak(tongues) else context.app.scope.launch { close() }
        }
    }
    private fun speak(tongues: List<Tongue>) {
        val speaker = speaker ?: return
        val left = tongues.dropWhile { speaker.setLanguage(Locale.forLanguageTag(it.tag)) < TextToSpeech.LANG_AVAILABLE }
        val tongue = left.firstOrNull()
        if (tongue == null || tongue.spoken) return close()
        speaker.setOnUtteranceProgressListener(
            object : UtteranceProgressListener() {
                private var open = Word.entries.size
                override fun onStart(id: String) = Unit
                override fun onDone(id: String) {
                    tongue.files.getValue(Word.valueOf(id)).let { half(it).renameTo(it) }
                    next()
                }
                @Deprecated("Deprecated in Java")
                override fun onError(id: String) = next()
                private fun next() {
                    // It may know a language, and not have it yet.
                    if (--open == 0) context.app.scope.launch { if (tongue.spoken) close() else speak(left.drop(1)) }
                }
            },
        )
        for ((word, said) in tongue.words) speaker.synthesizeToFile(said, Bundle(), half(tongue.files.getValue(word)), word.name)
    }
    private fun half(file: File) = File(folder, "half-${file.name}")
    private fun close() {
        speaker?.shutdown()
        speaker = null
    }

    /** @param heard once it has been said in words, and loud enough. */
    fun say(word: Word, heard: () -> Unit = {}) {
        attempt { shake(word) }
        val focus = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK).setAudioAttributes(attributes).build()
        attempt { audio.requestAudioFocus(focus) }
        val done = { audio.abandonAudioFocusRequest(focus) }
        val said = attempt {
            val file = tongues.first { it.spoken }.files.getValue(word)
            playing?.release()
            playing = MediaPlayer().apply {
                setAudioAttributes(attributes)
                setOnCompletionListener {
                    done()
                    if (loud) heard()
                }
                setOnErrorListener { _, _, _ ->
                    beep(word) { done() }
                    true
                }
                setDataSource(file.path)
                prepare()
                start()
            }
        }
        if (!said) beep(word) { done() }
    }

    /** Whatever a phone cannot do, it still does the rest, and goes on counting. */
    private inline fun attempt(what: () -> Unit): Boolean = try {
        what()
        true
    } catch (e: Exception) {
        Log.w("Voice", e)
        false
    }

    /** This phone doesn't speak: it beeps, once for off and three times for on. */
    private fun beep(word: Word, then: () -> Unit) {
        context.app.scope.launch {
            attempt {
                val tone = ToneGenerator(AudioManager.STREAM_ALARM, ToneGenerator.MAX_VOLUME)
                repeat(if (word == Word.Off) 1 else 3) {
                    tone.startTone(ToneGenerator.TONE_CDMA_HIGH_L, 500)
                    delay(800)
                }
                tone.release()
            }
            then()
        }
    }
    private fun shake(word: Word) {
        val vibrator = context.getSystemService(VibratorManager::class.java).defaultVibrator
        val effect = VibrationEffect.createWaveform(if (word == Word.Off) longArrayOf(0, 700) else longArrayOf(0, 300, 150, 300, 150, 700), -1)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            vibrator.vibrate(effect, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_ALARM))
        } else {
            @Suppress("DEPRECATION")
            vibrator.vibrate(effect, attributes)
        }
    }
}
