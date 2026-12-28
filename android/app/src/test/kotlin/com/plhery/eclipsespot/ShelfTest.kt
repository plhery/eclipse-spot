package com.plhery.eclipsespot

import java.io.IOException
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

private const val SQUARE = "around/16/31952/25541.jpg"

class ShelfTest {
    @get:Rule val folder = TemporaryFolder()

    /** Our server: the squares it has, and their number. Nothing without a line. */
    private var server: Map<String, Answer>? = mapOf()
    private var number = 11
    private var asked = mutableListOf<String>()
    private var time = 0.0
    private var heard = 0

    private lateinit var land: Land
    private lateinit var shelf: Shelf

    @Before fun open() {
        land = Land(folder.root.resolve("land"), { time }, heard, { it.run() }) { heard = it }
        val site = mapOf("index.html" to "home", "de/index.html" to "Heimat", "assets/film.mp4" to "0123456789")
        shelf = Shelf({ site[it]?.byteInputStream() }, land, { path, _ ->
            asked += path
            val all = server ?: throw IOException("No line")
            if (path == "around/number") Answer(200, "text/plain", "$number\n".toByteArray())
            else all[path.substringBefore('?')] ?: Answer(404, "text/plain", ByteArray(0))
        }, { it.run() })
    }

    private fun has(said: String, half: Boolean = false, type: String = "image/jpeg", status: Int = 200) {
        server = mapOf(SQUARE to Answer(status, type, said.toByteArray(), half))
    }
    private fun Reply.text() = body.readBytes().decodeToString()
    private fun square(own: Int = 11) = shelf.answer(SQUARE, "$own")

    @Test fun `the site comes out of the app`() {
        server = null
        assertEquals("home", shelf.answer("", "lang=en").text())
        val german = shelf.answer("de/", "lang=de")
        assertEquals("Heimat", german.text())
        assertEquals("text/html", german.type)
        assertEquals(404, shelf.answer("sw.js", null).status)
    }

    @Test fun `a film comes in pieces`() {
        val piece = shelf.answer("assets/film.mp4", null, "bytes=2-5")
        assertEquals(206, piece.status)
        assertEquals("bytes 2-5/10", piece.more["Content-Range"])
        assertEquals("bytes 4-9/10", shelf.answer("assets/film.mp4", null, "bytes=4-").more["Content-Range"])
        assertEquals("bytes 0-9/10", shelf.answer("assets/film.mp4", null, "bytes=0-99").more["Content-Range"])
        assertEquals(200, shelf.answer("assets/film.mp4", null, "bytes=10-").status)
    }

    @Test fun `what was looked at opens without a signal`() {
        has("houses")
        assertEquals("houses", square().text())
        server = null
        val again = square()
        assertEquals("houses", again.text())
        assertEquals("image/jpeg", again.type)
        assertEquals(504, shelf.answer("around/16/1/1.jpg", "11").status)
    }

    @Test fun `corrected land takes the place of the old`() {
        has("houses")
        square()
        has("fewer houses")
        assertEquals("houses", square().text())
        number = 12
        time += 700
        assertEquals("fewer houses", square().text())
        assertEquals("$SQUARE?12", asked.last())
        assertEquals(12, heard)
        // And stays when there is no signal.
        server = null
        assertEquals("fewer houses", square().text())
    }

    @Test fun `half made is shown and not kept`() {
        has("half", half = true)
        assertEquals("half", square().text())
        server = null
        assertEquals(504, square().status)
    }

    @Test fun `half made takes the place of nothing`() {
        has("houses")
        square()
        number = 12
        time += 700
        has("half", half = true)
        assertEquals("houses", square().text())
        has("It's busy", type = "text/plain", status = 503)
        assertEquals("houses", square().text())
    }

    @Test fun `an excuse reaches the page and is not kept`() {
        has("It's busy", type = "text/plain", status = 503)
        assertEquals(503, square().status)
        server = null
        assertEquals(504, square().status)
    }

    @Test fun `hills are asked for once`() {
        server = mapOf("hills/9/250/199.webp" to Answer(200, "image/webp", byteArrayOf(1)))
        repeat(2) { assertEquals(1, shelf.answer("hills/9/250/199.webp", null).body.available()) }
        assertEquals(1, asked.size)
    }

    @Test fun `what is searched for is not kept`() {
        server = mapOf("find" to Answer(200, "application/json; charset=utf-8", "[]".toByteArray()))
        assertEquals("application/json", shelf.answer("find", "q=Peniscola").type)
        assertEquals("find?q=Peniscola", asked.single())
        server = null
        assertEquals(504, shelf.answer("find", "q=Peniscola").status)
    }

    @Test fun `the oldest go first`() {
        for (i in 1..4) {
            land.keep("hills/$i", byteArrayOf(i.toByte()), 0)
            folder.root.resolve("land/hills_$i").setLastModified(i * 1000L)
        }
        // Looked at again.
        land.had("hills/1")
        land.tidy(2)
        assertNull(land.had("hills/2"))
        assertNull(land.had("hills/3"))
        assertEquals(1, land.had("hills/1")!!.data.single().toInt())
    }
}
