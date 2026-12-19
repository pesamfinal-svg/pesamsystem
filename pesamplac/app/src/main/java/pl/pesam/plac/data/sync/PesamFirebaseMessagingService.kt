package pl.pesam.plac.data.sync

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.util.Log
import androidx.core.app.NotificationCompat
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import pl.pesam.plac.MainActivity
import pl.pesam.plac.PesamApplication
import pl.pesam.plac.R
import pl.pesam.plac.data.remote.FcmTokenRegisterRequest

/**
 * Dwustopniowy odbiornik sygnałów Push FCM z Biura PESAM:
 * - Krok A: po otrzymaniu `PESAM_RETRY_INGEST_TASK` najpierw po cichu uruchamia `MeldunekSyncWorker` w tle.
 * - Krok B: jeśli brak sieci / system blokuje wysyłkę w tle / próba nadal się nie powiedzie,
 *   pokazuje kierowcy widoczne powiadomienie systemowe otwierające kolejkę „Wyślij jeszcze raz”.
 */
class PesamFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)
        val app = application as? PesamApplication ?: return
        val container = app.container
        if (container.firebaseGateway.currentUserUid().isNullOrBlank()) return
        CoroutineScope(Dispatchers.IO).launch {
            try {
                container.apiService.registerFcmToken(
                    FcmTokenRegisterRequest(
                        token = token,
                        deviceModel = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
                    )
                )
            } catch (e: Exception) {
                Log.w(TAG, "Nie udało się wysłać nowego tokenu FCM", e)
            }
        }
    }

    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val data = message.data
        if (data["type"] != TYPE_RETRY_INGEST_TASK) return

        val taskId = data["taskId"].orEmpty()
        val siteName = data["siteName"].orEmpty().ifBlank { "Nieprzypisana" }
        val docKind = data["docKind"].orEmpty().ifBlank { "WZ" }
        val requestedByName = data["requestedByName"].orEmpty().ifBlank { "Biuro" }

        val app = application as? PesamApplication
        val isOnline = app?.container?.connectivityMonitor?.isOnline?.value ?: false

        // Krok A: jeśli jest sieć, najpierw po cichu wybudź MeldunekSyncWorker w tle
        if (isOnline) {
            try {
                SyncScheduler.enqueueRemotePushRetry(
                    context = applicationContext,
                    taskId = taskId,
                    siteName = siteName,
                    docKind = docKind
                )
                return
            } catch (e: Exception) {
                Log.w(TAG, "Nie udało się uruchomić cichej synchronizacji w tle — przechodzę do Kroku B", e)
            }
        }

        // Krok B: pokaż kierowcy widoczne powiadomienie systemowe „Wyślij jeszcze raz”
        showRetryRequestNotification(
            context = applicationContext,
            taskId = taskId,
            siteName = siteName,
            docKind = docKind,
            requestedByName = requestedByName
        )
    }

    companion object {
        private const val TAG = "PesamFcmService"
        const val TYPE_RETRY_INGEST_TASK = "PESAM_RETRY_INGEST_TASK"
        const val CHANNEL_ID = "pesam_retry_requests"
        const val EXTRA_OPEN_SYNC_QUEUE = "extra_open_sync_queue"
        const val EXTRA_TASK_ID = "extra_task_id"

        fun showRetryRequestNotification(
            context: Context,
            taskId: String,
            siteName: String,
            docKind: String,
            requestedByName: String = "Biuro"
        ) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "Prośby o dosłanie dokumentów z Biura",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Powiadomienia z Biura PESAM o nieprzesłanych dokumentach WZ/FV."
                }
                nm.createNotificationChannel(channel)
            }

            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_OPEN_SYNC_QUEUE, true)
                putExtra(EXTRA_TASK_ID, taskId)
            }
            val pi = PendingIntent.getActivity(
                context,
                taskId.hashCode(),
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val notification = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("$requestedByName prosi o dosłanie: $docKind")
                .setContentText("Budowa: $siteName — kliknij, aby wysłać ponownie.")
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build()

            try {
                nm.notify(taskId.hashCode(), notification)
            } catch (sec: SecurityException) {
                Log.w(TAG, "Brak uprawnienia POST_NOTIFICATIONS", sec)
            }
        }
    }
}
