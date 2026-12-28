package app.wax

import org.junit.Assert.assertEquals
import org.junit.Test
import java.io.File

class SignTest {
    /** The same values are checked on the computer's side (src/phone.rs) */
    @Test fun matchesTheComputer() =
        assertEquals(File("src/test/sign.txt").readText().trim(), signature(unhex("000102030405060708090a0b0c0d0e0f"), "/api/hello", "1700000000000", "abc"))
}
