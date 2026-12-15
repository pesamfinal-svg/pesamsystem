package com.example.data.remote

import com.example.domain.PlacServerConfig
import com.squareup.moshi.Json
import com.squareup.moshi.JsonClass
import okhttp3.MultipartBody
import okhttp3.RequestBody
import okhttp3.ResponseBody
import retrofit2.Response
import retrofit2.http.Body
import retrofit2.http.DELETE
import retrofit2.http.GET
import retrofit2.http.Multipart
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Part
import retrofit2.http.Query

/**
 * Retrofit contract matching the Next.js REST API in pesam-system (`src/app/api/`).
 * Every call carries Authorization: Bearer <Firebase_ID_Token> injected by ApiClientFactory.
 */
interface PesamApiService {

    @GET("api/plac/config")
    suspend fun getServerConfig(): Response<PlacServerConfig>

    @POST("api/plac/ai-orchestrator")
    suspend fun aiOrchestrator(@Body request: AiOrchestratorRequest): Response<AiOrchestratorResponse>

    /**
     * Fintable AI bridge endpoint (`POST /api/plac/ingest`).
     * Supports both previewOnly=true and final submission with optional preParsedPayloads.
     */
    @Multipart
    @POST("api/plac/ingest")
    suspend fun ingestDocument(
        @Part("explicitSiteId") explicitSiteId: RequestBody,
        @Part("explicitSiteName") explicitSiteName: RequestBody,
        @Part("explicitDocType") explicitDocType: RequestBody,
        @Part("driverSubmissionMode") driverSubmissionMode: RequestBody,
        @Part("explicitEventDate") explicitEventDate: RequestBody,
        @Part("previewOnly") previewOnly: RequestBody,
        @Part("driverConfirmedPhoto") driverConfirmedPhoto: RequestBody,
        @Part("driverName") driverName: RequestBody,
        @Part("driverNoteComment") driverNoteComment: RequestBody,
        @Part("vendorHint") vendorHint: RequestBody,
        @Part("explicitWzRef") explicitWzRef: RequestBody,
        @Part("submittedByUid") submittedByUid: RequestBody? = null,
        @Part("preParsedPayloads") preParsedPayloads: RequestBody? = null,
        @Part files: List<MultipartBody.Part>
    ): Response<PlacIngestResponse>

    @Multipart
    @POST("api/plac/parse-receipt")
    suspend fun parseReceipt(
        @Part("siteId") siteId: RequestBody,
        @Part("siteName") siteName: RequestBody,
        @Part("eventDate") eventDate: RequestBody,
        @Part("driverName") driverName: RequestBody,
        @Part("previewOnly") previewOnly: RequestBody? = null,
        @Part("preParsed") preParsed: RequestBody? = null,
        @Part("driverNoteComment") driverNoteComment: RequestBody? = null,
        @Part("text") text: RequestBody? = null,
        @Part image: MultipartBody.Part? = null,
        @Part audio: MultipartBody.Part? = null
    ): Response<ParseReceiptResponse>

    @Multipart
    @POST("api/plac/driver-wizard-parse")
    suspend fun driverWizardParse(
        @Part("step") step: RequestBody,
        @Part("siteId") siteId: RequestBody,
        @Part("text") text: RequestBody,
        @Part audio: MultipartBody.Part?
    ): Response<GenericApiResponse>

    @GET("api/plac/driver-note")
    suspend fun getDriverNotes(@Query("siteId") siteId: String? = null): Response<DriverNotesListResponse>

    @POST("api/plac/driver-note")
    suspend fun saveDriverNote(@Body request: DriverNoteRequest): Response<GenericApiResponse>

    @PATCH("api/plac/driver-note")
    suspend fun updateDriverNote(@Body request: DriverNoteUpdateRequest): Response<GenericApiResponse>

    @DELETE("api/plac/driver-note")
    suspend fun deleteDriverNote(@Query("id") id: String): Response<GenericApiResponse>

    @Multipart
    @POST("api/plac/upload-hd-original")
    suspend fun uploadHdOriginal(
        @Part("docType") docType: RequestBody,
        @Part("docNumber") docNumber: RequestBody,
        @Part("reconciliationId") reconciliationId: RequestBody,
        @Part("eventDate") eventDate: RequestBody,
        @Part files: List<MultipartBody.Part>
    ): Response<HdUploadResponse>

    @GET("api/plac/my-today")
    suspend fun getMyToday(
        @Query("uid") uid: String? = null,
        @Query("driverName") driverName: String? = null,
        @Query("includeHistory") includeHistory: Int? = 1,
        @Query("days") days: Int? = 30
    ): Response<MyTodayResponse>

    @PATCH("api/plac/recovery-queue")
    suspend fun resolveRecoveryItem(@Body request: RecoveryActionRequest): Response<GenericApiResponse>

