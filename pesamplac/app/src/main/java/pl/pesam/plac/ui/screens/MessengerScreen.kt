package pl.pesam.plac.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.launch
import pl.pesam.plac.data.remote.AcceptanceActionRequest
import pl.pesam.plac.data.remote.OsMessengerContactDto
import pl.pesam.plac.data.remote.OsMessengerContextDto
import pl.pesam.plac.data.remote.OsMessengerDocPreviewDto
import pl.pesam.plac.data.remote.OsMessengerMessageDto
import pl.pesam.plac.data.remote.OsMessengerSendRequest
import pl.pesam.plac.data.remote.PesamApiService
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.theme.AccentMeldunek
import pl.pesam.plac.ui.theme.AccentResztki
import pl.pesam.plac.ui.theme.AccentZamowienia
import pl.pesam.plac.ui.theme.AccentZwrotBez
import pl.pesam.plac.ui.theme.Slate100
import pl.pesam.plac.ui.theme.Slate300
import pl.pesam.plac.ui.theme.Slate400
import pl.pesam.plac.ui.theme.Slate50
import pl.pesam.plac.ui.theme.Slate700
import pl.pesam.plac.ui.theme.Slate800
import pl.pesam.plac.ui.theme.Slate900
import pl.pesam.plac.ui.theme.Slate950
import pl.pesam.plac.ui.theme.StatusError
import pl.pesam.plac.ui.theme.StatusOnline
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

private val StatusPendingText = Color(0xFFFCA5A5)
private val StatusApprovedText = Color(0xFF6EE7B7)

private enum class MessengerThreadFilter(val label: String) {
    ALL("Wszystkie Sprawy"),
    NEEDS_SIGNATURE("⚠️ Wymagają Podpisu"),
    APPROVED("✅ Zatwierdzone"),
    GENERAL("💬 Sprawy Ogólne")
}

private enum class ThreadDocStatus {
    PENDING_SIGNATURE,
    APPROVED,
    GENERAL
}

private data class MessengerCaseThread(
    val key: String,
    val isGeneral: Boolean,
    val title: String,
    val subtitle: String,
    val status: ThreadDocStatus,
    val categoryLabel: String,
    val lastMessageSenderLabel: String,
    val lastMessageText: String,
    val lastMessageAtIso: String,
    val unreadCount: Int,
    val peerUid: String,
    val peerName: String,
    val peerRole: String,
    val context: OsMessengerContextDto?,
    val documentId: String?,
    val messages: List<OsMessengerMessageDto>
)

private fun categoryLabelPl(code: String?): String = when (code) {
    "MISSING_SIGNATURE" -> "Brakujący podpis WZ"
    "MISSING_SCAN" -> "Brakujące zdjęcie / skan"
    "QTY_ITEMS_CHECK" -> "Weryfikacja ilości / pozycji"
    "PRICE_DISCOUNT_CHECK" -> "Weryfikacja cen / rabatu"
    "SITE_ASSIGNMENT" -> "Przypisanie budowy"
    "GENERAL_NOTE" -> "Sprawa organizacyjna"
    else -> ""
}

private fun kindLabelPl(kind: String): String = when (kind) {
    "SIGN_REMINDER" -> "Ponaglenie o podpis"
    "DOC_QUESTION" -> "Pytanie o dokument"
    "VOICE_NOTE" -> "Notatka głosowa"
    "SYSTEM_ACTION" -> "System"
    else -> ""
}

private fun shortTime(iso: String): String {
    if (iso.length < 16) return iso
    val mmdd = "${iso.substring(8, 10)}.${iso.substring(5, 7)}"
    val hhmm = iso.substring(11, 16)
    return "$mmdd, $hhmm"
}

private fun shortCardTime(iso: String): String {
    if (iso.length < 16) return iso
    val todayPrefix = rememberTodayIsoPrefix()
    return if (iso.startsWith(todayPrefix)) {
        iso.substring(11, 16)
    } else {
        "${iso.substring(8, 10)}.${iso.substring(5, 7)}"
    }
}

private fun rememberTodayIsoPrefix(): String {
    return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
}

private fun fmtMoney(value: Double, currency: String = "PLN"): String {
    return String.format(Locale("pl", "PL"), "%.2f %s", value, currency.ifBlank { "PLN" })
}

private fun resolveDocKey(ctx: OsMessengerContextDto?): String? {
    if (ctx == null) return null
    return ctx.documentId?.takeIf { it.isNotBlank() }
        ?: ctx.documentNumber?.takeIf { it.isNotBlank() }
}

