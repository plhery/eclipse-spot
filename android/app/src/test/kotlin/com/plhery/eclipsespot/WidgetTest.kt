package com.plhery.eclipsespot

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context.MODE_PRIVATE
import android.os.Bundle
import android.util.SizeF
import android.view.View
import android.view.ViewGroup
import android.widget.Chronometer
import androidx.test.core.app.ApplicationProvider
import com.plhery.eclipsespot.times.minus
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class WidgetTest {
    private val app = ApplicationProvider.getApplicationContext<EclipseSpot>()
    private val beach = Spot("2027-08-02", 36.7195, -4.4072, "Playa de La Malagueta", "", "Europe/Madrid", "", "1 min 55", true)
    private val phone = AppWidgetManager.getInstance(app)
    private fun put(width: Float, height: Float): Int {
        val id = shadowOf(phone).createWidget(Widget::class.java, R.layout.widget)
        phone.updateAppWidgetOptions(
            id, Bundle().apply { putParcelableArrayList(AppWidgetManager.OPTION_APPWIDGET_SIZES, arrayListOf(SizeF(width, height))) },
        )
        Widget.draw(app)
        return id
    }
    private fun says(id: Int): List<String> {
        val face = shadowOf(phone).getViewFor(id).findViewById<View>(R.id.face)
        return face.contentDescription.toString().split("\n").map { it.replace('\u202f', ' ').replace('\u00a0', ' ') }
    }

    @Test fun `asks for a spot, then counts its days`() {
        val small = put(160f, 170f)
        assertEquals(listOf("Pick a place"), says(small))
        app.mine.choose(beach)
        Widget.draw(app)
        assertTrue(says(small)[0].endsWith(" days") || says(small)[0].endsWith(" day"))
        assertEquals("Playa de La Malagueta", says(small)[1])
        val wide = says(put(340f, 170f))
        assertEquals(listOf("Playa de La Malagueta", "Aug 2, 2027"), wide.subList(1, 3))
    }
}
