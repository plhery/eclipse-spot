package com.plhery.eclipsespot

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.os.Bundle
import android.os.SystemClock
import android.util.SizeF
import android.util.TypedValue.COMPLEX_UNIT_PX
import android.view.View
import android.widget.RemoteViews
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Canvas
import androidx.compose.ui.graphics.ImageBitmap
import androidx.compose.ui.graphics.asAndroidBitmap
import androidx.compose.ui.graphics.drawscope.CanvasDrawScope
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.res.imageResource
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.text.TextMeasurer
import androidx.compose.ui.text.drawText
import androidx.compose.ui.text.font.createFontFamilyResolver
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Constraints
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.core.os.BundleCompat
import com.plhery.eclipsespot.times.Left
import com.plhery.eclipsespot.times.Local
import com.plhery.eclipsespot.times.Place
import com.plhery.eclipsespot.times.left
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.turns
import java.time.Instant
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** How long until the eclipse at one's spot, among the phone's apps. */
class Widget : AppWidgetProvider() {
    /** Whatever has happened: another size, language or time, a new phone, or the moment has come. */
    override fun onReceive(context: Context, intent: Intent) = draw(context.app)

    companion object {
        /** All there are, and once more when they have to say something else. */
        fun draw(app: EclipseSpot) {
            val alarms = app.getSystemService(AlarmManager::class.java)
            val again = PendingIntent.getBroadcast(app, 0, Intent(app, Widget::class.java), PendingIntent.FLAG_IMMUTABLE)
            alarms.cancel(again)
            // Some phones have no room for any.
            val phone = AppWidgetManager.getInstance(app) ?: return
            val all = phone.getAppWidgetIds(ComponentName(app, Widget::class.java))
            if (all.isEmpty()) return

            val now = app.clock.now
            // The next one of the spots chosen.
            val spot = app.mine.all.value.values.sortedBy { it.date }.firstOrNull { spot ->
                spot.local?.let { it.left(now, spot.clocks) != Left.Over } == true
            }
            val face = Face(app, spot, now)
            for (one in all) phone.updateAppWidget(one, face.views(phone.getAppWidgetOptions(one)))

            val turn = spot?.local?.turns(now, spot.clocks, days = 1)?.firstOrNull() ?: return
            // The phone rings by its own clock, however wrong that is.
            val at = (turn - (now - Instant.now())).toEpochMilli() + 50
            if (app.ringer.onTime) alarms.setExact(AlarmManager.RTC, at, again) else alarms.setWindow(AlarmManager.RTC, at, 600_000, again)
        }
    }
}

/** What it shows of a spot, or of the eclipse over Málaga to whoever has none. */
private class Face(private val app: Context, private val spot: Spot?, private val now: Instant) {
    private val left = spot?.local?.left(now, spot.clocks)
    private val corona = ImageBitmap.imageResource(app.resources, R.drawable.crown)
    private val screen = app.resources.displayMetrics
    private val rtl = app.resources.configuration.layoutDirection == View.LAYOUT_DIRECTION_RTL

    /** In each size that one of them can have: as the phone is held, or folded. */
    fun views(options: Bundle): RemoteViews {
        val sizes = BundleCompat.getParcelableArrayList(options, AppWidgetManager.OPTION_APPWIDGET_SIZES, SizeF::class.java)
            ?.filter { it.width > 0 && it.height > 0 }?.distinct()?.take(4)?.ifEmpty { null } ?: listOf(SizeF(160f, 160f))
        // The phone takes pictures up to one and a half times its screen.
        val area = sizes.sumOf { it.width.toDouble() * it.height } * screen.density * screen.density
        val sharp = min(1.0, sqrt(screen.widthPixels.toDouble() * screen.heightPixels / area)).toFloat()
        return RemoteViews(sizes.associateWith { views(it, sharp) })
    }

