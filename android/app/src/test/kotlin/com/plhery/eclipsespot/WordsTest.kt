package com.plhery.eclipsespot

import androidx.test.core.app.ApplicationProvider
import java.time.Instant
import java.time.ZoneId
import java.util.Locale
import org.junit.Assert.assertEquals
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.shadows.ShadowSettings

@RunWith(RobolectricTestRunner::class)
class WordsTest {
    private val app = ApplicationProvider.getApplicationContext<EclipseSpot>()
    private val at = Instant.parse("2027-08-02T08:45:10Z")
    private val madrid = ZoneId.of("Europe/Madrid")
    private fun speak(tag: String) = RuntimeEnvironment.setQualifiers(tag)

    @Test fun `how long it takes`() {
        assertEquals("23:59:59", left(86399.9))
        assertEquals("1:00:00", left(3600.0))
        assertEquals("59:59", left(3599.0))
        assertEquals("1:55", left(115.4))
        assertEquals("0:05", left(5.0))
        assertEquals("0:00", left(-3.0))
    }

    @Test fun `clocks as people there write them`() {
        ShadowSettings.set24HourTimeFormat(true)
        speak("de")
        assertEquals("10:45", clock(app, at, madrid))
        assertEquals("2. August 2027", day(app, at, madrid))
        ShadowSettings.set24HourTimeFormat(false)
        speak("en-rUS")
        assertEquals("10:45 AM", clock(app, at, madrid).replace('\u202f', ' '))
        assertEquals("August 2, 2027", day(app, at, madrid))
        speak("en-rGB")
        assertEquals("2 August 2027", day(app, at, madrid))
    }

    @Test fun `days and minutes in every language, in digits like the site's`() {
        val all = mapOf(
            "en" to "218 days", "es" to "218 días", "fr" to "218 jours", "de" to "218 Tage", "it" to "218 giorni",
            "pt-rBR" to "218 dias", "ar" to "218 يومًا",
        )
        for ((tag, said) in all) {
            speak(tag)
            assertEquals(said, app.days(218).replace('\u00a0', ' '))
        }
        speak("en")
        assertEquals("1 day", app.days(1))
        assertEquals("5 minutes", app.minutes(5))
    }

    @Test fun `a phone in a language the app does not speak gets English all over`() {
        speak("nl")
        assertEquals("218 days", app.days(218))
        assertEquals(Locale.ENGLISH.language, app.locale.language)
        assertEquals("Glasses off!", app.getString(R.string.off))
    }

    @Test fun `each country has its own word for the glasses`() {
        val all = mapOf("es-rES" to "gafas", "es-rMX" to "lentes", "es-rAR" to "anteojos", "es-rCL" to "lentes")
        for ((tag, theirs) in all) {
            speak(tag)
            assertEquals("¡Fuera $theirs!", app.getString(R.string.off))
        }
        speak("pt-rPT")
        assertEquals("pt-BR", app.getString(R.string.tag))
    }
}
