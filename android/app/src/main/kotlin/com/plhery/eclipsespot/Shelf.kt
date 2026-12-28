package com.plhery.eclipsespot

import java.io.ByteArrayInputStream
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.concurrent.CompletableFuture
import java.util.concurrent.ExecutionException
import java.util.concurrent.Executor
import java.util.concurrent.TimeUnit
import java.util.concurrent.TimeoutException

/** What our server said. */
class Answer(
    val status: Int,
    val type: String?,
    val body: ByteArray,
    /** Half made, as a source did not answer: good enough to show, not to keep. */
    val half: Boolean = false,
)

/** What a page gets. */
class Reply(val status: Int, val type: String, val body: InputStream, val more: Map<String, String> = emptyMap())

/**
 * Hands the pages their files: the site's own out of the app, the land and the search from the server.
 * Whatever was looked at once opens again without a signal.
 *
 * @param site a file of the site, packed in the app, if there is one of that name.
 * @param fetch the same address on the server, and for how many seconds to wait for it. Throws without a line.
 */
class Shelf(
    private val site: (String) -> InputStream?,
    private val land: Land,
    private val fetch: (String, Int) -> Answer,
    private val threads: Executor,
) {
    /** May take its time: the pages ask from many threads at once, never from the screen's. */
    fun answer(path: String, query: String?, range: String? = null): Reply = try {
        when {
            path.startsWith("around/") || path.startsWith("hills/") -> land(path, query)
            path == "find" -> ask(path, query).reply()
            else -> own(path, range)
        }
    } catch (_: IOException) {
        Reply(504, "text/plain", ByteArrayInputStream(ByteArray(0)))
    }

    private fun own(path: String, range: String?): Reply {
        val name = if (path.isEmpty() || path.endsWith("/")) "${path}index.html" else path
        val file = site(name) ?: return Reply(404, "text/plain", ByteArrayInputStream(ByteArray(0)))
        val type = TYPES[name.substringAfterLast('.')] ?: "application/octet-stream"
        // A film is asked for in pieces. The web view itself walks to where the piece begins.
        val size = file.available()
        val piece = range?.let { piece(it, size) }
            ?: return Reply(200, type, file, mapOf("Accept-Ranges" to "bytes"))
        val said = "bytes ${piece.first}-${piece.last}/$size"
        return Reply(206, type, file, mapOf("Accept-Ranges" to "bytes", "Content-Range" to said))
    }

    /** What was kept, unless houses and trees were corrected since: then the squares have a higher number. */
    private fun land(path: String, query: String?): Reply {
        val kept = land.had(path) ?: return today(path, query)!!.reply()
        // What comes later is still kept, for the next time.
        val newer = CompletableFuture.supplyAsync({ today(path, query, kept.number) }, threads)
        try {
            newer.get(4, TimeUnit.SECONDS)
        } catch (_: TimeoutException) {
        } catch (_: ExecutionException) {
        }
        // Half made or with an excuse in its place it was not kept: then the one from before is better.
        val best = land.had(path) ?: kept
        return Reply(200, type(path), ByteArrayInputStream(best.data))
    }

    /** As the server has it now; nothing if what was kept is no older. */
    private fun today(path: String, query: String?, after: Int = -1): Answer? {
        if (!path.startsWith("around/")) return if (after < 0) ask(path, query) else null
        val number = land.number(own = query?.toIntOrNull() ?: 0) {
            fetch("around/number", 4).takeIf { it.status == 200 }?.body?.decodeToString()?.trim()?.toIntOrNull()
        }
        return if (after < number) ask(path, "$number", number) else null
    }

    /** From the server, and kept if it is land. */
    private fun ask(path: String, query: String?, number: Int = 0): Answer {
        val answer = fetch(if (query == null) path else "$path?$query", 60)
        val isLand = answer.type?.startsWith("image/") == true
        if (isLand && answer.status == 200 && !answer.half) land.keep(path, answer.body, number)
        return answer
    }
    private fun Answer.reply() = Reply(status, type?.substringBefore(';') ?: "text/plain", ByteArrayInputStream(body))
    private fun type(path: String) = TYPES[path.substringAfterLast('.')] ?: "application/octet-stream"

    companion object {
        private val TYPES = mapOf(
            "html" to "text/html",
            "js" to "text/javascript",
            "css" to "text/css",
            "json" to "application/json",
            "svg" to "image/svg+xml",
            "png" to "image/png",
            "jpg" to "image/jpeg",
            "webp" to "image/webp",
            "woff2" to "font/woff2",
            "mp4" to "video/mp4",
            "webm" to "video/webm",
        )

        /** "bytes=0-1" or "bytes=5-", as whole numbers of a file that long. */
        fun piece(range: String, size: Int): IntRange? {
            val (from, to) = Regex("""bytes=(\d+)-(\d*)""").matchEntire(range)?.destructured ?: return null
            val start = from.toIntOrNull()?.takeIf { it < size } ?: return null
            return start..minOf(size - 1, to.toIntOrNull() ?: (size - 1))
        }
    }
}

