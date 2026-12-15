package com.example.data.repository

import android.content.Context
import android.util.Base64
import com.example.data.local.OfflineCacheEntity
import com.example.data.local.OfflineRecordingEntity
import com.example.data.local.PendingHdUploadEntity
import com.example.data.local.PendingMeldunekEntity
import com.example.data.local.PendingPlacPhotoEntity
import com.example.data.local.PesamDatabase
import com.example.data.remote.AiOrchestratorRequest
import com.example.data.remote.CanonicalIngestPayloadDto
import com.example.data.remote.DriverNoteUpdateRequest
import com.example.data.remote.FirebaseGateway
import com.example.data.remote.IdentifyMaterialRequest
import com.example.data.remote.PesamApiService
import com.example.data.remote.RecoveryActionRequest
import com.example.data.remote.TarnowAnalyzeRequest
import com.example.data.remote.TarnowDocItemDto
import com.example.data.remote.TarnowDocxRequest
import com.example.data.remote.ZwrotAlertRequest
import com.example.data.remote.ZwrotChatRequest
import com.example.data.remote.ZwrotChatResponse
import com.example.data.remote.ZwrotDraftDto
import com.example.data.sync.SyncScheduler
import com.example.domain.DriverSubmission
import com.example.domain.EquipmentItem
import com.example.domain.ExtractedDocDraft
import com.example.domain.InventoryHistoryEntry
import com.example.domain.InventoryItem
import com.example.domain.MeldunekMode
import com.example.domain.OrderItem
import com.example.domain.PhotoPage
import com.example.domain.PlacServerConfig
import com.example.domain.ProtocolRecord
import com.example.domain.ReceiptPreviewDraft
import com.example.domain.RecoveryQueueItem
import com.example.domain.Site
import com.example.domain.SyncStatus
import com.example.domain.TarnowRecord
import com.example.domain.VendorCheckWarning
import com.example.domain.VoiceReplyState
import com.squareup.moshi.Moshi
import com.squareup.moshi.Types
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Central repository unifying Room offline queues, JSON offline_cache, FirebaseGateway, and Retrofit API.
 */
