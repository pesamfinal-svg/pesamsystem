package com.example.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.example.domain.SyncStatus

/**
 * Fast-track purchase report queue (OCR/AI + driver-note).
 * Stores file paths in context.filesDir — never large BLOBs in SQLite.
 */
@Entity(tableName = "pending_meldunki")
data class PendingMeldunekEntity(
    @PrimaryKey val id: String,
    val mode: String, // WZ_PHOTO, WZ_VOICE, KSEF_VOICE, INVOICE_PHOTO, PARAGON_PHOTO, PARAGON_VOICE
    val siteId: String,
    val siteName: String,
    val eventDate: String,
    val wzRef: String,
    val vendorHint: String,
    val paragonCategory: String = "",
    val rawText: String = "",
    val compressedImagePathsJson: String = "[]",
    val audioFilePath: String? = null,
    val status: String = SyncStatus.PENDING_SYNC,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAt: Long = System.currentTimeMillis(),
    val driverSubmissionMode: String = "WZ", // WZ | DIRECT_NO_WZ | PARAGON
    val driverNoteComment: String = "",
    val preParsedPayloadsJson: String = "",
    val isRepairExpense: Boolean = false,
    val equipmentId: String = "",
    val equipmentName: String = "",
    val receiptAmount: String = "",
    val receiptDescription: String = ""
)

/**
 * Full 100% HD original archive queue.
 * STRICT RULE: delete record and local files ONLY when server returns confirmed_saved == true.
 */
@Entity(tableName = "pending_hd_uploads")
data class PendingHdUploadEntity(
    @PrimaryKey val id: String,
    val docType: String, // WZ | FAKTURA | PARAGON
    val docNumber: String,
    val reconciliationId: String,
    val eventDate: String,
    val hdFilePathsJson: String,
    val attempts: Int = 0,
    val lastError: String? = null,
    val status: String = SyncStatus.PENDING_SYNC,
    val createdAt: Long = System.currentTimeMillis()
)

/**
 * Offline residual photo upload queue for Firebase Storage + Firestore inventory.
 */
@Entity(tableName = "pending_plac_photos")
data class PendingPlacPhotoEntity(
    @PrimaryKey val id: String,
    val itemId: String,
    val isNewItem: Boolean,
    val newItemDataJson: String,
    val photoFilePath: String,
    val status: String = SyncStatus.PENDING_SYNC,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAt: Long = System.currentTimeMillis()
)

/**
 * Offline audio recordings for return protocols (AAC .m4a).
 */
@Entity(tableName = "offline_recordings")
data class OfflineRecordingEntity(
    @PrimaryKey val id: String,
    val siteId: String,
    val siteName: String,
    val audioFilePath: String,
    val durationSec: Int,
    val status: String = SyncStatus.PENDING_SYNC,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAt: Long = System.currentTimeMillis()
)

/**
 * Lightweight key-value JSON cache for offline-first Firestore datasets
 * (sites, equipment_catalog, residuals, inventory, orders).
 */
@Entity(tableName = "offline_cache")
data class OfflineCacheEntity(
    @PrimaryKey val key: String,
    val jsonValue: String,
    val updatedAt: Long = System.currentTimeMillis()
) {
    companion object {
        const val KEY_SITES = "sites"
        const val KEY_EQUIPMENT_CATALOG = "equipment_catalog"
        const val KEY_RESIDUALS = "residuals"
        const val KEY_INVENTORY = "inventory"
        const val KEY_ORDERS = "orders"
        const val KEY_ORDERS_HISTORY = "orders_history"
        const val KEY_PROTOCOLS = "protocols"
        const val KEY_TARNOW = "tarnow_archive"
        const val KEY_SERVER_CONFIG = "server_config"
        const val KEY_RESIDUAL_CATEGORIES = "settings_residual_categories"
        const val KEY_WAREHOUSE_LOCATIONS = "settings_warehouse_capacity"
    }
}
