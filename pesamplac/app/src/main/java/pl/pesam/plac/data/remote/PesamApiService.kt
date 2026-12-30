package pl.pesam.plac.data.remote

import com.squareup.moshi.Json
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
 * Retrofit contract matching existing Next.js REST API endpoints in `pesam-system/src/app/api/`.
 * Every call receives `Authorization: Bearer <Firebase_ID_Token>` from ApiClientFactory.
 */
interface PesamApiService {

    @POST("api/plac/ai-orchestrator")
    suspend fun aiOrchestrator(@Body request: AiOrchestratorRequest): Response<AiOrchestratorResponse>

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
        @Part("taskId") taskId: RequestBody? = null,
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
        @Part("taskId") taskId: RequestBody? = null,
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
        @Part("submittedByUid") submittedByUid: RequestBody? = null,
        @Part files: List<MultipartBody.Part>
    ): Response<HdUploadResponse>

    @GET("api/plac/purge-signals")
    suspend fun getPurgeSignals(): Response<PurgeSignalsResponse>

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

    @POST("api/plac/ingest-tasks")
    suspend fun registerIngestTask(@Body request: IngestTaskRegisterRequest): Response<GenericTaskResponse>

    @PATCH("api/plac/ingest-tasks")
    suspend fun patchIngestTask(@Body request: IngestTaskPatchRequest): Response<GenericTaskResponse>

    @POST("api/plac/fcm-token")
    suspend fun registerFcmToken(@Body request: FcmTokenRegisterRequest): Response<GenericTaskResponse>

    @GET("api/fintable/os/messenger")
    suspend fun getMessengerMessages(
        @Query("withUid") withUid: String? = null,
        @Query("markDocId") markDocId: String? = null
    ): Response<OsMessengerResponse>

    @retrofit2.http.Streaming
    @GET("api/shared/document-preview")
    suspend fun downloadDocumentPreview(
        @Query("path") storagePath: String? = null,
        @Query("driveFileId") driveFileId: String? = null
    ): Response<ResponseBody>

    @POST("api/fintable/os/messenger")
    suspend fun sendMessengerMessage(
        @Body request: OsMessengerSendRequest
    ): Response<OsMessengerSendResponse>

    @GET("api/fintable/os/messenger/document")
    suspend fun getMessengerDocument(
        @Query("documentId") documentId: String
    ): Response<OsMessengerDocPreviewResponse>

    @POST("api/acceptances")
    suspend fun submitDocumentAcceptance(
        @Body request: AcceptanceActionRequest
    ): Response<AcceptanceActionResponse>

    @POST("api/tarnow-generate-docx")
    suspend fun tarnowGenerateDocx(@Body request: TarnowDocxRequest): Response<ResponseBody>
}

data class OsMessengerDocItemDto(
    val lp: Int = 1,
    val name: String = "",
    val quantity: Double = 0.0,
    val unit: String = "szt",
    val unitPriceNet: Double = 0.0,
    val totalNet: Double = 0.0
)

data class OsMessengerDocPreviewDto(
    val documentId: String = "",
    val docType: String = "WZ",
    val docNumber: String = "",
    val issueDate: String = "",
    val supplierName: String = "",
    val supplierNip: String = "",
    val siteName: String = "",
    val totalNet: Double = 0.0,
    val totalVat: Double = 0.0,
    val totalGross: Double = 0.0,
    val currency: String = "PLN",
    val items: List<OsMessengerDocItemDto> = emptyList(),
    val isSigned: Boolean = false,
    val isDisputed: Boolean = false,
    val signatureStatus: String = "OCZEKUJE",
    val signedBy: String = "",
    val signedByUid: String = "",
    val signedAt: String = "",
    val driveFileId: String = "",
    val storagePath: String = "",
    val notesCount: Int = 0
)

data class OsMessengerDocPreviewResponse(
    val success: Boolean = false,
    val document: OsMessengerDocPreviewDto? = null,
    val error: String? = null
)

