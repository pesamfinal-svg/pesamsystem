package com.example.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase

@Database(
    entities = [
        PendingMeldunekEntity::class,
        PendingHdUploadEntity::class,
        PendingPlacPhotoEntity::class,
        OfflineRecordingEntity::class,
        OfflineCacheEntity::class
    ],
    version = 2,
    exportSchema = false
)
abstract class PesamDatabase : RoomDatabase() {
    abstract fun pendingMeldunekDao(): PendingMeldunekDao
    abstract fun pendingHdUploadDao(): PendingHdUploadDao
    abstract fun pendingPlacPhotoDao(): PendingPlacPhotoDao
    abstract fun offlineRecordingDao(): OfflineRecordingDao
    abstract fun offlineCacheDao(): OfflineCacheDao

    companion object {
        @Volatile
        private var INSTANCE: PesamDatabase? = null

        fun getInstance(context: Context): PesamDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    PesamDatabase::class.java,
                    "pesam_plac_offline.db"
                )
                    .fallbackToDestructiveMigration(true)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
