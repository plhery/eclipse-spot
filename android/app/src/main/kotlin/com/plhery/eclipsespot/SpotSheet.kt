package com.plhery.eclipsespot

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.asPaddingValues
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Shadow
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.core.net.toUri
import com.plhery.eclipsespot.times.DAY
import com.plhery.eclipsespot.times.Eclipse
import com.plhery.eclipsespot.times.Eyes
import com.plhery.eclipsespot.times.Happening
import com.plhery.eclipsespot.times.Keep
import com.plhery.eclipsespot.times.Left
import com.plhery.eclipsespot.times.Local
import com.plhery.eclipsespot.times.Place
import com.plhery.eclipsespot.times.Sight
import com.plhery.eclipsespot.times.What
import com.plhery.eclipsespot.times.Word
import com.plhery.eclipsespot.times.bells
import com.plhery.eclipsespot.times.isOn
import com.plhery.eclipsespot.times.keep
import com.plhery.eclipsespot.times.left
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.moments
import java.time.Instant
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * The spot one has chosen: how long until the day, and what happens there then.
 *
 * @param onPaper whether the clock and the battery are over paper, not over its sky.
 */
@Composable
fun SpotSheet(
    spot: Spot, app: EclipseSpot, onBell: (Boolean) -> Unit, onForgets: () -> Unit, onLook: () -> Unit, onPaper: (Boolean) -> Unit,
) {
    val eclipse = spot.eclipse ?: return
    val local = remember(spot) { eclipse.local(spot.at) }
    val now = app.clock.ticking()
    val sides = WindowInsets.safeDrawing
    val top = sides.asPaddingValues().calculateTopPadding()
    BoxWithConstraints(Modifier.fillMaxSize().background(Look.paper).solid()) {
        // Lying on its side a phone has little room.
        val high = minOf(300.dp, maxHeight * 0.5f) + top
        val scroll = rememberScrollState()
        // Of the bar: the cross with room around it.
        val low = top + 80.dp
        val gone = with(LocalDensity.current) { (high - low).toPx() }
        val past by remember(gone) { derivedStateOf { scroll.value > gone } }
        LaunchedEffect(past) { onPaper(past) }
        Column(Modifier.verticalScroll(scroll).animateContentSize()) {
            Box(Modifier.fillMaxWidth().height(high)) {
                Picture(eclipse, spot.at, local, now, Modifier.fillMaxSize())
                Title(spot, local, Modifier.windowInsetsPadding(sides.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal)))
            }
            Words(
                spot, local, now, app, onBell, onForgets, onLook,
                Modifier.windowInsetsPadding(sides.only(WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal)),
            )
        }
        // What goes by under the clock and the cross would be in their way.
        AnimatedVisibility(past, enter = fadeIn(), exit = fadeOut()) {
            Box(
                Modifier.fillMaxWidth().height(low).background(Look.paper).solid().windowInsetsPadding(sides.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))
                    .padding(start = 22.dp, end = 76.dp).clearAndSetSemantics {},
                contentAlignment = Alignment.CenterStart,
            ) { Text(spot.name, style = Look.text(19, 700), maxLines = 1, overflow = TextOverflow.Ellipsis) }
        }
        Cross(Modifier.align(Alignment.TopEnd).windowInsetsPadding(sides.only(WindowInsetsSides.Top + WindowInsetsSides.End)).padding(16.dp)) {
            app.mine.shown.value = null
        }
    }
}

/** Nothing under it is touched through it. */
fun Modifier.solid() = pointerInput(Unit) {}

/** On the day itself the Sun as it is right now. */
@Composable
private fun Picture(eclipse: Eclipse, at: Place, local: Local, now: State<Instant>, modifier: Modifier) {
    val on by remember(local) { derivedStateOf { local.isOn(now.value) } }
    if (on) SkyPicture(eclipse, at, local, modifier) { now.value - local.middle } else Passing(eclipse, at, local, modifier)
}

/** The eclipse once through, and then it stays at its best. A finger takes it back and forth. */
@Composable
private fun Passing(eclipse: Eclipse, at: Place, local: Local, modifier: Modifier) {
    val (first, last) = remember(local) { (local.first - local.middle).toFloat() to (local.last - local.middle).toFloat() }
    val second = remember(local) { Animatable(first) }
    val scope = rememberCoroutineScope()
    LaunchedEffect(second) {
        delay(300)
        second.animateTo(0f, tween(4000, easing = EaseOut))
    }
    fun back() = scope.launch { second.animateTo(0f, tween(1600, easing = EaseInOut)) }
    SkyPicture(
        eclipse, at, local,
        modifier.pointerInput(second) {
            detectHorizontalDragGestures(onDragEnd = { back() }, onDragCancel = { back() }) { _, by ->
                // Slowly where it matters: close to the dark a finger's width is a few seconds.
                scope.launch { second.snapTo((second.value + by.toDp().value * 12).coerceIn(first, last)) }
            }
        },
    ) { second.value.toDouble() }
}