data class AcceptanceActionRequest(
    val action: String,
    val collectionType: String = "FINTABLE_DOC",
    val docId: String,
    val comment: String? = null
)

data class AcceptanceActionResponse(
    val success: Boolean = false,
    val message: String? = null,
    val error: String? = null
)

data class OsMessengerContextDto(
    val siteName: String? = null,
    val documentId: String? = null,
    val documentNumber: String? = null,
    val documentType: String? = null
)

data class OsMessengerContactDto(
    val uid: String = "",
    val displayName: String = "",
    val roleName: String = "Pracownik",
    val unreadCount: Int = 0,
    val lastMessageAtIso: String? = null,
    val lastMessagePreview: String? = null
)

data class OsMessengerMessageDto(
    val id: String = "",
    val threadId: String = "",
    val broadcastGroupId: String? = null,
    val participantUids: List<String>? = null,
    val senderUid: String = "",
    val senderName: String = "",
    val recipientUid: String = "",
    val recipientName: String = "",
    val recipientNames: List<String>? = null,
    val kind: String = "TEXT",
    val category: String? = null,
    val categories: List<String>? = null,
    val text: String = "",
    val createdAtIso: String = "",
    val readAtIso: String? = null,
    val resolvedByUid: String? = null,
    val resolvedByName: String? = null,
    val resolvedAction: String? = null,
    val resolvedAtIso: String? = null,
    val context: OsMessengerContextDto? = null
)

data class OsMessengerResponse(
    val success: Boolean = false,
    val currentUserUid: String = "",
    val totalUnreadCount: Int = 0,
    val contacts: List<OsMessengerContactDto> = emptyList(),
    val messages: List<OsMessengerMessageDto> = emptyList(),
    val error: String? = null
)

data class OsMessengerSendRequest(
    val action: String = "SEND_MESSAGE",
    val recipientUid: String,
    val recipientName: String,
    val recipientRole: String = "Pracownik",
    val kind: String = "TEXT",
    val category: String? = null,
    val categories: List<String>? = null,
    val text: String,
    val sendPush: Boolean = true,
    val linkToKnowledge: Boolean = false,
    val context: OsMessengerContextDto? = null
)

data class OsMessengerSendResponse(
    val success: Boolean = false,
    val message: OsMessengerMessageDto? = null,
    val error: String? = null
)

data class IngestTaskRegisterRequest(
    val taskId: String,
    val source: String = "ANDROID_APP",
    val mode: String,
    val submittedByUid: String? = null,
    val submittedByName: String? = null,
    val siteId: String? = null,
    val siteName: String? = null,
    val eventDate: String? = null,
    val wzRef: String? = null,
    val vendorHint: String? = null,
    val driverSubmissionMode: String? = null,
    val driverNoteComment: String? = null,
    val pageCount: Int = 0,
    val fileNames: List<String> = emptyList(),
    val capturedAtIso: String? = null,
    val trigger: String = "INITIAL_CAPTURE",
    val deviceManufacturer: String? = null,
    val deviceModel: String? = null,
    val osVersion: String? = null,
    val appVersion: String? = null,
    val networkType: String? = null
)

data class IngestTaskPatchRequest(
    val taskId: String,
    val status: String = "RETRYING",
    val trigger: String = "AUTO_BACKGROUND_RETRY",
    val stage: String = "UPLOAD_FILE",
    val errorMessage: String? = null,
    val httpStatus: Int? = null,
    val attempts: Int? = null
)

data class FcmTokenRegisterRequest(
    val token: String,
    val deviceModel: String? = null
)

data class GenericTaskResponse(
    val success: Boolean = false,
    val error: String? = null
)

data class AiOrchestratorRequest(
    val userMessage: String,
    val history: List<Map<String, String>> = emptyList(),
    val sessionState: Map<String, Any?> = emptyMap(),
    val userContext: Map<String, String> = emptyMap()
)

