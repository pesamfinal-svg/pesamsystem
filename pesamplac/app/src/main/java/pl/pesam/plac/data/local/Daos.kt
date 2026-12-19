package pl.pesam.plac.data.local

import androidx.room.Dao
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import kotlinx.coroutines.flow.Flow

@Dao
interface PendingMeldunekDao {
    @Query("SELECT * FROM pending_meldunki ORDER BY createdAtMs ASC")
    fun observeAll(): Flow<List<PendingMeldunekEntity>>

    @Query("SELECT * FROM pending_meldunki ORDER BY createdAtMs ASC")
    suspend fun getAllOnce(): List<PendingMeldunekEntity>

    @Query("SELECT COUNT(*) FROM pending_meldunki")
    fun observeCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: PendingMeldunekEntity)

    @Query("UPDATE pending_meldunki SET status = :status, attempts = :attempts, lastError = :lastError WHERE id = :id")
    suspend fun updateStatus(id: String, status: String, attempts: Int, lastError: String?)

    @Query("UPDATE pending_meldunki SET taskRegisteredOnServer = 1 WHERE id = :id")
    suspend fun markTaskRegistered(id: String)

    @Query("DELETE FROM pending_meldunki WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface PendingHdUploadDao {
    @Query("SELECT * FROM pending_hd_uploads ORDER BY createdAtMs ASC")
    fun observeAll(): Flow<List<PendingHdUploadEntity>>

    @Query("SELECT * FROM pending_hd_uploads ORDER BY createdAtMs ASC")
    suspend fun getAllOnce(): List<PendingHdUploadEntity>

    @Query("SELECT * FROM pending_hd_uploads WHERE status != 'WAITING_FOR_INGEST' AND reconciliationId != '' ORDER BY createdAtMs ASC")
    suspend fun getReadyToUploadOnce(): List<PendingHdUploadEntity>

    @Query("SELECT * FROM pending_hd_uploads WHERE id = :id LIMIT 1")
    suspend fun getById(id: String): PendingHdUploadEntity?

    @Query("SELECT * FROM pending_hd_uploads WHERE parentMeldunekId = :parentId LIMIT 1")
    suspend fun getByParentMeldunekId(parentId: String): PendingHdUploadEntity?

    @Query("SELECT COUNT(*) FROM pending_hd_uploads")
    fun observeCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: PendingHdUploadEntity)

    @Query("UPDATE pending_hd_uploads SET reconciliationId = :reconciliationId, docNumber = :docNumber, status = :status, lastError = NULL WHERE parentMeldunekId = :parentMeldunekId")
    suspend fun attachReconciliationId(
        parentMeldunekId: String,
        reconciliationId: String,
        docNumber: String,
        status: String
    )

    @Query("UPDATE pending_hd_uploads SET status = :status, attempts = :attempts, lastError = :lastError WHERE id = :id")
    suspend fun updateStatus(id: String, status: String, attempts: Int, lastError: String?)

    @Query("DELETE FROM pending_hd_uploads WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface PendingPlacPhotoDao {
    @Query("SELECT * FROM pending_plac_photos ORDER BY createdAtMs ASC")
    fun observeAll(): Flow<List<PendingPlacPhotoEntity>>

    @Query("SELECT * FROM pending_plac_photos ORDER BY createdAtMs ASC")
    suspend fun getAllOnce(): List<PendingPlacPhotoEntity>

    @Query("SELECT COUNT(*) FROM pending_plac_photos")
    fun observeCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: PendingPlacPhotoEntity)

    @Query("UPDATE pending_plac_photos SET status = :status, attempts = :attempts, lastError = :lastError WHERE id = :id")
    suspend fun updateStatus(id: String, status: String, attempts: Int, lastError: String?)

    @Query("DELETE FROM pending_plac_photos WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface OfflineRecordingDao {
    @Query("SELECT * FROM offline_recordings ORDER BY createdAtMs ASC")
    fun observeAll(): Flow<List<OfflineRecordingEntity>>

    @Query("SELECT * FROM offline_recordings ORDER BY createdAtMs ASC")
    suspend fun getAllOnce(): List<OfflineRecordingEntity>

    @Query("SELECT COUNT(*) FROM offline_recordings")
    fun observeCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: OfflineRecordingEntity)

    @Query("UPDATE offline_recordings SET status = :status, attempts = :attempts, lastError = :lastError WHERE id = :id")
    suspend fun updateStatus(id: String, status: String, attempts: Int, lastError: String?)

    @Query("DELETE FROM offline_recordings WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface LocalHdArchiveDao {
    @Query("SELECT * FROM local_hd_archive ORDER BY createdAtMs ASC")
    suspend fun getAllOnce(): List<LocalHdArchiveEntity>

    @Query("SELECT COUNT(*) FROM local_hd_archive")
    fun observeCount(): Flow<Int>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsert(entity: LocalHdArchiveEntity)

    @Query("UPDATE local_hd_archive SET reconciliationId = :reconciliationId, docNumber = :docNumber WHERE parentMeldunekId = :parentMeldunekId")
    suspend fun attachReconciliationId(
        parentMeldunekId: String,
        reconciliationId: String,
        docNumber: String
    )

    @Query("DELETE FROM local_hd_archive WHERE id = :id")
    suspend fun deleteById(id: String)
}

@Dao
interface OfflineCacheDao {
    @Query("SELECT * FROM offline_cache WHERE `key` = :key LIMIT 1")
    suspend fun get(key: String): OfflineCacheEntity?

    @Query("SELECT * FROM offline_cache WHERE `key` = :key LIMIT 1")
    fun observe(key: String): Flow<OfflineCacheEntity?>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun put(entity: OfflineCacheEntity)

    @Query("DELETE FROM offline_cache")
    suspend fun clearAll()
}