@Composable
private fun Title(spot: Spot, local: Local, modifier: Modifier) = Column(
    modifier.padding(start = 22.dp, end = 76.dp, top = 16.dp), Arrangement.spacedBy(1.dp),
) {
    val shade = Shadow(Look.ink.copy(alpha = 0.5f), blurRadius = 16f)
    Text(spot.name, color = Look.paper, style = Look.text(22, 700).copy(shadow = shade))
    Text(day(LocalContext.current, local.middle, spot.clocks), color = Look.paper, style = Look.text(15, 500).copy(shadow = shade))
}

@Composable
private fun Words(
    spot: Spot, local: Local, now: State<Instant>, app: EclipseSpot,
    onBell: (Boolean) -> Unit, onForgets: () -> Unit, onLook: () -> Unit, modifier: Modifier,
) = Column(
    modifier.padding(horizontal = 22.dp, vertical = 24.dp), Arrangement.spacedBy(22.dp),
) {
    val context = LocalContext.current
    val rings by app.mine.rings.collectAsState()
    val rung = spot.date in rings
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) { Until(spot, local, now, app) }
    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        val bells by remember(local) { derivedStateOf { local.bells(now.value) } }
        val all = local.moments(if (rung) bells else emptyList())
        for (moment in all) Moment(moment, spot, all)
        if (bells.isNotEmpty()) Bell(rung, onBell)
        // Looked at again whenever one comes back from the phone's settings.
        val open by app.open.collectAsState()
        val forgets = remember(open) { app.ringer.forgets }
        val far by remember(local) { derivedStateOf { local.start - now.value > 60 * DAY } }
        if (rung && forgets && far) {
            Text(
                buildAnnotatedString {
                    append(stringResource(R.string.forgets) + " ")
                    withStyle(SpanStyle(Look.ink, fontWeight = FontWeight.Bold)) { append(stringResource(R.string.change)) }
                },
                Modifier.fillMaxWidth().clip(RoundedCornerShape(12.dp)).clickable(role = Role.Button, onClick = onForgets)
                    .padding(horizontal = 16.dp, vertical = 6.dp),
                color = Look.soft, style = Look.text(16, 500),
            )
        }
    }
    Label(
        Signs.glasses,
        stringResource(
            when (local.keep) {
                Keep.Total -> R.string.keep_total
                Keep.Edge -> R.string.keep_edge
                Keep.Ring -> R.string.keep_ring
                Keep.None -> R.string.keep_none
            },
        ),
        17, 400,
    )
    Column(Modifier.fillMaxWidth(), Arrangement.spacedBy(10.dp), Alignment.CenterHorizontally) {
        @Composable
        fun both(modifier: Modifier) {
            Pill(stringResource(R.string.way), modifier) {
                context.show("https://www.google.com/maps/dir/?api=1&destination=${spot.lat}%2C${spot.lon}".toUri())
            }
            Pill(stringResource(R.string.around), modifier) {
                app.mine.shown.value = null
                app.mine.wanted.value = spot.page
            }
        }
        if (local.kind != Sight.None) Pill(stringResource(R.string.look), Modifier.fillMaxWidth(), main = true, onClick = onLook)
        // Large letters need all the room there is.
        if (LocalDensity.current.fontScale > 1.3f) both(Modifier.fillMaxWidth())
        else Row(Modifier.height(IntrinsicSize.Min), Arrangement.spacedBy(10.dp)) { both(Modifier.weight(1f).fillMaxHeight()) }
        if (spot.whole) Label(Signs.here, stringResource(R.string.offline), 16, 500, Modifier.padding(top = 8.dp))
        Box(
            Modifier.clip(RoundedCornerShape(18.dp)).clickable(role = Role.Button) { app.mine.remove(spot) }
                .heightIn(min = 48.dp).padding(horizontal = 22.dp),
            contentAlignment = Alignment.Center,
        ) { Text(stringResource(R.string.remove), color = Look.soft, style = Look.text(16, 600)) }
    }
}

