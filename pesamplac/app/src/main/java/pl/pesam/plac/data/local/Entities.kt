package pl.pesam.plac.data.local

import androidx.room.Entity
import androidx.room.PrimaryKey
import pl.pesam.plac.domain.SyncStatus

@Entity(tableName = "pending_meldunki")
data class PendingMeldunekEntity(
    @PrimaryKey val id: String,
    val mode: String,
    val siteId: String,
    val siteName: String,
    val eventDate: String,
    val wzRef: String,
    val vendorHint: String,
    val paragonCategory: String,
    val rawText: String,
    val compressedImagePathsJson: String,
    val audioFilePath: String?,
    val status: String = SyncStatus.PENDING_SYNC,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAtMs: Long = System.currentTimeMillis(),
    val driverSubmissionMode: String = "WZ",
    val driverNoteComment: String = "",
    val preParsedPayloadsJson: String = "",
    val isRepairExpense: Boolean = false,
    val equipmentId: String = "",
    val equipmentName: String = "",
    val receiptAmount: String = "",
    val receiptDescription: String = "",
    val taskRegisteredOnServer: Boolean = false,
    val pageCount: Int = 0
)

@Entity(tableName = "pending_hd_uploads")
data class PendingHdUploadEntity(
    @PrimaryKey val id: String,
    val parentMeldunekId: String = "",
    val docType: String,
    val docNumber: String,
    val reconciliationId: String = "",
    val eventDate: String,
    val hdFilePathsJson: String,
    val status: String = SyncStatus.WAITING_FOR_INGEST,
    val attempts: Int = 0,
    val lastError: String? = null,
    val createdAtMs: Long = System.currentTimeMillis()
)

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
    val createdAtMs: Long = System.currentTimeMillis()
)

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
    val createdAtMs: Long = System.currentTimeMillis()
)

@Entity(tableName = "local_hd_archive")
data class LocalHdArchiveEntity(
    @PrimaryKey val id: String,
    val parentMeldunekId: String = "",
    val reconciliationId: String = "",
    val docType: String,
    val docNumber: String,
    val eventDate: String,
    val billingMonth: String,
    val hdFilePathsJson: String,
    val createdAtMs: Long = System.currentTimeMillis()
)

@Entity(tableName = "offline_cache")
data class OfflineCacheEntity(
    @PrimaryKey val key: String,
    val jsonValue: String,
    val updatedAtMs: Long = System.currentTimeMillis()
) {
    companion object {
        const val KEY_SITES = "sites"
        const val KEY_ORDERS = "orders_today"
        const val KEY_ORDERS_HISTORY = "orders_all"
        const val KEY_INVENTORY = "inventory"
        const val KEY_PROTOCOLS = "protocols"
        const val KEY_TARNOW = "tarnow_archive"
        const val KEY_EQUIPMENT_CATALOG = "equipment_catalog"
        const val KEY_SERVER_CONFIG = "server_config"
        const val KEY_RESIDUAL_CATEGORIES = "residual_categories"
        const val KEY_STORAGE_ZONES = "storage_zones"
    }
}
