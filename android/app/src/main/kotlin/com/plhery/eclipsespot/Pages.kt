package com.plhery.eclipsespot

import android.annotation.SuppressLint
import android.net.Uri
import android.view.View
import android.view.ViewGroup.LayoutParams
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.res.colorResource
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.net.toUri
import androidx.core.view.doOnLayout
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.ScriptHandler
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlin.math.roundToInt
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.JsonPrimitive
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.contentOrNull
import kotlinx.serialization.json.decodeFromJsonElement
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.jsonPrimitive
import kotlinx.serialization.json.put

/** The map and the view from a spot: the site's own pages, from inside the app. */
@Composable
fun Site(pages: Pages, all: Map<String, Spot>, wanted: String?, covered: Boolean) {
    val size = LocalWindowInfo.current.containerDpSize
    val letters = LocalDensity.current.fontScale
    LaunchedEffect(pages.view, size, letters) { pages.fit(size.width.value, size.height.value, letters) }
    LaunchedEffect(pages.view, all) { pages.say(all) }
    // Not before the page is there: it would be lost on the way.
    LaunchedEffect(wanted, pages.there) { if (pages.there) wanted?.let(pages::go) }
    BackHandler(pages.deep) { pages.view.goBack() }
    Box(Modifier.fillMaxSize().background(colorResource(R.color.sky))) {
        key(pages.view) {
            AndroidView(
                { pages.view },
                // The pages themselves keep off the phone's bars, if its web view tells them where those are.
                if (pages.knowsBars) Modifier.fillMaxSize() else Modifier.fillMaxSize().safeDrawingPadding(),
            ) {
                it.importantForAccessibility =
                    if (covered) View.IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS else View.IMPORTANT_FOR_ACCESSIBILITY_AUTO
            }
        }
    }
}

/**
 * Speaks with the pages: src/shell.ts is the other end.
 *
 * @param at where they begin: "#2027-08-02/36.7,-4.4/Málaga".
 */
@SuppressLint("RequiresFeature") // Asked for once, in `make`.
class Pages(private val activity: MainActivity, private var start: String) {
    private val mine = activity.app.mine
    private val shelf = activity.app.shelf
    private var said = mine.all.value
    private var spots: ScriptHandler? = null
    private var room = ""

    /** Whether there is a page yet. */
    var there by mutableStateOf(false)
        private set
    /** Whether there is a page to go back to. */
    var deep by mutableStateOf(false)
        private set
    /** Whether it is the view from a spot: there is sky under the clock and the battery. */
    var atSpot by mutableStateOf(start.isSpot)
        private set
    var view by mutableStateOf(make(start))
        private set
    val knowsBars = (WebViewCompat.getCurrentWebViewPackage(activity)?.versionName?.substringBefore('.')?.toIntOrNull() ?: 0) >= 136

    /** What the page shows. */
    val at get() = view.url?.let { it.toUri().encodedFragment?.let { page -> "#$page" }.orEmpty() } ?: start

