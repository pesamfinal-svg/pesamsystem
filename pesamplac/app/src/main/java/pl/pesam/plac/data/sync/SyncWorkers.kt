package pl.pesam.plac.data.sync

import android.content.Context
import android.os.Build
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.squareup.moshi.Types
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.RequestBody.Companion.asRequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import pl.pesam.plac.BuildConfig
import pl.pesam.plac.PesamApplication
import pl.pesam.plac.data.repository.detectAndroidNetworkType
import pl.pesam.plac.data.remote.DriverNoteRequest
import pl.pesam.plac.data.remote.IngestTaskPatchRequest
import pl.pesam.plac.data.remote.IngestTaskRegisterRequest
import pl.pesam.plac.data.remote.ParseAudioResidualsRequest
import pl.pesam.plac.domain.MeldunekMode
import pl.pesam.plac.domain.SyncStatus
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

private fun String.toTextBody() = toRequestBody("text/plain".toMediaType())

private fun parsePathsList(json: String, moshi: com.squareup.moshi.Moshi): List<String> {
    return try {
        val type = Types.newParameterizedType(List::class.java, String::class.java)
        val adapter = moshi.adapter<List<String>>(type)
        adapter.fromJson(json).orEmpty()
    } catch (_: Exception) {
        emptyList()
    }
}

/**
 * Fast-track worker: sends compressed OCR images/audio to Next.js API (`/api/plac/ingest`,
 * `/api/plac/parse-receipt`, or `/api/plac/driver-note`).
 * When `/api/plac/ingest` succeeds, attaches the real server `reconciliation_id` to the
 * waiting HD upload row and triggers `HdOriginalUploadWorker`.
 */
class MeldunekSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as PesamApplication).container
        val dao = container.database.pendingMeldunekDao()
        val repo = container.repository
        val api = container.apiService
        val moshi = container.moshi
        val items = dao.getAllOnce()
        if (items.isEmpty()) return Result.success()

        val triggerSource = inputData.getString("trigger") ?: "AUTO_BACKGROUND_RETRY"
        val targetTaskId = inputData.getString("targetTaskId").orEmpty()
        val isRemotePushWakeup = triggerSource == "BIURO_REMOTE_PUSH_WAKEUP"

        var anyRetry = false
        var triggerHdAfterLoop = false

        for (item in items) {
            dao.updateStatus(item.id, SyncStatus.SYNCING, item.attempts + 1, null)
            val driverName = container.firebaseGateway.currentUserDisplayName()
            val driverUid = container.firebaseGateway.currentUserUid().orEmpty()
            val attemptNo = item.attempts + 1

            try {
                val paths = parsePathsList(item.compressedImagePathsJson, moshi)

                // Krok 0: upewnij się, że taskId jest zarejestrowany na serwerze PRZED wysłaniem pliku
                if (!item.taskRegisteredOnServer) {
                    try {
                        val regMode = when (item.mode) {
                            MeldunekMode.WZ_PHOTO.apiCode -> "WZ"
                            MeldunekMode.INVOICE_PHOTO.apiCode -> "FAKTURA"
                            MeldunekMode.PARAGON_PHOTO.apiCode, MeldunekMode.PARAGON_VOICE.apiCode -> "PARAGON"
                            else -> "NOTATKA_GLOSOWA"
                        }
                        val regRes = api.registerIngestTask(
                            IngestTaskRegisterRequest(
                                taskId = item.id,
                                source = "ANDROID_APP",
                                mode = regMode,
                                submittedByUid = driverUid.takeIf { it.isNotBlank() },
                                submittedByName = driverName,
                                siteId = item.siteId.takeIf { it.isNotBlank() },
                                siteName = item.siteName.takeIf { it.isNotBlank() },
                                eventDate = item.eventDate,
                                wzRef = item.wzRef.takeIf { it.isNotBlank() },
                                vendorHint = item.vendorHint.takeIf { it.isNotBlank() },
                                driverSubmissionMode = item.driverSubmissionMode.takeIf { it.isNotBlank() },
                                driverNoteComment = item.driverNoteComment.ifBlank { item.rawText }.takeIf { it.isNotBlank() },
                                pageCount = maxOf(item.pageCount, paths.size),
                                fileNames = paths.map { File(it).name },
                                trigger = triggerSource,
                                deviceManufacturer = Build.MANUFACTURER?.trim()?.takeIf { it.isNotBlank() },
                                deviceModel = Build.MODEL?.trim()?.takeIf { it.isNotBlank() },
                                osVersion = "Android ${Build.VERSION.RELEASE}",
                                appVersion = BuildConfig.VERSION_NAME,
                                networkType = detectAndroidNetworkType(applicationContext)
                            )
                        )
                        if (regRes.isSuccessful) {
                            dao.markTaskRegistered(item.id)
                        }
                    } catch (_: Exception) {
                        // Nie blokujemy wysyłki samego pliku
                    }
                }

                val photoParts = paths.mapNotNull { path ->
                    val file = File(path)
                    if (file.exists()) {
                        MultipartBody.Part.createFormData(
                            "files",
                            file.name,
                            file.asRequestBody("image/jpeg".toMediaType())
                        )
                    } else null
                }

                val taskIdBody = item.id.toTextBody()
                var lastErrMsg: String? = null
                var lastHttpCode: Int? = null

                val success = when (item.mode) {
                    MeldunekMode.WZ_PHOTO.apiCode, MeldunekMode.INVOICE_PHOTO.apiCode -> {
                        val docType = if (item.mode == MeldunekMode.WZ_PHOTO.apiCode) "WZ" else "FAKTURA"
                        val submissionMode = item.driverSubmissionMode.ifBlank {
                            if (item.mode == MeldunekMode.INVOICE_PHOTO.apiCode) "DIRECT_NO_WZ" else "WZ"
                        }
                        val preParsedBody = item.preParsedPayloadsJson.takeIf { it.isNotBlank() }?.toTextBody()
                        val res = api.ingestDocument(
                            explicitSiteId = item.siteId.toTextBody(),
                            explicitSiteName = item.siteName.toTextBody(),
                            explicitDocType = docType.toTextBody(),
                            driverSubmissionMode = submissionMode.toTextBody(),
                            explicitEventDate = item.eventDate.toTextBody(),
                            previewOnly = "false".toTextBody(),
                            driverConfirmedPhoto = "true".toTextBody(),
                            driverName = driverName.toTextBody(),
                            driverNoteComment = item.driverNoteComment.ifBlank { item.rawText }.toTextBody(),
                            vendorHint = item.vendorHint.toTextBody(),
                            explicitWzRef = item.wzRef.toTextBody(),
                            submittedByUid = driverUid.takeIf { it.isNotBlank() }?.toTextBody(),
                            preParsedPayloads = preParsedBody,
                            taskId = taskIdBody,
                            files = photoParts
                        )
                        if (res.isSuccessful && res.body() != null) {
                            val body = res.body()!!
                            val serverRecId = body.reconciledDelivery?.reconciliationId
                                ?: body.reconciliationId
                                ?: body.id
                                ?: ""
                            val resolvedDocNo = body.data?.document?.number ?: body.data?.docNumber
                            if (serverRecId.isNotBlank()) {
                                val attached = repo.attachHdReconciliationId(
                                    parentMeldunekId = item.id,
                                    serverReconciliationId = serverRecId,
                                    resolvedDocNumber = resolvedDocNo
                                )
                                if (attached) triggerHdAfterLoop = true
                            }
                            true
                        } else {
                            lastHttpCode = res.code()
                            lastErrMsg = "HTTP ${res.code()}: ${res.message()}"
                            dao.updateStatus(item.id, SyncStatus.ERROR, attemptNo, lastErrMsg)
                            false
                        }
                    }

                    MeldunekMode.PARAGON_PHOTO.apiCode, MeldunekMode.PARAGON_VOICE.apiCode -> {
                        val preParsedBody = item.preParsedPayloadsJson.takeIf { it.isNotBlank() }?.toTextBody()
                        val firstPhotoFile = paths.firstOrNull()?.let { File(it) }?.takeIf { it.exists() }
                        val imagePart = firstPhotoFile?.let {
                            MultipartBody.Part.createFormData(
                                "image",
                                it.name,
                                it.asRequestBody("image/jpeg".toMediaType())
                            )
                        }
                        val audioPart = item.audioFilePath?.let { path ->
                            val file = File(path)
                            if (file.exists()) {
                                MultipartBody.Part.createFormData(
                                    "audio",
                                    file.name,
                                    file.asRequestBody("audio/mp4".toMediaType())
                                )
                            } else null
                        }
                        val noteText = listOfNotNull(
                            item.rawText.takeIf { it.isNotBlank() },
                            item.driverNoteComment.takeIf { it.isNotBlank() },
                            item.vendorHint.takeIf { it.isNotBlank() },
                            item.paragonCategory.takeIf { it.isNotBlank() }
                        ).joinToString(" • ")

                        val res = api.parseReceipt(
                            siteId = item.siteId.toTextBody(),
                            siteName = item.siteName.toTextBody(),
                            eventDate = item.eventDate.toTextBody(),
                            driverName = driverName.toTextBody(),
                            previewOnly = "false".toTextBody(),
                            preParsed = preParsedBody,
                            driverNoteComment = item.driverNoteComment.ifBlank { item.rawText }.takeIf { it.isNotBlank() }?.toTextBody(),
                            text = noteText.takeIf { it.isNotBlank() }?.toTextBody(),
                            taskId = taskIdBody,
                            image = imagePart,
                            audio = audioPart
                        )
                        if (res.isSuccessful) {
                            true
                        } else {
                            lastHttpCode = res.code()
                            lastErrMsg = "HTTP ${res.code()}: ${res.message()}"
                            dao.updateStatus(item.id, SyncStatus.ERROR, attemptNo, lastErrMsg)
                            false
                        }
                    }

                    else -> {
                        val audioPart = item.audioFilePath?.let { path ->
                            val file = File(path)
                            if (file.exists()) {
                                MultipartBody.Part.createFormData(
                                    "audio",
                                    file.name,
                                    file.asRequestBody("audio/mp4".toMediaType())
                                )
                            } else null
                        }
                        try {
                            api.driverWizardParse(
                                step = "FULL".toTextBody(),
                                siteId = item.siteId.toTextBody(),
                                text = item.rawText.toTextBody(),
                                audio = audioPart
                            )
                        } catch (_: Exception) {
                        }
                        val rawNoteText = item.rawText.ifBlank { item.driverNoteComment }
                            .ifBlank { "Meldunek (${item.mode}) - ${item.siteName}" }
                        val purchaseMode = if (item.mode == MeldunekMode.KSEF_VOICE.apiCode) "DIRECT_KSEF" else "WZ_DELIVERY"
                        val noteRes = api.saveDriverNote(
                            DriverNoteRequest(
                                rawText = rawNoteText,
                                driverName = driverName,
                                siteId = item.siteId.takeIf { it.isNotBlank() },
                                siteName = item.siteName.takeIf { it.isNotBlank() },
                                vendorHint = item.vendorHint.takeIf { it.isNotBlank() },
                                purchaseMode = purchaseMode,
                                wzRef = item.wzRef.ifBlank { if (purchaseMode == "DIRECT_KSEF") "DIRECT_KSEF" else "WZ_GŁOSOWE" },
                                eventDate = item.eventDate,
                                purposeNote = item.driverNoteComment.takeIf { it.isNotBlank() },
                                isRepairExpense = item.isRepairExpense,
                                repairAssetId = item.equipmentId.takeIf { it.isNotBlank() },
                                repairAssetLabel = item.equipmentName.takeIf { it.isNotBlank() },
                                taskId = item.id
                            )
                        )
                        if (noteRes.isSuccessful) {
                            true
                        } else {
                            lastHttpCode = noteRes.code()
                            lastErrMsg = "HTTP ${noteRes.code()}: ${noteRes.message()}"
                            dao.updateStatus(item.id, SyncStatus.ERROR, attemptNo, lastErrMsg)
                            false
                        }
                    }
                }

                if (success) {
                    dao.deleteById(item.id)
                    paths.forEach { File(it).delete() }
                    item.audioFilePath?.let { File(it).delete() }
                } else {
                    try {
                        api.patchIngestTask(
                            IngestTaskPatchRequest(
                                taskId = item.id,
                                status = if (attemptNo >= 3) "FAILED" else "RETRYING",
                                trigger = triggerSource,
                                stage = "UPLOAD_FILE",
                                errorMessage = lastErrMsg,
                                httpStatus = lastHttpCode,
                                attempts = attemptNo
                            )
                        )
                    } catch (_: Exception) {
                    }
                    if (isRemotePushWakeup && (targetTaskId.isBlank() || targetTaskId == item.id)) {
                        PesamFirebaseMessagingService.showRetryRequestNotification(
                            context = applicationContext,
                            taskId = item.id,
                            siteName = item.siteName.ifBlank { "Nieprzypisana" },
                            docKind = item.mode
                        )
                    }
                    anyRetry = true
                }
            } catch (e: Exception) {
                val errMsg = e.localizedMessage ?: "Błąd sieci"
                dao.updateStatus(item.id, SyncStatus.ERROR, attemptNo, errMsg)
                try {
                    api.patchIngestTask(
                        IngestTaskPatchRequest(
                            taskId = item.id,
                            status = if (attemptNo >= 3) "FAILED" else "RETRYING",
                            trigger = triggerSource,
                            stage = "UPLOAD_FILE",
                            errorMessage = errMsg,
                            attempts = attemptNo
                        )
                    )
                } catch (_: Exception) {
                }
                if (isRemotePushWakeup && (targetTaskId.isBlank() || targetTaskId == item.id)) {
                    PesamFirebaseMessagingService.showRetryRequestNotification(
                        context = applicationContext,
                        taskId = item.id,
                        siteName = item.siteName.ifBlank { "Nieprzypisana" },
                        docKind = item.mode
                    )
                }
                anyRetry = true
            }
        }

        if (triggerHdAfterLoop) {
            SyncScheduler.enqueueHdUploads(applicationContext)
        }
        return if (anyRetry) Result.retry() else Result.success()
    }
}