/**
 * The squares of ground and the pieces of hill that came from the server.
 *
 * @param running seconds that nobody sets.
 * @param heard the highest number of the squares there was, as [hear] kept it.
 */
class Land(
    private val folder: File,
    private val running: () -> Double,
    private var heard: Int,
    private val threads: Executor,
    private val hear: (Int) -> Unit,
) {
    class Kept(val data: ByteArray, val number: Int)

    private fun file(path: String) = File(folder, path.replace('/', '_'))

    private var asking: CompletableFuture<Int?>? = null
    private var asked = 0.0

    /**
     * The number the squares have now. The pages came with the app and may be months behind; without a line, the
     * highest one heard of.
     */
    fun number(own: Int, ask: () -> Int?): Int {
        val answer = synchronized(this) {
            asking?.takeIf { running() - asked < 600 } ?: CompletableFuture.supplyAsync({
                try {
                    ask()
                } catch (_: IOException) {
                    null
                }
            }, threads).also {
                asking = it
                asked = running()
            }
        }
        val now = try {
            answer.get(4, TimeUnit.SECONDS)
        } catch (_: TimeoutException) {
            null
        } catch (_: ExecutionException) {
            null
        }
        return synchronized(this) {
            if (now == null) {
                // Not again for each square, but soon.
                if (asking === answer) asked = minOf(asked, running() - 570)
                maxOf(own, heard)
            } else {
                if (now != heard) hear(now)
                heard = now
                now
            }
        }
    }

    /** Each with its number in front, in two bytes. */
    @Synchronized fun had(path: String): Kept? {
        val file = file(path)
        val kept = try {
            file.readBytes()
        } catch (_: IOException) {
            return null
        }
        if (kept.size <= 2) return null
        // Looked at again: it goes last.
        file.setLastModified(System.currentTimeMillis())
        return Kept(kept.copyOfRange(2, kept.size), (kept[0].toInt() and 255 shl 8) or (kept[1].toInt() and 255))
    }

    @Synchronized fun keep(path: String, data: ByteArray, number: Int) {
        // Asked for long ago, and answered after a newer one.
        if ((had(path)?.number ?: 0) > number) return
        try {
            folder.mkdirs()
            val new = File(folder, "new")
            new.writeBytes(byteArrayOf((number shr 8).toByte(), number.toByte()) + data)
            new.renameTo(file(path))
        } catch (_: IOException) {
            // The phone is full: it is shown all the same.
        }
    }

    /** The oldest go first. */
    @Synchronized fun tidy(most: Int = MOST) {
        val all = folder.listFiles().orEmpty()
        if (all.size <= most) return
        all.map { it to it.lastModified() }.sortedBy { it.second }.take(all.size - most).forEach { it.first.delete() }
    }

    private companion object {
        /** A spot takes about ten squares and twenty to forty pieces of hill. */
        const val MOST = 5000
    }
}
