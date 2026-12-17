package pl.pesam.plac

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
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
import pl.pesam.plac.data.local.PendingHdUploadEntity
import pl.pesam.plac.data.local.PesamDatabase
import pl.pesam.plac.data.remote.ApiClientFactory
import pl.pesam.plac.data.remote.FirebaseGateway
import pl.pesam.plac.data.remote.PesamApiService
import pl.pesam.plac.data.repository.PesamRepository
import pl.pesam.plac.domain.SyncStatus
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class HdUploadQueueTest {

    private lateinit var ctx: Context
    private lateinit var db: PesamDatabase
    private lateinit var repo: PesamRepository

    @Before
    fun setup() {
        ctx = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(ctx, PesamDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        val api = Retrofit.Builder()
            .baseUrl("https://localhost/")
            .client(OkHttpClient())
            .addConverterFactory(MoshiConverterFactory.create(ApiClientFactory.moshi))
            .build()
            .create(PesamApiService::class.java)
        repo = PesamRepository(
            context = ctx,
            database = db,
            firebase = FirebaseGateway(ctx),
            api = api,
            moshi = ApiClientFactory.moshi
        )
    }

    @After
    fun teardown() {
        db.close()
    }

    @Test
    fun `HD upload waits for ingest reconciliationId before becoming ready`() = runTest {
        val dao = db.pendingHdUploadDao()
        val tempHd = File(ctx.cacheDir, "hd_test_1.jpg").apply { writeBytes(byteArrayOf(1, 2, 3)) }

        dao.upsert(
            PendingHdUploadEntity(
                id = "hd_m1",
                parentMeldunekId = "m1",
                docType = "WZ",
                docNumber = "AUTO-M1",
                reconciliationId = "",
                eventDate = "2026-12-16",
                hdFilePathsJson = "[\"${tempHd.absolutePath.replace("\\", "\\\\")}\"]",
                status = SyncStatus.WAITING_FOR_INGEST
            )
        )

        assertTrue(dao.getReadyToUploadOnce().isEmpty())

        val attached = repo.attachHdReconciliationId("m1", "aud_plac_777", "WZ/777/2026")
        assertTrue(attached)

        val ready = dao.getReadyToUploadOnce()
        assertEquals(1, ready.size)
        assertEquals("aud_plac_777", ready.first().reconciliationId)
        assertEquals("WZ/777/2026", ready.first().docNumber)
        assertEquals(SyncStatus.PENDING_SYNC, ready.first().status)
        tempHd.delete()
    }

    @Test
    fun `HD queue row is removed only when confirmedSaved is true while local HD file is preserved`() = runTest {
        val dao = db.pendingHdUploadDao()
        val tempHd = File(ctx.cacheDir, "hd_test_2.jpg").apply { writeBytes(byteArrayOf(4, 5, 6)) }

        dao.upsert(
            PendingHdUploadEntity(
                id = "hd_m2",
                parentMeldunekId = "m2",
                docType = "WZ",
                docNumber = "WZ/2",
                reconciliationId = "aud_plac_2",
                eventDate = "2026-12-16",
                hdFilePathsJson = "[\"${tempHd.absolutePath.replace("\\", "\\\\")}\"]",
                status = SyncStatus.PENDING_SYNC
            )
        )

        // Case 1: HTTP 200 but confirmed_saved == false -> MUST retain queue row & file
        val deletedFalse = repo.handleHdUploadOutcome(
            entityId = "hd_m2",
            httpSuccessful = true,
            confirmedSaved = false,
            errorMessage = "not confirmed"
        )
        assertFalse(deletedFalse)
        assertTrue(tempHd.exists())
        assertNotNull(dao.getById("hd_m2"))

        // Case 2: HTTP 200 AND confirmed_saved == true -> queue row removed, local HD original preserved
        val deletedTrue = repo.handleHdUploadOutcome(
            entityId = "hd_m2",
            httpSuccessful = true,
            confirmedSaved = true,
            errorMessage = null
        )
        assertTrue(deletedTrue)
        assertTrue(tempHd.exists())
        assertNull(dao.getById("hd_m2"))
        tempHd.delete()
    }
}
