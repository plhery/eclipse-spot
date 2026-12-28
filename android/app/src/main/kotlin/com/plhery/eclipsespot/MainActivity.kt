package com.plhery.eclipsespot

import android.Manifest.permission.ACCESS_COARSE_LOCATION
import android.Manifest.permission.ACCESS_FINE_LOCATION
import android.Manifest.permission.CAMERA
import android.Manifest.permission.POST_NOTIFICATIONS
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager.PERMISSION_GRANTED
import android.location.Location
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.util.Log
import android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts.RequestMultiplePermissions
import androidx.activity.result.contract.ActivityResultContracts.StartActivityForResult
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.core.content.IntentCompat
import androidx.core.net.toUri
import androidx.core.view.WindowCompat
import androidx.lifecycle.lifecycleScope
import androidx.lifecycle.withResumed
import com.plhery.eclipsespot.times.Glasses
import com.plhery.eclipsespot.times.minus
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class MainActivity : ComponentActivity() {
    private lateinit var pages: Pages

    /** One question at a time. */
    private val one = Mutex()
    private var answered = CompletableDeferred<Boolean>()
    private val permissions = registerForActivityResult(RequestMultiplePermissions()) { answered.complete(it.isNotEmpty()) }
    private val settings = registerForActivityResult(StartActivityForResult()) { answered.complete(true) }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        // How loud the alarm and the voice are, and not a film.
        volumeControlStream = AudioManager.STREAM_ALARM
        if (savedInstanceState == null) hear(intent)
        pages = Pages(this, savedInstanceState?.getString("at").orEmpty())

        val app = app
        lifecycleScope.launch {
            app.awake.on.collect { if (it) window.addFlags(FLAG_KEEP_SCREEN_ON) else window.clearFlags(FLAG_KEEP_SCREEN_ON) }
        }
        lifecycleScope.launch {
            // Once: whoever closes the question without an answer isn't asked again every few minutes.
            app.walk.wants.first { it }
            askForTheDay()
        }
        setContent {
            val all by app.mine.all.collectAsState()
            val shown by app.mine.shown.collectAsState()
            val wanted by app.mine.wanted.collectAsState()
            val off by app.today.off.collectAsState()
            val spot = all[shown]
            // What is under the clock and the battery: paper, or a sky.
            var low by remember(shown) { mutableStateOf(false) }
            // Through the camera.
            var looking by remember(shown) { mutableStateOf(false) }
            val paper = off == null && !looking && if (spot != null) low else !(pages.atSpot && pages.knowsBars)
            // Turning the phone sets both back to what `enableEdgeToEdge` thinks.
            LaunchedEffect(paper, off == null, LocalConfiguration.current) {
                WindowCompat.getInsetsController(window, window.decorView).run {
                    isAppearanceLightStatusBars = paper
                    isAppearanceLightNavigationBars = off == null
                }
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                // The phone keeps a picture for when one goes from app to app, also after the light is back.
                LaunchedEffect(off == null) { setRecentsScreenshotEnabled(off == null) }
            }
            /** Out of reach under something else, for whoever is told what is on the screen. */
            fun under(it: Boolean) = Modifier.fillMaxSize().then(if (it) Modifier.clearAndSetSemantics {} else Modifier)
            Look {
                Site(pages, all, wanted, covered = spot != null || off != null)
                AnimatedContent(
                    spot, under(looking || off != null), contentKey = { it?.date },
                    transitionSpec = {
                        (if (targetState == null) EnterTransition.None else slideInVertically { it }) togetherWith
                            if (initialState == null) ExitTransition.None else slideOutVertically { it }
                    },
                ) {
                    if (it != null) {
                        SpotSheet(
                            it, app, onBell = { on -> lifecycleScope.launch { ring(it, on) } },
                            onForgets = { lifecycleScope.launch { remind() } }, onLook = { looking = true },
                            onPaper = { over -> low = over },
                        )
                        BackHandler { app.mine.shown.value = null }
                    }
                }
                if (looking && spot != null) {
                    Box(under(off != null)) {
                        LookUp(spot, app, ::mayLook, where = { askWhere(); app.walk.here() }, onClose = { looking = false })
                    }
                    BackHandler { looking = false }
                }
                off?.let {
                    Dark(it, app.clock)
                    // Nobody looks at the phone then.
                    BackHandler {}
                }
            }
        }
    }
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        hear(intent)
    }

    /** An alarm that was tapped: "spot:2027-08-02". */
    private fun hear(intent: Intent) {
        Tries.read(intent)
        val date = intent.data?.takeIf { it.scheme == "spot" }?.schemeSpecificPart ?: return
        if (date in app.mine.all.value) app.mine.shown.value = date
    }
    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString("at", pages.at)
    }
    override fun onStart() {
        super.onStart()
        pages.view.onResume()
    }
    override fun onStop() {
        super.onStop()
        pages.view.onPause()
    }
    override fun onDestroy() {
        super.onDestroy()
        pages.view.destroy()
    }

    /** Whether there was an answer, and not only somebody who left the app and came back. */
    private suspend fun ask(show: () -> Unit) = one.withLock {
        answered = CompletableDeferred()
        lifecycle.withResumed(show)
        answered.await()
    }
    private suspend fun askWhere() {
        // Once more for whoever left meanwhile: without it there is no voice.
        repeat(2) {
            if (app.walk.precise || ask { permissions.launch(arrayOf(ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION)) }) return
        }
    }

    /** Where the phone is, and to ring when the glasses have to be on again. Nobody is asked in the dark. */
    private suspend fun askForTheDay() {
        askWhere()
        val local = app.mine.next()?.local?.takeIf { Glasses.off(it) != null && app.clock.now < it.start - 120.0 } ?: return
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU || app.ringer.shows) return
        // Whoever has said no once is left alone.
        if (shouldShowRequestPermissionRationale(POST_NOTIFICATIONS)) return
        ask { permissions.launch(arrayOf(POST_NOTIFICATIONS)) }
        // A new phone has the spots, and who wants to be woken, not the alarms.
        app.mine.ringAgain(all = false)
    }

    /** Where the phone is, or nothing. */
    fun whereabouts(then: (Location?) -> Unit) {
        lifecycleScope.launch {
            askWhere()
            then(app.walk.here())
        }
    }

    /** Whether the camera may be used. Whoever said no for good is taken to the phone's settings, but only when they want it. */
    private suspend fun mayLook(again: Boolean): Boolean {
        fun may() = checkSelfPermission(CAMERA) == PERMISSION_GRANTED
        if (may()) return true
        val before = shouldShowRequestPermissionRationale(CAMERA)
        val said = ask { permissions.launch(arrayOf(CAMERA)) }
        if (again && !may() && said && !before && !shouldShowRequestPermissionRationale(CAMERA)) {
            open(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, "package:$packageName".toUri()))
        }
        return may()
    }

    /** Whoever said no to it for good has to change that in the phone's settings. */
    private suspend fun ring(spot: Spot, on: Boolean) {
        val ringer = app.ringer
        if (on && !ringer.allowed) {
            var forGood = true
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU && !ringer.shows) {
                val before = shouldShowRequestPermissionRationale(POST_NOTIFICATIONS)
                val said = ask { permissions.launch(arrayOf(POST_NOTIFICATIONS)) }
                forGood = said && !before && !shouldShowRequestPermissionRationale(POST_NOTIFICATIONS)
            }
            if (!ringer.allowed && forGood) {
                open(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName))
            }
        }
        if (on && ringer.allowed && !ringer.onTime) {
            open(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, "package:$packageName".toUri()))
        }
        app.mine.ring(spot, on)
    }

    /** So that the phone doesn't stop the alarm of an app that nobody has opened for a long time. */
    private suspend fun remind() = open(IntentCompat.createManageUnusedAppRestrictionsIntent(this, packageName))

    /** A page of the phone's settings, and back. */
    private suspend fun open(page: Intent) {
        try {
            ask { settings.launch(page) }
        } catch (e: ActivityNotFoundException) {
            Log.w("MainActivity", e)
        }
    }

    fun share(words: String) =
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, words), null))
}

/** With whatever the phone opens such a link. */
fun Context.show(link: Uri) {
    try {
        startActivity(Intent(Intent.ACTION_VIEW, link))
    } catch (e: ActivityNotFoundException) {
        Log.w("MainActivity", e)
    }
}
