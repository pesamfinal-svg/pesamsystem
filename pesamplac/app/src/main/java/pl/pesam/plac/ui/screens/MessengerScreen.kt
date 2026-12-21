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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Badge
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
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
import pl.pesam.plac.data.remote.OsMessengerContactDto
import pl.pesam.plac.data.remote.OsMessengerMessageDto
import pl.pesam.plac.data.remote.OsMessengerSendRequest
import pl.pesam.plac.data.remote.PesamApiService
import pl.pesam.plac.ui.components.PesamBanner
import pl.pesam.plac.ui.theme.AccentMeldunek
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

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun MessengerScreen(
    apiService: PesamApiService,
    isOnline: Boolean,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var sending by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var currentUserUid by remember { mutableStateOf("") }
    var contacts by remember { mutableStateOf<List<OsMessengerContactDto>>(emptyList()) }
    var messages by remember { mutableStateOf<List<OsMessengerMessageDto>>(emptyList()) }
    var selectedContact by remember { mutableStateOf<OsMessengerContactDto?>(null) }
    var draftText by remember { mutableStateOf("") }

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

    LaunchedEffect(Unit) {
        load()
    }

    val activeContact = selectedContact
    val threadMessages = remember(messages, activeContact, currentUserUid) {
        if (activeContact == null || currentUserUid.isBlank()) {
            emptyList()
        } else {
            messages.filter {
                (it.senderUid == currentUserUid && it.recipientUid == activeContact.uid) ||
                    (it.senderUid == activeContact.uid && it.recipientUid == currentUserUid)
            }
        }
    }

    val listState = rememberLazyListState()
    LaunchedEffect(threadMessages.size) {
        if (threadMessages.isNotEmpty()) {
            listState.animateScrollToItem(threadMessages.lastIndex)
        }
    }

    fun sendReply() {
        val target = activeContact ?: return
        val text = draftText.trim()
        if (text.isBlank() || sending) return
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
                        linkToKnowledge = false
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
                        placeholder = { Text("Odpisz...", color = Slate400) },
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
}
