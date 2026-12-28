package com.plhery.eclipsespot

import android.Manifest.permission.POST_NOTIFICATIONS
import android.annotation.SuppressLint
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager.IMPORTANCE_DEFAULT
import android.app.NotificationManager.IMPORTANCE_HIGH
import android.app.NotificationManager.IMPORTANCE_LOW
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.os.SystemClock
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.net.toUri
import com.plhery.eclipsespot.times.BELLS
import com.plhery.eclipsespot.times.What
import com.plhery.eclipsespot.times.bells
import com.plhery.eclipsespot.times.best
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.rehearsal
import java.time.Instant
import kotlinx.coroutines.launch

/**
 * Rings before it is dark, on a silent phone too. The day before, at the same hour, a quiet word to go and check the
 * view.
 */
class Ringer(private val context: Context, private val now: () -> Instant) {
    private val alarms = context.getSystemService(AlarmManager::class.java)
    private val notes = NotificationManagerCompat.from(context)

    /** Whether the phone lets it ring to the minute. Whoever says no has to change that in the phone's settings. */
    val onTime get() = alarms.canScheduleExactAlarms()

    /** Whether it may show anything. */
    val shows get() = notes.areNotificationsEnabled()

    /** Whether the phone lets it show, and so ring, at all. Somebody may have told it to be quiet. */
    val allowed: Boolean
        get() {
            channels()
            return shows && (notes.getNotificationChannelCompat(BELL)?.importance ?: 0) >= IMPORTANCE_DEFAULT
        }
    val can get() = onTime && allowed

    /** Whether the phone stops its alarms once nobody has opened the app for three months. */
    val forgets get() = !context.packageManager.isAutoRevokeWhitelisted