/**
 * Full 100% HD Archive worker with strict confirmation rule:
 * local Room record and HD files are deleted ONLY when `POST /api/plac/upload-hd-original`
 * returns HTTP 2xx AND `confirmed_saved == true`.
 */
class HdOriginalUploadWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as PesamApplication).container
        val dao = container.database.pendingHdUploadDao()
        val repo = container.repository
        val api = container.apiService
        val moshi = container.moshi
        val items = dao.getReadyToUploadOnce()
        if (items.isEmpty()) return Result.success()

        val uid = container.firebaseGateway.currentUserUid().orEmpty()
        var anyRetry = false

        for (item in items) {
            dao.updateStatus(item.id, SyncStatus.SYNCING, item.attempts + 1, null)
            try {
                val paths = parsePathsList(item.hdFilePathsJson, moshi)
                val parts = paths.mapNotNull { path ->
                    val file = File(path)
                    if (file.exists()) {
                        MultipartBody.Part.createFormData(
                            "files",
                            file.name,
                            file.asRequestBody("image/jpeg".toMediaType())
                        )
                    } else null
                }

                val response = api.uploadHdOriginal(
                    docType = item.docType.toTextBody(),
                    docNumber = item.docNumber.toTextBody(),
                    reconciliationId = item.reconciliationId.toTextBody(),
                    eventDate = item.eventDate.toTextBody(),
                    submittedByUid = uid.takeIf { it.isNotBlank() }?.toTextBody(),
                    files = parts
                )

                val confirmed = response.body()?.confirmedSaved == true
                val deleted = repo.handleHdUploadOutcome(
                    entityId = item.id,
                    httpSuccessful = response.isSuccessful,
                    confirmedSaved = confirmed,
                    errorMessage = if (!response.isSuccessful) {
                        "HTTP ${response.code()}: ${response.message()}"
                    } else if (!confirmed) {
                        "Serwer nie potwierdził zapisu (confirmed_saved != true)"
                    } else null
                )
                if (!deleted) anyRetry = true
            } catch (e: Exception) {
                repo.handleHdUploadOutcome(
                    entityId = item.id,
                    httpSuccessful = false,
                    confirmedSaved = false,
                    errorMessage = e.localizedMessage ?: "Brak połączenia"
                )
                anyRetry = true
            }
        }
        return if (anyRetry) Result.retry() else Result.success()
    }
}

