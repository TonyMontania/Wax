package app.wax

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.ComponentName
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.WindowInsets
import android.view.ViewTreeObserver
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
import com.google.zxing.integration.android.IntentIntegrator
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.Executors

private const val HOME = "https://wax.invalid"

/** The interface is a page (assets/index.html); this gives it the player, the downloads and the computer */
class MainActivity : Activity(), Player.Listener {
    private lateinit var web: WebView
    private var controller: ListenableFuture<MediaController>? = null
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newCachedThreadPool()
    /** What the page asks of the player, in order and without making the page wait */
    private val orders = Executors.newSingleThreadExecutor()
    @Volatile private var drawn = false
    private val player get() = WaxPlayer.exo

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(saved: Bundle?) {
        super.onCreate(saved)
        web = WebView(this)
        web.setBackgroundColor(getColor(R.color.bg))
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.isVerticalScrollBarEnabled = false
        web.webViewClient = Pages()
        web.addJavascriptInterface(Bridge(), "Native")
        if (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE != 0) WebView.setWebContentsDebuggingEnabled(true)
        val root = FrameLayout(this)
        root.addView(web)
        root.setOnApplyWindowInsetsListener { v, i ->
            if (Build.VERSION.SDK_INT >= 30) {
                val b = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout() or WindowInsets.Type.ime())
                v.setPadding(b.left, b.top, b.right, b.bottom)
                WindowInsets.CONSUMED
            } else v.onApplyWindowInsets(i)
        }
        setContentView(root)
        // Android's own start screen stays until there's something to see
        val since = SystemClock.elapsedRealtime()
        root.viewTreeObserver.addOnPreDrawListener(object : ViewTreeObserver.OnPreDrawListener {
            override fun onPreDraw(): Boolean {
                val ready = drawn || SystemClock.elapsedRealtime() - since > 3000
                if (ready) root.viewTreeObserver.removeOnPreDrawListener(this) else root.postInvalidateDelayed(30)
                return ready
            }
        })
        player.addListener(this)
        web.loadUrl("$HOME/index.html")
        pairFrom(intent)
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        pairFrom(intent)
    }

    override fun onStart() {
        super.onStart()
        // Connecting to the service is what keeps the music playing with the app closed
        controller = MediaController.Builder(this, SessionToken(this, ComponentName(this, PlayerService::class.java))).buildAsync()
        refresh()
        tell()
        main.post(clock)
    }

    override fun onStop() {
        main.removeCallbacks(clock)
        controller?.let(MediaController::releaseFuture)
        super.onStop()
    }

    override fun onDestroy() {
        player.removeListener(this)
        web.destroy()
        work.shutdown()
        orders.shutdown()
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() = web.evaluateJavascript("wax.back()") { if (it != "true") moveTaskToBack(true) }

    /* ───────────── The computer ───────────── */

    private fun say(what: String, value: Any?) = main.post { if (!isDestroyed) web.evaluateJavascript("wax.on('$what', $value)", null) }

    private fun pairFrom(intent: Intent?) {
        val uri = intent?.data ?: return
        intent.data = null
        // Anything can open a wax:// link: changing the computer is the person's decision
        val v = JSONObject().put("host", uri.getQueryParameter("host")).put("key", uri.getQueryParameter("key"))
        pending = v
        say("pair", v)
    }
    @Volatile private var pending: JSONObject? = null

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(request: Int, result: Int, data: Intent?) {
        super.onActivityResult(request, result, data)
        IntentIntegrator.parseActivityResult(request, result, data)?.contents?.let { say("scan", JSONObject.quote(it)) }
    }

    private fun refresh() {
        if (!Wax.paired) return
        work.execute {
            try {
                val changed = Wax.refresh()
                if (changed) say("library", true)
                say("online", true)
                if (changed || !covers) Images.syncAll()
                covers = true
            } catch (_: Exception) {
                say(if (Wax.rejected) "rejected" else "online", false)
            }
        }
    }

    /* ───────────── The player ───────────── */

    private fun state(): JSONObject {
        val p = player
        fun idAt(i: Int): Any = if (i == C.INDEX_UNSET) JSONObject.NULL else p.getMediaItemAt(i).mediaId
        return JSONObject().put("n", order).put("next", idAt(p.nextMediaItemIndex)).put("prev", idAt(p.previousMediaItemIndex))
            .put("id", p.currentMediaItem?.mediaId ?: JSONObject.NULL).put("index", p.currentMediaItemIndex)
            .put("playing", p.playWhenReady && p.playbackState != Player.STATE_ENDED && p.playerError == null)
            .put("loading", p.playbackState == Player.STATE_BUFFERING).put("error", p.playerError != null)
            .put("pos", p.currentPosition / 1000.0).put("dur", if (p.duration > 0) p.duration / 1000.0 else 0.0)
            .put("shuffle", p.shuffleModeEnabled).put("repeat", p.repeatMode)
            .put("metadata", p.currentMediaItem?.mediaMetadata?.let { JSONObject().put("t", it.title).put("a", it.artist) } ?: JSONObject.NULL)
    }

    /** The last order of the page that the player has carried out: what it said before that is old news */
    private var order = 0.0
    private val telling = Runnable { say("player", state()) }

    /** A change of song comes as several events in a row: told once */
    private fun tell() { main.removeCallbacks(telling); main.post(telling) }

    override fun onEvents(p: Player, events: Player.Events) = tell()

    private val clock = object : Runnable {
        override fun run() {
            if (player.isPlaying) say("player", state())
            if (Downloads.waiting.isNotEmpty() || busy) {
                busy = Downloads.waiting.isNotEmpty()
                say("downloads", Downloads.state(all = false))
            }
            if (++ticks % 30 == 0) refresh()   // is the computer still there?
            main.postDelayed(this, 1000)
        }
    }
    private var busy = false
    @Volatile private var covers = false
    private var ticks = 0

    /** Called from the page, on a thread of the WebView */
    inner class Bridge {
        @JavascriptInterface fun info(): String = JSONObject().put("paired", Wax.paired).put("library", Wax.libraryFile.exists())
            .put("wifi", Wax.setting("wifi", 0)).put("mobile", Wax.setting("mobile", 192)).put("download", Wax.setting("download", 0))
            .put("pair", pending ?: JSONObject.NULL).put("downloads", Downloads.state()).toString()

        @JavascriptInterface fun set(name: String, value: Int) { if (name in listOf("wifi", "mobile", "download")) Wax.set(name, value) }

        @JavascriptInterface fun pair(host: String, key: String) {
            pending = null
            work.execute {
                val ok = Wax.pair(host, key)
                say("paired", ok)
                if (ok) Images.syncAll()
            }
        }

        /** The camera, to read the QR code; what it says comes back as `scan` */
        @JavascriptInterface fun scan(prompt: String) {
            main.post {
                IntentIntegrator(this@MainActivity).setDesiredBarcodeFormats(IntentIntegrator.QR_CODE).setPrompt(prompt)
                    .setBeepEnabled(false).setOrientationLocked(false).initiateScan()
            }
        }

        @JavascriptInterface fun forget() {
            Wax.forget()
            Downloads.cancel()
            main.post { player.stop(); player.clearMediaItems() }
        }
        @JavascriptInterface fun refresh() = this@MainActivity.refresh()
        @JavascriptInterface fun drawn() { drawn = true }
        @JavascriptInterface fun state() = this@MainActivity.tell()

        @JavascriptInterface fun play(songs: String, index: Int, shuffle: Boolean, n: Double) {
            orders.execute {
                val items = items(songs)
                main.post {
                    player.shuffleModeEnabled = shuffle
                    player.setMediaItems(items, index, 0)
                    if (shuffle) WaxPlayer.shuffle()
                    player.prepare()
                    player.play()
                    order = n
                    tell()
                }
            }
        }

        /** Right after the song playing, or at the end */
        @JavascriptInterface fun add(songs: String, next: Boolean) {
            orders.execute {
                val items = items(songs)
                main.post {
                    WaxPlayer.add(items, next)
                    if (player.playbackState == Player.STATE_IDLE) player.prepare()
                }
            }
        }

        @JavascriptInterface fun control(what: String, value: Double, n: Double) {
            main.post {
                when (what) {
                    "toggle" -> if (value == 0.0) player.pause() else {
                        if (player.playbackState == Player.STATE_IDLE) player.prepare()
                        if (player.playbackState == Player.STATE_ENDED) player.seekToDefaultPosition()
                        player.play()
                    }
                    "next" -> player.seekToNext()
                    "prev" -> player.seekToPrevious()
                    "seek" -> player.seekTo((value * 1000).toLong())
                    "shuffle" -> player.shuffleModeEnabled = !player.shuffleModeEnabled
                    "repeat" -> player.repeatMode = when (player.repeatMode) {
                        Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
                        Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
                        else -> Player.REPEAT_MODE_OFF
                    }
                    "jump" -> { player.seekTo(value.toInt(), 0); player.play() }
                }
                order = n
                tell()
            }
        }

        /** The songs of the queue, in the order they play (their places in the list, for `jump`) */
        @JavascriptInterface fun queue() {
            main.post {
                val out = JSONArray()
                val t = player.currentTimeline
                var i = player.currentMediaItemIndex
                while (i >= 0 && i < player.mediaItemCount && out.length() < 100) {
                    out.put(JSONObject().put("i", i).put("id", player.getMediaItemAt(i).mediaId))
                    i = t.getNextWindowIndex(i, Player.REPEAT_MODE_OFF, player.shuffleModeEnabled)
                }
                say("queue", out)
            }
        }

        @JavascriptInterface fun download(songs: String) {
            val a = JSONArray(songs)
            Downloads.failed = 0
            for (i in 0 until a.length()) Downloads.add(a.getJSONObject(i))
            main.post {
                busy = true
                if (Build.VERSION.SDK_INT >= 33) requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
                startForegroundService(Intent(this@MainActivity, DownloadService::class.java))
            }
        }

        @JavascriptInterface fun remove(ids: String) {
            val a = JSONArray(ids)
            Downloads.remove(List(a.length()) { a.getString(it) })
            say("downloads", Downloads.state())
        }

        @JavascriptInterface fun cancel() { Downloads.cancel(); say("downloads", Downloads.state()) }

        private fun items(songs: String): List<MediaItem> = JSONArray(songs).let { a -> List(a.length()) { WaxPlayer.item(a.getJSONObject(it)) } }
    }

    /* ───────────── What the page loads ───────────── */

    private inner class Pages : WebViewClient() {
        override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = true

        // Nothing comes from the internet: the page, the library and the covers go through here
        override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse {
            val u = request.url
            val path = u.path.orEmpty()
            val key = u.getQueryParameter("k").orEmpty()
            val id = path.substringAfterLast('/')
            return when {
                !u.toString().startsWith("$HOME/") -> answer("text/plain") { throw IOException() }
                path == "/index.html" -> answer("text/html") { assets.open("index.html") }
                path == "/logo.png" -> answer("image/png") { assets.open("logo.png") }
                path == "/library.json" -> answer("application/json") { Wax.libraryFile.inputStream() }
                path.startsWith("/cover/") -> answer("image/jpeg", keep = true) { Images.get(id.toInt(), key, if (u.getQueryParameter("s") == "640") "640" else "300").inputStream() }
                path.startsWith("/blur/") -> answer("image/png", keep = true) { Images.blur(id.toInt(), key) }
                path.startsWith("/about/") -> answer("application/json") { Images.get(id.toInt(), key, "about").inputStream() }
                path.startsWith("/lyrics/") -> answer("application/json") { ByteArrayInputStream(Downloads.lyrics(id, u.query)) }
                else -> answer("text/plain") { throw IOException() }
            }
        }

        private fun answer(type: String, keep: Boolean = false, open: () -> InputStream) =
            WebResourceResponse(type, if (type.startsWith("image")) null else "utf-8", 200, "OK", mapOf("Cache-Control" to if (keep) "max-age=86400" else "no-store"), Later(open))

        // Android closed the page to free memory: start it again instead of leaving a black screen
        override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
            recreate()
            return true
        }
    }
}