    @SuppressLint("SetJavaScriptEnabled")
    private fun make(at: String) = WebView(activity).apply {
        layoutParams = LayoutParams(MATCH_PARENT, MATCH_PARENT)
        setBackgroundColor(context.getColor(R.color.sky))
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            mediaPlaybackRequiresUserGesture = false
            useWideViewPort = true
            // The letters grow with the whole page: see `fit`.
            textZoom = 100
            allowFileAccess = false
            allowContentAccess = false
        }
        webViewClient = Client()
        if (WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) &&
            WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
        ) {
            WebViewCompat.addWebMessageListener(this, "phone", ORIGIN) { _, message, _, isMain, reply ->
                if (isMain) message.data?.let { heard(it, reply) }
            }
            WebViewCompat.addDocumentStartJavaScript(this, HELPERS, ORIGIN)
            spots = WebViewCompat.addDocumentStartJavaScript(this, tell(said), ORIGIN)
        }
        // The page in the language the app speaks: another one can be chosen in the phone's settings.
        val tag = context.getString(R.string.tag)
        val folder = if (tag == "pt-BR") "pt-br/" else if (tag == "en") "" else "${tag.take(2)}/"
        // Not before it has its size: the map would open for a screen without any.
        doOnLayout { loadUrl("$HOME$folder?lang=${tag.take(2)}$at") }
    }

    /** To a spot, as if somebody had followed a link to it. */
    fun go(page: String) {
        mine.wanted.value = null
        view.evaluateJavascript("location.hash = ${JsonPrimitive(page)}", null)
    }

    private fun tell(all: Map<String, Spot>): String {
        val where = json.encodeToString(all.mapValues { (_, spot) -> mapOf("lat" to spot.lat, "lon" to spot.lon) })
        return "window.mine = $where; dispatchEvent(new Event('mine'));"
    }
    fun say(all: Map<String, Spot>) {
        if (all == said) return
        said = all
        view.evaluateJavascript(tell(all), null)
        // For a page that starts again.
        spots?.remove() ?: return
        spots = WebViewCompat.addDocumentStartJavaScript(view, tell(all), ORIGIN)
    }

    /** With larger letters the pages are laid out as on a smaller phone, but never a smaller one than there is. */
    fun fit(width: Float, height: Float, letters: Float) {
        val scale = minOf(letters, 1.6f, width / 320, height / 568)
        val across = (width / scale).roundToInt()
        room = if (scale > 1) "width=$across, initial-scale=${width / across}" else "width=device-width, initial-scale=1"
        fit()
    }
    private fun fit() = view.evaluateJavascript(
        "document.querySelector('meta[name=viewport]').content = '$room, viewport-fit=cover'", null,
    )

    /** What a page asks for. */
    private fun heard(message: String, reply: JavaScriptReplyProxy) {
        val what = json.parseToJsonElement(message).jsonObject
        fun word(key: String) = what[key]?.jsonPrimitive?.contentOrNull
        fun answer(more: JsonObject = JsonObject(emptyMap())) {
            reply.postMessage(JsonObject(more + ("id" to what.getValue("id"))).toString())
        }
        when (word("do")) {
            "mine" -> mine.choose(json.decodeFromJsonElement<Spot>(what))
            "open" -> mine.shown.value = word("date")
            "share" -> activity.share(listOfNotNull(word("text"), word("url")).joinToString("\n"))
            "where" -> return activity.whereabouts { here ->
                answer(
                    if (here == null) buildJsonObject { put("no", "No place") } else buildJsonObject {
                        put("yes", buildJsonObject {
                            put("latitude", here.latitude)
                            put("longitude", here.longitude)
                            put("accuracy", here.accuracy)
                        })
                    },
                )
            }
        }
        answer()
    }

    private inner class Client : WebViewClient() {
        /** Comes from many threads, never from the screen's. */
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
            if (!request.url.isOurs) return null
            val range = request.requestHeaders.entries.firstOrNull { it.key.equals("Range", ignoreCase = true) }?.value
            val reply = shelf.answer(request.url.path.orEmpty().removePrefix("/"), request.url.encodedQuery, range)
            return WebResourceResponse(reply.type, null, reply.status, PHRASES[reply.status] ?: "Sorry", reply.more, reply.body)
        }

        /** Links out of the pages open where they belong. */
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
            if (request.url.isOurs) return false
            activity.show(request.url)
            return true
        }
        override fun doUpdateVisitedHistory(view: WebView, url: String, isReload: Boolean) {
            there = true
            deep = view.canGoBack()
            atSpot = at.isSpot
        }
        override fun onPageFinished(view: WebView, url: String) = fit()

        /** The phone needed the memory: the page starts again where it was. */
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            start = at
            there = false
            deep = false
            this@Pages.view = make(start)
            view.destroy()
            return true
        }
    }

    private companion object {
        /** Nobody else has it: Google keeps it for apps. */
        const val HOME = "https://appassets.androidplatform.net/"
        val ORIGIN = setOf(HOME.removeSuffix("/"))
        /** "#2027-08-02/36.7,-4.4/Málaga". A town's own page has its name there. */
        val String.isSpot get() = contains(Regex("""/-?\d+\.\d+,"""))
        val Uri.isOurs get() = toString().startsWith(HOME)
        val PHRASES = mapOf(200 to "OK", 206 to "Partial Content", 404 to "Not Found", 504 to "No Signal")

        /** What a page may not do by itself here, asked for as on an iPhone. */
        const val HELPERS = """(() => {
            const asked = new Map();
            let last = 0;
            phone.onmessage = ({ data }) => {
              const { id, yes, no } = JSON.parse(data);
              asked.get(id)[no ? 1 : 0](no ?? yes);
              asked.delete(id);
            };
            const app = {
              postMessage: (what) => new Promise((...then) => {
                asked.set(++last, then);
                phone.postMessage(JSON.stringify({ ...what, id: last }));
              }),
            };
            window.webkit = { messageHandlers: { app } };
            Object.defineProperty(navigator, 'geolocation', {
              value: { getCurrentPosition: (yes, no) => app.postMessage({ do: 'where' }).then((coords) => yes({ coords }), no) },
            });
            navigator.share = (what) => app.postMessage({ do: 'share', ...what });
          })()"""
    }
}
