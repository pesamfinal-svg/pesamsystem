package com.example.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "pesam_prefs")

class AppPreferences(private val context: Context) {

    companion object {
        const val DEFAULT_BACKEND_URL = "https://pesam-magazyn--pesam-system-81165.europe-west4.hosted.app/"
        private val KEY_BACKEND_URL = stringPreferencesKey("backend_url")
        private val KEY_LAST_EMAIL = stringPreferencesKey("last_email")
        private val KEY_LOCAL_PREVIEW = booleanPreferencesKey("local_preview")

        fun normalizeBaseUrl(raw: String): String {
            val trimmed = raw.trim()
            if (trimmed.isEmpty()) return DEFAULT_BACKEND_URL
            val withScheme = if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
                trimmed
            } else {
                "https://$trimmed"
            }
            return if (withScheme.endsWith("/")) withScheme else "$withScheme/"
        }
    }

    val backendUrlFlow: Flow<String> = context.dataStore.data.map { prefs ->
        normalizeBaseUrl(prefs[KEY_BACKEND_URL] ?: DEFAULT_BACKEND_URL)
    }

    val lastEmailFlow: Flow<String> = context.dataStore.data.map { prefs ->
        prefs[KEY_LAST_EMAIL] ?: ""
    }

    val localPreviewFlow: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[KEY_LOCAL_PREVIEW] ?: false
    }

    suspend fun getBackendUrl(): String = backendUrlFlow.first()

    suspend fun setBackendUrl(url: String) {
        val normalized = normalizeBaseUrl(url)
        context.dataStore.edit { prefs ->
            prefs[KEY_BACKEND_URL] = normalized
        }
    }

    suspend fun setLastEmail(email: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_LAST_EMAIL] = email.trim()
        }
    }

    suspend fun setLocalPreview(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_LOCAL_PREVIEW] = enabled
        }
    }
}
