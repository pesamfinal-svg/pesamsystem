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
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Badge
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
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
import java.util.Locale

private data class DocSessionChip(
    val key: String,
    val label: String,
    val count: Int,
    val context: OsMessengerContextDto?
)

private fun categoryLabelPl(code: String?): String = when (code) {
    "MISSING_SIGNATURE" -> "Brakujący podpis WZ"
    "MISSING_SCAN" -> "Brakujące zdjęcie / skan"
    "QTY_ITEMS_CHECK" -> "Ilość / pozycje"
    "PRICE_DISCOUNT_CHECK" -> "Cena / rabat / korekta"
    "SITE_ASSIGNMENT" -> "Przypisanie budowy"
    "GENERAL_NOTE" -> "Organizacyjne"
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

private fun fmtMoney(value: Double, currency: String = "PLN"): String {
    return String.format(Locale("pl", "PL"), "%.2f %s", value, currency.ifBlank { "PLN" })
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
    var selectedContact by remember { mutableStateOf<OsMessengerContactDto?>(null) }
    var selectedDocSessionKey by remember { mutableStateOf("ALL") }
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
                    onUnreadChanged(body.contacts.sumOf { it.unreadCount })
                    if (withUid != null) {
                        selectedContact = body.contacts.firstOrNull { it.uid == withUid }
                    }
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

    fun openDocumentPreview(documentId: String) {
        docDialogOpen = true
        docPreviewLoading = true
        docPreviewError = null
        docPreview = null
        showDisputeInput = false
        disputeComment = ""
        scope.launch {
            try {
                val res = apiService.getMessengerDocument(documentId)
                val body = res.body()
                if (res.isSuccessful && body?.success == true && body.document != null) {
                    docPreview = body.document
                } else {
                    docPreviewError = body?.error ?: "Nie udało się otworzyć dokumentu (${res.code()})."
                }
            } catch (e: Exception) {
                docPreviewError = e.message ?: "Błąd pobierania podglądu dokumentu."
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
                    infoMsg = if (action == "SIGN") {
                        "Dokument został podpisany / zaakceptowany."
                    } else {
                        "Zgłoszono uwagę / odrzucenie dokumentu."
                    }
                    docPreview = null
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

    val activeContact = selectedContact
    val peerMessages = remember(messages, activeContact, currentUserUid) {
        if (activeContact == null || currentUserUid.isBlank()) {
            emptyList()
        } else {
            messages.filter {
                (it.senderUid == currentUserUid && it.recipientUid == activeContact.uid) ||
                    (it.senderUid == activeContact.uid && it.recipientUid == currentUserUid)
            }
        }
    }

    val docSessionChips = remember(peerMessages) {
        val map = LinkedHashMap<String, DocSessionChip>()
        var generalCount = 0
        for (m in peerMessages) {
            val ctx = m.context
            val key = ctx?.documentId?.takeIf { it.isNotBlank() }
                ?: ctx?.documentNumber?.takeIf { it.isNotBlank() }
            if (key == null) {
                generalCount += 1
                continue
            }
            val existing = map[key]
            if (existing != null) {
                map[key] = existing.copy(count = existing.count + 1)
            } else {
                map[key] = DocSessionChip(
                    key = key,
                    label = ctx?.documentNumber?.takeIf { it.isNotBlank() } ?: key,
                    count = 1,
                    context = ctx
                )
            }
        }
        buildList {
            if (map.isNotEmpty()) {
                add(DocSessionChip("ALL", "Wszystkie", peerMessages.size, null))
                addAll(map.values)
                if (generalCount > 0) {
                    add(DocSessionChip("GENERAL", "Ogólne", generalCount, null))
                }
            }
        }
    }

    val activeSessionChip = docSessionChips.firstOrNull { it.key == selectedDocSessionKey }
    val threadMessages = remember(peerMessages, selectedDocSessionKey) {
        when (selectedDocSessionKey) {
            "ALL" -> peerMessages
            "GENERAL" -> peerMessages.filter {
                it.context?.documentId.isNullOrBlank() && it.context?.documentNumber.isNullOrBlank()
            }
            else -> peerMessages.filter {
                val key = it.context?.documentId?.takeIf { s -> s.isNotBlank() }
                    ?: it.context?.documentNumber?.takeIf { s -> s.isNotBlank() }
                key == selectedDocSessionKey
            }
        }
    }

    val listState = rememberLazyListState()
    LaunchedEffect(threadMessages.size, selectedDocSessionKey) {
        if (threadMessages.isNotEmpty()) {
            listState.animateScrollToItem(threadMessages.lastIndex)
        }
    }

    fun sendReply() {
        val target = activeContact ?: return
        val text = draftText.trim()
        if (text.isBlank() || sending) return
        val replyContext = activeSessionChip?.context
        scope.launch {
            sending = true
            errorMsg = null
            try {
                val res = apiService.sendMessengerMessage(
                    OsMessengerSendRequest(
                        recipientUid = target.uid,
                        recipientName = target.displayName,
                        recipientRole = target.roleName,
                        kind = "TEXT",
                        text = text,
                        sendPush = true,
                        linkToKnowledge = false,
                        context = replyContext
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
                        if (activeContact != null) {
                            selectedContact = null
                            selectedDocSessionKey = "ALL"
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
                            text = activeContact?.displayName ?: "Wiadomości z Biura",
                            style = MaterialTheme.typography.titleMedium,
                            color = Slate50,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = activeContact?.roleName ?: "Messenger PESAM",
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate400
                        )
                    }
                },
                actions = {
                    IconButton(onClick = { load(activeContact?.uid) }) {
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

            if (loading && contacts.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = AccentMeldunek)
                }
            } else if (activeContact == null) {
                val sortedContacts = contacts.sortedWith(
                    compareByDescending<OsMessengerContactDto> { it.unreadCount }
                        .thenByDescending { it.lastMessageAtIso.orEmpty() }
                )
                if (sortedContacts.isEmpty()) {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Icon(
                                Icons.Default.ChatBubbleOutline,
                                contentDescription = null,
                                tint = Slate400,
                                modifier = Modifier.size(40.dp)
                            )
                            Spacer(Modifier.height(8.dp))
                            Text("Brak wiadomości.", color = Slate400)
                        }
                    }
                } else {
                    LazyColumn(
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(sortedContacts, key = { it.uid }) { contact ->
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(16.dp))
                                    .clickable {
                                        selectedContact = contact
                                        selectedDocSessionKey = "ALL"
                                        if (contact.unreadCount > 0) {
                                            load(withUid = contact.uid)
                                        }
                                    },
                                shape = RoundedCornerShape(16.dp),
                                color = Slate900,
                                border = BorderStroke(
                                    1.dp,
                                    if (contact.unreadCount > 0) AccentZwrotBez.copy(alpha = 0.7f) else Slate800
                                )
                            ) {
                                Row(
                                    modifier = Modifier.padding(14.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(42.dp)
                                            .clip(CircleShape)
                                            .background(AccentMeldunek.copy(alpha = 0.25f)),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        val initials = contact.displayName
                                            .split(" ")
                                            .filter { it.isNotBlank() }
                                            .take(2)
                                            .joinToString("") { it.first().uppercase() }
                                            .ifBlank { "?" }
                                        Text(initials, color = Slate50, fontWeight = FontWeight.Bold)
                                    }
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = contact.displayName,
                                            style = MaterialTheme.typography.titleSmall,
                                            color = Slate50,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = contact.lastMessagePreview ?: contact.roleName,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = Slate400,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                    if (contact.unreadCount > 0) {
                                        Badge(containerColor = StatusError, contentColor = Slate50) {
                                            Text("${contact.unreadCount}")
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            } else {
                // Zakładki spraw / dokumentów w ramach rozmowy
                if (docSessionChips.isNotEmpty()) {
                    LazyRow(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Slate900)
                            .padding(horizontal = 12.dp, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(docSessionChips, key = { it.key }) { chip ->
                            FilterChip(
                                selected = selectedDocSessionKey == chip.key,
                                onClick = { selectedDocSessionKey = chip.key },
                                label = { Text("${chip.label} (${chip.count})") }
                            )
                        }
                    }
                }

                LazyColumn(
                    state = listState,
                    modifier = Modifier.weight(1f),
                    contentPadding = PaddingValues(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(threadMessages, key = { it.id }) { msg ->
                        val isMine = msg.senderUid == currentUserUid
                        val cat = categoryLabelPl(msg.category)
                        val kind = kindLabelPl(msg.kind)
                        val tag = listOf(kind, cat).filter { it.isNotBlank() }.joinToString(" • ")
                        val docId = msg.context?.documentId?.takeIf { it.isNotBlank() }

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
                                            text = tag.uppercase(),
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
                                    val ctx = msg.context
                                    if (ctx != null && (!ctx.siteName.isNullOrBlank() || !ctx.documentNumber.isNullOrBlank())) {
                                        Spacer(Modifier.height(6.dp))
                                        val ctxLine = listOfNotNull(
                                            ctx.siteName?.takeIf { it.isNotBlank() },
                                            ctx.documentNumber?.takeIf { it.isNotBlank() }
                                        ).joinToString(" • ")
                                        Text(
                                            text = ctxLine,
                                            style = MaterialTheme.typography.labelSmall,
                                            color = Slate300
                                        )
                                    }
                                    if (docId != null) {
                                        Spacer(Modifier.height(8.dp))
                                        OutlinedButton(
                                            onClick = { openDocumentPreview(docId) },
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                                            border = BorderStroke(
                                                1.dp,
                                                if (isMine) Slate100.copy(alpha = 0.7f) else AccentResztki
                                            )
                                        ) {
                                            Icon(
                                                Icons.Default.Description,
                                                contentDescription = null,
                                                tint = if (isMine) Slate50 else AccentResztki,
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.size(6.dp))
                                            Text(
                                                text = "Otwórz dokument / Podpisz",
                                                style = MaterialTheme.typography.labelSmall,
                                                color = if (isMine) Slate50 else AccentResztki
                                            )
                                        }
                                    }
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
                            val hint = activeSessionChip?.context?.documentNumber
                            Text(
                                if (!hint.isNullOrBlank()) "Odpisz w sprawie $hint..." else "Odpisz...",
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
                    if (docPreviewLoading) {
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
