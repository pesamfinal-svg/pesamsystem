package com.example

import com.example.data.local.AppPreferences
import com.example.data.remote.AiOrchestratorRequest
import com.example.data.remote.ApiClientFactory
import com.example.data.remote.DriverNoteRequest
import com.example.data.remote.MyTodayResponse
import com.example.data.remote.ParseReceiptResponse
import com.example.data.remote.PlacIngestResponse
import com.example.data.remote.TarnowAnalyzeResponse
import com.example.data.remote.ZwrotChatResponse
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ApiContractMappingTest {

    private val moshi = ApiClientFactory.moshi

    @Test
    fun `default backend URL points to Firebase App Hosting`() {
        assertEquals(
            "https://pesam-magazyn--pesam-system-81165.europe-west4.hosted.app/",
            AppPreferences.DEFAULT_BACKEND_URL
        )
    }

    @Test
    fun `aiOrchestrator request serializes userMessage`() {
        val json = moshi.adapter(AiOrchestratorRequest::class.java)
            .toJson(AiOrchestratorRequest(userMessage = "otwórz resztki"))
        assertTrue(json.contains("\"userMessage\":\"otwórz resztki\""))
    }

    @Test
    fun `driverNote request serializes snake_case fields expected by backend`() {
        val json = moshi.adapter(DriverNoteRequest::class.java).toJson(
            DriverNoteRequest(
                rawText = "Klej do płytek 10 worków",
                driverName = "Jan Kowalski",
                siteId = "site_1",
                siteName = "Dębica",
                vendorHint = "CMB",
                purchaseMode = "DIRECT_KSEF",
                wzRef = "DIRECT_KSEF",
                eventDate = "2026-12-15"
            )
        )
        assertTrue(json.contains("\"raw_text\":\"Klej do płytek 10 worków\""))
        assertTrue(json.contains("\"driver_name\":\"Jan Kowalski\""))
        assertTrue(json.contains("\"site_id\":\"site_1\""))
        assertTrue(json.contains("\"purchase_mode\":\"DIRECT_KSEF\""))
        assertTrue(json.contains("\"event_date\":\"2026-12-15\""))
    }

    @Test
    fun `placIngest parses nested CanonicalIngestPayload`() {
        val sample = """
            {
              "success": true,
              "data": {
                "document": {
                  "type": "WZ",
                  "number": "WZ/123/2026",
                  "issue_date": "2026-12-15",
                  "seller": { "name": "CMB Dębica", "nip": "1234567890" }
                },
                "items": [{ "raw_name": "Cement", "quantity": 5.0, "raw_unit": "worek" }],
                "totals": { "total_net": 250.0, "total_gross": 307.5, "currency": "PLN" }
              },
              "reconciled_delivery": { "reconciliation_id": "aud_plac_1" }
            }
        """.trimIndent()
        val parsed = moshi.adapter(PlacIngestResponse::class.java).fromJson(sample)
        assertNotNull(parsed)
        assertEquals("WZ/123/2026", parsed?.data?.document?.number)
        assertEquals("CMB Dębica", parsed?.data?.document?.seller?.name)
        assertEquals(250.0, parsed?.data?.totals?.totalNet ?: 0.0, 0.001)
        assertEquals("aud_plac_1", parsed?.reconciledDelivery?.reconciliationId)
    }

    @Test
    fun `parseReceipt parses nested data object`() {
        val sample = """
            {
              "success": true,
              "expense_id": "exp_1",
              "data": {
                "amount_gross": 124.50,
                "vendor_name": "Orlen",
                "receipt_date": "2026-12-15",
                "description": "Paliwo",
                "category": "PALIWO"
              }
            }
        """.trimIndent()
        val parsed = moshi.adapter(ParseReceiptResponse::class.java).fromJson(sample)
        assertEquals("exp_1", parsed?.expenseId)
        assertEquals(124.50, parsed?.data?.amountGross ?: 0.0, 0.001)
        assertEquals("Orlen", parsed?.data?.vendorName)
    }

    @Test
    fun `myToday parses snake_case submission items`() {
        val sample = """
            {
              "items": [{
                "id": "FT_1",
                "source_collection": "biuro_recovery_queue",
                "source_id": "1",
                "doc_kind": "WZ",
                "doc_number": "WZ/9",
                "vendor_name": "SIG",
                "site_name": "Tarnów",
                "event_date": "2026-12-15",
                "status_badge": "BOOKED",
                "status_label": "Zaksięgowano",
                "editable": false
              }]
            }
        """.trimIndent()
        val parsed = moshi.adapter(MyTodayResponse::class.java).fromJson(sample)
        assertEquals(1, parsed?.items?.size)
        assertEquals("WZ/9", parsed?.items?.first()?.docNumberSnake)
        assertEquals("BOOKED", parsed?.items?.first()?.statusBadge)
    }

    @Test
    fun `tarnowAnalyze and zwrotChat parse backend responses`() {
        val tarnowJson = """
            {
              "success": true,
              "data": {
                "pracownik": "Jan Nowak",
                "teczkaOpis": "Akta osobowe",
                "dokumenty": [{ "nazwa": "Świadectwo pracy", "ilosc": 2, "uwagi": "" }],
                "uwagi": "Stan dobry"
              }
            }
        """.trimIndent()
        val tarnow = moshi.adapter(TarnowAnalyzeResponse::class.java).fromJson(tarnowJson)
        assertEquals("Jan Nowak", tarnow?.data?.pracownik)
        assertEquals(1, tarnow?.data?.dokumenty?.size)

        val zwrotJson = """
            {
              "speechReply": "Podaj nazwisko kierowcy.",
              "draft": { "siteName": "Dębica", "driver": "", "isReadyToSave": false },
              "quickReplies": ["Jan Kowalski"]
            }
        """.trimIndent()
        val zwrot = moshi.adapter(ZwrotChatResponse::class.java).fromJson(zwrotJson)
        assertEquals("Dębica", zwrot?.draft?.siteName)
    }
}