private fun inferStatusFromMessages(
    isGeneral: Boolean,
    threadMessages: List<OsMessengerMessageDto>
): ThreadDocStatus {
    if (isGeneral) return ThreadDocStatus.GENERAL

    var latestSignActionIdx = -1
    var latestSignReminderIdx = -1
    var hasMissingSignatureCategory = false

    threadMessages.forEachIndexed { idx, msg ->
        if (msg.category == "MISSING_SIGNATURE") {
            hasMissingSignatureCategory = true
        }
        if (msg.kind == "SIGN_REMINDER") {
            latestSignReminderIdx = idx
        }
        if (msg.kind == "SYSTEM_ACTION") {
            val lower = msg.text.lowercase(Locale("pl", "PL"))
            if (lower.contains("podpis") || lower.contains("zatwierdz") || lower.contains("zaakcept")) {
                latestSignActionIdx = idx
            }
        }
    }

    return when {
        latestSignActionIdx > latestSignReminderIdx && latestSignActionIdx >= 0 -> ThreadDocStatus.APPROVED
        latestSignReminderIdx >= 0 || hasMissingSignatureCategory -> ThreadDocStatus.PENDING_SIGNATURE
        else -> ThreadDocStatus.PENDING_SIGNATURE
    }
}

private fun buildCaseThreads(
    messages: List<OsMessengerMessageDto>,
    contacts: List<OsMessengerContactDto>,
    currentUserUid: String,
    docMetaMap: Map<String, OsMessengerDocPreviewDto>,
    readThreadKeys: Set<String>
): List<MessengerCaseThread> {
    if (currentUserUid.isBlank()) return emptyList()

    val contactsByUid = contacts.associateBy { it.uid }
    val grouped = LinkedHashMap<String, MutableList<OsMessengerMessageDto>>()

    for (msg in messages) {
        if (msg.senderUid != currentUserUid && msg.recipientUid != currentUserUid) continue
        val peerUid = if (msg.senderUid == currentUserUid) msg.recipientUid else msg.senderUid
        val docKey = resolveDocKey(msg.context)
        val groupKey = docKey ?: "GENERAL:$peerUid"
        grouped.getOrPut(groupKey) { mutableListOf() }.add(msg)
    }

    val threads = grouped.map { (groupKey, threadMsgs) ->
        val sortedMsgs = threadMsgs.sortedBy { it.createdAtIso }
        val lastMsg = sortedMsgs.last()
        val isGeneral = groupKey.startsWith("GENERAL:")
        val peerUid = if (lastMsg.senderUid == currentUserUid) lastMsg.recipientUid else lastMsg.senderUid
        val peerContact = contactsByUid[peerUid]
        val peerName = peerContact?.displayName?.takeIf { it.isNotBlank() }
            ?: if (lastMsg.senderUid == currentUserUid) lastMsg.recipientName else lastMsg.senderName
        val peerRole = peerContact?.roleName?.takeIf { it.isNotBlank() } ?: "Biuro"

        val contextWithDoc = sortedMsgs.lastOrNull {
            !it.context?.documentId.isNullOrBlank() || !it.context?.documentNumber.isNullOrBlank()
        }?.context ?: lastMsg.context

        val documentId = contextWithDoc?.documentId?.takeIf { it.isNotBlank() }
        val docMeta = documentId?.let { docMetaMap[it] }

        val title = if (isGeneral) {
            if (peerName.contains("biuro", ignoreCase = true) || peerRole.contains("biuro", ignoreCase = true)) {
                "Biuro — Sprawy Ogólne"
            } else {
                "$peerName — Sprawy Ogólne"
            }
        } else {
            contextWithDoc?.documentNumber?.takeIf { it.isNotBlank() }
                ?: docMeta?.docNumber?.takeIf { it.isNotBlank() }
                ?: groupKey
        }

        val subtitle = if (isGeneral) {
            listOf(peerName, peerRole)
                .filter { it.isNotBlank() }
                .distinct()
                .joinToString(" • ")
                .ifBlank { "Komunikacja ogólna" }
        } else {
            val sitePart = docMeta?.siteName?.takeIf { it.isNotBlank() }
                ?: contextWithDoc?.siteName?.takeIf { it.isNotBlank() }
            val supplierPart = docMeta?.supplierName?.takeIf { it.isNotBlank() }
            val firstItemPart = docMeta?.items?.firstOrNull()?.name?.takeIf { it.isNotBlank() }
            val docTypePart = docMeta?.docType?.takeIf { it.isNotBlank() }
                ?: contextWithDoc?.documentType?.takeIf { it.isNotBlank() }

            listOfNotNull(sitePart, supplierPart ?: firstItemPart ?: docTypePart)
                .distinct()
                .joinToString(" • ")
                .ifBlank { peerName.ifBlank { "Dokument" } }
        }

        val status = when {
            isGeneral -> ThreadDocStatus.GENERAL
            docMeta != null -> if (docMeta.isSigned) ThreadDocStatus.APPROVED else ThreadDocStatus.PENDING_SIGNATURE
            else -> inferStatusFromMessages(isGeneral = false, threadMessages = sortedMsgs)
        }

        val categoryLabel = sortedMsgs
            .asReversed()
            .firstNotNullOfOrNull { m ->
                categoryLabelPl(m.category).takeIf { it.isNotBlank() }
                    ?: if (m.kind == "SIGN_REMINDER") "Brakujący podpis WZ" else null
            }
            .orEmpty()

        val lastSenderLabel = when {
            lastMsg.senderUid == currentUserUid -> "Kierownik"
            peerRole.contains("biuro", ignoreCase = true) || lastMsg.senderName.contains("biuro", ignoreCase = true) -> "Biuro"
            else -> lastMsg.senderName.substringBefore(" ").ifBlank { "Biuro" }
        }

        val unreadCount = if (readThreadKeys.contains(groupKey)) {
            0
        } else {
            sortedMsgs.count { it.recipientUid == currentUserUid && it.readAtIso.isNullOrBlank() }
        }

        MessengerCaseThread(
            key = groupKey,
            isGeneral = isGeneral,
            title = title,
            subtitle = subtitle,
            status = status,
            categoryLabel = categoryLabel,
            lastMessageSenderLabel = lastSenderLabel,
            lastMessageText = lastMsg.text.replace("\n", " ").trim(),
            lastMessageAtIso = lastMsg.createdAtIso,
            unreadCount = unreadCount,
            peerUid = peerUid,
            peerName = peerName,
            peerRole = peerRole,
            context = if (isGeneral) null else contextWithDoc,
            documentId = documentId,
            messages = sortedMsgs
        )
    }

    return threads.sortedWith(
        compareByDescending<MessengerCaseThread> { it.unreadCount > 0 }
            .thenByDescending { it.status == ThreadDocStatus.PENDING_SIGNATURE }
            .thenByDescending { it.lastMessageAtIso }
    )
}

