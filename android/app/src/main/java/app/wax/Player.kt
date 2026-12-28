package app.wax

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Looper
import androidx.annotation.OptIn
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSourceBitmapLoader
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.DefaultHttpDataSource
import androidx.media3.datasource.ResolvingDataSource
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.ShuffleOrder
import androidx.media3.exoplayer.upstream.DefaultLoadErrorHandlingPolicy
import androidx.media3.exoplayer.upstream.LoadErrorHandlingPolicy
import androidx.media3.session.CacheBitmapLoader
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.google.common.util.concurrent.MoreExecutors
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors

/** Shuffled, the song playing goes first: what the order has before it would never be heard */
fun shuffled(count: Int, current: Int): List<Int> = listOf(current) + (0 until count).filter { it != current }.shuffled()

/** The order after adding [n] songs at [at]: they play after the song [after], or at the end */
fun inserted(order: List<Int>, at: Int, n: Int, after: Int?): List<Int> {
    val place = if (after == null) order.size else order.indexOf(after) + 1
    val moved = order.map { if (it >= at) it + n else it }
    return moved.take(place) + (at until at + n) + moved.drop(place)
}

/** The one player of the app. The page asks for songs; the service keeps it alive with the screen off. */
@OptIn(UnstableApi::class)
object WaxPlayer {
    /** Where each song playing comes from. A file read from the middle has to be the same one as at its start,
     *  even if the network (and so the quality) changed or its download just finished. */
    private val origin = ConcurrentHashMap<Uri, Any>()

    /** wax://song/<id> and wax://cover/<n>: the downloaded file, or a signed request to the computer */
    private val sources = ResolvingDataSource.Factory(
        DefaultDataSource.Factory(Wax.app, DefaultHttpDataSource.Factory().setConnectTimeoutMs(8000).setReadTimeoutMs(130_000)),
    ) { spec ->
        val id = spec.uri.lastPathSegment!!
        if (spec.position == 0L) origin.remove(spec.uri)
        val from = origin.getOrPut(spec.uri) {
            if (spec.uri.host == "cover") "/api/cover/$id?s=640"
            else Downloads.file(id) ?: "/api/file/$id?q=${spec.uri.getQueryParameter("q") ?: Wax.streamQuality()}"
        }
        if (from is File) return@Factory spec.withUri(Uri.fromFile(from))
        val path = from as String
        // Asked for as a range even from the start, the answer always says how long the file is: jumping needs it
        val range = if (spec.position == 0L && spec.length == C.LENGTH_UNSET.toLong()) mapOf("Range" to "bytes=0-") else emptyMap()
        spec.withUri(Uri.parse("http://${Wax.find()}$path")).withRequestHeaders(Wax.headers(path) + range)
    }

    val bitmaps = CacheBitmapLoader(DataSourceBitmapLoader(MoreExecutors.listeningDecorator(Executors.newSingleThreadExecutor()), sources))

