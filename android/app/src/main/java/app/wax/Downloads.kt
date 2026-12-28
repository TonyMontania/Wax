package app.wax

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicInteger

/** Songs kept on the phone, to listen without the computer. Each one is music/<id>.<ext>. */
object Downloads {
    private val dir by lazy { File(Wax.app.filesDir, "music").apply { mkdirs() } }
    /** What each one is, so they still have a name if the computer moves or deletes the original */
    private val listFile by lazy { File(Wax.app.filesDir, "downloads.json") }
    private val files by lazy { ConcurrentHashMap(dir.listFiles().orEmpty().filter { it.extension != "part" }.associateBy { it.nameWithoutExtension }) }
    private val songs by lazy { try { JSONObject(listFile.readText()) } catch (_: Exception) { JSONObject() } }
    val waiting = LinkedHashMap<String, JSONObject>()
    @Volatile var failed = 0

    private val lyricsDir by lazy { File(Wax.app.filesDir, "lyrics").apply { mkdirs() } }

    /** A song's lyrics from the computer (its files, or LRCLIB). Those of downloaded songs stay on the phone. */
    fun lyrics(id: String, query: String? = null): ByteArray {
        val f = File(lyricsDir, "$id.json")
        if (query == null && f.exists()) return f.readBytes()
        val data = Wax.get("/api/lyrics/$id" + if (query == null) "" else "?$query")
        val l = JSONObject(data.decodeToString()).optJSONObject("lyrics")
        // Just downloaded ones are kept the next time: `fresh` makes the page save them, once
        if (file(id) != null && l?.optBoolean("found") == true && !l.optBoolean("fresh")) f.writeBytes(data)
        return data
    }

    fun file(id: String): File? = files[id]?.takeIf { it.exists() }

    @Synchronized
    fun add(song: JSONObject) {
        val id = song.getString("id")
        if (file(id) == null) waiting[id] = song
    }

    @Synchronized fun take(): JSONObject? = waiting.entries.firstOrNull { !it.value.has("busy") }?.value?.put("busy", true)

    @Synchronized fun release() = waiting.values.forEach { it.remove("busy") }

    @Synchronized
    fun cancel() { waiting.clear() }

    @Synchronized
    private fun finish(song: JSONObject, saved: File?): Boolean {
        val id = song.getString("id")
        val wanted = waiting.remove(id) != null
        if (saved == null) { if (wanted) failed++; return false }
        if (!wanted) { saved.delete(); return false }
        files[id] = saved
        songs.put(id, song.apply { remove("busy") })
        listFile.writeText(songs.toString())
        return true
    }

    @Synchronized
    fun remove(ids: List<String>) {
        for (id in ids) {
            waiting.remove(id)
            files.remove(id)?.delete()
            File(lyricsDir, "$id.json").delete()
            songs.remove(id)
        }
        listFile.writeText(songs.toString())
    }

    private var told = -1

    /** For the page: what's downloaded (when it changed, or if asked for), what's on its way, and the space it takes */
    @Synchronized
    fun state(all: Boolean = true): JSONObject = JSONObject()
        .apply { if (all || told != songs.length()) put("songs", songs) }
        .also { told = songs.length() }
        .put("waiting", org.json.JSONArray(waiting.keys))
        .put("failed", failed)
        .put("bytes", files.values.sumOf { it.length() })

    fun fetch(song: JSONObject) {
        val id = song.getString("id")
        val quality = song.optInt("q")
        val part = File(dir, "$id-$quality-${song.optLong("b")}.part")
        val saved = try {
            // A download that was cut goes on from where it was
            val c = Wax.open("/api/file/$id?q=$quality", part.length())
            val ext = when (c.contentType.orEmpty().substringBefore(';')) {
                "audio/mpeg" -> "mp3"
                else -> song.optString("x").ifEmpty { "bin" }
            }
            val whole = c.contentLengthLong + if (c.responseCode == 206) part.length() else 0
            c.inputStream.use { from -> FileOutputStream(part, c.responseCode == 206).use { from.copyTo(it, 1 shl 16) } }
            if (part.length() != whole) throw java.io.IOException("cut short")
            File(dir, "$id.$ext").also { check(part.renameTo(it)) }
        } catch (e: Exception) {
            if (e.message == "HTTP 416") part.delete()   // nothing left to ask for: start over next time
            null
        }
        if (finish(song, saved)) try { lyrics(id) } catch (_: Exception) { }   // else they're asked for when opened
    }
}

/** Downloads with the app closed too, two songs at a time */
class DownloadService : Service() {
    private val pool = Executors.newFixedThreadPool(2)
    private val running = AtomicInteger()
    private val awake by lazy { getSystemService(PowerManager::class.java).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "wax:downloads") }
    @Volatile private var lastStart = 0

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        lastStart = startId
        if (!awake.isHeld) awake.acquire(6 * 3600_000L)
        getSystemService(NotificationManager::class.java)
            .createNotificationChannel(NotificationChannel("downloads", getString(R.string.downloads), NotificationManager.IMPORTANCE_LOW))
        if (Build.VERSION.SDK_INT >= 29) startForeground(1, note(), ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC) else startForeground(1, note())
        while (running.get() < 2) {
            running.incrementAndGet()
            pool.execute {
                while (true) {
                    val song = Downloads.take() ?: break
                    Downloads.fetch(song)
                    getSystemService(NotificationManager::class.java).notify(1, note())
                }
                if (running.decrementAndGet() == 0) stopSelf(lastStart)
            }
        }
        return START_NOT_STICKY
    }

    /** Android stops downloads that go on for hours: the ones left start again with the next download */
    override fun onTimeout(startId: Int, fgsType: Int) = stopSelf()

    override fun onDestroy() {
        pool.shutdownNow()
        if (awake.isHeld) awake.release()
        Downloads.release()
        super.onDestroy()
    }

    private fun note(): Notification = Notification.Builder(this, "downloads")
        .setSmallIcon(android.R.drawable.stat_sys_download)
        .setContentTitle(getString(R.string.downloading, synchronized(Downloads) { Downloads.waiting.size }))
        .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
        .setOngoing(true)
        .build()
}
