package pl.pesam.plac.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        PendingMeldunekEntity::class,
        PendingHdUploadEntity::class,
        LocalHdArchiveEntity::class,
        PendingPlacPhotoEntity::class,
        OfflineRecordingEntity::class,
        OfflineCacheEntity::class
    ],
    version = 3,
    exportSchema = false
)
abstract class PesamDatabase : RoomDatabase() {
    abstract fun pendingMeldunekDao(): PendingMeldunekDao
    abstract fun pendingHdUploadDao(): PendingHdUploadDao
    abstract fun localHdArchiveDao(): LocalHdArchiveDao
    abstract fun pendingPlacPhotoDao(): PendingPlacPhotoDao
    abstract fun offlineRecordingDao(): OfflineRecordingDao
    abstract fun offlineCacheDao(): OfflineCacheDao

    companion object {
        @Volatile
        private var instance: PesamDatabase? = null

        fun getInstance(context: Context): PesamDatabase {
            return instance ?: synchronized(this) {
                instance ?: Room.databaseBuilder(
                    context.applicationContext,
                    PesamDatabase::class.java,
                    "pesam_plac_v2.db"
                )
                    .fallbackToDestructiveMigration(dropAllTables = true)
                    .build()
                    .also { instance = it }
            }
        }
    }
}