    @GET("api/plac/equipment-catalog")
    suspend fun getEquipmentCatalog(@Query("siteId") siteId: String? = null): Response<EquipmentCatalogResponse>

    @POST("api/parse-audio-residuals")
    suspend fun parseAudioResiduals(@Body request: ParseAudioResidualsRequest): Response<ParseAudioResidualsResponse>

    @POST("api/plac/zwrot-bez-protokolu/chat")
    suspend fun zwrotBezProtokoluChat(@Body request: ZwrotChatRequest): Response<ZwrotChatResponse>

    @POST("api/plac/zwrot-bez-protokolu/alert-email")
    suspend fun zwrotAlertEmail(@Body request: ZwrotAlertRequest): Response<GenericApiResponse>

    @POST("api/ai-identify-material")
    suspend fun identifyMaterial(@Body request: IdentifyMaterialRequest): Response<IdentifyMaterialResponse>

    @POST("api/tarnow-analyze-video")
    suspend fun tarnowAnalyzeVideo(@Body request: TarnowAnalyzeRequest): Response<TarnowAnalyzeResponse>

    @POST("api/tarnow-generate-docx")
    suspend fun tarnowGenerateDocx(@Body request: TarnowDocxRequest): Response<ResponseBody>
}

@JsonClass(generateAdapter = true)
data class AiOrchestratorRequest(
    val userMessage: String,
    val history: List<Map<String, String>> = emptyList(),
    val sessionState: Map<String, Any?> = emptyMap(),
    val userContext: Map<String, String> = emptyMap()
)

@JsonClass(generateAdapter = true)
data class AiOrchestratorResponse(
    val speechReply: String = "",
    val quickReplies: List<String> = emptyList(),
    val navigateTo: String? = null,
    val intent: String? = null,
    val agentName: String? = null
)

@JsonClass(generateAdapter = true)
data class CanonicalSellerDto(
    val name: String? = null,
    val nip: String? = null
)

@JsonClass(generateAdapter = true)
data class CanonicalDocumentDto(
    val type: String? = null,
    val number: String? = null,
    @Json(name = "issue_date") val issueDate: String? = null,
    @Json(name = "delivery_date") val deliveryDate: String? = null,
    val seller: CanonicalSellerDto? = null,
    @Json(name = "declared_site_id") val declaredSiteId: String? = null,
    @Json(name = "declared_site_name") val declaredSiteName: String? = null
)

@JsonClass(generateAdapter = true)
data class CanonicalTotalsDto(
    @Json(name = "total_net") val totalNet: Double? = null,
    @Json(name = "total_vat") val totalVat: Double? = null,
    @Json(name = "total_gross") val totalGross: Double? = null,
    val currency: String? = null
)

@JsonClass(generateAdapter = true)
data class CanonicalIngestPayloadDto(
    val id: String = "",
    val document: CanonicalDocumentDto? = null,
    val totals: CanonicalTotalsDto? = null,
    @Json(name = "doc_type") val docTypeSnake: String? = null,
    val docType: String? = null,
    @Json(name = "document_number") val documentNumberSnake: String? = null,
    val docNumber: String? = null,
    @Json(name = "vendor_name") val vendorNameSnake: String? = null,
    val vendorName: String? = null,
    @Json(name = "vendor_nip") val vendorNipSnake: String? = null,
    val vendorNip: String? = null,
    @Json(name = "event_date") val eventDateSnake: String? = null,
    val eventDate: String? = null,
    @Json(name = "net_amount") val netAmountSnake: Double? = null,
    val netAmount: Double? = null,
    @Json(name = "gross_amount") val grossAmountSnake: Double? = null,
    val grossAmount: Double? = null,
    @Json(name = "items_summary") val itemsSummarySnake: String? = null,
    val itemsSummary: String? = null,
    val items: List<IngestLineItemDto>? = null,
    @Json(name = "math_verified") val mathVerifiedSnake: Boolean? = null,
    val mathVerified: Boolean? = null,
    @Json(name = "driver_status") val driverStatusSnake: String? = null,
    val driverStatus: String? = null
)

@JsonClass(generateAdapter = true)
data class IngestLineItemDto(
    @Json(name = "raw_name") val rawName: String? = null,
    val name: String = "",
    val quantity: Double? = null,
    @Json(name = "raw_unit") val rawUnit: String? = null,
    val unit: String? = null,
    @Json(name = "unit_price_net") val unitPriceNet: Double? = null,
    @Json(name = "total_net") val totalNet: Double? = null,
    val price: Double? = null
)

@JsonClass(generateAdapter = true)
data class VendorCheckDto(
    val code: String = "",
    val message: String = "",
    val severity: String = "WARNING"
)

