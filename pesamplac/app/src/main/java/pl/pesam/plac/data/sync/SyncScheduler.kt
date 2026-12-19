package pl.pesam.plac.data.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.workDataOf
import java.util.concurrent.TimeUnit

object SyncScheduler {

    private const val WORK_MELDUNKI = "pesam_sync_meldunki"
    private const val WORK_HD = "pesam_sync_hd"
    private const val WORK_LOCAL_ARCHIVE_CLEANUP = "pesam_local_archive_cleanup"
    private const val WORK_RESIDUALS = "pesam_sync_residuals"
    private const val WORK_AUDIO = "pesam_sync_audio"

    private fun connectedConstraints(): Constraints =
        Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

    fun enqueueMeldunki(context: Context) {
        val req = OneTimeWorkRequestBuilder<MeldunekSyncWorker>()
            .setConstraints(connectedConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_MELDUNKI,
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    fun enqueueRemotePushRetry(
        context: Context,
        taskId: String,
        siteName: String,
        docKind: String
    ) {
        val req = OneTimeWorkRequestBuilder<MeldunekSyncWorker>()
            .setInputData(
                workDataOf(
                    "trigger" to "BIURO_REMOTE_PUSH_WAKEUP",
                    "targetTaskId" to taskId,
                    "siteName" to siteName,
                    "docKind" to docKind
                )
            )
            .setConstraints(connectedConstraints())
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            "pesam_push_retry_$taskId",
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    fun enqueueHdUploads(context: Context) {
        val req = OneTimeWorkRequestBuilder<HdOriginalUploadWorker>()
            .setConstraints(connectedConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 20, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_HD,
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    fun enqueueResidualPhotos(context: Context) {
        val req = OneTimeWorkRequestBuilder<ResidualPhotoSyncWorker>()
            .setConstraints(connectedConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_RESIDUALS,
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    fun enqueueProtocolAudio(context: Context) {
        val req = OneTimeWorkRequestBuilder<ProtocolAudioSyncWorker>()
            .setConstraints(connectedConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_AUDIO,
            ExistingWorkPolicy.REPLACE,
            req
        )
    }

    fun enqueueLocalArchiveCleanup(context: Context) {
        val req = OneTimeWorkRequestBuilder<LocalArchiveCleanupWorker>()
            .setConstraints(connectedConstraints())
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context).enqueueUniqueWork(
            WORK_LOCAL_ARCHIVE_CLEANUP,
            ExistingWorkPolicy.KEEP,
            req
        )
    }

    fun enqueueAll(context: Context) {
        enqueueMeldunki(context)
        enqueueResidualPhotos(context)
        enqueueProtocolAudio(context)
        enqueueLocalArchiveCleanup(context)
    }
}
