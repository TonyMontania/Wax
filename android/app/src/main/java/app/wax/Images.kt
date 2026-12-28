package app.wax

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/** Covers and album descriptions, kept on the phone by the album's name (its number changes with the library) */
object Images {
    private val dir by lazy { File(Wax.app.cacheDir, "covers").apply { mkdirs() } }
    private val none = ConcurrentHashMap.newKeySet<String>()
    private var sync: ExecutorService? = null

    private fun name(key: String) = hex(MessageDigest.getInstance("SHA-1").digest(key.toByteArray()))

    /** [key] is "artist|album"; [what] is "300", "640" (covers) or "about" */
    fun saved(key: String, what: String) = File(dir, name(key) + if (what == "300") ".jpg" else "-$what")

    fun get(album: Int, key: String, what: String): File {
        val f = saved(key, what)
        if (f.exists()) return f
        if (f.name in none) throw IOException("no cover")
        val data = try {
            Wax.get(if (what == "about") "/api/about/$album" else "/api/cover/$album?s=$what")
        } catch (e: IOException) {
            if (e.message == "HTTP 404") none.add(f.name)
            throw e
        }
        // An album nobody knows yet may be known tomorrow
        if (what == "about" && data.size < 100) none.add(f.name)
        val tmp = File.createTempFile("new", null, dir)
        tmp.writeBytes(data)
        tmp.renameTo(f)
        return f
    }

    /** The cover as a tiny blurred picture: stretched over the background it costs nothing to draw */
    fun blur(album: Int, key: String): InputStream {
        val b = BitmapFactory.decodeFile(get(album, key, "300").path) ?: throw IOException("not an image")
        var s = b
        for (n in listOf(75, 24, 8, 16, 32, 64)) s = Bitmap.createScaledBitmap(s, n, n, true)
        val out = ByteArrayOutputStream()
        s.compress(Bitmap.CompressFormat.PNG, 100, out)
        return ByteArrayInputStream(out.toByteArray())
    }

    /** All the covers the phone doesn't have yet, a few at a time, so that scrolling never waits for them */
    @Synchronized
    fun syncAll() {
        sync?.shutdownNow()
        val pool = Executors.newFixedThreadPool(4) { Thread(it).apply { priority = Thread.MIN_PRIORITY } }
        sync = pool
        pool.execute {
            try {
                val albums = JSONObject(Wax.libraryFile.readText()).getJSONArray("albums")
                for (i in 0 until albums.length()) {
                    val a = albums.getJSONObject(i)
                    val key = "${a.getString("a")}|${a.getString("t")}"
                    if (!saved(key, "300").exists()) pool.execute { try { get(i, key, "300") } catch (_: Exception) { } }
                }
            } catch (_: Exception) { }
            pool.shutdown()
        }
    }
}

/** Opened only when it's read. WebView asks for everything on one thread: what waits for the computer
 *  must not hold up the rest of the page. */
class Later(private val open: () -> InputStream) : InputStream() {
    private val real by lazy { try { open() } catch (_: Exception) { ByteArrayInputStream(ByteArray(0)) } }
    override fun read() = real.read()
    override fun read(b: ByteArray, off: Int, len: Int) = real.read(b, off, len)
    override fun available() = real.available()
    override fun close() = real.close()
}
