package com.plhery.eclipsespot

import android.content.Context
import android.graphics.Typeface
import android.graphics.fonts.Font
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.TextAutoSize
import androidx.compose.material3.Icon
import androidx.compose.material3.LocalContentColor
import androidx.compose.material3.LocalTextStyle
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.State
import androidx.compose.runtime.produceState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.graphics.vector.addPathNodes
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.AndroidFont
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontLoadingStrategy
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontVariation
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.plhery.eclipsespot.times.Clock
import com.plhery.eclipsespot.times.Span
import com.plhery.eclipsespot.times.minus
import java.time.Instant
import kotlinx.coroutines.delay

/** The colours and letters of the site. */
object Look {
    val ink = Color(0xFF221A3A)
    val paper = Color(0xFFFFF9EE)
    val sun = Color(0xFFFFB84D)
    val soft = Color(0xFF6D628C)
    val sand = Color(0xFFF3E8D2)
    val black = Color(0xFF120D2B)

    private val letters = FontFamily(listOf(400, 500, 600, 700).map(::Letters))

    /** Digits that count down stay where they are. */
    fun text(size: Int, weight: Int = 400) = TextStyle(
        fontFamily = letters, fontWeight = FontWeight(weight), fontSize = size.sp, lineHeight = (size * 1.25).sp,
        fontFeatureSettings = "tnum",
    )
}

/** With others for Arabic, as on the site: the phone's own would have come out thin beside them. */
private class Letters(weight: Int) : AndroidFont(FontLoadingStrategy.Blocking, Loader, FontVariation.Settings()) {
    override val weight = FontWeight(weight)
    override val style = FontStyle.Normal

    private object Loader : TypefaceLoader {
        override fun loadBlocking(context: Context, font: AndroidFont): Typeface {
            val weight = font.weight.weight
            fun family(file: Int) = android.graphics.fonts.FontFamily.Builder(
                Font.Builder(context.resources, file).setWeight(weight).setFontVariationSettings("'wght' $weight").build(),
            ).build()
            return Typeface.CustomFallbackBuilder(family(R.font.grotesk)).addCustomFallback(family(R.font.readex))
                .setStyle(android.graphics.fonts.FontStyle(weight, android.graphics.fonts.FontStyle.FONT_SLANT_UPRIGHT))
                .setSystemFallback("sans-serif").build()
        }
        override suspend fun awaitLoad(context: Context, font: AndroidFont) = loadBlocking(context, font)
    }
}

@Composable
fun Look(content: @Composable () -> Unit) = MaterialTheme {
    CompositionLocalProvider(LocalContentColor provides Look.ink, LocalTextStyle provides Look.text(17), content = content)
}

/** The site's own signs. */
object Signs {
    val glasses = sign("M2.5 8h19v3.5a4 4 0 0 1-4 4h-.8a4 4 0 0 1-3.7-2.6L12 11.4l-1 1.5a4 4 0 0 1-3.7 2.6h-.8a4 4 0 0 1-4-4Z")
    val eye = sign("M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6ZM14.6 12a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 1 1 5.2 0Z")
    val noEyes = sign(
        "M4 4 20 20M9.8 6.3A9.6 9.6 0 0 1 12 6c6 0 9.5 6 9.5 6a16.5 16.5 0 0 1-2.9 3.4M15.4 17.3A9 9 0 0 1 12 18c-6 0-9.5-6-9.5-6" +
            "a16.8 16.8 0 0 1 4.1-4.3M10.2 10.2a2.6 2.6 0 0 0 3.6 3.6",
    )
    val bell = sign("M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.5h-15ZM10 21h4")
    val sound = sign("M4 9.5v5h3.5L12 18.5v-13L7.5 9.5ZM15.5 9a4.2 4.2 0 0 1 0 6M18 6.5a7.8 7.8 0 0 1 0 11")
    val here = sign("M21 12a9 9 0 1 1-18 0a9 9 0 1 1 18 0ZM12 7.5v8.5M8.5 12.5 12 16l3.5-3.5")
    val close = sign("M5 5 19 19M19 5 5 19")

    private fun sign(path: String) = ImageVector.Builder(
        defaultWidth = 24.dp, defaultHeight = 24.dp, viewportWidth = 24f, viewportHeight = 24f,
    ).addPath(
        addPathNodes(path), stroke = SolidColor(Color.Black), strokeLineWidth = 2.2f,
        strokeLineCap = StrokeCap.Round, strokeLineJoin = StrokeJoin.Round,
    ).build()
}

/** The one thing to do, and the others. */
@Composable
fun Pill(words: String, modifier: Modifier = Modifier, main: Boolean = false, onClick: () -> Unit) = Box(
    modifier
        .clip(RoundedCornerShape(18.dp))
        .background(if (main) Look.sun else Look.sand)
        .clickable(role = Role.Button, onClick = onClick)
        .heightIn(min = 54.dp)
        .padding(horizontal = 10.dp, vertical = 8.dp),
    contentAlignment = Alignment.Center,
) { Text(words, style = Look.text(19, 700), textAlign = TextAlign.Center) }

@Composable
fun Cross(modifier: Modifier = Modifier, onClick: () -> Unit) = Box(
    modifier.size(48.dp).clip(CircleShape).background(Look.paper).clickable(role = Role.Button, onClick = onClick),
    contentAlignment = Alignment.Center,
) { Icon(Signs.close, stringResource(R.string.close), Modifier.size(20.dp)) }

/** What time it is, again and again. */
@Composable
fun Clock.ticking(): State<Instant> = produceState(now) {
    while (true) {
        value = now
        // With the seconds, not somewhere between them.
        delay(1000 - now.toEpochMilli().mod(1000L))
    }
}

/** Black all over for as long as the glasses are off, for whoever stands beside it. */
@Composable
fun Dark(off: Span, clock: Clock) = Column(
    Modifier.fillMaxSize().background(Look.black).solid().safeDrawingPadding().padding(22.dp),
    verticalArrangement = Arrangement.spacedBy(6.dp, Alignment.CenterVertically),
    horizontalAlignment = Alignment.CenterHorizontally,
) {
    val now = clock.ticking().value
    Big(stringResource(R.string.off), 46, Look.paper)
    Big(left(off.end - now), 80, Look.sun)
}

/** One line, however large the letters of the phone are. */
@Composable
fun Big(words: String, size: Int, color: Color = Look.ink, align: TextAlign = TextAlign.Center) = Text(
    words, Modifier.fillMaxWidth(), color = color, style = Look.text(size, 700), textAlign = align, maxLines = 1, softWrap = false,
    autoSize = TextAutoSize.StepBased(minFontSize = (size / 2).sp, maxFontSize = size.sp),
)