    val exo: ExoPlayer by lazy {
        check(Looper.myLooper() == Looper.getMainLooper())
        // Losing the connection isn't the end of the song: look for the computer again and go on
        val retry = object : DefaultLoadErrorHandlingPolicy(8) {
            override fun getRetryDelayMsFor(info: LoadErrorHandlingPolicy.LoadErrorInfo): Long {
                val delay = super.getRetryDelayMsFor(info)
                if (delay != C.TIME_UNSET && info.exception is IOException) Wax.lost()
                return delay
            }
        }
        ExoPlayer.Builder(Wax.app)
            // Start as soon as there's a second of music, and then get well ahead
            .setLoadControl(DefaultLoadControl.Builder().setBufferDurationsMs(60_000, 180_000, 1000, 2500).build())
            .setMediaSourceFactory(DefaultMediaSourceFactory(sources).setLoadErrorHandlingPolicy(retry))
            .setAudioAttributes(AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MUSIC).build(), true)
            .setHandleAudioBecomingNoisy(true)
            .setWakeMode(C.WAKE_MODE_NETWORK)
            .build()
            .apply {
                addListener(Rescue(this))
                addListener(object : Player.Listener {
                    // Also when it's the notification or the car that turns it on
                    override fun onShuffleModeEnabledChanged(on: Boolean) { if (on) shuffle() }
                })
                preloadConfiguration = ExoPlayer.PreloadConfiguration(10_000_000)   // the start of the next song, so it changes at once
            }
    }

    private fun setOrder(order: List<Int>) = exo.setShuffleOrder(ShuffleOrder.DefaultShuffleOrder(order.toIntArray(), System.nanoTime()))

    fun shuffle() { if (exo.mediaItemCount > 0) setOrder(shuffled(exo.mediaItemCount, exo.currentMediaItemIndex)) }

    /** Right after the song playing, or at the end; shuffled too */
    fun add(items: List<MediaItem>, next: Boolean) {
        val t = exo.currentTimeline
        val order = generateSequence(t.getFirstWindowIndex(true)) { t.getNextWindowIndex(it, Player.REPEAT_MODE_OFF, true) }.takeWhile { it != C.INDEX_UNSET }.toList()
        val current = exo.currentMediaItemIndex.takeIf { next && order.isNotEmpty() }
        val at = if (current == null) order.size else current + 1
        exo.addMediaItems(at, items)
        setOrder(inserted(order, at, items.size, current))
    }

    /** A format this phone can't play is asked for again as MP3; if that fails too, the next song */
    private class Rescue(val p: ExoPlayer) : Player.Listener {
        override fun onPlayerError(error: PlaybackException) {
            val i = p.currentMediaItemIndex
            val item = p.currentMediaItem ?: return
            val uri = item.localConfiguration!!.uri
            if (error.errorCode in 2000..2999) return   // no connection: the page says so, and play tries again
            if (uri.getQueryParameter("q") == null && Downloads.file(item.mediaId) == null) {
                p.replaceMediaItem(i, item.buildUpon().setUri(uri.buildUpon().appendQueryParameter("q", "320").build()).build())
            } else if (p.hasNextMediaItem()) p.seekToNextMediaItem() else return
            p.prepare()
        }
    }

    /** A song as the page sends it: { id, t, a, al, album, from, to } */
    fun item(s: JSONObject): MediaItem {
        val b = MediaItem.Builder().setMediaId(s.getString("id")).setUri("wax://song/${s.getString("id")}")
            .setMediaMetadata(
                MediaMetadata.Builder().setTitle(s.optString("t")).setArtist(s.optString("a")).setAlbumTitle(s.optString("album"))
                    .setArtworkUri(Uri.parse("wax://cover/${s.optInt("al")}")).build(),
            )
        // A song inside a one-file album (CUE sheet)
        if (s.optLong("to") > 0 || s.optLong("from") > 0) b.setClippingConfiguration(
            MediaItem.ClippingConfiguration.Builder().setStartPositionMs(s.optLong("from")).setEndPositionMs(s.optLong("to").takeIf { it > 0 } ?: C.TIME_END_OF_SOURCE).build(),
        )
        return b.build()
    }
}

@OptIn(UnstableApi::class)
class PlayerService : MediaSessionService() {
    private var session: MediaSession? = null

    override fun onCreate() {
        super.onCreate()
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE)
        session = MediaSession.Builder(this, WaxPlayer.exo).setSessionActivity(open).setBitmapLoader(WaxPlayer.bitmaps).build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo) = session

    override fun onTaskRemoved(rootIntent: Intent?) {
        if (!WaxPlayer.exo.isPlaying) stopSelf()
    }

    override fun onDestroy() {
        // The player belongs to the app, which can start the service again
        WaxPlayer.exo.pause()
        session?.release()
        session = null
        super.onDestroy()
    }
}
