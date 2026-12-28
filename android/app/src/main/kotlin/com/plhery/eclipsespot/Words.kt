package com.plhery.eclipsespot

import android.content.Context
import android.icu.number.NumberFormatter
import android.icu.number.Precision
import android.icu.text.MeasureFormat
import android.icu.util.LocaleData
import android.icu.util.Measure
import android.icu.util.MeasureUnit
import android.icu.util.ULocale
import android.text.format.DateFormat
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import java.util.Locale

/**
 * The phone's own, if the app speaks it, with the region's habits. With the digits that the site writes in Arabic too.
 */
val Context.locale: Locale
    get() {
        val spoken = Locale.forLanguageTag(getString(R.string.tag))
        val own = resources.configuration.locales[0]
        val best = if (own.language == spoken.language) own else spoken
        return Locale.Builder().setLocale(best).setUnicodeLocaleKeyword("nu", "latn").build()
    }

/** "10:45", or "10:45 AM" where people say so. */
fun clock(context: Context, at: Instant, zone: ZoneId): String {
    val pattern = DateFormat.getBestDateTimePattern(context.locale, if (DateFormat.is24HourFormat(context)) "Hm" else "hm")
    return DateTimeFormatter.ofPattern(pattern, context.locale).format(at.atZone(zone))
}

/** "2 August 2027" */
fun day(context: Context, at: Instant, zone: ZoneId): String =
    DateTimeFormatter.ofLocalizedDate(FormatStyle.LONG).withLocale(context.locale).format(at.atZone(zone))

/** "2 Aug 2027" */
fun date(context: Context, at: Instant, zone: ZoneId): String =
    DateTimeFormatter.ofPattern(DateFormat.getBestDateTimePattern(context.locale, "dMMMy"), context.locale).format(at.atZone(zone))

/** "30 minutes" */
fun Context.minutes(n: Int): String = many(n, MeasureUnit.MINUTE)

/** "218 days" */
fun Context.days(n: Int): String = many(n, MeasureUnit.DAY)

private fun Context.many(n: Int, unit: MeasureUnit) =
    MeasureFormat.getInstance(locale, MeasureFormat.FormatWidth.WIDE).format(Measure(n, unit))

/** "350 km", or in miles where people count in them. */
fun Context.road(metres: Float): String {
    val inKilometres = LocaleData.getMeasurementSystem(ULocale.forLocale(locale)) == LocaleData.MeasurementSystem.SI
    val far = metres / if (inKilometres) 1000.0 else 1609.344
    return NumberFormatter.withLocale(locale)
        .unit(if (inKilometres) MeasureUnit.KILOMETER else MeasureUnit.MILE).unitWidth(NumberFormatter.UnitWidth.SHORT)
        .precision(if (far < 10) Precision.maxFraction(1) else Precision.integer()).format(far).toString()
}

/** "23:59:59", and "1:55" in the last hour. */
fun left(seconds: Double): String {
    val s = seconds.toLong().coerceAtLeast(0)
    val end = "%02d:%02d".format(Locale.ROOT, s / 60 % 60, s % 60)
    return if (s >= 3600) "${s / 3600}:$end" else end.removePrefix("0")
}
