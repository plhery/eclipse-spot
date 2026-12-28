package com.plhery.eclipsespot

import android.content.Context
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.hardware.camera2.CameraCharacteristics
import android.location.Location
import android.util.Log
import androidx.annotation.OptIn
import androidx.camera.camera2.interop.ExperimentalCamera2Interop
import androidx.camera.camera2.interop.cameraCharacteristics
import androidx.camera.core.CameraInfo
import androidx.camera.core.CameraSelector
import androidx.camera.core.InitializationException
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceRequest
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.lifecycle.awaitInstance
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.LifecycleOwner
import com.plhery.eclipsespot.times.Bearing
import com.plhery.eclipsespot.times.Compass
import com.plhery.eclipsespot.times.Gaze
import com.plhery.eclipsespot.times.Held
import com.plhery.eclipsespot.times.Place
import com.plhery.eclipsespot.times.Point
import com.plhery.eclipsespot.times.sun
import java.time.Instant
import kotlin.math.PI
import kotlin.math.atan
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.awaitCancellation

/** Degrees along the longer side of a phone's picture, for one that doesn't say. */
private const val WIDE = 69.0

/** Degrees a compass is easily wrong by when it doesn't say, and at best. */
private const val EASILY = 15.0
private const val BEST = 8.0
private const val WORST = 25.0

/** The camera, the compass and the place, for as long as somebody looks up through the phone. */
class Eyes(private val context: Context, towards: Bearing) : SensorEventListener {
    /** Where the camera's picture goes, once it may. */
    var picture by mutableStateOf<SurfaceRequest?>(null)
        private set

    /** The picture is there. */
    var sees by mutableStateOf(false)
    var refused by mutableStateOf(false)

    /** Where the phone is. */
    var here by mutableStateOf<Location?>(null)

    /** Somebody has set it by the Sun, and has looked through the phone ever since. */
    var exact by mutableStateOf(false)
        private set
    var turned = Bearing(towards.azimuth, min(towards.altitude, 60.0))

    /** Degrees the compass is wrong by, and those a finger on the Sun may be beside it. */
    private var wrong = 0.0
    private var near = 0.0
    private var wide = WIDE

    private val sensors = context.getSystemService(SensorManager::class.java)
    private val north = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
        ?: sensors.getDefaultSensor(Sensor.TYPE_GEOMAGNETIC_ROTATION_VECTOR)
    private val smooth = sensors.getDefaultSensor(Sensor.TYPE_GAME_ROTATION_VECTOR)
    private val compass = Compass()
    private val turning = FloatArray(9)

    /** Without a compass, a finger looks around. */
    val byHand = north == null

    fun feel() = listOfNotNull(north, smooth.takeIf { north != null }).forEach {
        sensors.registerListener(this, it, SensorManager.SENSOR_DELAY_GAME)
    }
    fun rest() {
        sensors.unregisterListener(this)
        compass.forget()
        exact = false
    }
    override fun onAccuracyChanged(sensor: Sensor, accuracy: Int) = Unit
    override fun onSensorChanged(event: SensorEvent) {
        SensorManager.getRotationMatrixFromVector(turning, event.values)
        if (event.sensor.type == Sensor.TYPE_GAME_ROTATION_VECTOR) {
            compass.turned(Held.of(turning))
        } else {
            val doubt = event.values.getOrNull(4)?.takeIf { it > 0 }?.let { Math.toDegrees(it.toDouble()) }
            compass.compass(Held.of(turning), doubt, event.timestamp / 1e9)
        }
    }

    /** Shows what is behind the phone, until it is stopped. If the camera doesn't start, one can ask for it again. */
    suspend fun look(owner: LifecycleOwner) = try {
        show(owner)
    } catch (e: IllegalArgumentException) {
        // There is none.
        Log.w("Eyes", e)
    } catch (e: CancellationException) {
        throw e
    } catch (e: IllegalStateException) {
        broken(e)
    } catch (e: InitializationException) {
        broken(e)
    }
    private fun broken(e: Exception) {
        Log.w("Eyes", e)
        refused = true
    }
    private suspend fun show(owner: LifecycleOwner) {
        val cameras = ProcessCameraProvider.awaitInstance(context)
        val shape = ResolutionSelector.Builder().setAspectRatioStrategy(AspectRatioStrategy.RATIO_16_9_FALLBACK_AUTO_STRATEGY).build()
        val preview = Preview.Builder().setResolutionSelector(shape).build()
        preview.setSurfaceProvider { picture = it }
        try {
            wide = cameras.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, preview).cameraInfo.wide ?: WIDE
            awaitCancellation()
        } finally {
            cameras.unbind(preview)
            picture = null
            sees = false
        }
    }

    /** What is where on a screen of that size, turned to the right by so many quarters. */
    fun gaze(width: Double, height: Double, quarters: Int): Gaze? {
        val own = compass.own
        val north = compass.north
        if (!byHand && (own == null || north == null)) return null
        val slim = picture?.resolution?.let { max(it.width, it.height).toDouble() / min(it.width, it.height) } ?: (16.0 / 9)
        return Gaze(
            if (byHand) Held.towards(turned) else own!!.turned(quarters),
            if (byHand) 0.0 else lean - north!! + wrong,
            Gaze.focal(width, height, wide, slim),
            Point(width / 2, height / 2),
        )
    }

    /** Degrees from the compass's north to the true one. */
    private val lean get() = here?.run {
        GeomagneticField(latitude.toFloat(), longitude.toFloat(), altitude.toFloat(), time).declination.toDouble()
    } ?: 0.0

    /** Degrees the picture may be off by to either side. As long as it doesn't know where it is, it shows the wrong north too. */
    val doubt get() = when {
        byHand -> 0.0
        exact -> near
        here == null -> WORST
        else -> (compass.doubt ?: EASILY).coerceIn(BEST, WORST)
    }

    /** The Sun as it stands then where the phone is. */
    fun sun(at: Instant) = here?.let { sun(Place(it.latitude, it.longitude), at) }

    /** The Sun is there on the screen: false if it cannot be. */
    fun set(sun: Bearing, p: Point, gaze: Gaze): Boolean {
        wrong = gaze.wrongBy(sun, p, wrong) ?: return false
        near = min(WORST, 3 / cos(Math.toRadians(sun.altitude)))
        compass.shown = true
        exact = true
        return true
    }
}

/** Degrees from one end of its picture's longer side to the other, if it says and that can be. */
@get:OptIn(ExperimentalCamera2Interop::class)
private val CameraInfo.wide: Double?
    get() {
        val it = cameraCharacteristics
        val focal = it[CameraCharacteristics.LENS_INFO_AVAILABLE_FOCAL_LENGTHS]?.firstOrNull() ?: return null
        val size = it[CameraCharacteristics.SENSOR_INFO_PHYSICAL_SIZE] ?: return null
        val all = it[CameraCharacteristics.SENSOR_INFO_PIXEL_ARRAY_SIZE] ?: return null
        val used = it[CameraCharacteristics.SENSOR_INFO_ACTIVE_ARRAY_SIZE] ?: return null
        val long = size.width.toDouble() * used.width() / all.width
        return (2 * atan(long / 2 / focal) * 180 / PI).takeIf { it in 45.0..95.0 }
    }
