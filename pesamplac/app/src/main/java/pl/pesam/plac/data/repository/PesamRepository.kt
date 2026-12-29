package pl.pesam.plac.data.repository

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.util.Base64
import com.squareup.moshi.Moshi
import com.squareup.moshi.Types
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import pl.pesam.plac.data.local.LocalHdArchiveEntity
import pl.pesam.plac.data.local.OfflineCacheEntity
import pl.pesam.plac.data.local.OfflineRecordingEntity
import pl.pesam.plac.data.local.PendingHdUploadEntity
import pl.pesam.plac.data.local.PendingMeldunekEntity
import pl.pesam.plac.data.local.PendingPlacPhotoEntity
import pl.pesam.plac.data.local.PesamDatabase
import pl.pesam.plac.data.remote.AiOrchestratorRequest
import pl.pesam.plac.data.remote.CanonicalIngestPayloadDto
import pl.pesam.plac.data.remote.DriverNoteUpdateRequest
import pl.pesam.plac.data.remote.FcmTokenRegisterRequest
import pl.pesam.plac.data.remote.FirebaseGateway
import pl.pesam.plac.data.remote.IdentifyMaterialRequest
import pl.pesam.plac.data.remote.IngestTaskRegisterRequest
import pl.pesam.plac.data.remote.PesamApiService
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.tasks.await
import android.os.Build
import pl.pesam.plac.BuildConfig
import pl.pesam.plac.data.remote.RecoveryActionRequest
import pl.pesam.plac.data.remote.TarnowAnalyzeRequest
import pl.pesam.plac.data.remote.TarnowDocItemDto
import pl.pesam.plac.data.remote.TarnowDocxRequest
import pl.pesam.plac.data.remote.ZwrotAlertRequest
import pl.pesam.plac.data.remote.ZwrotChatRequest
import pl.pesam.plac.data.remote.ZwrotChatResponse
import pl.pesam.plac.data.remote.ZwrotDraftDto
import pl.pesam.plac.data.sync.SyncScheduler
import pl.pesam.plac.domain.DriverSubmission
import pl.pesam.plac.domain.EquipmentItem
import pl.pesam.plac.domain.ExtractedDocDraft
import pl.pesam.plac.domain.ExtractedLineItem
import pl.pesam.plac.domain.InventoryHistoryEntry
import pl.pesam.plac.domain.InventoryItem
import pl.pesam.plac.domain.MeldunekMode
import pl.pesam.plac.domain.OrderItem
import pl.pesam.plac.domain.PhotoPage
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.domain.ProtocolRecord
import pl.pesam.plac.domain.ReceiptPreviewDraft
import pl.pesam.plac.domain.RecoveryQueueItem
import pl.pesam.plac.domain.Site
import pl.pesam.plac.domain.StorageZone
import pl.pesam.plac.domain.SyncStatus
import pl.pesam.plac.domain.TarnowRecord
import pl.pesam.plac.domain.VendorCheckWarning
import pl.pesam.plac.domain.VoiceReplyState
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID

/**
 * Central offline-first repository unifying Room queues, Room offline cache,
 * FirebaseGateway, and Retrofit calls to the pesam-system Next.js API.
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
    private val localHdArchiveDao = database.localHdArchiveDao()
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

    suspend fun refreshServerConfig(): Result<PlacServerConfig> {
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

        val cached = cacheDao.get(OfflineCacheEntity.KEY_SERVER_CONFIG)
        if (cached != null) {
            val parsed = try {
                serverConfigAdapter.fromJson(cached.jsonValue)
            } catch (_: Exception) {
                null
            }
            if (parsed != null) return Result.success(parsed)
        }

        val fallback = PlacServerConfig(source = "default", syncedAtMs = System.currentTimeMillis())
        return Result.success(fallback)
    }

    /**
     * Enqueues fast-track Fintable OCR/AI submission (`pending_meldunki`) and,
     * for WZ / Invoice photo submissions, a dependent 100% HD upload job (`pending_hd_uploads`)
     * that stays in `WAITING_FOR_INGEST` until `MeldunekSyncWorker` attaches the real server
     * `reconciliation_id` returned by `POST /api/plac/ingest`.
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
                receiptDescription = receiptDescription,
                taskRegisteredOnServer = false,
                pageCount = pages.size
            )
        )

        // Krok 0: błyskawiczna rejestracja taskId na serwerze (<1 KB JSON) zanim ruszy upload zdjęć
        try {
            val regMode = when (mode) {
                MeldunekMode.WZ_PHOTO -> "WZ"
                MeldunekMode.INVOICE_PHOTO -> "FAKTURA"
                MeldunekMode.PARAGON_PHOTO, MeldunekMode.PARAGON_VOICE -> "PARAGON"
                else -> "NOTATKA_GLOSOWA"
            }
            val res = api.registerIngestTask(
                IngestTaskRegisterRequest(
                    taskId = id,
                    source = "ANDROID_APP",
                    mode = regMode,
                    submittedByUid = firebase.currentUserUid(),
                    submittedByName = firebase.currentUserDisplayName(),
                    siteId = site.id.takeIf { it.isNotBlank() },
                    siteName = site.name.takeIf { it.isNotBlank() },
                    eventDate = eventDate,
                    wzRef = wzRef.takeIf { it.isNotBlank() },
                    vendorHint = vendorHint.takeIf { it.isNotBlank() },
                    driverSubmissionMode = driverSubmissionMode.takeIf { it.isNotBlank() },
                    driverNoteComment = driverNoteComment.ifBlank { rawText }.takeIf { it.isNotBlank() },
                    pageCount = pages.size,
                    fileNames = compressedPaths.map { File(it).name },
                    trigger = "INITIAL_CAPTURE",
                    deviceManufacturer = Build.MANUFACTURER?.trim()?.takeIf { it.isNotBlank() },
                    deviceModel = Build.MODEL?.trim()?.takeIf { it.isNotBlank() },
                    osVersion = "Android ${Build.VERSION.RELEASE}",
                    appVersion = BuildConfig.VERSION_NAME,
                    networkType = detectAndroidNetworkType(context)
                )
            )
            if (res.isSuccessful) {
                meldunekDao.markTaskRegistered(id)
            }
        } catch (_: Exception) {
            // Jeśli telefon nie ma zasięgu, MeldunekSyncWorker ponowi rejestrację przy pierwszym połączeniu
        }

        val hdPaths = pages.map { it.hdOriginalPath }
        val isFintablePhotoTrack = mode == MeldunekMode.WZ_PHOTO || mode == MeldunekMode.INVOICE_PHOTO
        if (hdPaths.isNotEmpty() && isFintablePhotoTrack) {
            val docType = if (mode == MeldunekMode.WZ_PHOTO) "WZ" else "FAKTURA"
            val billingMonth = if (eventDate.length >= 7) eventDate.substring(0, 7) else ""
            // Oryginały HD zostają WYŁĄCZNIE lokalnie na telefonie (`filesDir/hd_originals/<uid>/`)
            // bez wysyłania na Google Drive / Google Storage. Są automatycznie kasowane po
            // rozliczeniu WZ, zamknięciu miesiąca lub ręcznym usunięciu WZ przez Biuro.
            localHdArchiveDao.upsert(
                LocalHdArchiveEntity(
                    id = "hd_$id",
                    parentMeldunekId = id,
                    reconciliationId = "",
                    docType = docType,
                    docNumber = wzRef.ifBlank { "AUTO-${id.take(6).uppercase()}" },
                    eventDate = eventDate,
                    billingMonth = billingMonth,
                    hdFilePathsJson = stringListAdapter.toJson(hdPaths)
                )
            )
        }

        SyncScheduler.enqueueMeldunki(context)
        return id
    }

    suspend fun syncFcmToken() {
        if (!firebase.isFirebaseConfigured()) return
        if (firebase.currentUserUid().isNullOrBlank()) return
        try {
            val token = FirebaseMessaging.getInstance().token.await()
            if (token.length >= 20) {
                api.registerFcmToken(
                    FcmTokenRegisterRequest(
                        token = token,
                        deviceModel = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
                    )
                )
            }
        } catch (_: Exception) {
            // Cichy fallback — brak połączenia / google-services.json
        }
    }

    /**
     * Attaches the real server `reconciliation_id` returned by `POST /api/plac/ingest`
     * to the waiting HD original upload row so `HdOriginalUploadWorker` links the HD scan
     * to the exact `documentAudits/{reconciliationId}` record in Firestore.
     */
    suspend fun attachHdReconciliationId(
        parentMeldunekId: String,
        serverReconciliationId: String,
        resolvedDocNumber: String?
    ): Boolean {
        if (serverReconciliationId.isBlank()) return false
        val docNum = resolvedDocNumber?.takeIf { it.isNotBlank() } ?: ""
        localHdArchiveDao.attachReconciliationId(
            parentMeldunekId = parentMeldunekId,
            reconciliationId = serverReconciliationId,
            docNumber = docNum
        )
        // Return false so HdOriginalUploadWorker does not upload heavy HD originals to cloud storage
        return false
    }

    /**
     * Automatically deletes local HD original JPEG files stored in `filesDir/hd_originals/`
     * when their document has been settled, deleted by Biuro, or belongs to a closed month.
     * Lightweight ~200 KB thumbnails and JSON records remain safely on the server.
     */
    suspend fun cleanupLocalHdArchive(
        closedMonths: Set<String>,
        purgedOrSettledDocIds: Set<String>,
        purgedOrSettledDocNumbers: Set<String>
    ): Int {
        val entries = localHdArchiveDao.getAllOnce()
        if (entries.isEmpty()) return 0

        val stringListAdapter = moshi.adapter<List<String>>(
            Types.newParameterizedType(List::class.java, String::class.java)
        )
        val hdRootCanonical = File(context.filesDir, "hd_originals").canonicalPath + File.separator
        var deletedFilesCount = 0

        for (entry in entries) {
            val normDocNo = entry.docNumber.trim().uppercase(Locale.ROOT)
            val shouldPurge =
                (entry.billingMonth.isNotBlank() && closedMonths.contains(entry.billingMonth)) ||
                (entry.reconciliationId.isNotBlank() && purgedOrSettledDocIds.contains(entry.reconciliationId)) ||
                (normDocNo.isNotBlank() && purgedOrSettledDocNumbers.contains(normDocNo))

            if (!shouldPurge) continue

            val paths = try {
                stringListAdapter.fromJson(entry.hdFilePathsJson).orEmpty()
            } catch (_: Exception) {
                emptyList()
            }

            for (rawPath in paths) {
                try {
                    val file = File(rawPath)
                    val canonical = file.canonicalPath
                    if (canonical.startsWith(hdRootCanonical) && file.exists() && file.delete()) {
                        deletedFilesCount++
                    }
                } catch (_: Exception) {
                }
            }
            localHdArchiveDao.deleteById(entry.id)
        }
        return deletedFilesCount
    }

    /**
     * Strict HD upload queue invariant: local queue row is removed ONLY when HTTP succeeded
     * AND `confirmed_saved == true`. The HD original JPEG files themselves are intentionally
     * preserved locally in `filesDir/hd_originals/<uid>/` so the user can re-fetch them if needed.
     */
    suspend fun handleHdUploadOutcome(
        entityId: String,
        httpSuccessful: Boolean,
        confirmedSaved: Boolean,
        errorMessage: String?
    ): Boolean {
        val current = hdDao.getById(entityId) ?: return false
        return if (httpSuccessful && confirmedSaved) {
            hdDao.deleteById(entityId)
            true
        } else {
            hdDao.updateStatus(
                id = entityId,
                status = SyncStatus.ERROR,
                attempts = current.attempts + 1,
                lastError = errorMessage ?: "Brak potwierdzenia confirmed_saved"
            )
            false
        }
    }

    fun listLocalHdOriginalsForCurrentUser(): List<File> {
        val dir = pl.pesam.plac.data.media.ImageProcessor.userHdArchiveDir(
            context,
            firebase.currentUserUid()
        )
        return dir.listFiles { f -> f.isFile && f.name.endsWith(".jpg", ignoreCase = true) }
            ?.sortedByDescending { it.lastModified() }
            .orEmpty()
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

    suspend fun signOutAndClearLocalState() {
        firebase.signOut()
        cacheDao.clearAll()
    }

    suspend fun loadSites(forceRefresh: Boolean = false): List<Site> {
        if (forceRefresh || firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchSites(fromServer = forceRefresh)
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

    suspend fun loadStorageZones(): List<StorageZone> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchStorageZones()
                if (remote.isNotEmpty()) {
                    putCacheList(OfflineCacheEntity.KEY_STORAGE_ZONES, StorageZone::class.java, remote)
                    return remote
                }
            } catch (_: Exception) {
            }
        }
        val cached = getCacheList(OfflineCacheEntity.KEY_STORAGE_ZONES, StorageZone::class.java)
        return cached.ifEmpty {
            listOf(
                StorageZone(
                    id = "loc_plac",
                    name = "Plac Zewnętrzny",
                    totalCapacity = 30,
                    currentOccupied = 12,
                    categories = listOf("pustaki", "kable-elektryka", "szalunki", "stal-ogrodzenia", "kanalizacja-odwodnienia")
                ),
                StorageZone(
                    id = "loc_chemia",
                    name = "Magazyn Farb i Chemii",
                    totalCapacity = 10,
                    currentOccupied = 4,
                    categories = listOf("farby-chemia", "pianki-silikony")
                ),
                StorageZone(
                    id = "loc_hala_sucha",
                    name = "Hala Główna - Regały Suche",
                    totalCapacity = 25,
                    currentOccupied = 16,
                    categories = listOf("kleje", "plyty-gk", "gipsy-gladzie", "izolacje-folie")
                )
            )
        }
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

    suspend fun loadAllOrders(): List<OrderItem> {
        if (firebase.isFirebaseConfigured()) {
            try {
                val remote = firebase.fetchAllOrders()
                putCacheList(OfflineCacheEntity.KEY_ORDERS_HISTORY, OrderItem::class.java, remote)
                return remote
            } catch (_: Exception) {
            }
        }
        return getCacheList(OfflineCacheEntity.KEY_ORDERS_HISTORY, OrderItem::class.java)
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

    suspend fun addInventoryServiceEntry(
        itemId: String,
        date: String,
        newStatus: String,
        description: String,
        costPln: String
    ): Result<Unit> {
        return try {
            firebase.addInventoryServiceEntry(
                itemId = itemId,
                date = date,
                newStatus = newStatus,
                description = description,
                costPln = costPln,
                authorName = firebase.currentUserDisplayName()
            )
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun adjustBulkInventoryQuantity(
        itemId: String,
        isAbsoluteSet: Boolean,
        isAddition: Boolean,
        qtyValue: Double
    ): Result<Pair<Double, Double>> {
        return try {
            val res = firebase.adjustBulkInventoryQuantity(
                itemId = itemId,
                isAbsoluteSet = isAbsoluteSet,
                isAddition = isAddition,
                qtyValue = qtyValue,
                authorName = firebase.currentUserDisplayName()
            )
            Result.success(res)
        } catch (e: Exception) {
            Result.failure(e)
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

    suspend fun saveProtocolDraft(
        site: Site,
        notes: String,
        selectedEquipmentItems: List<Map<String, Any>>,
        photoFiles: List<File>,
        audioFiles: List<Pair<File, Int>>
    ): Result<String> {
        return try {
            val nowUtc = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }.format(Date())
            val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

            val uploadedPhotoUrls = photoFiles.mapNotNull { f ->
                if (!f.exists()) null
                else firebase.uploadFileToStorage("protocol_draft_photos/${UUID.randomUUID()}.jpg", f)
            }

            val uploadedAudioUrls = mutableListOf<String>()
            val transcripts = mutableListOf<String>()
            val residualsList = mutableListOf<Map<String, Any?>>()

            for ((audioFile, _) in audioFiles) {
                if (!audioFile.exists()) continue
                val url = firebase.uploadFileToStorage("protocol_audio_drafts/${UUID.randomUUID()}.m4a", audioFile)
                if (url != null) {
                    uploadedAudioUrls.add(url)
                    try {
                        val parsed = api.parseAudioResiduals(
                            pl.pesam.plac.data.remote.ParseAudioResidualsRequest(audioUrl = url, mimeType = "audio/mp4")
                        )
                        if (parsed.isSuccessful) {
                            parsed.body()?.transcription?.takeIf { it.isNotBlank() }?.let { transcripts.add(it) }
                            parsed.body()?.residuals?.let { residualsList.addAll(it) }
                        }
                    } catch (_: Exception) {
                    }
                }
            }

            val combinedTranscript = listOfNotNull(
                notes.takeIf { it.isNotBlank() },
                transcripts.joinToString("\n").takeIf { it.isNotBlank() }
            ).joinToString("\n")

            val id = firebase.saveDriverDraft(
                mapOf(
                    "type" to "ZWROT",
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
                    "audioNoteUrl" to (uploadedAudioUrls.firstOrNull() ?: ""),
                    "audioNoteUrls" to uploadedAudioUrls,
                    "voiceTranscription" to combinedTranscript,
                    "residuals" to residualsList,
                    "photos" to uploadedPhotoUrls,
                    "items" to selectedEquipmentItems
                )
            ) ?: return Result.failure(IllegalStateException("Nie udało się zapisać szkicu w Firestore."))

            Result.success(id)
        } catch (e: Exception) {
            Result.failure(e)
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
     * Calls Fintable AI bridge `POST /api/plac/ingest` with `previewOnly=true`
     * to extract structured header, line items, and vendor warnings.
     */
    data class IngestPreviewOutcome(
        val drafts: List<ExtractedDocDraft>,
        val warnings: List<VendorCheckWarning>,
        val deferredToBiuroSchema: Boolean = false,
        val autoSigned: Boolean = false,
        val assignedManagerName: String? = null
    )

    suspend fun previewMeldunekIngest(
        mode: MeldunekMode,
        site: Site,
        eventDate: String,
        vendorHint: String,
        wzRef: String,
        pages: List<PhotoPage>
    ): Result<IngestPreviewOutcome> {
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
                Result.success(
                    IngestPreviewOutcome(
                        drafts = drafts,
                        warnings = warnings,
                        deferredToBiuroSchema = body.deferredToBiuroSchema,
                        autoSigned = body.autoSigned,
                        assignedManagerName = body.assignedManagerName
                    )
                )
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

    /**
     * Serializes reviewed `ExtractedDocDraft`s into `CanonicalIngestPayload[]` JSON
     * preserving EVERY extracted line item (`lp`, `raw_name`, `quantity`, `raw_unit`,
     * `unit_price_net`, `total_net`, `vat_rate`, `discount_pct`) and declared site metadata.
     */
    fun serializeDraftsToJson(
        drafts: List<ExtractedDocDraft>,
        site: Site? = null,
        driverSubmissionMode: String = "WZ"
    ): String {
        val listType = Types.newParameterizedType(List::class.java, Map::class.java)
        val adapter = moshi.adapter<List<Map<String, Any?>>>(listType)
        val mapped = drafts.map { d ->
            val net = d.netAmount.replace(",", ".").toDoubleOrNull() ?: 0.0
            val gross = d.grossAmount.replace(",", ".").toDoubleOrNull() ?: net
            val vat = d.vatAmount.replace(",", ".").toDoubleOrNull()
                ?: (gross - net).coerceAtLeast(0.0)
            val serializedItems = d.items.mapIndexed { idx, item ->
                mapOf(
                    "lp" to (if (item.lp > 0) item.lp else idx + 1),
                    "raw_name" to item.rawName,
                    "quantity" to item.quantity,
                    "raw_unit" to item.rawUnit.ifBlank { "szt" },
                    "unit_price_net" to item.unitPriceNet,
                    "total_net" to item.totalNet,
                    "vat_rate" to item.vatRate,
                    "discount_pct" to item.discountPct
                )
            }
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
                    "declared_site_id" to site?.id,
                    "declared_site_name" to site?.name,
                    "invoice_category" to if (driverSubmissionMode == "DIRECT_NO_WZ") "MATERIAL_PURCHASE" else "UNKNOWN",
                    "seller" to mapOf(
                        "name" to d.vendorName.ifBlank { null },
                        "nip" to d.vendorNip.replace(Regex("\\D"), "").ifBlank { null }
                    )
                ),
                "items" to serializedItems,
                "totals" to mapOf(
                    "total_net" to net,
                    "total_vat" to vat,
                    "total_gross" to gross,
                    "currency" to d.currency.ifBlank { "PLN" }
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
        val mappedItems = items.orEmpty().mapIndexedNotNull { idx, item ->
            val itemName = (item.rawName?.takeIf { it.isNotBlank() } ?: item.name).trim()
            if (itemName.isBlank()) null
            else ExtractedLineItem(
                lp = item.lp ?: (idx + 1),
                rawName = itemName,
                quantity = item.quantity ?: 0.0,
                rawUnit = item.rawUnit?.takeIf { it.isNotBlank() } ?: item.unit ?: "szt",
                unitPriceNet = item.unitPriceNet ?: item.price,
                totalNet = item.totalNet,
                vatRate = item.vatRate,
                discountPct = item.discountPct
            )
        }

        val itemsText = (itemsSummary ?: itemsSummarySnake)?.takeIf { it.isNotBlank() }
            ?: mappedItems.joinToString(", ") { it ->
                if (it.quantity > 0.0) "${it.rawName} (${it.quantity} ${it.rawUnit})" else it.rawName
            }

        val resolvedDocType = (document?.type ?: docType ?: docTypeSnake ?: fallbackType).uppercase()
        val resolvedDocNumber = (document?.number ?: docNumber ?: documentNumberSnake).orEmpty()
        val resolvedVendorName = (document?.seller?.name ?: vendorName ?: vendorNameSnake).orEmpty()
        val resolvedVendorNip = (document?.seller?.nip ?: vendorNip ?: vendorNipSnake).orEmpty()
        val resolvedEventDate = (document?.issueDate ?: eventDate ?: eventDateSnake).orEmpty()
        val resolvedNet = totals?.totalNet ?: netAmount ?: netAmountSnake
        val resolvedVat = totals?.totalVat
        val resolvedGross = totals?.totalGross ?: grossAmount ?: grossAmountSnake

        return ExtractedDocDraft(
            id = meta?.ingestId?.takeIf { it.isNotBlank() } ?: id.ifBlank { UUID.randomUUID().toString() },
            docType = resolvedDocType,
            docNumber = resolvedDocNumber,
            vendorName = resolvedVendorName,
            vendorNip = resolvedVendorNip,
            eventDate = resolvedEventDate,
            netAmount = resolvedNet?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
            vatAmount = resolvedVat?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
            grossAmount = resolvedGross?.let { String.format(Locale.US, "%.2f", it) }.orEmpty(),
            currency = totals?.currency ?: "PLN",
            items = mappedItems,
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
                Result.failure(IllegalStateException("HTTP ${res.code()}: brak połączenia z /api/plac/ai-orchestrator"))
            }
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun sendZwrotChat(
        message: String,
        history: List<Map<String, String>>,
        photosCount: Int = 0,
        currentDraft: ZwrotDraftDto = ZwrotDraftDto()
    ): Result<ZwrotChatResponse> {
        return try {
            val res = api.zwrotBezProtokoluChat(
                ZwrotChatRequest(
                    userMessage = message,
                    history = history,
                    photosCount = photosCount,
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
        transcript: String,
        photoFiles: List<File> = emptyList()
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

            val uploadedPhotoUrls = photoFiles.mapNotNull { file ->
                if (!file.exists()) null
                else firebase.uploadFileToStorage("zwrot_bez_protokolu/${UUID.randomUUID()}.jpg", file)
            }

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
                "photoUrls" to uploadedPhotoUrls,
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
                    photoUrls = uploadedPhotoUrls,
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

internal fun detectAndroidNetworkType(context: Context): String {
    return try {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return "UNKNOWN"
        val network = cm.activeNetwork ?: return "OFFLINE"
        val caps = cm.getNetworkCapabilities(network) ?: return "OFFLINE"
        when {
            caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "WIFI"
            caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) -> "CELLULAR"
            else -> "UNKNOWN"
        }
    } catch (_: Exception) {
        "UNKNOWN"
    }
}
