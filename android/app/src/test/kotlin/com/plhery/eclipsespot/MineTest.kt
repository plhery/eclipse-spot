package com.plhery.eclipsespot

import android.Manifest.permission.POST_NOTIFICATIONS
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.os.Looper
import android.os.SystemClock
import androidx.test.core.app.ApplicationProvider
import com.plhery.eclipsespot.times.DAY
import com.plhery.eclipsespot.times.minus
import com.plhery.eclipsespot.times.plus
import java.time.Instant
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.shadows.ShadowAlarmManager

internal val malaga = Spot(
    "2027-08-02", 36.7196, -4.4115, "Playa de La Malagueta", "Málaga, Spain", "Europe/Madrid", "You’ll see it.", "1 min 55", whole = true,
)

@RunWith(RobolectricTestRunner::class)
class MineTest {
    private val app = ApplicationProvider.getApplicationContext<EclipseSpot>()
    private val alarms = shadowOf(app.getSystemService(AlarmManager::class.java))
    private val notes = app.getSystemService(NotificationManager::class.java)
    private val mine get() = app.mine
    private val start = malaga.local!!.start

    @Before fun allow() {
        Tries.noSignal = true
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
        shadowOf(app).grantPermissions(POST_NOTIFICATIONS)
        shadowOf(notes).setNotificationsEnabled(true)
    }

    /** When it will ring, in seconds before the dark. */
    private fun bells() = alarms.scheduledAlarms.map { start - Instant.ofEpochMilli(it.triggerAtMs) }.map { Math.round(it) }.sortedDescending()
    @Suppress("DEPRECATION")
    private fun bellsSet() = alarms.scheduledAlarms.map { shadowOf(it.operation!!).savedIntent }
    private fun send(action: String) {
        app.sendBroadcast(Intent(action).setClass(app, Again::class.java))
        shadowOf(Looper.getMainLooper()).idle()
    }
    private fun rings(which: Int) = bellsSet()
        .first { it.data.toString() == "bell:${malaga.date}/$which" }
        .let {
            app.sendBroadcast(it)
            shadowOf(Looper.getMainLooper()).idle()
        }
    private fun note() = notes.activeNotifications.singleOrNull()?.notification

    @Test fun `it rings half an hour and five minutes before, and speaks up the day before`() {
        mine.choose(malaga)
        assertEquals(malaga.date, mine.shown.value)
        assertTrue(mine.ring(malaga, true))
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
        // The two as alarms, which wake a sleeping phone and show beside its clock.
        assertEquals(2, alarms.scheduledAlarms.count { it.alarmClockInfo != null })
        mine.ring(malaga, false)
        assertEquals(emptyList<Long>(), bells())
    }

    @Test fun `it does not say that it will ring when the phone won't`() {
        mine.choose(malaga)
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        assertFalse(mine.ring(malaga, true))
        ShadowAlarmManager.setCanScheduleExactAlarms(true)
        shadowOf(notes).setNotificationsEnabled(false)
        assertFalse(mine.ring(malaga, true))
        assertEquals(emptySet<String>(), mine.rings.value)
        assertEquals(emptyList<Long>(), bells())
    }

    @Test fun `nor when somebody has turned the bell itself off`() {
        app.ringer.channels()
        assertTrue(app.ringer.allowed)
        for (quiet in listOf(NotificationManager.IMPORTANCE_NONE, NotificationManager.IMPORTANCE_LOW)) {
            notes.getNotificationChannel(Ringer.BELL).importance = quiet
            assertFalse(app.ringer.allowed)
        }
    }