/**
 * Residual photo upload worker: uploads photo to Firebase Storage and updates Firestore inventory.
 */
class ResidualPhotoSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as PesamApplication).container
        val dao = container.database.pendingPlacPhotoDao()
        val firebase = container.firebaseGateway
        val items = dao.getAllOnce()
        if (items.isEmpty()) return Result.success()
        if (!firebase.isFirebaseConfigured()) return Result.retry()

        var anyRetry = false
        for (item in items) {
            dao.updateStatus(item.id, SyncStatus.SYNCING, item.attempts + 1, null)
            try {
                val file = File(item.photoFilePath)
                if (!file.exists()) {
                    dao.deleteById(item.id)
                    continue
                }
                val downloadUrl = firebase.uploadFileToStorage("inventory/residuals_${item.id}.jpg", file)
                    ?: throw IllegalStateException("Upload do Firebase Storage nie powiódł się.")

                if (item.isNewItem) {
                    val mapAdapter = container.moshi.adapter<Map<String, Any>>(
                        Types.newParameterizedType(Map::class.java, String::class.java, Any::class.java)
                    )
                    val data = (mapAdapter.fromJson(item.newItemDataJson) ?: emptyMap()).toMutableMap()
                    data["imageUrl"] = downloadUrl
                    data["isResidual"] = true
                    firebase.saveResidualItem(data)
                } else {
                    firebase.updateInventoryItem(
                        itemId = item.itemId,
                        updates = mapOf("photoUrl" to downloadUrl),
                        historyNote = "Dodano zdjęcie resztki"
                    )
                }
                dao.deleteById(item.id)
                file.delete()
            } catch (e: Exception) {
                dao.updateStatus(item.id, SyncStatus.ERROR, item.attempts + 1, e.localizedMessage ?: "Błąd uploadu")
                anyRetry = true
            }
        }
        return if (anyRetry) Result.retry() else Result.success()
    }
}