@JsonClass(generateAdapter = true)
data class IngestMetaDto(
    @Json(name = "vendor_checks") val vendorChecks: List<VendorCheckDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ReconciledDeliveryRefDto(
    @Json(name = "reconciliation_id") val reconciliationId: String? = null
)

@JsonClass(generateAdapter = true)
data class PlacIngestResponse(
    val success: Boolean = false,
    val ok: Boolean = false,
    val id: String? = null,
    val reconciliationId: String? = null,
    @Json(name = "reconciled_delivery") val reconciledDelivery: ReconciledDeliveryRefDto? = null,
    @Json(name = "recovery_queue_id") val recoveryQueueId: String? = null,
    val message: String? = null,
    val data: CanonicalIngestPayloadDto? = null,
    @Json(name = "extra_payloads") val extraPayloads: List<CanonicalIngestPayloadDto> = emptyList(),
    @Json(name = "a2a_meta") val a2aMeta: IngestMetaDto? = null,
    @Json(name = "queued_for_biuro_count") val queuedForBiuroCount: Int = 0,
    @Json(name = "driver_status") val driverStatus: String? = null
)

@JsonClass(generateAdapter = true)
data class ParseReceiptDataDto(
    @Json(name = "amount_gross") val amountGross: Double? = null,
    @Json(name = "vendor_name") val vendorName: String? = null,
    @Json(name = "vendor_nip") val vendorNip: String? = null,
    @Json(name = "receipt_date") val receiptDate: String? = null,
    val description: String? = null,
    val category: String? = null,
    val transcript: String? = null
)

@JsonClass(generateAdapter = true)
data class ParseReceiptResponse(
    val success: Boolean = false,
    val ok: Boolean = false,
    val id: String? = null,
    @Json(name = "expense_id") val expenseId: String? = null,
    val data: ParseReceiptDataDto? = null,
    val amount: Double? = null,
    val vendor: String? = null,
    val description: String? = null,
    val category: String? = null,
    val eventDate: String? = null,
    @Json(name = "driver_status") val driverStatus: String? = null,
    val message: String? = null,
    val error: String? = null
)

@JsonClass(generateAdapter = true)
data class DriverNoteRequest(
    @Json(name = "raw_text") val rawText: String,
    @Json(name = "driver_name") val driverName: String,
    @Json(name = "site_id") val siteId: String?,
    @Json(name = "site_name") val siteName: String?,
    @Json(name = "vendor_hint") val vendorHint: String?,
    @Json(name = "purchase_mode") val purchaseMode: String = "DIRECT_KSEF",
    @Json(name = "wz_ref") val wzRef: String = "DIRECT_KSEF",
    @Json(name = "event_date") val eventDate: String,
    @Json(name = "purpose_note") val purposeNote: String? = null,
    @Json(name = "is_repair_expense") val isRepairExpense: Boolean = false,
    @Json(name = "repair_asset_id") val repairAssetId: String? = null,
    @Json(name = "repair_asset_label") val repairAssetLabel: String? = null
)

@JsonClass(generateAdapter = true)
data class DriverNoteUpdateRequest(
    val id: String,
    @Json(name = "purpose_note") val purposeNote: String? = null,
    @Json(name = "vendor_hint") val vendorHint: String? = null,
    @Json(name = "event_date") val eventDate: String? = null,
    @Json(name = "site_id") val siteId: String? = null,
    @Json(name = "site_name") val siteName: String? = null
)

@JsonClass(generateAdapter = true)
data class DriverNotesListResponse(
    val items: List<MyTodayItemDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class HdUploadResponse(
    @Json(name = "confirmed_saved") val confirmedSaved: Boolean = false,
    @Json(name = "drive_file_id") val driveFileId: String? = null,
    val message: String? = null
)

@JsonClass(generateAdapter = true)
data class GenericApiResponse(
    val ok: Boolean = false,
    val success: Boolean = false,
    val id: String? = null,
    val reconciliationId: String? = null,
    val message: String? = null,
    val summary: String? = null,
    val error: String? = null
)

@JsonClass(generateAdapter = true)
data class MyTodayItemDto(
    val id: String = "",
    @Json(name = "source_collection") val sourceCollection: String? = null,
    @Json(name = "source_id") val sourceId: String? = null,
    @Json(name = "doc_kind") val docKind: String? = null,
    val docType: String = "WZ",
    @Json(name = "doc_number") val docNumberSnake: String? = null,
    val docNumber: String = "",
    @Json(name = "vendor_name") val vendorNameSnake: String? = null,
    val vendor: String = "",
    @Json(name = "site_id") val siteId: String? = null,
    @Json(name = "site_name") val siteNameSnake: String? = null,
    val siteName: String = "",
    @Json(name = "event_date") val eventDate: String? = null,
    val timeLabel: String = "",
    @Json(name = "status_badge") val statusBadge: String? = null,
    @Json(name = "status_label") val statusLabel: String? = null,
    val status: String = "WYSLANO",
    @Json(name = "reason_hint") val reasonHint: String? = null,
    val hdArchived: Boolean = false,
    @Json(name = "driver_status") val driverStatusSnake: String? = null,
    val driverStatus: String? = null,
    val sourceType: String? = null,
    val editable: Boolean? = null,
    val isEditable: Boolean = false,
    @Json(name = "raw_text") val rawTextSnake: String? = null,
    val rawText: String = "",
    @Json(name = "purpose_note") val purposeNote: String? = null,
    @Json(name = "created_at") val createdAt: String? = null
)

@JsonClass(generateAdapter = true)
data class MyTodayResponse(
    val items: List<MyTodayItemDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class RecoveryActionRequest(
    val id: String,
    @Json(name = "event_date") val eventDate: String? = null,
    @Json(name = "site_id") val siteId: String? = null,
    @Json(name = "site_name") val siteName: String? = null
)

@JsonClass(generateAdapter = true)
data class EquipmentDto(
    val id: String = "",
    val name: String = "",
    val category: String = "",
    val unit: String = "szt."
)

@JsonClass(generateAdapter = true)
data class EquipmentCatalogResponse(
    val items: List<EquipmentDto> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ParseAudioResidualsRequest(
    val audioUrl: String,
    val mimeType: String = "audio/mp4"
)

@JsonClass(generateAdapter = true)
data class ParseAudioResidualsResponse(
    val transcription: String = "",
    val residuals: List<Map<String, Any?>> = emptyList(),
    val warning: String? = null
)

@JsonClass(generateAdapter = true)
data class ZwrotDraftDto(
    val siteName: String = "",
    val siteId: String = "",
    val driver: String = "",
    val reasonForNoProtocol: String = "",
    val items: List<Map<String, Any?>> = emptyList(),
    val missingFields: List<String> = emptyList(),
    val isReadyToSave: Boolean = false,
    val shouldPromptPhoto: Boolean = false,
    val bypassCode: String = "",
    val bypassAttempts: Int = 0,
    val suggestedNewRule: String = ""
)

@JsonClass(generateAdapter = true)
data class ZwrotChatRequest(
    val userMessage: String,
    val history: List<Map<String, String>> = emptyList(),
    val photosCount: Int = 0,
    val currentDraft: ZwrotDraftDto = ZwrotDraftDto()
)

@JsonClass(generateAdapter = true)
data class ZwrotChatResponse(
    val speechReply: String = "",
    val draft: ZwrotDraftDto? = null,
    val quickReplies: List<String> = emptyList()
)

@JsonClass(generateAdapter = true)
data class ZwrotAlertRequest(
    val protocolId: String,
    val siteName: String,
    val driverName: String,
    val reasonForNoProtocol: String = "Brak informacji",
    val items: List<Map<String, Any?>> = emptyList(),
    val photoUrls: List<String> = emptyList(),
    val aiConversationTranscript: String = "",
    val bypassCode: String = "",
    val suggestedNewRule: String = ""
)

@JsonClass(generateAdapter = true)
data class IdentifyMaterialRequest(
    val imageBase64: String,
    val hint: String? = null
)

@JsonClass(generateAdapter = true)
data class IdentifyMaterialResponse(
    val name: String = "",
    val category: String = "",
    val unit: String = "szt.",
    val confidence: Double? = null,
    val description: String = "",
    val additionalInfo: String = ""
)

@JsonClass(generateAdapter = true)
data class TarnowAnalyzeRequest(
    val videoUrl: String
)

@JsonClass(generateAdapter = true)
data class TarnowDocItemDto(
    val nazwa: String = "",
    val ilosc: Int = 1,
    val uwagi: String = ""
)

@JsonClass(generateAdapter = true)
data class TarnowAnalyzedDataDto(
    val teczkaOpis: String = "",
    val pracownik: String = "",
    val dataOd: String = "",
    val dataDo: String = "",
    val dokumenty: List<TarnowDocItemDto> = emptyList(),
    val uwagi: String = ""
)

@JsonClass(generateAdapter = true)
data class TarnowAnalyzeResponse(
    val success: Boolean = false,
    val data: TarnowAnalyzedDataDto? = null,
    val error: String? = null
)

@JsonClass(generateAdapter = true)
data class TarnowDocxRequest(
    val pracownik: String = "",
    val teczkaOpis: String = "",
    val dataOd: String = "",
    val dataDo: String = "",
    val dokumenty: List<TarnowDocItemDto> = emptyList(),
    val uwagi: String = "",
    val dataWypelnienia: String = ""
)
