package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.PendingHdUploadEntity
import com.example.data.local.PesamDatabase
import com.example.data.remote.ApiClientFactory
import com.example.data.remote.FirebaseGateway
import com.example.data.repository.PesamRepository
import com.example.domain.SyncStatus
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class HdUploadQueueTest {

    private lateinit var context: Context
    private lateinit var db: PesamDatabase
    private lateinit var repo: PesamRepository
    private lateinit var tempFile: File

    @Before
    fun setup() {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, PesamDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        val api = ApiClientFactory.createService(
            baseUrlProvider = { "https://example.invalid/" },
            idTokenProvider = { null }
        )
        repo = PesamRepository(context, db, FirebaseGateway(context), api, ApiClientFactory.moshi)
        tempFile = File(context.cacheDir, "hd_test_${System.nanoTime()}.jpg").apply {
            writeBytes(byteArrayOf(1, 2, 3, 4))
        }
    }

    @After
    fun tearDown() {
        tempFile.delete()
        db.close()
    }

    @Test
    fun `pending_hd_uploads is NOT deleted on HTTP 500 or missing confirmation`() = runTest {
        val id = "hd_1"
        val pathsJson = ApiClientFactory.moshi
            .adapter<List<String>>(com.squareup.moshi.Types.newParameterizedType(List::class.java, String::class.java))
            .toJson(listOf(tempFile.absolutePath))

        db.pendingHdUploadDao().upsert(
            PendingHdUploadEntity(
                id = id,
                docType = "WZ",
                docNumber = "WZ/1/2026",
                reconciliationId = "rec_1",
                eventDate = "2026-12-14",
                hdFilePathsJson = pathsJson
            )
        )

        // HTTP 500
        val deleted500 = repo.handleHdUploadOutcome(id, httpSuccessful = false, confirmedSaved = false, errorMessage = "HTTP 500")
        assertFalse(deleted500)
        assertTrue(tempFile.exists())
        val after500 = db.pendingHdUploadDao().getById(id)
        assertNotNull(after500)
        assertEquals(SyncStatus.ERROR, after500?.status)
        assertEquals(1, after500?.attempts)

        // HTTP 200 but confirmed_saved == false
        val deletedUnconfirmed = repo.handleHdUploadOutcome(id, httpSuccessful = true, confirmedSaved = false, errorMessage = "Unconfirmed")
        assertFalse(deletedUnconfirmed)
        assertTrue(tempFile.exists())
        val afterUnconfirmed = db.pendingHdUploadDao().getById(id)
        assertNotNull(afterUnconfirmed)
        assertEquals(2, afterUnconfirmed?.attempts)
    }

    @Test
    fun `pending_hd_uploads IS deleted strictly when HTTP 200 and confirmed_saved == true`() = runTest {
        val id = "hd_2"
        val pathsJson = ApiClientFactory.moshi
            .adapter<List<String>>(com.squareup.moshi.Types.newParameterizedType(List::class.java, String::class.java))
            .toJson(listOf(tempFile.absolutePath))

        db.pendingHdUploadDao().upsert(
            PendingHdUploadEntity(
                id = id,
                docType = "FAKTURA",
                docNumber = "FV/22/2026",
                reconciliationId = "rec_2",
                eventDate = "2026-12-14",
                hdFilePathsJson = pathsJson
            )
        )

        val deleted = repo.handleHdUploadOutcome(id, httpSuccessful = true, confirmedSaved = true, errorMessage = null)
        assertTrue(deleted)
        assertFalse(tempFile.exists())
        assertNull(db.pendingHdUploadDao().getById(id))
    }
}
