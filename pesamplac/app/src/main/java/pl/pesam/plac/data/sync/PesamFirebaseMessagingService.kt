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
        when (data["type"]) {
            TYPE_OS_MESSENGER -> {
                val messageId = data["messageId"].orEmpty().ifBlank { System.currentTimeMillis().toString() }
                val title = data["title"].orEmpty()
                    .ifBlank { message.notification?.title.orEmpty() }
                    .ifBlank { "Nowa wiadomość z Biura" }
                val body = data["body"].orEmpty()
                    .ifBlank { message.notification?.body.orEmpty() }
                    .ifBlank { "Otwórz aplikację, aby przeczytać wiadomość." }
                val siteName = data["siteName"].orEmpty()
                val docNumber = data["documentNumber"].orEmpty()
                val documentId = data["documentId"].orEmpty()
                val threadId = data["threadId"].orEmpty()
                showMessengerNotification(
                    context = applicationContext,
                    messageId = messageId,
                    threadId = threadId,
                    title = title,
                    body = body,
                    siteName = siteName,
                    docNumber = docNumber,
                    documentId = documentId
                )
                return
            }
            TYPE_OS_MESSENGER_CANCEL -> {
                val nm = applicationContext.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                if (nm != null) {
                    val documentId = data["documentId"].orEmpty()
                    if (documentId.isNotBlank()) {
                        nm.cancel(documentId.hashCode())
                    }
                    val messageIds = data["messageIds"].orEmpty()
                        .split(",")
                        .map { it.trim() }
                        .filter { it.isNotBlank() }
                    for (mid in messageIds) {
                        nm.cancel(mid.hashCode())
                    }
                }
                return
            }
            TYPE_RETRY_INGEST_TASK -> {
                // pokračujemy poniższą obsługą ponowienia wysyłki
            }
            else -> return
        }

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
        const val TYPE_OS_MESSENGER = "OS_MESSENGER"
        const val TYPE_OS_MESSENGER_CANCEL = "OS_MESSENGER_CANCEL"
        const val CHANNEL_ID = "pesam_retry_requests"
        const val CHANNEL_ID_MESSENGER = "pesam_messenger"
        const val EXTRA_OPEN_SYNC_QUEUE = "extra_open_sync_queue"
        const val EXTRA_OPEN_MESSENGER = "extra_open_messenger"
        const val EXTRA_THREAD_ID = "extra_thread_id"
        const val EXTRA_DOCUMENT_ID = "extra_document_id"
        const val EXTRA_TASK_ID = "extra_task_id"

        fun showMessengerNotification(
            context: Context,
            messageId: String,
            threadId: String = "",
            title: String,
            body: String,
            siteName: String = "",
            docNumber: String = "",
            documentId: String = ""
        ) {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                ?: return

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val channel = NotificationChannel(
                    CHANNEL_ID_MESSENGER,
                    "Wiadomości z Biura (Messenger)",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Pytania, ponaglenia o podpis WZ i wiadomości z Biura PESAM."
                }
                nm.createNotificationChannel(channel)
            }

            val notificationId = documentId.ifBlank { messageId }.hashCode()
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
                putExtra(EXTRA_OPEN_MESSENGER, true)
                putExtra(EXTRA_THREAD_ID, threadId)
                if (documentId.isNotBlank()) {
                    putExtra(EXTRA_DOCUMENT_ID, documentId)
                }
            }
            val pi = PendingIntent.getActivity(
                context,
                notificationId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val contextSuffix = listOfNotNull(
                siteName.takeIf { it.isNotBlank() }?.let { "Budowa: $it" },
                docNumber.takeIf { it.isNotBlank() }?.let { "Dok: $it" }
            ).joinToString(" • ")

            val fullText = if (contextSuffix.isNotBlank()) "$body\n$contextSuffix" else body

            val notification = NotificationCompat.Builder(context, CHANNEL_ID_MESSENGER)
                .setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(fullText))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pi)
                .build()

            try {
                nm.notify(notificationId, notification)
            } catch (sec: SecurityException) {
                Log.w(TAG, "Brak uprawnienia POST_NOTIFICATIONS", sec)
            }
        }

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
