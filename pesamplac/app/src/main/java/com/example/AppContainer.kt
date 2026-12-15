package com.example

import android.content.Context
import com.example.data.local.AppPreferences
import com.example.data.local.PesamDatabase
import com.example.data.media.AudioRecorderHelper
import com.example.data.media.VoiceAssistantManager
import com.example.data.remote.ApiClientFactory
import com.example.data.remote.ConnectivityMonitor
import com.example.data.remote.FirebaseGateway
import com.example.data.remote.PesamApiService
import com.example.data.repository.PesamRepository
import kotlinx.coroutines.runBlocking
import java.util.concurrent.atomic.AtomicReference

/**
 * Lightweight manual DI container (constructor injection) for PESAM PLAC.
 */
class AppContainer(context: Context) {

    private val appContext = context.applicationContext

    val moshi = ApiClientFactory.moshi
    val database = PesamDatabase.getInstance(appContext)
    val preferences = AppPreferences(appContext)
    val connectivityMonitor = ConnectivityMonitor(appContext)
    val firebaseGateway = FirebaseGateway(appContext)
    val audioRecorder = AudioRecorderHelper(appContext)
    val voiceAssistant = VoiceAssistantManager(appContext)

    private val cachedBackendUrl = AtomicReference(AppPreferences.DEFAULT_BACKEND_URL)

    fun updateCachedBackendUrl(url: String) {
        cachedBackendUrl.set(AppPreferences.normalizeBaseUrl(url))
    }

    val apiService: PesamApiService = ApiClientFactory.createService(
        baseUrlProvider = { cachedBackendUrl.get() },
        idTokenProvider = {
            if (firebaseGateway.isFirebaseConfigured()) {
                runBlocking { firebaseGateway.getIdTokenBlockingOrNull() }
            } else null
        }
    )

    val repository = PesamRepository(
        context = appContext,
        database = database,
        firebase = firebaseGateway,
        api = apiService,
        moshi = moshi
    )
}