@Composable
private fun StatusPill(status: ThreadDocStatus) {
    when (status) {
        ThreadDocStatus.PENDING_SIGNATURE -> {
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = StatusError.copy(alpha = 0.16f),
                border = BorderStroke(1.dp, StatusError.copy(alpha = 0.5f))
            ) {
                Text(
                    text = "OCZEKUJE NA PODPIS",
                    color = StatusPendingText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.4.sp,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
        ThreadDocStatus.APPROVED -> {
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = StatusOnline.copy(alpha = 0.16f),
                border = BorderStroke(1.dp, StatusOnline.copy(alpha = 0.45f))
            ) {
                Text(
                    text = "ZATWIERDZONO",
                    color = StatusApprovedText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.4.sp,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
        ThreadDocStatus.GENERAL -> Unit
    }
}

@Composable
private fun CaseThreadCard(
    thread: MessengerCaseThread,
    onClick: () -> Unit
) {
    val isPending = thread.status == ThreadDocStatus.PENDING_SIGNATURE
    val isApproved = thread.status == ThreadDocStatus.APPROVED

    val borderColor = when {
        isPending && thread.unreadCount > 0 -> StatusError.copy(alpha = 0.85f)
        isPending -> StatusError.copy(alpha = 0.55f)
        isApproved && thread.unreadCount > 0 -> StatusOnline.copy(alpha = 0.7f)
        thread.unreadCount > 0 -> AccentZwrotBez.copy(alpha = 0.7f)
        else -> Slate800
    }

    val iconTint = when (thread.status) {
        ThreadDocStatus.PENDING_SIGNATURE -> StatusError
        ThreadDocStatus.APPROVED -> StatusOnline
        ThreadDocStatus.GENERAL -> AccentZamowienia
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = Slate900,
        border = BorderStroke(if (isPending) 1.2.dp else 1.dp, borderColor)
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            // Wiersz 1: Ikona dokumentu + Numer / tytuł + Czas
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Icon(
                    imageVector = if (thread.isGeneral) {
                        Icons.Default.ChatBubbleOutline
                    } else {
                        Icons.Default.Description
                    },
                    contentDescription = null,
                    tint = iconTint,
                    modifier = Modifier.size(20.dp)
                )
                Text(
                    text = thread.title,
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                    color = Slate50,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = shortCardTime(thread.lastMessageAtIso),
                    style = MaterialTheme.typography.labelSmall,
                    color = Slate400
                )
            }

            Spacer(Modifier.height(4.dp))

            // Wiersz 2: Podtytuł (Budowa • Dostawca / Towar)
            Text(
                text = thread.subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = Slate400,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            // Wiersz 3: Pill statusu + Pill kategorii
            if (thread.status != ThreadDocStatus.GENERAL || thread.categoryLabel.isNotBlank()) {
                Spacer(Modifier.height(10.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    StatusPill(thread.status)
                    if (thread.categoryLabel.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(6.dp),
                            color = Slate800,
                            border = BorderStroke(1.dp, Slate700.copy(alpha = 0.6f))
                        ) {
                            Text(
                                text = thread.categoryLabel,
                                color = Slate300,
                                fontSize = 11.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(12.dp))
            HorizontalDivider(color = Slate800)
            Spacer(Modifier.height(10.dp))

            // Wiersz 4: Ostatnia wiadomość + Badge nieprzeczytanych
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = "${thread.lastMessageSenderLabel}: ${thread.lastMessageText}",
                    style = MaterialTheme.typography.bodySmall,
                    fontWeight = if (thread.unreadCount > 0) FontWeight.SemiBold else FontWeight.Normal,
                    color = if (thread.unreadCount > 0) Slate50 else Slate300,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                if (thread.unreadCount > 0) {
                    Badge(
                        containerColor = StatusError,
                        contentColor = Slate50,
                        modifier = Modifier.size(22.dp)
                    ) {
                        Text(
                            text = "${thread.unreadCount}",
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun DocumentStickyHeader(
    thread: MessengerCaseThread,
    docMeta: OsMessengerDocPreviewDto?,
    onOpenDocument: (String) -> Unit
) {
    val docId = thread.documentId ?: return
    val isSigned = thread.status == ThreadDocStatus.APPROVED

    Surface(
        modifier = Modifier.fillMaxWidth(),
        color = Slate900,
        tonalElevation = 2.dp
    ) {
        Column {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    StatusPill(thread.status)
                    val metaLine = buildList {
                        if (docMeta != null && docMeta.totalGross > 0.0) {
                            add("Brutto: ${fmtMoney(docMeta.totalGross, docMeta.currency)}")
                        }
                        if (thread.categoryLabel.isNotBlank()) {
                            add(thread.categoryLabel)
                        }
                    }.joinToString(" • ")
                    if (metaLine.isNotBlank()) {
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = metaLine,
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate300,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (isSigned) {
                    OutlinedButton(
                        onClick = { onOpenDocument(docId) },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        border = BorderStroke(1.dp, StatusOnline.copy(alpha = 0.6f))
                    ) {
                        Icon(
                            Icons.Default.CheckCircle,
                            contentDescription = null,
                            tint = StatusOnline,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.size(6.dp))
                        Text(
                            text = "Podgląd",
                            style = MaterialTheme.typography.labelSmall,
                            color = StatusApprovedText
                        )
                    }
                } else {
                    Button(
                        onClick = { onOpenDocument(docId) },
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = AccentResztki,
                            contentColor = Slate950
                        )
                    ) {
                        Icon(
                            Icons.Default.Description,
                            contentDescription = null,
                            modifier = Modifier.size(16.dp)
                        )
                        Spacer(Modifier.size(6.dp))
                        Text(
                            text = "Podgląd / Akceptuj",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
            HorizontalDivider(color = Slate800)
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MessengerScreen(
    apiService: PesamApiService,
    serverUrl: String,
    isOnline: Boolean,
    onUnreadChanged: (Int) -> Unit = {},
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var sending by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var infoMsg by remember { mutableStateOf<String?>(null) }
    var currentUserUid by remember { mutableStateOf("") }
    var contacts by remember { mutableStateOf<List<OsMessengerContactDto>>(emptyList()) }
    var messages by remember { mutableStateOf<List<OsMessengerMessageDto>>(emptyList()) }
    var docMetaMap by remember { mutableStateOf<Map<String, OsMessengerDocPreviewDto>>(emptyMap()) }
    var readThreadKeys by remember { mutableStateOf<Set<String>>(emptySet()) }

    var selectedFilter by remember { mutableStateOf(MessengerThreadFilter.ALL) }
    var selectedThreadKey by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }

    // Document preview & sign dialog state
    var docPreviewLoading by remember { mutableStateOf(false) }
    var docPreviewError by remember { mutableStateOf<String?>(null) }
    var docPreview by remember { mutableStateOf<OsMessengerDocPreviewDto?>(null) }
    var docDialogOpen by remember { mutableStateOf(false) }
    var docActionBusy by remember { mutableStateOf(false) }
    var disputeComment by remember { mutableStateOf("") }
    var showDisputeInput by remember { mutableStateOf(false) }

    fun load(withUid: String? = null) {
        scope.launch {
            loading = true
            errorMsg = null
            try {
                val res = apiService.getMessengerMessages(withUid = withUid)
                val body = res.body()
                if (res.isSuccessful && body?.success == true) {
                    currentUserUid = body.currentUserUid
                    contacts = body.contacts
                    messages = body.messages
                } else {
                    errorMsg = body?.error ?: "Nie udało się pobrać wiadomości (${res.code()})."
                }
            } catch (e: Exception) {
                errorMsg = e.message ?: "Brak połączenia z serwerem."
            } finally {
                loading = false
            }
        }
    }

    // Dociąganie metadanych i realnego statusu podpisu dla dokumentów występujących w wiadomościach
    val uniqueDocIds = remember(messages) {
        messages
            .mapNotNull { it.context?.documentId?.takeIf { id -> id.isNotBlank() } }
            .distinct()
            .take(25)
    }

    LaunchedEffect(uniqueDocIds, isOnline) {
        if (!isOnline || uniqueDocIds.isEmpty()) return@LaunchedEffect
        val missing = uniqueDocIds.filter { !docMetaMap.containsKey(it) }
        if (missing.isEmpty()) return@LaunchedEffect

        val fetched = LinkedHashMap<String, OsMessengerDocPreviewDto>(docMetaMap)
        for (docId in missing) {
            try {
                val res = apiService.getMessengerDocument(docId)
                val doc = res.body()?.document
                if (res.isSuccessful && res.body()?.success == true && doc != null) {
                    fetched[docId] = doc
                }
            } catch (_: Exception) {
                // Zachowujemy heurystyczny stan z wiadomości
            }
        }
        docMetaMap = fetched
    }

    fun openDocumentPreview(documentId: String) {
        docDialogOpen = true
        docPreviewLoading = true
        docPreviewError = null
        docPreview = docMetaMap[documentId]
        showDisputeInput = false
        disputeComment = ""
        scope.launch {
            try {
                val res = apiService.getMessengerDocument(documentId)
                val body = res.body()
                if (res.isSuccessful && body?.success == true && body.document != null) {
                    docPreview = body.document
                    docMetaMap = docMetaMap + (documentId to body.document)
                } else if (docPreview == null) {
                    docPreviewError = body?.error ?: "Nie udało się otworzyć dokumentu (${res.code()})."
                }
            } catch (e: Exception) {
                if (docPreview == null) {
                    docPreviewError = e.message ?: "Błąd pobierania podglądu dokumentu."
                }
            } finally {
                docPreviewLoading = false
            }
        }
    }

    fun submitAcceptance(action: String, docId: String, comment: String? = null) {
        scope.launch {
            docActionBusy = true
            docPreviewError = null
            try {
                val res = apiService.submitDocumentAcceptance(
                    AcceptanceActionRequest(
                        action = action,
                        collectionType = "FINTABLE_DOC",
                        docId = docId,
                        comment = comment?.takeIf { it.isNotBlank() }
                    )
                )
                val body = res.body()
                if (res.isSuccessful && body?.success == true) {
                    docDialogOpen = false
                    if (action == "SIGN") {
                        infoMsg = "Dokument został podpisany / zaakceptowany."
                        docMetaMap[docId]?.let { existing ->
                            docMetaMap = docMetaMap + (
                                docId to existing.copy(
                                    isSigned = true,
                                    signatureStatus = "PODPISANY"
                                )
                            )
                        }
                    } else {
                        infoMsg = "Zgłoszono uwagę / odrzucenie dokumentu."
                    }
                    docPreview = null
                    load()
                } else {
                    docPreviewError = body?.error ?: "Nie udało się zapisać decyzji (${res.code()})."
                }
            } catch (e: Exception) {
                docPreviewError = e.message ?: "Błąd zapisu decyzji."
            } finally {
                docActionBusy = false
            }
        }
    }

    LaunchedEffect(Unit) {
        load()
    }

    val allThreads = remember(messages, contacts, currentUserUid, docMetaMap, readThreadKeys) {
        buildCaseThreads(
            messages = messages,
            contacts = contacts,
            currentUserUid = currentUserUid,
            docMetaMap = docMetaMap,
            readThreadKeys = readThreadKeys
        )
    }

    LaunchedEffect(allThreads) {
        onUnreadChanged(allThreads.sumOf { it.unreadCount })
    }

    val countAll = allThreads.size
    val countPending = remember(allThreads) { allThreads.count { it.status == ThreadDocStatus.PENDING_SIGNATURE } }
    val countApproved = remember(allThreads) { allThreads.count { it.status == ThreadDocStatus.APPROVED } }
    val countGeneral = remember(allThreads) { allThreads.count { it.isGeneral } }

    val filteredThreads = remember(allThreads, selectedFilter) {
        when (selectedFilter) {
            MessengerThreadFilter.ALL -> allThreads
            MessengerThreadFilter.NEEDS_SIGNATURE -> allThreads.filter { it.status == ThreadDocStatus.PENDING_SIGNATURE }
            MessengerThreadFilter.APPROVED -> allThreads.filter { it.status == ThreadDocStatus.APPROVED }
            MessengerThreadFilter.GENERAL -> allThreads.filter { it.isGeneral }
        }
    }

    val activeThread = remember(allThreads, selectedThreadKey) {
        selectedThreadKey?.let { key -> allThreads.firstOrNull { it.key == key } }
    }

    val listState = rememberLazyListState()
    LaunchedEffect(activeThread?.key, activeThread?.messages?.size) {
        val count = activeThread?.messages?.size ?: 0
        if (count > 0) {
            listState.animateScrollToItem(count - 1)
        }
    }

    fun openThread(thread: MessengerCaseThread) {
        selectedThreadKey = thread.key
        if (thread.unreadCount > 0) {
            readThreadKeys = readThreadKeys + thread.key
            val otherUnreadForSamePeer = allThreads.any {
                it.key != thread.key && it.peerUid == thread.peerUid && it.unreadCount > 0
            }
            if (!otherUnreadForSamePeer) {
                scope.launch {
                    try {
                        apiService.getMessengerMessages(withUid = thread.peerUid)
                    } catch (_: Exception) {
                        // Lokalnie już oznaczone jako przeczytane
                    }
                }
            }
        }
    }

    fun sendReply() {
        val thread = activeThread ?: return
        val text = draftText.trim()
        if (text.isBlank() || sending) return
        scope.launch {
            sending = true
            errorMsg = null
            try {
                val res = apiService.sendMessengerMessage(
                    OsMessengerSendRequest(
                        recipientUid = thread.peerUid,
                        recipientName = thread.peerName,
                        recipientRole = thread.peerRole,
                        kind = "TEXT",
                        text = text,
                        sendPush = true,
                        linkToKnowledge = false,
                        context = thread.context
                    )
                )
                val body = res.body()
                val sent = body?.message
                if (res.isSuccessful && body?.success == true && sent != null) {
                    messages = messages + sent
                    draftText = ""
                } else {
                    errorMsg = body?.error ?: "Nie udało się wysłać wiadomości (${res.code()})."
                }
            } catch (e: Exception) {
                errorMsg = e.message ?: "Błąd wysyłania wiadomości."
            } finally {
                sending = false
            }
        }
    }

    Scaffold(
        containerColor = Slate950,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Slate900),
                navigationIcon = {
                    IconButton(onClick = {
                        if (activeThread != null) {
                            selectedThreadKey = null
                        } else {
                            onBack()
                        }
                    }) {
                        Icon(
                            Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Wróć",
                            tint = Slate100
                        )
                    }
                },
                title = {
                    Column {
                        Text(
                            text = activeThread?.title ?: "Wątki Dokumentów & Biuro",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Slate50,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = activeThread?.subtitle ?: "PESAM PLAC • Sprawy rozbite per WZ/FV",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate400,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { load() }) {
                        Icon(Icons.Default.Refresh, contentDescription = "Odśwież", tint = Slate100)
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            if (!isOnline) {
                Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    PesamBanner(message = "Brak internetu — wyświetlam ostatnio pobrane dane.", isError = true)
                }
            }
            if (!infoMsg.isNullOrBlank()) {
                Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    PesamBanner(message = infoMsg.orEmpty(), onDismiss = { infoMsg = null })
                }
            }
            if (!errorMsg.isNullOrBlank()) {
                Box(modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp)) {
                    PesamBanner(message = errorMsg.orEmpty(), isError = true, onDismiss = { errorMsg = null })
                }
            }

            if (loading && messages.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = AccentMeldunek)
                }
            } else if (activeThread == null) {
                // Pasek filtrowania spraw (FilterChips)
                LazyRow(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Slate900)
                        .padding(vertical = 10.dp),
                    contentPadding = PaddingValues(horizontal = 16.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val chips = listOf(
                        MessengerThreadFilter.ALL to countAll,
                        MessengerThreadFilter.NEEDS_SIGNATURE to countPending,
                        MessengerThreadFilter.APPROVED to countApproved,
                        MessengerThreadFilter.GENERAL to countGeneral
                    )
                    items(chips, key = { it.first.name }) { (filter, count) ->
                        val selected = selectedFilter == filter
                        FilterChip(
                            selected = selected,
                            onClick = { selectedFilter = filter },
                            label = {
                                Text(
                                    text = "${filter.label} ($count)",
                                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                                    maxLines = 1
                                )
                            },
                            colors = FilterChipDefaults.filterChipColors(
                                containerColor = Slate950,
                                labelColor = Slate400,
                                selectedContainerColor = Slate100,
                                selectedLabelColor = Slate950
                            ),
                            border = FilterChipDefaults.filterChipBorder(
                                enabled = true,
                                selected = selected,
                                borderColor = Slate700,
                                selectedBorderColor = Slate100
                            ),
                            shape = RoundedCornerShape(10.dp)
                        )
                    }
                }
                HorizontalDivider(color = Slate800)

                if (filteredThreads.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            modifier = Modifier.padding(24.dp)
                        ) {
                            Icon(
                                Icons.Default.ChatBubbleOutline,
                                contentDescription = null,
                                tint = Slate400,
                                modifier = Modifier.size(40.dp)
                            )
                            Spacer(Modifier.height(8.dp))
                            Text(
                                text = when (selectedFilter) {
                                    MessengerThreadFilter.ALL -> "Brak wątków dokumentów i wiadomości."
                                    MessengerThreadFilter.NEEDS_SIGNATURE -> "Brak dokumentów oczekujących na podpis."
                                    MessengerThreadFilter.APPROVED -> "Brak zatwierdzonych dokumentów w wiadomościach."
                                    MessengerThreadFilter.GENERAL -> "Brak ogólnych wątków z biurem."
                                },
                                color = Slate400,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(filteredThreads, key = { it.key }) { thread ->
                            CaseThreadCard(
                                thread = thread,
                                onClick = { openThread(thread) }
                            )
                        }
                    }
                }
            } else {
                // Przyklejony nagłówek dokumentu z akcją podglądu / podpisu
                if (!activeThread.isGeneral && activeThread.documentId != null) {
                    DocumentStickyHeader(
                        thread = activeThread,
                        docMeta = docMetaMap[activeThread.documentId],
                        onOpenDocument = { openDocumentPreview(it) }
                    )
                }

                LazyColumn(
                    state = listState,
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(activeThread.messages, key = { it.id }) { msg ->
                        val isMine = msg.senderUid == currentUserUid
                        val cat = categoryLabelPl(msg.category)
                        val kind = kindLabelPl(msg.kind)
                        val tag = listOf(kind, cat).filter { it.isNotBlank() }.joinToString(" • ")

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = if (isMine) Arrangement.End else Arrangement.Start
                        ) {
                            Surface(
                                modifier = Modifier.widthIn(max = 310.dp),
                                shape = RoundedCornerShape(16.dp),
                                color = if (isMine) AccentMeldunek else Slate900,
                                border = if (isMine) null else BorderStroke(1.dp, Slate700)
                            ) {
                                Column(modifier = Modifier.padding(12.dp)) {
                                    if (tag.isNotBlank()) {
                                        Text(
                                            text = tag.uppercase(Locale("pl", "PL")),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (isMine) Slate100 else AccentZwrotBez,
                                            fontWeight = FontWeight.Bold
                                        )
                                        Spacer(Modifier.height(4.dp))
                                    }
                                    Text(
                                        text = msg.text,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = Slate50
                                    )
                                    Spacer(Modifier.height(4.dp))
                                    Text(
                                        text = shortTime(msg.createdAtIso),
                                        style = MaterialTheme.typography.labelSmall,
                                        color = if (isMine) Slate100.copy(alpha = 0.75f) else Slate400
                                    )
                                }
                            }
                        }
                    }
                }

                // Pole odpowiedzi przypięte wyłącznie do tego wątku sprawy
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Slate900)
                        .padding(12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = draftText,
                        onValueChange = { draftText = it },
                        modifier = Modifier.weight(1f),
                        placeholder = {
                            Text(
                                if (!activeThread.isGeneral) {
                                    "Odpisz w sprawie ${activeThread.title}..."
                                } else {
                                    "Odpisz do biura..."
                                },
                                color = Slate400
                            )
                        },
                        maxLines = 3,
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Slate50,
                            unfocusedTextColor = Slate50,
                            focusedBorderColor = AccentMeldunek,
                            unfocusedBorderColor = Slate700
                        )
                    )
                    IconButton(
                        enabled = !sending && draftText.trim().isNotBlank() && isOnline,
                        onClick = { sendReply() }
                    ) {
                        if (sending) {
                            CircularProgressIndicator(modifier = Modifier.size(20.dp), color = AccentMeldunek)
                        } else {
                            Icon(
                                Icons.AutoMirrored.Filled.Send,
                                contentDescription = "Wyślij",
                                tint = if (draftText.trim().isNotBlank()) AccentMeldunek else Slate400
                            )
                        }
                    }
                }
            }
        }
    }

    if (docDialogOpen) {
        val doc = docPreview
        AlertDialog(
            onDismissRequest = { if (!docActionBusy) docDialogOpen = false },
            containerColor = Slate900,
            title = {
                Text(
                    text = doc?.let { "${it.docType} ${it.docNumber}" } ?: "Podgląd dokumentu",
                    color = Slate50
                )
            },
            text = {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(max = 420.dp)
                        .verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    if (docPreviewLoading && doc == null) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(24.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(color = AccentMeldunek)
                        }
                    } else if (!docPreviewError.isNullOrBlank()) {
                        Text(docPreviewError.orEmpty(), color = StatusError)
                    } else if (doc != null) {
                        Text(
                            text = if (doc.isSigned) {
                                "Status: PODPISANY${if (doc.signedBy.isNotBlank()) " (${doc.signedBy})" else ""}"
                            } else {
                                "Status: OCZEKUJE NA PODPIS"
                            },
                            color = if (doc.isSigned) StatusOnline else AccentZwrotBez,
                            fontWeight = FontWeight.Bold
                        )
                        if (doc.supplierName.isNotBlank()) {
                            Text("Dostawca: ${doc.supplierName}", color = Slate100, style = MaterialTheme.typography.bodySmall)
                        }
                        if (doc.siteName.isNotBlank()) {
                            Text("Budowa: ${doc.siteName}", color = Slate300, style = MaterialTheme.typography.bodySmall)
                        }
                        if (doc.issueDate.isNotBlank()) {
                            Text("Data: ${doc.issueDate}", color = Slate300, style = MaterialTheme.typography.bodySmall)
                        }
                        HorizontalDivider(color = Slate700)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Netto: ${fmtMoney(doc.totalNet, doc.currency)}", color = Slate100, style = MaterialTheme.typography.bodySmall)
                            Text("Brutto: ${fmtMoney(doc.totalGross, doc.currency)}", color = Slate50, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.bodySmall)
                        }
                        if (doc.items.isNotEmpty()) {
                            HorizontalDivider(color = Slate700)
                            Text("Pozycje (${doc.items.size}):", color = Slate300, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
                            doc.items.forEach { item ->
                                Surface(
                                    modifier = Modifier.fillMaxWidth(),
                                    shape = RoundedCornerShape(10.dp),
                                    color = Slate950,
                                    border = BorderStroke(1.dp, Slate800)
                                ) {
                                    Column(modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp)) {
                                        Text(
                                            text = "${item.lp}. ${item.name}",
                                            color = Slate50,
                                            fontWeight = FontWeight.SemiBold,
                                            style = MaterialTheme.typography.bodySmall
                                        )
                                        Spacer(Modifier.height(2.dp))
                                        Text(
                                            text = buildString {
                                                append("Ilość: ${item.quantity} ${item.unit}")
                                                if (item.unitPriceNet > 0) {
                                                    append("  •  Cena: ${fmtMoney(item.unitPriceNet, doc.currency)}")
                                                }
                                                if (item.totalNet > 0) {
                                                    append("  •  Wartość: ${fmtMoney(item.totalNet, doc.currency)}")
                                                }
                                            },
                                            color = Slate300,
                                            style = MaterialTheme.typography.labelSmall
                                        )
                                    }
                                }
                            }
                        } else {
                            Text(
                                "Brak odczytanych pozycji na tym dokumencie.",
                                color = Slate400,
                                style = MaterialTheme.typography.bodySmall
                            )
                        }
                        if (showDisputeInput) {
                            OutlinedTextField(
                                value = disputeComment,
                                onValueChange = { disputeComment = it },
                                label = { Text("Powód / uwaga", color = Slate400) },
                                modifier = Modifier.fillMaxWidth(),
                                colors = OutlinedTextFieldDefaults.colors(
                                    focusedTextColor = Slate50,
                                    unfocusedTextColor = Slate50,
                                    focusedBorderColor = StatusError,
                                    unfocusedBorderColor = Slate700
                                )
                            )
                        }
                    }
                }
            },
            confirmButton = {
                if (doc != null && !doc.isSigned) {
                    if (showDisputeInput) {
                        Button(
                            enabled = !docActionBusy && disputeComment.trim().isNotBlank(),
                            colors = ButtonDefaults.buttonColors(containerColor = StatusError),
                            onClick = { submitAcceptance("DISPUTE", doc.documentId, disputeComment.trim()) }
                        ) {
                            Text(if (docActionBusy) "Zapisuję..." else "Wyślij uwagę")
                        }
                    } else {
                        Button(
                            enabled = !docActionBusy,
                            colors = ButtonDefaults.buttonColors(containerColor = StatusOnline),
                            onClick = { submitAcceptance("SIGN", doc.documentId) }
                        ) {
                            Text(if (docActionBusy) "Podpisuję..." else "Podpisz / Akceptuj")
                        }
                    }
                }
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (doc != null && !doc.isSigned && !showDisputeInput) {
                        TextButton(
                            enabled = !docActionBusy,
                            onClick = { showDisputeInput = true }
                        ) {
                            Text("Odrzuć / Uwaga", color = StatusError)
                        }
                    }
                    TextButton(
                        enabled = !docActionBusy,
                        onClick = { docDialogOpen = false }
                    ) {
                        Text("Zamknij", color = Slate300)
                    }
                }
            }
        )
    }
}
