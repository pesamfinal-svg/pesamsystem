package pl.pesam.plac.data.local

import android.content.Context
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import java.net.URI

private val Context.dataStore by preferencesDataStore(name = "pesam_plac_prefs")

class AppPreferences(private val context: Context) {

    companion object {
        const val DEFAULT_BACKEND_URL = "https://pesam-magazyn--pesam-system-81165.europe-west4.hosted.app/"
        private val KEY_SERVER_URL = stringPreferencesKey("server_base_url")
        private val KEY_LAST_EMAIL = stringPreferencesKey("last_email")
        private val KEY_AUTO_ENHANCE = booleanPreferencesKey("auto_enhance_doc")
        private val KEY_CHECKED_ORDERS = stringPreferencesKey("checked_order_items_json")

        fun isAllowedServerUrl(raw: String): Boolean {
            return try {
                val uri = URI(raw.trim())
                val scheme = uri.scheme?.lowercase() ?: return false
                val host = uri.host?.lowercase() ?: return false
                if (scheme == "https") return true
                scheme == "http" && (host == "localhost" || host == "127.0.0.1" || host == "10.0.2.2")
            } catch (_: Exception) {
                false
            }
        }

        fun normalizeServerUrl(raw: String): String {
            val trimmed = raw.trim()
            if (trimmed.isBlank()) return DEFAULT_BACKEND_URL
            val withTrailing = if (trimmed.endsWith("/")) trimmed else "$trimmed/"
            return if (isAllowedServerUrl(withTrailing)) withTrailing else DEFAULT_BACKEND_URL
        }
    }

    val serverUrlFlow: Flow<String> = context.dataStore.data.map { prefs ->
        normalizeServerUrl(prefs[KEY_SERVER_URL] ?: DEFAULT_BACKEND_URL)
    }

    val lastEmailFlow: Flow<String> = context.dataStore.data.map { prefs ->
        prefs[KEY_LAST_EMAIL] ?: ""
    }

    val autoEnhanceDocFlow: Flow<Boolean> = context.dataStore.data.map { prefs ->
        prefs[KEY_AUTO_ENHANCE] ?: true
    }

    val checkedOrdersJsonFlow: Flow<String> = context.dataStore.data.map { prefs ->
        prefs[KEY_CHECKED_ORDERS] ?: "{}"
    }

    suspend fun setServerUrl(url: String): Boolean {
        val trimmed = url.trim()
        val candidate = if (trimmed.endsWith("/")) trimmed else "$trimmed/"
        if (!isAllowedServerUrl(candidate)) return false
        context.dataStore.edit { prefs ->
            prefs[KEY_SERVER_URL] = candidate
        }
        return true
    }

    suspend fun setLastEmail(email: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_LAST_EMAIL] = email.trim()
        }
    }

    suspend fun setAutoEnhanceDoc(enabled: Boolean) {
        context.dataStore.edit { prefs ->
            prefs[KEY_AUTO_ENHANCE] = enabled
        }
    }

    suspend fun setCheckedOrdersJson(json: String) {
        context.dataStore.edit { prefs ->
            prefs[KEY_CHECKED_ORDERS] = json
        }
    }
}