    private fun views(size: SizeF, sharp: Float): RemoteViews {
        val density = Density(screen.density * sharp, min(app.resources.configuration.fontScale, 1.3f))
        val words = Words(density, Size(size.width * density.density, size.height * density.density))
        val big = 1 / sharp
        return RemoteViews(app.packageName, if (words.wide) R.layout.widget_wide else R.layout.widget).apply {
            setInt(android.R.id.background, "setLayoutDirection", if (rtl) View.LAYOUT_DIRECTION_RTL else View.LAYOUT_DIRECTION_LTR)
            setOnClickPendingIntent(android.R.id.background, Ringer.open(app, spot))
            setImageViewBitmap(R.id.sky, picture(density, words.sky) { sky(words) })
            if (!words.wide) setViewLayoutMargin(R.id.sky, RemoteViews.MARGIN_BOTTOM, words.strip * big, COMPLEX_UNIT_PX)
            setImageViewBitmap(R.id.face, picture(density, Size(words.width, words.height)) { say(words) })
            setViewLayoutHeight(R.id.face, words.height * big, COMPLEX_UNIT_PX)
            setContentDescription(R.id.face, words.all.map { it.layoutInput.text }.filter { it.isNotBlank() }.joinToString("\n"))
            if (left !is Left.Hours) {
                // Another one may have been counting there.
                setChronometer(R.id.left, 0, null, false)
                return@apply setViewVisibility(R.id.left, View.GONE)
            }
            // It goes on without the app, in the phone's own letters.
            setChronometer(R.id.left, SystemClock.elapsedRealtime() + ((left.to - now) * 1000).toLong(), null, true)
            setViewLayoutHeight(R.id.left, words.all.first().size.height * big, COMPLEX_UNIT_PX)
            setViewVisibility(R.id.left, View.VISIBLE)
        }
    }

    private fun picture(density: Density, size: Size, draw: DrawScope.() -> Unit): Bitmap {
        val picture = ImageBitmap(max(1, size.width.roundToInt()), max(1, size.height.roundToInt()))
        CanvasDrawScope().draw(density, LayoutDirection.Ltr, Canvas(picture), size, draw)
        return picture.asAndroidBitmap()
    }

    /** The best of it, as it looks from there. */
    private fun DrawScope.sky(words: Words) {
        val eclipse = spot?.eclipse ?: coming.firstOrNull { it.date == "2027-08-02" } ?: return
        val at = spot?.at ?: Place(36.7195, -4.4072)
        // The small one has it as large as if the sky went on behind the words.
        val large = if (words.wide) 0.17f else 0.17f * words.size.minDimension / size.minDimension
        sky(eclipse, at, eclipse.local(at), 0.0, corona, 0.5f, large)
    }

    private fun DrawScope.say(words: Words) {
        var y = 0f
        for ((one, gap) in words.all.zip(words.gaps)) {
            y += gap
            drawText(one, Look.ink, Offset(0f, y))
            y += one.size.height
        }
    }

    /** The lines beside the picture, or below it. */
    private inner class Words(private val density: Density, val size: Size) {
        val wide = size.width > size.height * 1.5f
        private val pad = 16 * density.density
        val width = (if (wide) size.width / 2 else size.width) - 2 * pad

        private val pen = TextMeasurer(createFontFamilyResolver(app), density, if (rtl) LayoutDirection.Rtl else LayoutDirection.Ltr, 0)
        private fun line(words: String, size: Int, weight: Int, lines: Int = 1) = pen.measure(
            words, Look.text(size, weight), TextOverflow.Ellipsis, maxLines = lines, constraints = Constraints.fixedWidth(width.roundToInt()),
        )

        /** As large as one line can be. */
        private fun fit(words: String, sizes: IntProgression, weight: Int) =
            sizes.asSequence().map { line(words, it, weight) }.run { firstOrNull { !it.hasVisualOverflow } ?: last() }

        private val local: Local? = spot?.local
        private val said = when (left) {
            is Left.Days -> app.days(left.n)
            // The phone counts there.
            is Left.Hours -> " "
            Left.Ending if spot != null && local != null && local.until == local.last -> "${app.getString(R.string.last)} ${clock(app, local.last, spot.clocks)}"
            else -> null
        }?.let { fit(it, 27 downTo 14, 700) }
        val all: List<TextLayoutResult> = if (spot == null || local == null) listOf(fit(app.getString(R.string.pick), 20 downTo 12, 700)) else {
            val dates = if (!wide) emptyList() else listOf(date(app, local.start, spot.clocks), clock(app, local.start, spot.clocks))
                .map { fit(it, 14 downTo 10, 500) }
            val room = size.height - pad - (listOfNotNull(said) + dates).sumOf { it.size.height }
            val name = if (!wide) fit(spot.name, 14 downTo 12, 600) else (3 downTo 1).asSequence().map { line(spot.name, 14, 600, it) }
                .run { firstOrNull { it.size.height <= room } ?: last() }
            listOfNotNull(said, name) + dates
        }

        /** Above each. */
        val gaps = all.indices.map { if (wide && it == all.size - 2 && it > 0) 6 * density.density else 0f }
        val height = all.sumOf { it.size.height } + gaps.sum()

        /** What the small one keeps free below the sky: as in widget_words.xml. */
        val strip = height + 22 * density.density
        val sky = if (wide) Size(size.width / 2, size.height) else Size(size.width, max(size.height - strip, size.height / 4))
    }
}