/** Days until then, and on the last one the hours. */
@Composable
private fun Until(spot: Spot, local: Local, now: State<Instant>, app: EclipseSpot) {
    val left by remember(local) { derivedStateOf { local.left(now.value, spot.clocks) } }
    val on by remember(local) { derivedStateOf { local.isOn(now.value) } }
    val ready by app.today.ready.collectAsState()
    val mute by app.today.mute.collectAsState()
    when (val left = left) {
        is Left.Days -> Big(LocalContext.current.days(left.n), 46, align = TextAlign.Start)
        is Left.Hours -> Big(left(left.to - now.value), 46, align = TextAlign.Start)
        Left.Ending, Left.Over -> Unit
    }
    if (on) {
        Label(Signs.glasses, stringResource(R.string.wear_on), 24, 700)
        if (ready || mute) {
            Text(stringResource(if (ready) R.string.stay else R.string.loud), style = Look.text(19, 600))
            Label(
                Signs.sound, stringResource(R.string.hear), 17, 700,
                Modifier.padding(top = 6.dp).clip(RoundedCornerShape(18.dp)).background(Look.sand)
                    .clickable(role = Role.Button) { app.voice.say(Word.On) }
                    .heightIn(min = 48.dp).padding(horizontal = 16.dp, vertical = 8.dp),
            )
        }
    } else if (left == Left.Over) {
        Text(stringResource(R.string.over), style = Look.text(24, 700))
    } else {
        Text(spot.says, style = Look.text(19, 600))
    }
}

/** One thing that happens, and what to wear from then on. */
@Composable
private fun Moment(moment: Happening, spot: Spot, all: List<Happening>) = Row(
    Modifier.fillMaxWidth().semantics(mergeDescendants = true) {}, Arrangement.spacedBy(14.dp), Alignment.CenterVertically,
) {
    val context = LocalContext.current
    val style = Look.text(19, 700)
    val color = if (moment.what == What.Bell) Look.soft else Look.ink
    Box {
        // As wide as the widest of them.
        for (other in all) Text(clock(context, other.at, spot.clocks), Modifier.alpha(0f).clearAndSetSemantics {}, style = style, maxLines = 1)
        Text(clock(context, moment.at, spot.clocks), color = color, style = style, maxLines = 1)
    }
    val words = when (moment.what) {
        What.First -> stringResource(R.string.first)
        What.Dark -> stringResource(R.string.dark, spot.lasts)
        What.Ring -> stringResource(R.string.ring, spot.lasts)
        What.Most -> stringResource(R.string.most)
        What.Light -> stringResource(R.string.light)
        What.Last -> stringResource(R.string.last)
        What.Bell -> stringResource(R.string.bell)
    }
    Text(words, Modifier.weight(1f), color = color, style = Look.text(19, if (moment.eyes == Eyes.Bare) 700 else 500))
    when (moment.eyes) {
        Eyes.Glasses -> Icon(Signs.glasses, stringResource(R.string.wear_on), Modifier.size(22.dp), tint = Look.soft)
        Eyes.Bare -> Icon(Signs.eye, stringResource(R.string.wear_off), Modifier.size(22.dp))
        Eyes.Whatever -> Icon(Signs.bell, null, Modifier.size(22.dp), tint = Look.soft)
    }
}

@Composable
private fun Bell(rung: Boolean, onBell: (Boolean) -> Unit) = Row(
    Modifier.fillMaxWidth().padding(top = 4.dp)
        .clip(RoundedCornerShape(18.dp)).background(Look.sand)
        .toggleable(rung, role = Role.Switch, onValueChange = onBell)
        .heightIn(min = 54.dp).padding(horizontal = 16.dp, vertical = 8.dp),
    Arrangement.spacedBy(12.dp), Alignment.CenterVertically,
) {
    Text(stringResource(R.string.bell), Modifier.weight(1f), style = Look.text(19, 700))
    Switch(
        rung, onCheckedChange = null,
        colors = SwitchDefaults.colors(
            checkedThumbColor = Look.paper, checkedTrackColor = Look.sun, uncheckedThumbColor = Look.soft,
            uncheckedTrackColor = Look.paper, uncheckedBorderColor = Look.soft,
        ),
    )
}

@Composable
private fun Label(sign: ImageVector, words: String, size: Int, weight: Int, modifier: Modifier = Modifier) = Row(
    modifier, Arrangement.spacedBy(10.dp), Alignment.CenterVertically,
) {
    Icon(sign, null, Modifier.size((size * 1.3).dp))
    Text(words, style = Look.text(size, weight))
}