data class AiOrchestratorResponse(
    val speechReply: String = "",
    val quickReplies: List<String> = emptyList(),
    val navigateTo: String? = null,
    val intent: String? = null,
    val agentName: String? = null
)

data class CanonicalSellerDto(
    val name: String? = null,
    val nip: String? = null
)

data class CanonicalDocumentDto(
    val type: String? = null,
    val number: String? = null,
    @Json(name = "issue_date") val issueDate: String? = null,
    @Json(name = "delivery_date") val deliveryDate: String? = null,
    val seller: CanonicalSellerDto? = null,
    @Json(name = "declared_site_id") val declaredSiteId: String? = null,
    @Json(name = "declared_site_name") val declaredSiteName: String? = null
)

data class CanonicalTotalsDto(
    @Json(name = "total_net") val totalNet: Double? = null,
    @Json(name = "total_vat") val totalVat: Double? = null,
    @Json(name = "total_gross") val totalGross: Double? = null,
    val currency: String? = null
)

data class CanonicalMetaDto(
    @Json(name = "ingest_id") val ingestId: String? = null
)

data class CanonicalIngestPayloadDto(
    val id: String = "",
    val meta: CanonicalMetaDto? = null,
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

data class IngestLineItemDto(
    val lp: Int? = null,
    @Json(name = "raw_name") val rawName: String? = null,
    val name: String = "",
    val quantity: Double? = null,
    @Json(name = "raw_unit") val rawUnit: String? = null,
    val unit: String? = null,
    @Json(name = "unit_price_net") val unitPriceNet: Double? = null,
    @Json(name = "total_net") val totalNet: Double? = null,
    @Json(name = "vat_rate") val vatRate: Double? = null,
    @Json(name = "discount_pct") val discountPct: Double? = null,
    val price: Double? = null
)

data class VendorCheckDto(
    val code: String = "",
    val message: String = "",
    val severity: String = "WARNING"
)

data class IngestMetaDto(
    @Json(name = "vendor_checks") val vendorChecks: List<VendorCheckDto> = emptyList()
)

data class ReconciledDeliveryRefDto(
    @Json(name = "reconciliation_id") val reconciliationId: String? = null
)

data class PlacIngestResponse(
    val success: Boolean = false,
    val ok: Boolean = false,
    val id: String? = null,
    val reconciliationId: String? = null,
    @Json(name = "reconciled_delivery") val reconciledDelivery: ReconciledDeliveryRefDto? = null,
    @Json(name = "recovery_queue_id") val recoveryQueueId: String? = null,
    val message: String? = null,
    val error: String? = null,
    val data: CanonicalIngestPayloadDto? = null,
    @Json(name = "extra_payloads") val extraPayloads: List<CanonicalIngestPayloadDto> = emptyList(),
    @Json(name = "a2a_meta") val a2aMeta: IngestMetaDto? = null,
    @Json(name = "queued_for_biuro_count") val queuedForBiuroCount: Int = 0,
    @Json(name = "driver_status") val driverStatus: String? = null,
    @Json(name = "deferred_to_biuro_schema") val deferredToBiuroSchema: Boolean = false,
    @Json(name = "auto_signed") val autoSigned: Boolean = false,
    @Json(name = "assigned_manager_name") val assignedManagerName: String? = null
)

data class ParseReceiptDataDto(
    @Json(name = "amount_gross") val amountGross: Double? = null,
    @Json(name = "vendor_name") val vendorName: String? = null,
    @Json(name = "vendor_nip") val vendorNip: String? = null,
    @Json(name = "receipt_date") val receiptDate: String? = null,
    val description: String? = null,
    val category: String? = null,
    val transcript: String? = null
)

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
    @Json(name = "repair_asset_label") val repairAssetLabel: String? = null,
    val taskId: String? = null
)

