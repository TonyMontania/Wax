package app.wax

import org.junit.Assert.assertEquals
import org.junit.Test

class OrderTest {
    @Test fun everySongIsHeard() {
        repeat(50) {
            val o = shuffled(12, 7)
            assertEquals(7, o.first())
            assertEquals((0 until 12).toList(), o.sorted())
        }
    }

    @Test fun addedWhileShuffled() {
        // Playing song 0 of 2, 0, 1: two more right after it are 1 and 2, and the old 1 and 2 move to 3 and 4
        assertEquals(listOf(4, 0, 1, 2, 3), inserted(listOf(2, 0, 1), 1, 2, 0))
        assertEquals(listOf(2, 0, 1, 3), inserted(listOf(2, 0, 1), 3, 1, null))
        assertEquals(listOf(0, 1), inserted(emptyList(), 0, 2, null))
    }
}
