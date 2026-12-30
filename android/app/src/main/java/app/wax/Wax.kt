package app.wax

import android.app.Application
import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import java.security.SecureRandom
import java.util.concurrent.ExecutorCompletionService
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class App : Application() {
    override fun onCreate() {
        super.onCreate()
        Wax.init(this)
    }
}

fun hex(b: ByteArray) = b.joinToString("") { "%02x".format(it) }
fun unhex(s: String) = ByteArray(s.length / 2) { s.substring(it * 2, it * 2 + 2).toInt(16).toByte() }

/** What the computer expects (src/phone.rs): the address, the time and a number used once, signed with the key */
fun signature(key: ByteArray, url: String, time: String, once: String): String {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(SecretKeySpec(key, "HmacSHA256"))
    return hex(mac.doFinal("$url\n$time\n$once".toByteArray()))
}

/** The connection with the computer: where it is, and signed requests to it */
object Wax {
    lateinit var app: Context
    private val prefs by lazy { app.getSharedPreferences("wax", Context.MODE_PRIVATE) }
    private val pool = Executors.newCachedThreadPool()
    private val random = SecureRandom()

    /** Which address answers now ("192.168.1.10:47960"), and how far ahead the computer's clock is */
    @Volatile private var base: String? = null
    @Volatile private var offset = 0L
    /** The computer has a new code: asking again with the old one would only get this phone blocked */
    @Volatile var rejected = false
        private set

    val key: String get() = prefs.getString("key", "")!!
    val paired: Boolean get() = key.isNotEmpty()
    private var addrs: List<String>
        get() = JSONArray(prefs.getString("addrs", "[]")).let { a -> List(a.length()) { a.getString(it) } }
        set(v) = prefs.edit().putString("addrs", JSONArray(v).toString()).apply()

    val libraryFile get() = File(app.filesDir, "library.json")

    fun init(context: Context) {
        app = context.applicationContext
        // From Wi-Fi to mobile data and back: look for the computer again
        app.getSystemService(ConnectivityManager::class.java).registerDefaultNetworkCallback(object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) = lost()
        })
    }

    fun setting(name: String, def: Int) = prefs.getInt(name, def)
    fun set(name: String, value: Int) = prefs.edit().putInt(name, value).apply()

    /** kbps to listen at (0 = original): mobile data has its own */
    fun streamQuality(): Int {
        val metered = app.getSystemService(ConnectivityManager::class.java).isActiveNetworkMetered
        return if (metered) setting("mobile", 192) else setting("wifi", 0)
    }

    fun pair(host: String, newKey: String): Boolean {
        if (!Regex("[0-9a-fA-F]{32}").matches(newKey) || !Regex("[\\w.:\\[\\]-]+").matches(host)) return false
        val (oldKey, old) = key to addrs
        val was = rejected
        rejected = false
        prefs.edit().putString("key", newKey).commit()
        addrs = listOf(host)
        lost()
        return try {
            refresh()
            true
        } catch (_: IOException) {
            prefs.edit().putString("key", oldKey).commit()
            addrs = old
            rejected = was
            lost()
            false
        }
    }

    fun lost() { base = null }

    /** The first address that answers. All are tried at once: at home it's the local one, outside another. */
    @Synchronized
    fun find(): String {
        base?.let { return it }
        val all = addrs
        val done = ExecutorCompletionService<Pair<String, Long>>(pool)
        val tries = all.map { a ->
            done.submit {
                val c = URL("http://$a/api/time").openConnection() as HttpURLConnection
                c.connectTimeout = 5000
                c.readTimeout = 5000
                val now = JSONObject(c.inputStream.use { it.readBytes().decodeToString() }).getLong("now")
                a to now - System.currentTimeMillis()
            }
        }
        for (n in tries) {
            val f = done.poll(6, TimeUnit.SECONDS) ?: break
            val (a, ahead) = try { f.get() } catch (_: Exception) { continue }
            offset = ahead
            base = a
            return a
        }
        throw IOException("The computer doesn't answer")
    }

    fun headers(path: String): Map<String, String> {
        val time = (System.currentTimeMillis() + offset).toString()
        val once = hex(ByteArray(12).also(random::nextBytes))
        return mapOf("X-Wax-Time" to time, "X-Wax-Once" to once, "X-Wax-Sign" to signature(unhex(key), path, time, once))
    }

    /** A signed request. When the address stopped answering, it looks for the computer once more. */
    fun open(path: String, from: Long = 0): HttpURLConnection {
        if (rejected) throw IOException("HTTP 403")
        for (again in listOf(true, false)) {
            val c = URL("http://${find()}$path").openConnection() as HttpURLConnection
            c.connectTimeout = 8000
            c.readTimeout = 130_000   // the first time, the computer converts the song before sending it
            headers(path).forEach(c::setRequestProperty)
            if (from > 0) c.setRequestProperty("Range", "bytes=$from-")
            try {
                if (c.responseCode in 200..299) return c
            } catch (e: IOException) {
                lost()
                if (again) continue
                throw e
            }
            if (c.responseCode == 403 && c.errorStream?.use { it.readBytes().decodeToString() }?.contains("\"key\"") == true) rejected = true
            throw IOException("HTTP ${c.responseCode}")
        }
        throw IOException()
    }

    fun get(path: String): ByteArray = open(path).inputStream.use { it.readBytes() }

    /** The library, if it changed (true), and the addresses the computer has today */
    fun refresh(): Boolean {
        val hello = JSONObject(get("/api/hello").decodeToString())
        val fresh = hello.getJSONArray("addrs").let { a -> List(a.length()) { a.getString(it) } }
        // The one that works now stays, in case the computer doesn't know it (a port opened by hand)
        addrs = (fresh + listOfNotNull(base)).distinct()
        val version = hello.getString("version")
        if (version.isEmpty() || (version == prefs.getString("version", "") && libraryFile.exists())) return false
        val tmp = File(app.filesDir, "library.tmp")
        tmp.writeBytes(get("/api/library"))
        tmp.renameTo(libraryFile)
        prefs.edit().putString("version", version).apply()
        return true
    }

    fun forget() {
        prefs.edit().remove("key").remove("addrs").remove("version").commit()
        libraryFile.delete()
        rejected = false
        lost()
    }
}