data class DriverNoteUpdateRequest(
    val id: String,
    @Json(name = "purpose_note") val purposeNote: String? = null,
    @Json(name = "vendor_hint") val vendorHint: String? = null,
    @Json(name = "event_date") val eventDate: String? = null,
    @Json(name = "site_id") val siteId: String? = null,
    @Json(name = "site_name") val siteName: String? = null
)

data class DriverNotesListResponse(
    val items: List<MyTodayItemDto> = emptyList()
)

data class HdUploadResponse(
    val success: Boolean = false,
    @Json(name = "confirmed_saved") val confirmedSaved: Boolean = false,
    @Json(name = "drive_file_id") val driveFileId: String? = null,
    @Json(name = "storage_path") val storagePath: String? = null,
    val message: String? = null,
    val error: String? = null
)

data class GenericApiResponse(
    val ok: Boolean = false,
    val success: Boolean = false,
    val id: String? = null,
    val reconciliationId: String? = null,
    val message: String? = null,
    val summary: String? = null,
    val error: String? = null
)

data class PurgeSignalsResponse(
    val success: Boolean = false,
    val generatedAtIso: String? = null,
    val closedMonths: List<String> = emptyList(),
    val purgedOrSettledDocIds: List<String> = emptyList(),
    val purgedOrSettledDocNumbers: List<String> = emptyList()
)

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

data class MyTodayResponse(
    val items: List<MyTodayItemDto> = emptyList()
)

data class RecoveryActionRequest(
    val id: String,
    @Json(name = "event_date") val eventDate: String? = null,
    @Json(name = "site_id") val siteId: String? = null,
    @Json(name = "site_name") val siteName: String? = null
)

data class EquipmentDto(
    val id: String = "",
    val name: String = "",
    val category: String = "",
    val unit: String = "szt."
)

data class EquipmentCatalogResponse(
    val items: List<EquipmentDto> = emptyList()
)

data class ParseAudioResidualsRequest(
    val audioUrl: String,
    val mimeType: String = "audio/mp4"
)

data class ParseAudioResidualsResponse(
    val transcription: String = "",
    val residuals: List<Map<String, Any?>> = emptyList(),
    val warning: String? = null
)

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

data class ZwrotChatRequest(
    val userMessage: String,
    val history: List<Map<String, String>> = emptyList(),
    val photosCount: Int = 0,
    val currentDraft: ZwrotDraftDto = ZwrotDraftDto()
)

data class ZwrotChatResponse(
    val speechReply: String = "",
    val draft: ZwrotDraftDto? = null,
    val quickReplies: List<String> = emptyList()
)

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

data class IdentifyMaterialRequest(
    val imageBase64: String,
    val hint: String? = null
)

data class IdentifyMaterialResponse(
    val name: String = "",
    val category: String = "",
    val unit: String = "szt.",
    val confidence: Double? = null,
    val description: String = "",
    val additionalInfo: String = ""
)

data class TarnowAnalyzeRequest(
    val videoUrl: String
)

data class TarnowDocItemDto(
    val nazwa: String = "",
    val ilosc: Int = 1,
    val uwagi: String = ""
)

data class TarnowAnalyzedDataDto(
    val teczkaOpis: String = "",
    val pracownik: String = "",
    val dataOd: String = "",
    val dataDo: String = "",
    val dokumenty: List<TarnowDocItemDto> = emptyList(),
    val uwagi: String = ""
)

data class TarnowAnalyzeResponse(
    val success: Boolean = false,
    val data: TarnowAnalyzedDataDto? = null,
    val error: String? = null
)

data class TarnowDocxRequest(
    val pracownik: String = "",
    val teczkaOpis: String = "",
    val dataOd: String = "",
    val dataDo: String = "",
    val dokumenty: List<TarnowDocItemDto> = emptyList(),
    val uwagi: String = "",
    val dataWypelnienia: String = ""
)