/**
 * Protocol audio upload worker: uploads .m4a to Firebase Storage (`protocol_audio_drafts/...`),
 * triggers AI residual parsing, and writes draft to Firestore `driver_drafts`.
 */
class ProtocolAudioSyncWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as PesamApplication).container
        val dao = container.database.offlineRecordingDao()
        val firebase = container.firebaseGateway
        val api = container.apiService
        val items = dao.getAllOnce()
        if (items.isEmpty()) return Result.success()
        if (!firebase.isFirebaseConfigured()) return Result.retry()

        var anyRetry = false
        for (item in items) {
            dao.updateStatus(item.id, SyncStatus.SYNCING, item.attempts + 1, null)
            try {
                val file = File(item.audioFilePath)
                if (!file.exists()) {
                    dao.deleteById(item.id)
                    continue
                }
                val audioUrl = firebase.uploadFileToStorage("protocol_audio_drafts/${item.id}.m4a", file)
                    ?: throw IllegalStateException("Upload audio nie powiódł się.")

                var parsedSummary = ""
                var parsedResiduals: List<Map<String, Any?>> = emptyList()
                try {
                    val res = api.parseAudioResiduals(
                        ParseAudioResidualsRequest(audioUrl = audioUrl, mimeType = "audio/mp4")
                    )
                    parsedSummary = res.body()?.transcription.orEmpty()
                    parsedResiduals = res.body()?.residuals.orEmpty()
                } catch (_: Exception) {
                }

                val nowUtc = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                    timeZone = TimeZone.getTimeZone("UTC")
                }.format(Date())
                val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())

                firebase.saveDriverDraft(
                    mapOf(
                        "type" to "ZWROT",
                        "status" to "SZKIC_KIEROWCY",
                        "documentSource" to "KIEROWCA",
                        "sourceId" to item.siteId,
                        "sourceName" to item.siteName,
                        "destinationId" to "MAGAZYN",
                        "destinationName" to "MAGAZYN GŁÓWNY",
                        "driverUid" to (firebase.currentUserUid() ?: ""),
                        "driverName" to firebase.currentUserDisplayName(),
                        "createdAt" to nowUtc,
                        "documentDate" to todayStr,
                        "audioNoteUrl" to audioUrl,
                        "audioNoteUrls" to listOf(audioUrl),
                        "durationSec" to item.durationSec,
                        "voiceTranscription" to parsedSummary,
                        "residuals" to parsedResiduals,
                        "photos" to emptyList<String>(),
                        "items" to emptyList<Map<String, Any>>()
                    )
                )
                dao.deleteById(item.id)
                file.delete()
            } catch (e: Exception) {
                dao.updateStatus(item.id, SyncStatus.ERROR, item.attempts + 1, e.localizedMessage ?: "Błąd synchronizacji audio")
                anyRetry = true
            }
        }
        return if (anyRetry) Result.retry() else Result.success()
    }
}

/**
 * Local HD Archive cleanup worker: queries `GET /api/plac/purge-signals` and automatically
 * deletes heavy 100% HD JPEG originals from the phone (`filesDir/hd_originals/<uid>/`)
 * once their WZ has been settled, deleted by Biuro, or its accounting month is closed.
 */
class LocalArchiveCleanupWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val container = (applicationContext as PesamApplication).container
        val api = container.apiService
        val repo = container.repository
        return try {
            val res = api.getPurgeSignals()
            if (!res.isSuccessful || res.body() == null) {
                return Result.retry()
            }
            val body = res.body()!!
            repo.cleanupLocalHdArchive(
                closedMonths = body.closedMonths.toSet(),
                purgedOrSettledDocIds = body.purgedOrSettledDocIds.toSet(),
                purgedOrSettledDocNumbers = body.purgedOrSettledDocNumbers
                    .map { it.trim().uppercase(Locale.ROOT) }
                    .toSet()
            )
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }
}
