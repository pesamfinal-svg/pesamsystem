package com.example.data.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import java.util.concurrent.TimeUnit

object SyncScheduler {

    const val WORK_MELDUNKI = "pesam_sync_meldunki"
    const val WORK_HD_UPLOADS = "pesam_sync_hd_uploads"
    const val WORK_RESIDUAL_PHOTOS = "pesam_sync_residual_photos"
    const val WORK_PROTOCOL_AUDIO = "pesam_sync_protocol_audio"

    private val connectedConstraints = Constraints.Builder()
        .setRequiredNetworkType(NetworkType.CONNECTED)
        .build()

    fun enqueueAll(context: Context) {
        enqueueMeldunki(context)
        enqueueHdUploads(context)
        enqueueResidualPhotos(context)
        enqueueProtocolAudio(context)
    }

    fun enqueueMeldunki(context: Context) {
        val request = OneTimeWorkRequestBuilder<MeldunekSyncWorker>()
            .setConstraints(connectedConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(WORK_MELDUNKI, ExistingWorkPolicy.KEEP, request)
    }

    fun enqueueHdUploads(context: Context) {
        val request = OneTimeWorkRequestBuilder<HdOriginalUploadWorker>()
            .setConstraints(connectedConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 45, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(WORK_HD_UPLOADS, ExistingWorkPolicy.KEEP, request)
    }

    fun enqueueResidualPhotos(context: Context) {
        val request = OneTimeWorkRequestBuilder<ResidualPhotoSyncWorker>()
            .setConstraints(connectedConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(WORK_RESIDUAL_PHOTOS, ExistingWorkPolicy.KEEP, request)
    }

    fun enqueueProtocolAudio(context: Context) {
        val request = OneTimeWorkRequestBuilder<ProtocolAudioSyncWorker>()
            .setConstraints(connectedConstraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .build()
        WorkManager.getInstance(context)
            .enqueueUniqueWork(WORK_PROTOCOL_AUDIO, ExistingWorkPolicy.KEEP, request)
    }
}
