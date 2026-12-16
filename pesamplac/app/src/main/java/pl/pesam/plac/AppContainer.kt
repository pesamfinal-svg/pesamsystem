package pl.pesam.plac

import android.content.Context
import com.squareup.moshi.Moshi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import pl.pesam.plac.data.local.AppPreferences
import pl.pesam.plac.data.local.PesamDatabase
import pl.pesam.plac.data.remote.ApiClientFactory
import pl.pesam.plac.data.remote.ConnectivityMonitor
import pl.pesam.plac.data.remote.FirebaseGateway
import pl.pesam.plac.data.remote.PesamApiService
import pl.pesam.plac.data.repository.PesamRepository

class AppContainer(context: Context) {

    val appContext: Context = context.applicationContext
    val preferences = AppPreferences(appContext)
    val database: PesamDatabase = PesamDatabase.getInstance(appContext)
    val connectivityMonitor = ConnectivityMonitor(appContext)
    val firebaseGateway = FirebaseGateway(appContext)
    val moshi: Moshi = ApiClientFactory.moshi

    val apiService: PesamApiService by lazy {
        ApiClientFactory.createService(
            baseUrlProvider = {
                runBlocking { preferences.serverUrlFlow.first() }
            },
            idTokenProvider = {
                runBlocking { firebaseGateway.getIdTokenBlockingOrNull() }
            }
        )
    }

    val repository: PesamRepository by lazy {
        PesamRepository(
            context = appContext,
            database = database,
            firebase = firebaseGateway,
            api = apiService,
            moshi = moshi
        )
    }
}