    @Test fun `another spot, another time`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        mine.choose(malaga.copy(lat = 25.6872, lon = 32.6396, name = "Luxor"))
        val luxor = mine.all.value.getValue(malaga.date).local!!.start
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells().map { it + Math.round(luxor - start) })
        mine.remove(mine.all.value.getValue(malaga.date))
        assertEquals(emptyList<Long>(), bells())
        assertNull(mine.shown.value)
    }

    @Test fun `a phone five minutes fast rings in time`() {
        val ringer = Ringer(app) { Instant.now() - 300.0 }
        ringer.on(malaga)
        assertEquals(listOf(DAY.toLong() + 7200 - 300, 1500, 0), bells())
    }

    @Test fun `a phone that was off still rings`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        // Opening the app does it too, by itself.
        app.ringer.off(malaga)
        mine.ringAgain(all = false)
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
        for (action in listOf(Intent.ACTION_BOOT_COMPLETED, Intent.ACTION_MY_PACKAGE_REPLACED, Intent.ACTION_TIME_CHANGED)) {
            app.ringer.off(malaga)
            assertEquals(emptyList<Long>(), bells())
            send(action)
            assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
        }
    }

    @Test fun `without knowing the time it leaves alone what is set`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        // This phone is five minutes fast, and was told so.
        Ringer(app) { Instant.now() - 300.0 }.on(malaga)
        val set = listOf(DAY.toLong() + 7200 - 300, 1500, 0)
        mine.ringAgain(all = false)
        assertEquals(set, bells())
        mine.ringAgain(all = true)
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
    }

    @Test fun `only a hand turns it off`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        val kept = app.getSharedPreferences("mine", Context.MODE_PRIVATE)
        // Started by its last bell: nothing is left to be set, and it has to ring.
        val now = start - 300.0
        Mine(kept, Ringer(app) { now }, { now }, true).run {
            ringAgain(all = true)
            assertTrue(wants(malaga.date))
        }
        // The phone doesn't let it for a while. Then it does not say that it will.
        shadowOf(notes).setNotificationsEnabled(false)
        mine.ringAgain(all = true)
        assertEquals(emptySet<String>(), mine.rings.value)
        // Somebody may allow it again without opening the app.
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
        shadowOf(notes).setNotificationsEnabled(true)
        mine.ringAgain(all = true)
        assertEquals(setOf(malaga.date), mine.rings.value)
        assertEquals(listOf(DAY.toLong() + 7200, 1800, 300), bells())
    }

    @Test fun `another spot, while the phone doesn't let it ring`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        shadowOf(notes).setNotificationsEnabled(false)
        mine.choose(malaga.copy(lat = 36.72, name = "Málaga"))
        assertEquals(emptySet<String>(), mine.rings.value)
        assertTrue(mine.wants(malaga.date))
        shadowOf(notes).setNotificationsEnabled(true)
        mine.ringAgain(all = false)
        assertEquals(setOf(malaga.date), mine.rings.value)
        assertEquals(3, bells().size)
    }

    @Test fun `it rings until somebody closes it`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        rings(1800)
        val note = note()!!
        assertEquals("Dark in 30 minutes", note.extras.getString(Notification.EXTRA_TITLE))
        assertEquals(malaga.name, note.extras.getString(Notification.EXTRA_TEXT))
        assertTrue(note.flags and Notification.FLAG_INSISTENT != 0)
        // The sound of an alarm: on a silent phone too.
        assertEquals(AudioAttributes.USAGE_ALARM, notes.getNotificationChannel(note.channelId).audioAttributes.usage)
        shadowOf(note.actions.single().actionIntent).run { app.sendBroadcast(savedIntent) }
        shadowOf(Looper.getMainLooper()).idle()
        assertNull(note())
    }

    @Test fun `the day before it speaks softly`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        rings(Ringer.REHEARSAL)
        val note = note()!!
        assertEquals("Stand here at ${clock(app, start - DAY, malaga.clocks)}. Sun on your face? You’ll see it.", note.extras.getString(Notification.EXTRA_TEXT))
        assertEquals(NotificationManager.IMPORTANCE_LOW, notes.getNotificationChannel(note.channelId).importance)
    }

    @Test fun `an alarm that comes after it was turned off stays silent`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        val late = bellsSet()
        mine.ring(malaga, false)
        late.forEach(app::sendBroadcast)
        shadowOf(Looper.getMainLooper()).idle()
        assertNull(note())
    }

    @Test fun `spots are still there the next time, without their land on another phone`() {
        mine.choose(malaga)
        mine.ring(malaga, true)
        val kept = app.getSharedPreferences("mine", Context.MODE_PRIVATE)
        fun next(hasLand: Boolean, now: Instant = Instant.now()) = Mine(kept, app.ringer, { now }, hasLand)
        assertEquals(malaga, next(true).all.value[malaga.date])
        assertTrue(next(true).wants(malaga.date))
        assertFalse(next(false).all.value.getValue(malaga.date).whole)
        // That day the app opens at the spot.
        assertNull(next(true).shown.value)
        assertEquals(malaga.date, next(true, start - 3600.0).shown.value)
        assertNull(next(true, start + DAY).shown.value)
    }

    @Test fun `the next one is the one that comes first, until it is over everywhere`() {
        val chile = malaga.copy(date = "2027-02-06", lat = -43.2, lon = -65.3)
        mine.choose(malaga)
        mine.choose(chile)
        val kept = app.getSharedPreferences("mine", Context.MODE_PRIVATE)
        fun next(now: Instant) = Mine(kept, app.ringer, { now }, true).next()?.date
        assertEquals(chile.date, next(Instant.now()))
        assertEquals(malaga.date, next(chile.local!!.last + DAY))
        assertEquals(malaga.date, next(malaga.local!!.last))
        assertNull(next(malaga.local!!.last + DAY))
    }

    @Test fun `where the site shows it`() {
        assertEquals("#2027-08-02/36.7196,-4.4115/Playa%20de%20La%20Malagueta", malaga.page)
        assertEquals("#2027-08-02/0.00012,-4.4115/M%C3%A1laga", malaga.copy(lat = 0.00012, name = "Málaga").page)
    }

    @Test fun `should it be gone, the phone says that they have to be on again`() {
        mine.choose(malaga)
        app.ringer.back(100.0)
        app.ringer.back(105.0)
        val alarm = alarms.scheduledAlarms.single()
        assertEquals(AlarmManager.ELAPSED_REALTIME_WAKEUP, alarm.getType())
        assertEquals(105_000.0, alarm.triggerAtMs - SystemClock.elapsedRealtime().toDouble(), 100.0)
        val said = bellsSet().single()
        // It has said so itself.
        app.ringer.back(null)
        assertEquals(0, alarms.scheduledAlarms.size)
        // Or not.
        app.sendBroadcast(said)
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals("Time’s up! Glasses back on!", note()!!.extras.getString(Notification.EXTRA_TITLE))
        assertTrue(note()!!.flags and Notification.FLAG_INSISTENT != 0)
        // The app itself was first: once is enough.
        app.ringer.back(105.0)
        app.ringBack()
        assertEquals(0, alarms.scheduledAlarms.size)
        // Late, but it has said so.
        app.ringer.back(null)
        assertNull(note())
    }

    @Test fun `while the glasses are off the phone may not stop it`() {
        mine.choose(malaga)
        Keeper.start(app, 110.0)
        val service = shadowOf(app).nextStartedService
        assertEquals(Keeper::class.java.name, service.component!!.className)
        assertEquals(110_000, service.getLongExtra("left", 0))
        fun title(note: Notification) = note.extras.getString(Notification.EXTRA_TITLE)
        val keeper = Robolectric.buildService(Keeper::class.java, service).create().startCommand(0, 1)
        val shown = shadowOf(keeper.get()).lastForegroundNotification
        assertEquals("Glasses off!", title(shown))
        assertTrue(Keeper.on)
        // As soon as they have to be on it no longer says that they are off.
        app.ringer.keepsOn()
        assertEquals("Time’s up! Glasses back on!", title(shadowOf(notes).getNotification(1)))
        // Whoever closes it is told by the phone.
        app.ringer.back(105.0)
        @Suppress("DEPRECATION")
        app.sendBroadcast(shadowOf(shown.actions.single().actionIntent).savedIntent)
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(Keeper::class.java.name, shadowOf(app).nextStoppedService.component!!.className)
        keeper.destroy()
        assertFalse(Keeper.on)
        assertEquals("back:on", bellsSet().single { it.data?.scheme == "back" }.dataString)
    }

    @Test fun `nobody can close it on a phone that would ring late`() {
        ShadowAlarmManager.setCanScheduleExactAlarms(false)
        assertNull(app.ringer.keeps(100_000).actions)
        assertEquals(1, app.ringer.keeps(0).actions.size)
    }

    @Test fun `without notifications it is kept going to say it itself`() {
        shadowOf(notes).setNotificationsEnabled(false)
        app.ringBack()
        shadowOf(Looper.getMainLooper()).idle()
        assertEquals(Keeper::class.java.name, shadowOf(app).nextStartedService.component!!.className)
    }
}
