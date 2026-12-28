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
import android.view.WindowInsets
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.media3.common.MediaItem
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.google.common.util.concurrent.MoreExecutors
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.concurrent.Executors

private const val HOME = "https://wax.invalid"

/** The interface is a page (assets/index.html); this gives it the player, the downloads and the computer */
class MainActivity : Activity(), Player.Listener {
    private lateinit var web: WebView
    private var controller: ListenableFuture<MediaController>? = null
    private val main = Handler(Looper.getMainLooper())
    private val work = Executors.newFixedThreadPool(3)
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

    private fun refresh() {
        if (!Wax.paired) return
        work.execute {
            try {
                if (Wax.refresh()) say("library", true)
                say("online", true)
            } catch (_: Exception) {
                say("online", false)
            }
        }
    }

    /* ───────────── The player ───────────── */

    private fun state(): JSONObject {
        val p = player
        return JSONObject().put("id", p.currentMediaItem?.mediaId ?: JSONObject.NULL).put("index", p.currentMediaItemIndex)
            .put("playing", p.playWhenReady && p.playbackState != Player.STATE_ENDED && p.playerError == null)
            .put("loading", p.playbackState == Player.STATE_BUFFERING).put("error", p.playerError != null)
            .put("pos", p.currentPosition / 1000.0).put("dur", if (p.duration > 0) p.duration / 1000.0 else 0.0)
            .put("shuffle", p.shuffleModeEnabled).put("repeat", p.repeatMode)
            .put("metadata", p.currentMediaItem?.mediaMetadata?.let { JSONObject().put("t", it.title).put("a", it.artist) } ?: JSONObject.NULL)
    }

    override fun onEvents(p: Player, events: Player.Events) { say("player", state()) }

    private val clock = object : Runnable {
        override fun run() {
            if (player.isPlaying) say("player", state())
            if (Downloads.waiting.isNotEmpty() || busy) {
                busy = Downloads.waiting.isNotEmpty()
                say("downloads", Downloads.state())
            }
            if (++ticks % 30 == 0) refresh()   // is the computer still there?
            main.postDelayed(this, 1000)
        }
    }
    private var busy = false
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
            }
        }

        @JavascriptInterface fun forget() { Wax.forget() }
        @JavascriptInterface fun refresh() = this@MainActivity.refresh()
        @JavascriptInterface fun state() { main.post { say("player", state()) } }

        @JavascriptInterface fun play(songs: String, index: Int, shuffle: Boolean) {
            val items = items(songs)
            main.post {
                player.shuffleModeEnabled = shuffle
                player.setMediaItems(items, if (index >= 0) index else items.indices.random(), 0)
                player.prepare()
                player.play()
            }
        }

        /** Right after the song playing, or at the end */
        @JavascriptInterface fun add(songs: String, next: Boolean) {
            val items = items(songs)
            main.post {
                if (next && player.mediaItemCount > 0) player.addMediaItems(player.currentMediaItemIndex + 1, items) else player.addMediaItems(items)
                if (player.playbackState == Player.STATE_IDLE) player.prepare()
            }
        }

        @JavascriptInterface fun control(what: String, value: Double) {
            main.post {
                when (what) {
                    "toggle" -> if (player.playWhenReady && player.playerError == null && player.playbackState != Player.STATE_ENDED) player.pause() else {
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
            return try {
                when {
                    !u.toString().startsWith("$HOME/") -> missing()
                    path == "/library.json" -> WebResourceResponse("application/json", "utf-8", Wax.libraryFile.inputStream())
                    path.startsWith("/cover/") -> WebResourceResponse("image/jpeg", null, cover(path.substring(7).toInt(), u.getQueryParameter("k").orEmpty()).inputStream())
                    path.startsWith("/lyrics/") -> WebResourceResponse("application/json", "utf-8", ByteArrayInputStream(Downloads.lyrics(path.substring(8))))
                    path == "/index.html" -> WebResourceResponse("text/html", "utf-8", assets.open("index.html"))
                    path == "/logo.png" -> WebResourceResponse("image/png", null, assets.open("logo.png"))
                    else -> missing()
                }
            } catch (_: Exception) {
                missing()
            }
        }

        private fun missing() = WebResourceResponse("text/plain", "utf-8", 404, "Not found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }

    /** A cover, kept on the phone by the album's name (its number changes with the library) */
    private fun cover(album: Int, name: String): File {
        val f = File(File(cacheDir, "covers").apply { mkdirs() }, hex(MessageDigest.getInstance("SHA-1").digest(name.toByteArray())) + ".jpg")
        if (!f.exists()) {
            val data = Wax.get("/api/cover/$album?s=300")
            if (data.isEmpty()) throw IOException()
            val tmp = File.createTempFile("cover", null, cacheDir)
            tmp.writeBytes(data)
            tmp.renameTo(f)
        }
        return f
    }
}
