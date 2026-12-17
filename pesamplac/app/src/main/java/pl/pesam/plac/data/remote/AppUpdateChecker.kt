package pl.pesam.plac.data.remote

import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONObject
import pl.pesam.plac.BuildConfig
import java.io.File
import java.util.concurrent.TimeUnit

data class AvailableAppUpdate(
    val versionCode: Int,
    val versionName: String,
    val releaseNotes: String,
    val downloadUrl: String
)

object AppUpdateChecker {

    private val client = OkHttpClient.Builder()
        .connectTimeout(15, TimeUnit.SECONDS)
        .readTimeout(90, TimeUnit.SECONDS)
        .build()

    suspend fun checkForUpdate(serverBaseUrl: String): AvailableAppUpdate? = withContext(Dispatchers.IO) {
        try {
            val base = serverBaseUrl.trimEnd('/')
            val req = Request.Builder()
                .url("$base/api/android-release")
                .header("Cache-Control", "no-cache")
                .get()
                .build()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@withContext null
                val bodyStr = res.body?.string() ?: return@withContext null
                val root = JSONObject(bodyStr)
                if (!root.optBoolean("success", false)) return@withContext null
                val rel = root.optJSONObject("release") ?: return@withContext null
                val remoteCode = rel.optInt("versionCode", 0)
                if (remoteCode <= BuildConfig.VERSION_CODE) return@withContext null

                val remoteName = rel.optString("versionName", remoteCode.toString())
                val notes = rel.optString("releaseNotes", "")
                val rawUrl = rel.optString("downloadUrl", "/api/android-release?download=1")
                val fullUrl = if (rawUrl.startsWith("http://") || rawUrl.startsWith("https://")) {
                    rawUrl
                } else {
                    "$base/${rawUrl.trimStart('/')}"
                }

                AvailableAppUpdate(
                    versionCode = remoteCode,
                    versionName = remoteName,
                    releaseNotes = notes,
                    downloadUrl = fullUrl
                )
            }
        } catch (_: Exception) {
            null
        }
    }

    suspend fun downloadAndLaunchInstaller(
        context: Context,
        update: AvailableAppUpdate
    ): Result<Unit> = withContext(Dispatchers.IO) {
        try {
            val req = Request.Builder()
                .url(update.downloadUrl)
                .get()
                .build()

            val targetFile = File(context.cacheDir, "pesamplac-update-v${update.versionCode}.apk")
            if (targetFile.exists()) targetFile.delete()

            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) {
                    return@withContext Result.failure(
                        IllegalStateException("Błąd pobierania APK (HTTP ${res.code}).")
                    )
                }
                val body = res.body ?: return@withContext Result.failure(
                    IllegalStateException("Pusta odpowiedź serwera podczas pobierania APK.")
                )
                body.byteStream().use { input ->
                    targetFile.outputStream().use { output ->
                        input.copyTo(output)
                    }
                }
            }

            if (!targetFile.exists() || targetFile.length() < 10_000L) {
                return@withContext Result.failure(
                    IllegalStateException("Pobrany plik APK jest niekompletny.")
                )
            }

            val apkUri = FileProvider.getUriForFile(
                context,
                "${BuildConfig.APPLICATION_ID}.fileprovider",
                targetFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            withContext(Dispatchers.Main) {
                context.startActivity(installIntent)
            }
            Result.success(Unit)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }
}