    /**
     * Whether it will ring.
     *
     * @param all also the bells that are set already.
     */
    @SuppressLint("MissingPermission")
    fun on(spot: Spot, all: Boolean = true): Boolean {
        val set = if (all) emptyList() else ALL.filter { isSet(spot, it) }
        if (all) cancel(spot)
        val local = spot.local ?: return false
        if (!onTime) return false
        val now = now()
        // The phone rings by its own clock, however wrong that is.
        val ahead = now - Instant.now()
        val bells = local.bells(now)
        for (bell in bells) {
            val which = bell.before.toInt()
            if (which in set) continue
            val at = (bell.at - ahead).toEpochMilli()
            alarms.setAlarmClock(AlarmManager.AlarmClockInfo(at, open(context, spot)), pending(spot, which))
        }
        local.rehearsal(now)?.takeIf { REHEARSAL !in set }?.let {
            // The phone may choose the minute.
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, (it.told - ahead).toEpochMilli(), pending(spot, REHEARSAL))
        }
        // They are set all the same: it may be allowed again by then.
        return bells.isNotEmpty() && allowed
    }
    fun off(spot: Spot) {
        cancel(spot)
        for (which in ALL) hush(spot.date, which)
    }
    private fun cancel(spot: Spot) = ALL.map { pending(spot, it) }.forEach {
        alarms.cancel(it)
        it.cancel()
    }

    /** Always the same for the same bell, so nothing has to remember it. */
    private fun pending(spot: Spot, which: Int) = pending("bell:${spot.date}/$which")!!
    private fun isSet(spot: Spot, which: Int) = pending("bell:${spot.date}/$which", PendingIntent.FLAG_NO_CREATE) != null
    private fun pending(what: String, how: Int = PendingIntent.FLAG_UPDATE_CURRENT) =
        PendingIntent.getBroadcast(context, 0, Intent(context, Rings::class.java).setData(what.toUri()), PendingIntent.FLAG_IMMUTABLE or how)

    /**
     * Whatever becomes of the app while the glasses are off: the phone itself says that they have to be on again.
     *
     * @param left in how many seconds. Nothing once it has been heard.
     */
    @SuppressLint("MissingPermission")
    fun back(left: Double?) {
        val back = pending(BACK)!!
        if (left == null) {
            alarms.cancel(back)
            return hush(BACK, 0)
        }
        // Nobody sets this clock.
        val at = SystemClock.elapsedRealtime() + (left * 1000).toLong()
        if (onTime) alarms.setExactAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, back)
        else alarms.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, at, back)
    }

    fun channels() {
        val loud = AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build()
        notes.createNotificationChannelsCompat(
            listOf(
                NotificationChannelCompat.Builder(BELL, IMPORTANCE_HIGH)
                    .setName(context.getString(R.string.bell))
                    .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM), loud)
                    .setVibrationPattern(longArrayOf(0, 600, 400))
                    .build(),
                NotificationChannelCompat.Builder(QUIET, IMPORTANCE_LOW).setName(context.getString(R.string.mine)).build(),
            ),
        )
    }

    /** What the bell called [which] shows. It rings until somebody closes it, for two minutes at most. */
    fun ring(spot: Spot, which: Int) {
        val local = spot.local ?: return
        val note = if (which == REHEARSAL) {
            val at = local.rehearsal(Instant.MIN)?.at ?: return
            val words = context.getString(R.string.before, clock(context, at, spot.clocks))
            note(context, QUIET, spot).setContentTitle(spot.name).setContentText(words)
                .setStyle(NotificationCompat.BigTextStyle().bigText(words)).build()
        } else {
            val soon = when (local.best) {
                What.Dark -> R.string.soon_dark
                What.Ring -> R.string.soon_ring
                else -> R.string.soon_most
            }
            loud(spot, spot.date, which, context.getString(soon, context.minutes(which / 60))).setContentText(spot.name).build().insist()
        }
        show(spot.date, which, note)
    }

    /** The glasses have to be on again. */
    fun ringBack(spot: Spot?) {
        back(null)
        show(BACK, 0, loud(spot, BACK, 0, context.getString(R.string.on)).build().insist())
    }

    /**
     * While the app goes on behind others. Whoever closes it is told by the phone alone: a phone that would be late, or
     * silent, doesn't offer it while they are off.
     *
     * @param left for how many milliseconds they are off. None: they have to be on again.
     */
    fun keeps(left: Long): Notification {
        channels()
        return note(context, QUIET, context.app.mine.next())
            .setContentTitle(context.getString(if (left > 0) R.string.off else R.string.on))
            .setUsesChronometer(left > 0).setChronometerCountDown(true)
            .setShowWhen(left > 0).setWhen(System.currentTimeMillis() + left)
            .setOngoing(true).setAutoCancel(false).setOnlyAlertOnce(true)
            .apply { if (left <= 0 || can) addAction(0, context.getString(R.string.close), pending(KEEPS)) }
            .build()
    }

    /** What the app says while it goes on behind others: no longer that they are off. */
    @SuppressLint("MissingPermission")
    fun keepsOn() {
        if (shows) notes.notify(1, keeps(0))
    }

    /** With the sound of an alarm. */
    private fun loud(spot: Spot?, tag: String, which: Int, title: String) = note(context, BELL, spot).setContentTitle(title)
        .setCategory(NotificationCompat.CATEGORY_ALARM)
        .setPriority(NotificationCompat.PRIORITY_MAX)
        .setTimeoutAfter(120_000)
        .addAction(0, context.getString(R.string.close), pending("close:$tag/$which"))
    private fun Notification.insist() = apply { flags = flags or Notification.FLAG_INSISTENT }
    fun hush(tag: String, which: Int) = notes.cancel(tag, which)

    @SuppressLint("MissingPermission")
    private fun show(tag: String, which: Int, note: Notification) {
        channels()
        if (shows) notes.notify(tag, which, note)
    }

    companion object {
        const val BELL = "bell"
        const val QUIET = "quiet"
        const val REHEARSAL = 0
        const val BACK = "back:on"
        const val KEEPS = "close:app"
        private val ALL = BELLS.map { it.toInt() } + REHEARSAL

        /** Opens the app at a spot. */
        fun open(context: Context, spot: Spot?): PendingIntent = PendingIntent.getActivity(
            context, 0, Intent(context, MainActivity::class.java).setData("spot:${spot?.date}".toUri()),
            PendingIntent.FLAG_IMMUTABLE,
        )
        fun note(context: Context, channel: String, spot: Spot?): NotificationCompat.Builder =
            NotificationCompat.Builder(context, channel)
                .setSmallIcon(R.drawable.pin)
                .setColor(0xFFFFB84D.toInt())
                .setContentIntent(open(context, spot))
                .setAutoCancel(true)
                .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
    }
}

/** A bell, or the wish to close it, or "Glasses back on!". */
class Rings : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.app
        when (intent.dataString) {
            Ringer.BACK -> {
                val saying = app.ringBack() ?: return
                // Or the phone may sleep before it is said.
                val more = goAsync()
                saying.invokeOnCompletion { more.finish() }
                return
            }
            Ringer.KEEPS -> return Keeper.stop(app)
        }
        val (date, which) = intent.data?.schemeSpecificPart?.split('/') ?: return
        if (intent.data?.scheme == "close") return app.ringer.hush(date, which.toInt())
        val spot = app.mine.all.value[date]?.takeIf { app.mine.wants(date) } ?: return
        app.ringer.ring(spot, which.toInt())
        // The day before, and in the last half hour: there may be no line later on.
        val more = goAsync()
        app.scope.launch {
            app.learn()
            more.finish()
        }
    }
}

/** Sets the alarms again after the phone was off, or its clock was set. */
class Again : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.app
        app.mine.ringAgain(all = true)
        if (app.mine.all.value.isEmpty()) return
        val more = goAsync()
        app.scope.launch {
            app.learn()
            more.finish()
        }
    }
}
