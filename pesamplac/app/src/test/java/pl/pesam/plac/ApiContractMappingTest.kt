package pl.pesam.plac

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import okhttp3.OkHttpClient
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import pl.pesam.plac.data.local.PesamDatabase
import pl.pesam.plac.data.remote.ApiClientFactory
import pl.pesam.plac.data.remote.FirebaseGateway
import pl.pesam.plac.data.remote.MyTodayResponse
import pl.pesam.plac.data.remote.PesamApiService
import pl.pesam.plac.data.remote.PlacIngestResponse
import pl.pesam.plac.data.repository.PesamRepository
import pl.pesam.plac.domain.ExtractedDocDraft
import pl.pesam.plac.domain.ExtractedLineItem
import pl.pesam.plac.domain.Site
import retrofit2.Retrofit
import retrofit2.converter.moshi.MoshiConverterFactory

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class ApiContractMappingTest {

    private lateinit var db: PesamDatabase
    private lateinit var repo: PesamRepository

    @Before
    fun setup() {
        val ctx = ApplicationProvider.getApplicationContext<Context>()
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
    fun `serializeDraftsToJson preserves all line items and site metadata`() {
        val draft = ExtractedDocDraft(
            id = "FT-123",
            docType = "WZ",
            docNumber = "WZ/2026/05/12",
            vendorName = "Castorama",
            vendorNip = "525-000-11-22",
            eventDate = "2026-12-16",
            netAmount = "1000.00",
            vatAmount = "230.00",
            grossAmount = "1230.00",
            currency = "PLN",
            items = listOf(
                ExtractedLineItem(lp = 1, rawName = "Cement 25kg", quantity = 40.0, rawUnit = "worek", unitPriceNet = 20.0, totalNet = 800.0, vatRate = 23.0),
                ExtractedLineItem(lp = 2, rawName = "Klej do płytek", quantity = 10.0, rawUnit = "worek", unitPriceNet = 20.0, totalNet = 200.0, vatRate = 23.0)
            ),
            itemsSummary = "Cement 25kg, Klej do płytek",
            mathVerified = true,
            driverStatus = "BOOKED"
        )

        val json = repo.serializeDraftsToJson(
            drafts = listOf(draft),
            site = Site(id = "site_1", name = "Budowa Wielicka"),
            driverSubmissionMode = "WZ"
        )

        assertTrue(json.contains("Cement 25kg"))
        assertTrue(json.contains("Klej do płytek"))
        assertTrue(json.contains("5250001122"))
        assertTrue(json.contains("Budowa Wielicka"))
        assertTrue(json.contains("WZ/2026/05/12"))
    }

    @Test
    fun `Moshi parses PlacIngestResponse with nested reconciliation_id and items`() {
        val raw = """
            {
              "success": true,
              "reconciled_delivery": { "reconciliation_id": "aud_plac_9988" },
              "queued_for_biuro_count": 0,
              "data": {
                "meta": { "ingest_id": "FT-1" },
                "document": {
                  "type": "WZ",
                  "number": "WZP/10/2026",
                  "issue_date": "2026-12-16",
                  "seller": { "name": "Budmat", "nip": "1234567890" }
                },
                "items": [
                  { "lp": 1, "raw_name": "Blacha trapezowa", "quantity": 12.0, "raw_unit": "ark", "total_net": 1200.0 }
                ],
                "totals": { "total_net": 1200.0, "total_vat": 276.0, "total_gross": 1476.0, "currency": "PLN" }
              }
            }
        """.trimIndent()

        val parsed = ApiClientFactory.moshi.adapter(PlacIngestResponse::class.java).fromJson(raw)
        assertNotNull(parsed)
        assertEquals("aud_plac_9988", parsed?.reconciledDelivery?.reconciliationId)
        assertEquals("WZP/10/2026", parsed?.data?.document?.number)
        assertEquals(1, parsed?.data?.items?.size)
        assertEquals("Blacha trapezowa", parsed?.data?.items?.firstOrNull()?.rawName)
    }

    @Test
    fun `Moshi parses MyTodayResponse`() {
        val raw = """
            {
              "items": [
                {
                  "id": "FT_aud_plac_1",
                  "source_collection": "biuro_recovery_queue",
                  "doc_kind": "WZ",
                  "doc_number": "WZ/1/2026",
                  "vendor_name": "Castorama",
                  "site_name": "Wielicka",
                  "status_badge": "BOOKED",
                  "status_label": "Zaksięgowane (FinTable AI)",
                  "editable": false
                }
              ]
            }
        """.trimIndent()
        val parsed = ApiClientFactory.moshi.adapter(MyTodayResponse::class.java).fromJson(raw)
        assertEquals(1, parsed?.items?.size)
        assertEquals("BOOKED", parsed?.items?.first()?.statusBadge)
    }
}