class PesamRepository(
    private val context: Context,
    private val database: PesamDatabase,
    private val firebase: FirebaseGateway,
    private val api: PesamApiService,
    private val moshi: Moshi
) {

    private val meldunekDao = database.pendingMeldunekDao()
    private val hdDao = database.pendingHdUploadDao()
    private val residualPhotoDao = database.pendingPlacPhotoDao()
    private val recordingDao = database.offlineRecordingDao()
    private val cacheDao = database.offlineCacheDao()

    val pendingMeldunkiFlow: Flow<List<PendingMeldunekEntity>> = meldunekDao.observeAll()
    val pendingHdUploadsFlow: Flow<List<PendingHdUploadEntity>> = hdDao.observeAll()
    val pendingPlacPhotosFlow: Flow<List<PendingPlacPhotoEntity>> = residualPhotoDao.observeAll()
    val offlineRecordingsFlow: Flow<List<OfflineRecordingEntity>> = recordingDao.observeAll()

    val totalPendingCountFlow: Flow<Int> = combine(
        meldunekDao.observeCount(),
        hdDao.observeCount(),
        residualPhotoDao.observeCount(),
        recordingDao.observeCount()
    ) { m, h, r, a -> m + h + r + a }

    private val serverConfigAdapter by lazy { moshi.adapter(PlacServerConfig::class.java) }

    val serverConfigFlow: Flow<PlacServerConfig> =
        cacheDao.observe(OfflineCacheEntity.KEY_SERVER_CONFIG).map { entity ->
            if (entity == null) PlacServerConfig()
            else try {
                serverConfigAdapter.fromJson(entity.jsonValue) ?: PlacServerConfig()
            } catch (_: Exception) {
                PlacServerConfig()
            }
        }

    /**
     * Fetches server-driven app configuration from Next.js (`GET /api/plac/config`)
     * with fallback to Firestore (`config/plac_android`), caching it offline in Room.
     */
    suspend fun refreshServerConfig(): Result<PlacServerConfig> {
        // 1. Primary: Next.js REST endpoint
        try {
            val res = api.getServerConfig()
            if (res.isSuccessful && res.body() != null) {
                val cfg = res.body()!!.copy(
                    source = "api",
                    syncedAtMs = System.currentTimeMillis()
                )
                cacheDao.put(
                    OfflineCacheEntity(
                        key = OfflineCacheEntity.KEY_SERVER_CONFIG,
                        jsonValue = serverConfigAdapter.toJson(cfg)
                    )
                )
                return Result.success(cfg)
            }
        } catch (_: Exception) {
        }

        // 2. Fallback: Firestore doc config/plac_android
        val fsConfig = firebase.fetchServerConfigFromFirestore()
        if (fsConfig != null) {
            cacheDao.put(
                OfflineCacheEntity(
                    key = OfflineCacheEntity.KEY_SERVER_CONFIG,
                    jsonValue = serverConfigAdapter.toJson(fsConfig)
                )
            )
            return Result.success(fsConfig)
        }

        // 3. Offline cached config
        val cached = cacheDao.get(OfflineCacheEntity.KEY_SERVER_CONFIG)
        if (cached != null) {
            val parsed = try {
                serverConfigAdapter.fromJson(cached.jsonValue)
            } catch (_: Exception) {
                null
            }
            if (parsed != null) return Result.success(parsed)
        }
        return Result.failure(IllegalStateException("Brak połączenia z serwerem konfiguracji (/api/plac/config)."))
    }

    /**
     * Enqueues both fast-track OCR/AI job (pending_meldunki) and 100% HD original archive job (pending_hd_uploads).
     */
    suspend fun queueMeldunekSubmission(
        mode: MeldunekMode,
        site: Site,
        eventDate: String,
        wzRef: String,
        vendorHint: String,
        paragonCategory: String,
        rawText: String,
        pages: List<PhotoPage>,
        audioFilePath: String?,
        driverSubmissionMode: String = if (mode == MeldunekMode.INVOICE_PHOTO) "DIRECT_NO_WZ" else "WZ",
        driverNoteComment: String = "",
        preParsedPayloadsJson: String = "",
        isRepairExpense: Boolean = false,
        equipmentId: String = "",
        equipmentName: String = "",
        receiptAmount: String = "",
        receiptDescription: String = ""
    ): String {
        val id = UUID.randomUUID().toString()
        val stringListAdapter = moshi.adapter<List<String>>(
            Types.newParameterizedType(List::class.java, String::class.java)
        )

        val compressedPaths = pages.map { it.compressedPath }
        meldunekDao.upsert(
            PendingMeldunekEntity(
                id = id,
                mode = mode.apiCode,
                siteId = site.id,
                siteName = site.name,
                eventDate = eventDate,
                wzRef = wzRef,
                vendorHint = vendorHint,
                paragonCategory = paragonCategory,
                rawText = rawText,
                compressedImagePathsJson = stringListAdapter.toJson(compressedPaths),
                audioFilePath = audioFilePath,
                status = SyncStatus.PENDING_SYNC,
                driverSubmissionMode = driverSubmissionMode,
                driverNoteComment = driverNoteComment,
                preParsedPayloadsJson = preParsedPayloadsJson,
                isRepairExpense = isRepairExpense,
                equipmentId = equipmentId,
                equipmentName = equipmentName,
                receiptAmount = receiptAmount,
                receiptDescription = receiptDescription
            )
        )

        val hdPaths = pages.map { it.hdOriginalPath }
        if (hdPaths.isNotEmpty()) {
            val docType = when (mode) {
                MeldunekMode.WZ_PHOTO, MeldunekMode.WZ_VOICE -> "WZ"
                MeldunekMode.INVOICE_PHOTO, MeldunekMode.KSEF_VOICE -> "FAKTURA"
                MeldunekMode.PARAGON_PHOTO, MeldunekMode.PARAGON_VOICE -> "PARAGON"
            }
            hdDao.upsert(
                PendingHdUploadEntity(
                    id = "hd_$id",
                    docType = docType,
                    docNumber = wzRef.ifBlank { "AUTO-${id.take(6).uppercase()}" },
                    reconciliationId = id,
                    eventDate = eventDate,
                    hdFilePathsJson = stringListAdapter.toJson(hdPaths),
                    status = SyncStatus.PENDING_SYNC
                )
            )
        }

        SyncScheduler.enqueueMeldunki(context)
        if (hdPaths.isNotEmpty()) SyncScheduler.enqueueHdUploads(context)
        return id
    }

    /**
     * Enforces the STRICT invariant for pending_hd_uploads:
     * local DB row and HD image files are deleted ONLY when HTTP succeeded AND confirmed_saved == true.
     * Returns true if deleted, false if retained for retry.
     */
    suspend fun handleHdUploadOutcome(
        entityId: String,
        httpSuccessful: Boolean,
        confirmedSaved: Boolean,
        errorMessage: String?
    ): Boolean {
        val current = hdDao.getById(entityId) ?: return false
        if (httpSuccessful && confirmedSaved) {
            val stringListAdapter = moshi.adapter<List<String>>(
                Types.newParameterizedType(List::class.java, String::class.java)
            )
            val paths = try {
                stringListAdapter.fromJson(current.hdFilePathsJson).orEmpty()
            } catch (_: Exception) {
                emptyList()
            }
            paths.forEach { File(it).delete() }
            hdDao.deleteById(entityId)
            return true
        } else {
            hdDao.updateStatus(
                id = entityId,
                status = SyncStatus.ERROR,
                attempts = current.attempts + 1,
                lastError = errorMessage ?: "Brak potwierdzenia confirmed_saved"
            )
            return false
        }
    }

    suspend fun queueResidualPhoto(
        itemId: String,
        isNewItem: Boolean,
        newItemData: Map<String, Any>,
        photoFilePath: String
    ) {
        val mapAdapter = moshi.adapter<Map<String, Any>>(
            Types.newParameterizedType(Map::class.java, String::class.java, Any::class.java)
        )
        residualPhotoDao.upsert(
            PendingPlacPhotoEntity(
                id = UUID.randomUUID().toString(),
                itemId = itemId,
                isNewItem = isNewItem,
                newItemDataJson = mapAdapter.toJson(newItemData),
                photoFilePath = photoFilePath,
                status = SyncStatus.PENDING_SYNC
            )
        )
        SyncScheduler.enqueueResidualPhotos(context)
    }

    suspend fun queueProtocolRecording(
        siteId: String,
        siteName: String,
        audioFilePath: String,
        durationSec: Int
    ) {
        recordingDao.upsert(
            OfflineRecordingEntity(
                id = UUID.randomUUID().toString(),
                siteId = siteId,
                siteName = siteName,
                audioFilePath = audioFilePath,
                durationSec = durationSec,
                status = SyncStatus.PENDING_SYNC
            )
        )
        SyncScheduler.enqueueProtocolAudio(context)
    }

    fun triggerManualSync() {
        SyncScheduler.enqueueAll(context)
    }

    suspend fun clearOfflineCache() {
        cacheDao.clearAll()
    }

    suspend fun loadSites(forceRefresh: Boolean = false): List<Site> {
        if (forceRefresh || firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchSites()
                if (remote.isNotEmpty()) {
                    putCacheList(OfflineCacheEntity.KEY_SITES, Site::class.java, remote)
                    return remote
                }
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_SITES, Site::class.java)
    }

    suspend fun loadResidualCategories(forceRefresh: Boolean = false): List<String> {
        if (forceRefresh || firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchResidualCategories()
                if (remote.isNotEmpty()) {
                    putCacheList(OfflineCacheEntity.KEY_RESIDUAL_CATEGORIES, String::class.java, remote)
                    return remote
                }
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_RESIDUAL_CATEGORIES, String::class.java)
    }

    suspend fun loadWarehouseLocations(forceRefresh: Boolean = false): List<String> {
        if (forceRefresh || firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchWarehouseLocations()
                if (remote.isNotEmpty()) {
                    putCacheList(OfflineCacheEntity.KEY_WAREHOUSE_LOCATIONS, String::class.java, remote)
                    return remote
                }
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_WAREHOUSE_LOCATIONS, String::class.java)
    }

    suspend fun saveResidualItemDirect(data: Map<String, Any>): String? {
        return try {
            firebase.saveResidualItem(data)
        } catch (_: Exception) {
            null
        }
    }

    suspend fun loadEquipmentCatalog(query: String? = null): List<EquipmentItem> {
        try {
            val res = api.getEquipmentCatalog(null)
            if (res.isSuccessful) {
                val allItems = res.body()?.items.orEmpty().map {
                    EquipmentItem(it.id, it.name, it.category, it.unit)
                }
                if (allItems.isNotEmpty()) {
                    putCacheList(OfflineCacheEntity.KEY_EQUIPMENT_CATALOG, EquipmentItem::class.java, allItems)
                }
                val q = query?.trim().orEmpty()
                return if (q.isBlank()) allItems
                else allItems.filter {
                    it.name.contains(q, ignoreCase = true) || it.category.contains(q, ignoreCase = true)
                }
            }
        } catch (_: Exception) {
        }
        val cached = getCacheList(OfflineCacheEntity.KEY_EQUIPMENT_CATALOG, EquipmentItem::class.java)
        val q = query?.trim().orEmpty()
        return if (q.isBlank()) cached
        else cached.filter {
            it.name.contains(q, ignoreCase = true) || it.category.contains(q, ignoreCase = true)
        }
    }

    suspend fun loadTodayOrders(): List<OrderItem> {
        val all = loadAllOrders()
        val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        val todayList = all.filter { it.date == today }
        putCacheList(OfflineCacheEntity.KEY_ORDERS, OrderItem::class.java, todayList)
        return todayList
    }

    suspend fun loadAllOrders(): List<OrderItem> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchAllOrders()
                putCacheList(OfflineCacheEntity.KEY_ORDERS_HISTORY, OrderItem::class.java, remote)
                return remote
            } catch (_: Exception) {
            }
        }
        val history = getCacheList(OfflineCacheEntity.KEY_ORDERS_HISTORY, OrderItem::class.java)
        return if (history.isNotEmpty()) history else getCacheList(OfflineCacheEntity.KEY_ORDERS, OrderItem::class.java)
    }

    suspend fun loadInventory(): List<InventoryItem> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchInventory()
                putCacheList(OfflineCacheEntity.KEY_INVENTORY, InventoryItem::class.java, remote)
                return remote
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_INVENTORY, InventoryItem::class.java)
    }

    suspend fun loadInventoryHistory(itemId: String): List<InventoryHistoryEntry> {
        return try {
            firebase.fetchInventoryHistory(itemId)
        } catch (_: Exception) {
            emptyList()
        }
    }

    suspend fun updateInventoryItem(itemId: String, updates: Map<String, Any>, note: String) {
        firebase.updateInventoryItem(itemId, updates, note)
    }

    suspend fun loadProtocols(): List<ProtocolRecord> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchProtocols()
                putCacheList(OfflineCacheEntity.KEY_PROTOCOLS, ProtocolRecord::class.java, remote)
                return remote
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_PROTOCOLS, ProtocolRecord::class.java)
    }

    suspend fun saveProtocolDraft(site: Site, notes: String, direction: String): Boolean {
        return try {
            val nowUtc = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            val id = firebase.saveDriverDraft(
                mapOf(
                    "type" to direction,
                    "status" to "SZKIC_KIEROWCY",
                    "documentSource" to "KIEROWCA",
                    "sourceId" to site.id,
                    "sourceName" to site.name,
                    "destinationId" to "MAGAZYN",
                    "destinationName" to "MAGAZYN GŁÓWNY",
                    "driverUid" to (firebase.currentUserUid() ?: ""),
                    "driverName" to firebase.currentUserDisplayName(),
                    "createdAt" to nowUtc,
                    "documentDate" to todayStr,
                    "notes" to notes,
                    "voiceTranscription" to notes.ifBlank { null }.orEmpty(),
                    "audioNoteUrls" to emptyList<String>(),
                    "residuals" to emptyList<Map<String, Any>>(),
                    "photos" to emptyList<String>(),
                    "items" to emptyList<Map<String, Any>>()
                )
            )
            id != null
        } catch (_: Exception) {
            false
        }
    }

    suspend fun loadTarnowArchive(): List<TarnowRecord> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchTarnowArchive()
                putCacheList(OfflineCacheEntity.KEY_TARNOW, TarnowRecord::class.java, remote)
                return remote
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_TARNOW, TarnowRecord::class.java)
    }

    /**
     * Calls Fintable AI bridge POST /api/plac/ingest with previewOnly=true
     * to extract structured fields, math verification (big.js), extra_payloads, and vendor_checks.
     */
    suspend fun previewMeldunekIngest(
        mode: MeldunekMode,
        site: Site,
        eventDate: String,
        vendorHint: String,
        wzRef: String,
        pages: List<PhotoPage>
    ): Result<Pair<List<ExtractedDocDraft>, List<VendorCheckWarning>>> {
        return try {
            val parts = pages.mapNotNull { page ->
                val f = File(page.compressedPath)
                if (f.exists()) {
                    MultipartBody.Part.createFormData(
                        "files",
                        f.name,
                        f.asRequestBody("image/jpeg".toMediaType())
                    )
                } else null
            }
            if (parts.isEmpty()) {
                return Result.failure(IllegalStateException("Brak zdjęć do odczytu AI."))
            }
            val docType = if (mode == MeldunekMode.WZ_PHOTO) "WZ" else "FAKTURA"
            val submissionMode = if (mode == MeldunekMode.INVOICE_PHOTO) "DIRECT_NO_WZ" else "WZ"
            val driverName = firebase.currentUserDisplayName()
            val uid = firebase.currentUserUid().orEmpty()

            val res = api.ingestDocument(
                explicitSiteId = site.id.toRequestBody("text/plain".toMediaType()),
                explicitSiteName = site.name.toRequestBody("text/plain".toMediaType()),
                explicitDocType = docType.toRequestBody("text/plain".toMediaType()),
                driverSubmissionMode = submissionMode.toRequestBody("text/plain".toMediaType()),
                explicitEventDate = eventDate.toRequestBody("text/plain".toMediaType()),
                previewOnly = "true".toRequestBody("text/plain".toMediaType()),
                driverConfirmedPhoto = "false".toRequestBody("text/plain".toMediaType()),
                driverName = driverName.toRequestBody("text/plain".toMediaType()),
                driverNoteComment = "".toRequestBody("text/plain".toMediaType()),
                vendorHint = vendorHint.toRequestBody("text/plain".toMediaType()),
                explicitWzRef = wzRef.toRequestBody("text/plain".toMediaType()),
                submittedByUid = uid.takeIf { it.isNotBlank() }?.toRequestBody("text/plain".toMediaType()),
                preParsedPayloads = null,
                files = parts
            )
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                val drafts = buildList {
                    body.data?.let { add(it.toDraft(isExtra = false, fallbackType = docType, fallbackStatus = body.driverStatus)) }
                    body.extraPayloads.forEach { add(it.toDraft(isExtra = true, fallbackType = docType, fallbackStatus = body.driverStatus)) }
                }
                val warnings = body.a2aMeta?.vendorChecks.orEmpty().map {
                    VendorCheckWarning(it.code, it.message, it.severity)
                }
                Result.success(drafts to warnings)
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}: nie udało się odczytać dokumentu przez /api/plac/ingest."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun previewReceipt(
        site: Site,
        category: String,
        vendorHint: String,
        eventDate: String,
        pages: List<PhotoPage>
    ): Result<ReceiptPreviewDraft> {
        return try {
            val firstFile = pages.firstOrNull()?.let { File(it.compressedPath) }?.takeIf { it.exists() }
                ?: return Result.failure(IllegalStateException("Brak zdjęcia paragonu."))
            val imagePart = MultipartBody.Part.createFormData(
                "image",
                firstFile.name,
                firstFile.asRequestBody("image/jpeg".toMediaType())
            )
            val hintText = listOfNotNull(
                vendorHint.takeIf { it.isNotBlank() },
                category.takeIf { it.isNotBlank() }
            ).joinToString(" • ")

            val res = api.parseReceipt(
                siteId = site.id.toRequestBody("text/plain".toMediaType()),
                siteName = site.name.toRequestBody("text/plain".toMediaType()),
                eventDate = eventDate.toRequestBody("text/plain".toMediaType()),
                driverName = firebase.currentUserDisplayName().toRequestBody("text/plain".toMediaType()),
                previewOnly = "true".toRequestBody("text/plain".toMediaType()),
                preParsed = null,
                driverNoteComment = hintText.takeIf { it.isNotBlank() }?.toRequestBody("text/plain".toMediaType()),
                text = null,
                image = imagePart,
                audio = null
            )
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                val d = body.data
                val amount = d?.amountGross ?: body.amount
                val vendor = d?.vendorName?.takeIf { it.isNotBlank() }
                    ?: body.vendor?.takeIf { it.isNotBlank() }
                    ?: vendorHint
                val desc = d?.description ?: body.description.orEmpty()
                val cat = d?.category?.takeIf { it.isNotBlank() }
                    ?: body.category?.takeIf { it.isNotBlank() }
                    ?: category
                val date = d?.receiptDate?.takeIf { it.isNotBlank() }
                    ?: body.eventDate?.takeIf { it.isNotBlank() }
                    ?: eventDate

                Result.success(
                    ReceiptPreviewDraft(
                        amount = amount?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
                        vendor = vendor,
                        description = desc,
                        category = cat,
                        eventDate = date
                    )
                )
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}: nie udało się odczytać paragonu."))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    fun serializeDraftsToJson(drafts: List<ExtractedDocDraft>): String {
        val listType = Types.newParameterizedType(List::class.java, Map::class.java)
        val adapter = moshi.adapter<List<Map<String, Any?>>>(listType)
        val mapped = drafts.map { d ->
            val net = d.netAmount.replace(",", ".").toDoubleOrNull() ?: 0.0
            val gross = d.grossAmount.replace(",", ".").toDoubleOrNull() ?: net
            val vat = (gross - net).coerceAtLeast(0.0)
            mapOf(
                "meta" to mapOf(
                    "ingest_id" to d.id,
                    "source_type" to "SCAN_VISION",
                    "processed_by_agent" to "FinTable-AI"
                ),
                "document" to mapOf(
                    "type" to if (d.docType.equals("WZ", ignoreCase = true)) "WZ" else "FAKTURA",
                    "number" to d.docNumber.ifBlank { null },
                    "issue_date" to d.eventDate.ifBlank { null },
                    "seller" to mapOf(
                        "name" to d.vendorName.ifBlank { null },
                        "nip" to d.vendorNip.ifBlank { null }
                    )
                ),
                "items" to emptyList<Map<String, Any?>>(),
                "totals" to mapOf(
                    "total_net" to net,
                    "total_vat" to vat,
                    "total_gross" to gross,
                    "currency" to "PLN"
                )
            )
        }
        return adapter.toJson(mapped)
    }

    fun serializeReceiptDraftToJson(draft: ReceiptPreviewDraft): String {
        val mapType = Types.newParameterizedType(Map::class.java, String::class.java, Any::class.java)
        val adapter = moshi.adapter<Map<String, Any?>>(mapType)
        return adapter.toJson(
            mapOf(
                "amount_gross" to (draft.amount.replace(",", ".").toDoubleOrNull() ?: 0.0),
                "vendor_name" to draft.vendor.ifBlank { null },
                "receipt_date" to draft.eventDate.ifBlank { null },
                "description" to draft.description,
                "category" to draft.category.ifBlank { "INNE" }
            )
        )
    }

    private fun CanonicalIngestPayloadDto.toDraft(
        isExtra: Boolean,
        fallbackType: String,
        fallbackStatus: String?
    ): ExtractedDocDraft {
        val itemsText = (itemsSummary ?: itemsSummarySnake)?.takeIf { it.isNotBlank() }
            ?: items.orEmpty().mapNotNull { item ->
                val itemName = item.rawName?.takeIf { it.isNotBlank() } ?: item.name
                val itemUnit = item.rawUnit?.takeIf { it.isNotBlank() } ?: item.unit
                if (itemName.isBlank()) null
                else buildString {
                    append(itemName)
                    if (item.quantity != null) {
                        append(" (")
                        append(item.quantity)
                        if (!itemUnit.isNullOrBlank()) append(" $itemUnit")
                        append(")")
                    }
                }
            }.joinToString(", ")

        val resolvedDocType = (document?.type ?: docType ?: docTypeSnake ?: fallbackType).uppercase()
        val resolvedDocNumber = (document?.number ?: docNumber ?: documentNumberSnake).orEmpty()
        val resolvedVendorName = (document?.seller?.name ?: vendorName ?: vendorNameSnake).orEmpty()
        val resolvedVendorNip = (document?.seller?.nip ?: vendorNip ?: vendorNipSnake).orEmpty()
        val resolvedEventDate = (document?.issueDate ?: eventDate ?: eventDateSnake).orEmpty()
        val resolvedNet = totals?.totalNet ?: netAmount ?: netAmountSnake
        val resolvedGross = totals?.totalGross ?: grossAmount ?: grossAmountSnake

        return ExtractedDocDraft(
            id = id.ifBlank { UUID.randomUUID().toString() },
            docType = resolvedDocType,
            docNumber = resolvedDocNumber,
            vendorName = resolvedVendorName,
            vendorNip = resolvedVendorNip,
            eventDate = resolvedEventDate,
            netAmount = resolvedNet?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
            grossAmount = resolvedGross?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
            itemsSummary = itemsText,
            mathVerified = (mathVerified ?: mathVerifiedSnake) == true,
            driverStatus = (driverStatus ?: driverStatusSnake ?: fallbackStatus ?: "WAITING_BIURO").uppercase(),
            isExtraPayload = isExtra
        )
    }

    suspend fun fetchMyToday(days: Int = 30): Result<List<DriverSubmission>> {
        return try {
            val res = api.getMyToday(
                uid = firebase.currentUserUid(),
                driverName = firebase.currentUserDisplayName(),
                includeHistory = 1,
                days = days
            )
            if (res.isSuccessful) {
                val items = res.body()?.items.orEmpty().map {
                    val resolvedStatus = (it.statusBadge ?: it.driverStatus ?: it.driverStatusSnake ?: "WAITING_BIURO").uppercase()
                    val resolvedType = (it.docKind ?: it.docType).ifBlank { "WZ" }
                    val resolvedNum = it.docNumberSnake ?: it.docNumber
                    val resolvedVendor = it.vendorNameSnake ?: it.vendor
                    val resolvedSite = it.siteNameSnake ?: it.siteName
                    val resolvedTime = it.eventDate ?: it.createdAt?.take(10) ?: it.timeLabel
                    val resolvedLabel = it.statusLabel ?: it.status
                    val resolvedEditable = it.editable ?: it.isEditable
                    val resolvedRaw = it.rawTextSnake ?: it.purposeNote ?: it.rawText
                    DriverSubmission(
                        id = it.id,
                        docType = resolvedType,
                        docNumber = resolvedNum,
                        vendor = resolvedVendor,
                        siteName = resolvedSite,
                        timeLabel = resolvedTime,
                        status = resolvedLabel,
                        hdArchived = it.hdArchived,
                        driverStatus = resolvedStatus,
                        sourceType = it.sourceCollection ?: it.sourceType.orEmpty(),
                        isEditable = resolvedEditable,
                        rawText = resolvedRaw
                    )
                }
                Result.success(items)
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateDriverNote(
        id: String,
        docNumber: String?,
        vendorHint: String?,
        rawText: String?
    ): Result<Unit> {
        val cleanId = id.removePrefix("NOTE_").removePrefix("FT_").removePrefix("Q_")
        return try {
            val res = api.updateDriverNote(
                DriverNoteUpdateRequest(
                    id = cleanId,
                    purposeNote = rawText,
                    vendorHint = vendorHint
                )
            )
            if (res.isSuccessful) Result.success(Unit)
            else Result.failure(IllegalStateException("HTTP ${res.code()}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun deleteDriverNote(id: String): Result<Unit> {
        val cleanId = id.removePrefix("NOTE_").removePrefix("FT_").removePrefix("Q_")
        return try {
            val res = api.deleteDriverNote(cleanId)
            if (res.isSuccessful) Result.success(Unit)
            else Result.failure(IllegalStateException("HTTP ${res.code()}"))
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun fetchRecoveryQueue(): Result<List<RecoveryQueueItem>> {
        val todayResult = fetchMyToday(days = 30)
        return todayResult.map { submissions ->
            submissions
                .filter { it.driverStatus == "WAITING_BIURO" || it.driverStatus == "REJECTED_BIURO" }
                .map { s ->
                    val cleanId = s.id.removePrefix("FT_").removePrefix("Q_").removePrefix("NOTE_")
                    RecoveryQueueItem(
                        id = cleanId,
                        docNumber = s.docNumber.ifBlank { s.docType },
                        reason = s.rawText.ifBlank { s.status },
                        siteName = s.siteName,
                        status = s.driverStatus
                    )
                }
        }
    }

    suspend fun submitRecoveryCorrection(id: String, note: String): Result<Unit> {
        val cleanId = id.removePrefix("FT_").removePrefix("Q_").removePrefix("NOTE_")
        val trimmed = note.trim()
        val isDate = Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(trimmed)
        return try {
            val res = api.resolveRecoveryItem(
                RecoveryActionRequest(
                    id = cleanId,
                    eventDate = if (isDate) trimmed else null,
                    siteName = if (!isDate) trimmed else null
                )
            )
            if (res.isSuccessful) Result.success(Unit)
            else {
                // Fallback if item was a driver_wz_note
                val noteRes = api.updateDriverNote(DriverNoteUpdateRequest(id = cleanId, purposeNote = trimmed))
                if (noteRes.isSuccessful) Result.success(Unit)
                else Result.failure(IllegalStateException("HTTP ${res.code()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendVoiceOrchestrator(text: String, currentRoute: String): Result<VoiceReplyState> {
        return try {
            val res = api.aiOrchestrator(
                AiOrchestratorRequest(
                    userMessage = text,
                    userContext = mapOf(
                        "currentRoute" to currentRoute,
                        "email" to (firebase.currentUserEmail() ?: ""),
                        "name" to firebase.currentUserDisplayName()
                    )
                )
            )
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                Result.success(
                    VoiceReplyState(
                        speechReply = body.speechReply,
                        quickReplies = body.quickReplies,
                        navigateTo = body.navigateTo
                    )
                )
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}: nie udało się połączyć z /api/plac/ai-orchestrator"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendZwrotChat(
        message: String,
        history: List<Map<String, String>>,
        currentDraft: ZwrotDraftDto = ZwrotDraftDto()
    ): Result<ZwrotChatResponse> {
        return try {
            val res = api.zwrotBezProtokoluChat(
                ZwrotChatRequest(
                    userMessage = message,
                    history = history,
                    photosCount = 0,
                    currentDraft = currentDraft
                )
            )
            if (res.isSuccessful && res.body() != null) {
                Result.success(res.body()!!)
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun saveZwrotProtocolAndSendAlert(
        draft: ZwrotDraftDto,
        transcript: String
    ): Result<String> {
        return try {
            val now = Date()
            val year = SimpleDateFormat("yyyy", Locale.US).format(now)
            val month = SimpleDateFormat("MM", Locale.US).format(now)
            val rand = (1000..9999).random()
            val protocolId = "ZBP/$year/$month/$rand"
            val dateStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(now)
            val timeStr = SimpleDateFormat("HH:mm", Locale.US).format(now)
            val nowIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(now)

            val payload = mapOf<String, Any>(
                "protocolId" to protocolId,
                "type" to "RETURN",
                "isWithoutProtocol" to true,
                "status" to "SZKIC_KIEROWCY",
                "siteName" to draft.siteName.ifBlank { "Budowa nieokreślona" },
                "siteId" to draft.siteId,
                "driverName" to draft.driver.ifBlank { "Kierowca nieokreślony" },
                "reasonForNoProtocol" to draft.reasonForNoProtocol.ifBlank { "Brak informacji" },
                "isSuspectedTransfer" to false,
                "createdByName" to firebase.currentUserDisplayName(),
                "createdByEmail" to (firebase.currentUserEmail() ?: ""),
                "createdAt" to nowIso,
                "date" to dateStr,
                "time" to timeStr,
                "items" to draft.items,
                "photoUrls" to emptyList<String>(),
                "audioNotes" to "Zgłoszono głosowo przez aplikację Android PESAM PLAC",
                "aiConversationTranscript" to transcript,
                "notes" to "Zwrot bez protokołu z budowy: ${draft.siteName.ifBlank { "Brak" }}. Kierowca: ${draft.driver.ifBlank { "Brak" }}."
            )
            firebase.saveZwrotProtocol(payload)

            val res = api.zwrotAlertEmail(
                ZwrotAlertRequest(
                    protocolId = protocolId,
                    siteName = draft.siteName.ifBlank { "Nieokreślona" },
                    driverName = draft.driver.ifBlank { "Nieokreślony" },
                    reasonForNoProtocol = draft.reasonForNoProtocol.ifBlank { "Brak informacji" },
                    items = draft.items,
                    photoUrls = emptyList(),
                    aiConversationTranscript = transcript,
                    bypassCode = draft.bypassCode,
                    suggestedNewRule = draft.suggestedNewRule
                )
            )
            val apiMsg = res.body()?.message ?: "Zapisano $protocolId i wysłano alert do biura."
            Result.success("$protocolId • $apiMsg")
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun identifyMaterialFromPhoto(photoFile: File): Result<Pair<String, String>> {
        return try {
            val bytes = photoFile.readBytes()
            val b64 = Base64.encodeToString(bytes, Base64.NO_WRAP)
            val res = api.identifyMaterial(
                IdentifyMaterialRequest(imageBase64 = "data:image/jpeg;base64,$b64")
            )
            if (res.isSuccessful && res.body() != null) {
                val body = res.body()!!
                Result.success(body.name to body.category)
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun uploadTarnowVideo(
        pracownikLabel: String,
        videoFile: File,
        onProgress: (Int) -> Unit = {}
    ): Result<String> {
        return firebase.uploadTarnowVideoToArchive(videoFile, pracownikLabel, onProgress)
    }

    suspend fun analyzeTarnowVideo(record: TarnowRecord): Result<String> {
        if (record.videoUrl.isBlank()) {
            return Result.failure(IllegalStateException("Brak adresu videoUrl w tej teczce."))
        }
        return try {
            val res = api.tarnowAnalyzeVideo(TarnowAnalyzeRequest(videoUrl = record.videoUrl))
            val body = res.body()
            if (res.isSuccessful && body?.success == true && body.data != null) {
                firebase.updateTarnowArchiveWithAi(record.id, body.data)
                val summary = buildString {
                    if (body.data.pracownik.isNotBlank()) append("Pracownik: ${body.data.pracownik}\n")
                    append("Rozpoznanych pozycji: ${body.data.dokumenty.size}")
                    if (body.data.uwagi.isNotBlank()) append("\n${body.data.uwagi}")
                }
                Result.success(summary)
            } else {
                Result.failure(IllegalStateException(body?.error ?: "HTTP ${res.code()}"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun generateTarnowDocx(record: TarnowRecord): Result<File> {
        return try {
            val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            val req = TarnowDocxRequest(
                pracownik = record.pracownik.ifBlank { record.title },
                teczkaOpis = record.teczkaOpis,
                dataOd = record.dataOd,
                dataDo = record.dataDo,
                dokumenty = record.dokumenty.map { TarnowDocItemDto(it.nazwa, it.ilosc, it.uwagi) },
                uwagi = record.uwagi,
                dataWypelnienia = record.date.ifBlank { todayStr }
            )
            val res = api.tarnowGenerateDocx(req)
            val bytes = res.body()?.bytes()
            if (res.isSuccessful && bytes != null && bytes.isNotEmpty()) {
                val outDir = File(context.cacheDir, "tarnow_docx").apply { mkdirs() }
                val outFile = File(outDir, "oswiadczenie_${record.id}.docx")
                outFile.writeBytes(bytes)
                Result.success(outFile)
            } else {
                Result.failure(IllegalStateException("HTTP ${res.code()}: nie udało się wygenerować pliku .docx"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    private suspend fun <T> putCacheList(key: String, clazz: Class<T>, items: List<T>) {
        val type = Types.newParameterizedType(List::class.java, clazz)
        val json = moshi.adapter<List<T>>(type).toJson(items)
        cacheDao.put(OfflineCacheEntity(key = key, jsonValue = json))
    }

    private suspend fun <T> getCacheList(key: String, clazz: Class<T>): List<T> {
        val cached = cacheDao.get(key) ?: return emptyList()
        return try {
            val type = Types.newParameterizedType(List::class.java, clazz)
            moshi.adapter<List<T>>(type).fromJson(cached.jsonValue).orEmpty()
        } catch (_: Exception) {
            emptyList()
        }
    }
}
