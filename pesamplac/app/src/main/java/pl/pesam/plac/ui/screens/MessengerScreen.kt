package pl.pesam.plac.ui.screens

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.pdf.PdfRenderer
import android.os.ParcelFileDescriptor
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.rememberTransformableState
import androidx.compose.foundation.gestures.transformable
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream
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
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Business
import androidx.compose.material.icons.filled.ChatBubbleOutline
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Description
import androidx.compose.material.icons.filled.Engineering
import androidx.compose.material.icons.filled.Person
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.SupervisorAccount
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
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.input.ImeAction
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
import androidx.compose.ui.graphics.vector.ImageVector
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
import pl.pesam.plac.ui.theme.AccentProtokol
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

private val PolishLocale: Locale = Locale.forLanguageTag("pl-PL")
private val StatusPendingText = Color(0xFFFCA5A5)
private val StatusApprovedText = Color(0xFF6EE7B7)
private val RoleSubtitleBlue = Color(0xFF60A5FA)

private enum class MessengerMainTab {
    DOCS,
    PEOPLE
}

private enum class MessengerCaseFilter(val label: String) {
    TODO("Do załatwienia"),
    DONE("Załatwione"),
    ALL("Wszystkie")
}

private enum class ThreadDocStatus {
    PENDING_SIGNATURE,
    NEEDS_REPLY,
    DISPUTED,
    APPROVED,
    GENERAL
}

private enum class ContactDepartment(val title: String, val sortOrder: Int) {
    MANAGEMENT("👑 ZARZĄD & DYREKCJA", 0),
    OFFICE("🏢 BIURO & KSIĘGOWOŚĆ", 1),
    WAREHOUSE("📦 MAGAZYN & SPRZĘT", 2),
    SITE_MANAGERS("👷 KIEROWNICY BUDÓW", 3),
    DRIVERS("🚚 KIEROWCY & ZAOPATRZENIE", 4),
    OTHER("👤 POZOSTALI", 5)
}

private data class MessengerCaseThread(
    val key: String,
    val isGeneral: Boolean,
    val isSigned: Boolean,
    val hasOpenQuestion: Boolean,
    val title: String,
    val subtitle: String,
    val status: ThreadDocStatus,
    val resolvedByName: String?,
    val resolvedAction: String?,
    val latestCategory: String?,
    val latestCategories: List<String>?,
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

private data class DirectContactRow(
    val uid: String,
    val displayName: String,
    val roleName: String,
    val department: ContactDepartment,
    val isWarehouse: Boolean,
    val unreadCount: Int,
    val lastMessageAtIso: String,
    val lastMessageSenderLabel: String,
    val lastMessagePreview: String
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
    val todayPrefix = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
    return if (iso.startsWith(todayPrefix)) {
        iso.substring(11, 16)
    } else {
        "${iso.substring(8, 10)}.${iso.substring(5, 7)}"
    }
}

private fun fmtMoney(value: Double, currency: String = "PLN"): String {
    return String.format(PolishLocale, "%.2f %s", value, currency.ifBlank { "PLN" })
}

private fun resolveDocKey(ctx: OsMessengerContextDto?): String? {
    if (ctx == null) return null
    return ctx.documentId?.takeIf { it.isNotBlank() }
        ?: ctx.documentNumber?.takeIf { it.isNotBlank() }
}

private fun classifyDepartment(displayName: String, roleName: String): Pair<ContactDepartment, Boolean> {
    val haystack = "$displayName $roleName".lowercase(PolishLocale)
    val isWarehouse = haystack.contains("magazyn") || haystack.contains("sprzęt") || haystack.contains("sprzet") || haystack.contains("logist")
    val isOffice = haystack.contains("biur") || haystack.contains("księg") || haystack.contains("ksieg") || haystack.contains("faktur") || haystack.contains("sekretar")
    val isManager = haystack.contains("kierownik") || haystack.contains("manager") || haystack.contains("majster")
    val isDriver = haystack.contains("kierowc") || haystack.contains("zaopatrzen") || haystack.contains("dostaw") || haystack.contains("plac")
    val isManagement = haystack.contains("szef") || haystack.contains("zarząd") || haystack.contains("zarzad") ||
        haystack.contains("prezes") || haystack.contains("dyrektor") || haystack.contains("właściciel") ||
        haystack.contains("wlasciciel") || haystack.contains("przełożon") || haystack.contains("przelozon") ||
        haystack.contains("owner") || haystack.contains("ceo") || haystack.contains("admin")

    return when {
        isWarehouse -> ContactDepartment.WAREHOUSE to true
        isOffice -> ContactDepartment.OFFICE to false
        isManager -> ContactDepartment.SITE_MANAGERS to false
        isDriver -> ContactDepartment.DRIVERS to false
        isManagement -> ContactDepartment.MANAGEMENT to false
        else -> ContactDepartment.OTHER to false
    }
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
            val lower = msg.text.lowercase(PolishLocale)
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

private fun hasNonSignatureQuestion(msg: OsMessengerMessageDto): Boolean {
    if (msg.kind == "DOC_QUESTION") return true
    if (msg.kind == "SIGN_REMINDER") {
        if (msg.categories?.any { it != "MISSING_SIGNATURE" } == true) return true
        if (!msg.category.isNullOrBlank() && msg.category != "MISSING_SIGNATURE") return true
    }
    return false
}

private fun deduplicateBroadcastMessages(
    msgs: List<OsMessengerMessageDto>,
    preferredRecipientUid: String
): List<OsMessengerMessageDto> {
    if (msgs.size <= 1) return msgs
    val groups = LinkedHashMap<String, MutableList<OsMessengerMessageDto>>()
    for (m in msgs) {
        val canGroup = !m.broadcastGroupId.isNullOrBlank() ||
            (m.kind != "TEXT" && m.kind != "SYSTEM_ACTION" && !resolveDocKey(m.context).isNullOrBlank())
        val key = if (canGroup) {
            if (!m.broadcastGroupId.isNullOrBlank()) {
                "bcast::${m.broadcastGroupId}"
            } else {
                val docKey = resolveDocKey(m.context).orEmpty()
                val minute = m.createdAtIso.take(16)
                "legacy::${m.senderUid}::$docKey::${m.kind}::$minute::${m.text.trim()}"
            }
        } else {
            "single::${m.id}"
        }
        groups.getOrPut(key) { mutableListOf() }.add(m)
    }
    return groups.values.map { list ->
        if (list.size == 1) {
            list[0]
        } else {
            val base = list.firstOrNull { it.recipientUid == preferredRecipientUid } ?: list[0]
            val names = list.flatMap { m ->
                m.recipientNames?.takeIf { it.isNotEmpty() } ?: listOf(m.recipientName)
            }.map { it.trim() }.filter { it.isNotBlank() }.distinct()
            val resolvedCopy = list.firstOrNull { !it.resolvedAtIso.isNullOrBlank() }
            base.copy(
                recipientNames = names,
                recipientName = names.joinToString(", ").ifBlank { base.recipientName },
                resolvedByUid = resolvedCopy?.resolvedByUid ?: base.resolvedByUid,
                resolvedByName = resolvedCopy?.resolvedByName ?: base.resolvedByName,
                resolvedAction = resolvedCopy?.resolvedAction ?: base.resolvedAction,
                resolvedAtIso = resolvedCopy?.resolvedAtIso ?: base.resolvedAtIso
            )
        }
    }
}

private fun isCaseHiddenForCoManager(
    isGeneral: Boolean,
    threadMsgs: List<OsMessengerMessageDto>,
    currentUserUid: String,
    docMeta: OsMessengerDocPreviewDto?
): Boolean {
    if (isGeneral || currentUserUid.isBlank() || threadMsgs.isEmpty()) return false
    if (threadMsgs.any { it.senderUid == currentUserUid }) return false
    if (docMeta != null && docMeta.signedByUid == currentUserUid) return false

    val directedToMe = threadMsgs.filter { it.recipientUid == currentUserUid }
    if (directedToMe.isEmpty()) return false

    if (directedToMe.any { it.resolvedAtIso.isNullOrBlank() && hasNonSignatureQuestion(it) }) {
        return false
    }

    val actionable = directedToMe.filter { it.kind == "SIGN_REMINDER" || it.kind == "DOC_QUESTION" }
    val allResolvedByOther = actionable.isNotEmpty() && actionable.all {
        !it.resolvedAtIso.isNullOrBlank() && !it.resolvedByUid.isNullOrBlank() && it.resolvedByUid != currentUserUid
    }
    if (allResolvedByOther) return true

    if (docMeta?.isSigned == true && docMeta.signedByUid.isNotBlank() && docMeta.signedByUid != currentUserUid) {
        return true
    }
    return false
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
        val isParticipant =
            msg.senderUid == currentUserUid ||
                msg.recipientUid == currentUserUid ||
                (msg.participantUids?.contains(currentUserUid) == true)
        if (!isParticipant) continue
        val peerUid = if (msg.senderUid == currentUserUid) msg.recipientUid else msg.senderUid
        val docKey = resolveDocKey(msg.context)
        val groupKey = docKey ?: "GENERAL:$peerUid"
        grouped.getOrPut(groupKey) { mutableListOf() }.add(msg)
    }

    val threads = grouped.mapNotNull { (groupKey, threadMsgs) ->
        val sortedRaw = threadMsgs.sortedBy { it.createdAtIso }
        val isGeneral = groupKey.startsWith("GENERAL:")
        val contextWithDoc = sortedRaw.lastOrNull {
            !it.context?.documentId.isNullOrBlank() || !it.context?.documentNumber.isNullOrBlank()
        }?.context ?: sortedRaw.last().context

        val documentId = contextWithDoc?.documentId?.takeIf { it.isNotBlank() }
        val docMeta = documentId?.let { docMetaMap[it] }

        // Jeśli drugi kierownik na tej samej budowie już podpisał / załatwił sprawę, ukryj ją
        if (isCaseHiddenForCoManager(isGeneral, sortedRaw, currentUserUid, docMeta)) {
            return@mapNotNull null
        }

        val sortedMsgs = deduplicateBroadcastMessages(sortedRaw, currentUserUid)
        val lastMsg = sortedMsgs.last()
        val peerUid = if (lastMsg.senderUid == currentUserUid) lastMsg.recipientUid else lastMsg.senderUid
        val peerContact = contactsByUid[peerUid]
        val peerName = peerContact?.displayName?.takeIf { it.isNotBlank() }
            ?: if (lastMsg.senderUid == currentUserUid) lastMsg.recipientName else lastMsg.senderName
        val peerRole = peerContact?.roleName?.takeIf { it.isNotBlank() } ?: "Biuro"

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

        val latestResolved = sortedMsgs
            .asReversed()
            .firstOrNull { !it.resolvedAtIso.isNullOrBlank() && !it.resolvedByName.isNullOrBlank() }

        val isSigned = when {
            isGeneral -> false
            docMeta != null -> docMeta.isSigned
            latestResolved?.resolvedAction == "SIGNED" -> true
            else -> inferStatusFromMessages(isGeneral = false, threadMessages = sortedMsgs) == ThreadDocStatus.APPROVED
        }
        val isDisputed = !isGeneral && !isSigned && (docMeta?.isDisputed == true || latestResolved?.resolvedAction == "DISPUTED")

        val latestQuestionMsg = sortedMsgs.asReversed().firstOrNull {
            it.kind == "DOC_QUESTION" || (it.kind == "SIGN_REMINDER" && hasNonSignatureQuestion(it))
        }
        val latestQuestionIdx = latestQuestionMsg?.let { q -> sortedMsgs.indexOfFirst { it.id == q.id } } ?: -1
        val hasFollowUp = latestQuestionIdx >= 0 && sortedMsgs.drop(latestQuestionIdx + 1).any {
            (it.kind == "TEXT" || it.kind == "VOICE_NOTE") && it.senderUid != latestQuestionMsg?.senderUid
        }
        val hasOpenQuestion = !isGeneral &&
            latestQuestionMsg != null &&
            latestQuestionMsg.resolvedAtIso.isNullOrBlank() &&
            !hasFollowUp &&
            latestQuestionMsg.senderUid != currentUserUid

        val resolvedStatus = when {
            isGeneral -> ThreadDocStatus.GENERAL
            isDisputed -> ThreadDocStatus.DISPUTED
            !isSigned -> ThreadDocStatus.PENDING_SIGNATURE
            hasOpenQuestion -> ThreadDocStatus.NEEDS_REPLY
            else -> ThreadDocStatus.APPROVED
        }

        val latestTagged = sortedMsgs
            .asReversed()
            .firstOrNull { !it.categories.isNullOrEmpty() || !it.category.isNullOrBlank() }

        val rawCategories = latestTagged?.categories?.takeIf { it.isNotEmpty() }
            ?: listOfNotNull(latestTagged?.category)
        val filteredCats = rawCategories.distinct().filter { cat ->
            if (isSigned && cat == "MISSING_SIGNATURE") false
            else if (resolvedStatus == ThreadDocStatus.PENDING_SIGNATURE && cat == "MISSING_SIGNATURE") false
            else if (resolvedStatus == ThreadDocStatus.APPROVED && cat == "MISSING_SIGNATURE") false
            else true
        }
        val categoryLabel = filteredCats
            .mapNotNull { categoryLabelPl(it).takeIf { lbl -> lbl.isNotBlank() } }
            .joinToString(" · ")

        val lastSenderLabel = when {
            lastMsg.senderUid == currentUserUid -> "Ty"
            peerRole.contains("biuro", ignoreCase = true) || lastMsg.senderName.contains("biuro", ignoreCase = true) -> "Biuro"
            else -> lastMsg.senderName.substringBefore(" ").ifBlank { "Biuro" }
        }

        val unreadCount = if (readThreadKeys.contains(groupKey)) {
            0
        } else {
            sortedRaw.count {
                it.recipientUid == currentUserUid &&
                    it.readAtIso.isNullOrBlank() &&
                    it.resolvedAtIso.isNullOrBlank()
            }
        }

        MessengerCaseThread(
            key = groupKey,
            isGeneral = isGeneral,
            isSigned = isSigned,
            hasOpenQuestion = hasOpenQuestion,
            title = title,
            subtitle = subtitle,
            status = resolvedStatus,
            resolvedByName = latestResolved?.resolvedByName,
            resolvedAction = latestResolved?.resolvedAction,
            latestCategory = latestTagged?.category,
            latestCategories = latestTagged?.categories,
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
        compareByDescending<MessengerCaseThread> {
            it.status == ThreadDocStatus.PENDING_SIGNATURE ||
                it.status == ThreadDocStatus.NEEDS_REPLY ||
                it.status == ThreadDocStatus.DISPUTED
        }
            .thenByDescending { it.unreadCount > 0 }
            .thenByDescending { it.lastMessageAtIso }
    )
}

private fun buildDirectContactRows(
    contacts: List<OsMessengerContactDto>,
    messages: List<OsMessengerMessageDto>,
    currentUserUid: String,
    readDirectPeerUids: Set<String>,
    includeAllContacts: Boolean
): List<DirectContactRow> {
    val msgsByPeer = HashMap<String, MutableList<OsMessengerMessageDto>>()
    if (currentUserUid.isNotBlank()) {
        for (m in messages) {
            if (m.senderUid != currentUserUid && m.recipientUid != currentUserUid) continue
            val peerUid = if (m.senderUid == currentUserUid) m.recipientUid else m.senderUid
            msgsByPeer.getOrPut(peerUid) { mutableListOf() }.add(m)
        }
    }

    val contactMap = LinkedHashMap<String, OsMessengerContactDto>()
    for (c in contacts) {
        if (c.uid.isNotBlank() && c.uid != currentUserUid) {
            contactMap[c.uid] = c
        }
    }
    // Dodaj ewentualnych nadawców wiadomości, których nie ma w bieżącej liście kontaktów
    for ((peerUid, peerMsgs) in msgsByPeer) {
        if (!contactMap.containsKey(peerUid)) {
            val sample = peerMsgs.last()
            val name = if (sample.senderUid == currentUserUid) sample.recipientName else sample.senderName
            contactMap[peerUid] = OsMessengerContactDto(
                uid = peerUid,
                displayName = name.ifBlank { "Pracownik" },
                roleName = "Pracownik"
            )
        }
    }

    return contactMap.values.mapNotNull { contact ->
        val peerMsgs = msgsByPeer[contact.uid]?.sortedBy { it.createdAtIso }.orEmpty()
        val hasHistory = peerMsgs.isNotEmpty() || !contact.lastMessagePreview.isNullOrBlank() || contact.unreadCount > 0
        if (!includeAllContacts && !hasHistory) return@mapNotNull null

        val lastMsg = peerMsgs.lastOrNull()
        val (department, isWarehouse) = classifyDepartment(contact.displayName, contact.roleName)
        val unreadCount = if (readDirectPeerUids.contains(contact.uid)) {
            0
        } else if (peerMsgs.isNotEmpty()) {
            peerMsgs.count {
                it.recipientUid == currentUserUid &&
                    it.readAtIso.isNullOrBlank() &&
                    it.resolvedAtIso.isNullOrBlank()
            }
        } else {
            contact.unreadCount
        }

        val senderLabel = when {
            lastMsg == null -> ""
            lastMsg.senderUid == currentUserUid -> "Ty"
            isWarehouse || department == ContactDepartment.WAREHOUSE -> "Magazyn"
            department == ContactDepartment.OFFICE -> "Biuro"
            else -> lastMsg.senderName.substringBefore(" ").ifBlank { contact.displayName.substringBefore(" ") }
        }

        val preview = lastMsg?.text?.replace("\n", " ")?.trim()
            ?: contact.lastMessagePreview?.trim().orEmpty()

        DirectContactRow(
            uid = contact.uid,
            displayName = contact.displayName.ifBlank { "Pracownik" },
            roleName = contact.roleName.ifBlank { "Pracownik" },
            department = department,
            isWarehouse = isWarehouse,
            unreadCount = unreadCount,
            lastMessageAtIso = lastMsg?.createdAtIso ?: contact.lastMessageAtIso.orEmpty(),
            lastMessageSenderLabel = senderLabel,
            lastMessagePreview = preview
        )
    }.sortedWith(
        compareBy<DirectContactRow> { it.department.sortOrder }
            .thenByDescending { it.unreadCount > 0 }
            .thenByDescending { it.lastMessageAtIso }
            .thenBy { it.displayName.lowercase(PolishLocale) }
    )
}

@Composable
private fun DepartmentAvatar(row: DirectContactRow) {
    val (icon: ImageVector, tint: Color) = when {
        row.isWarehouse || row.department == ContactDepartment.WAREHOUSE -> Icons.Default.Storefront to AccentZamowienia
        row.department == ContactDepartment.OFFICE -> Icons.Default.Business to AccentMeldunek
        row.department == ContactDepartment.MANAGEMENT -> Icons.Default.SupervisorAccount to AccentResztki
        row.department == ContactDepartment.DRIVERS -> Icons.Default.Description to AccentMeldunek
        row.department == ContactDepartment.SITE_MANAGERS -> Icons.Default.Engineering to AccentProtokol
        else -> Icons.Default.Person to Slate400
    }

    Box(
        modifier = Modifier
            .size(46.dp)
            .clip(CircleShape)
            .background(tint.copy(alpha = 0.2f)),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = Slate50,
            modifier = Modifier.size(22.dp)
        )
    }
}

@Composable
private fun DirectContactCard(
    row: DirectContactRow,
    onClick: () -> Unit
) {
    val hasUnread = row.unreadCount > 0
    val borderColor = if (hasUnread) {
        AccentZamowienia.copy(alpha = 0.65f)
    } else {
        Slate800
    }

    Surface(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(16.dp),
        color = Slate900,
        border = BorderStroke(1.dp, borderColor)
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            DepartmentAvatar(row)
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = row.displayName,
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold,
                        color = Slate50,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    if (row.lastMessageAtIso.isNotBlank()) {
                        Text(
                            text = shortCardTime(row.lastMessageAtIso),
                            style = MaterialTheme.typography.labelSmall,
                            color = Slate400
                        )
                    }
                }
                Spacer(Modifier.height(2.dp))
                Text(
                    text = row.roleName,
                    style = MaterialTheme.typography.labelSmall,
                    color = RoleSubtitleBlue,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(Modifier.height(4.dp))
                val previewText = when {
                    row.lastMessagePreview.isNotBlank() && row.lastMessageSenderLabel.isNotBlank() ->
                        "${row.lastMessageSenderLabel}: ${row.lastMessagePreview}"
                    row.lastMessagePreview.isNotBlank() -> row.lastMessagePreview
                    else -> "Kliknij, aby rozpocząć rozmowę"
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = previewText,
                        style = MaterialTheme.typography.bodySmall,
                        fontWeight = if (hasUnread) FontWeight.SemiBold else FontWeight.Normal,
                        color = if (hasUnread) Slate50 else Slate300,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    if (hasUnread) {
                        Badge(
                            containerColor = StatusError,
                            contentColor = Slate50,
                            modifier = Modifier.size(22.dp)
                        ) {
                            Text(
                                text = "${row.unreadCount}",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }
        }
    }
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
                    text = "DO PODPISU",
                    color = StatusPendingText,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.4.sp,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
        ThreadDocStatus.NEEDS_REPLY -> {
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = AccentZwrotBez.copy(alpha = 0.2f),
                border = BorderStroke(1.dp, AccentZwrotBez.copy(alpha = 0.55f))
            ) {
                Text(
                    text = "PYTANIE DO WYJAŚNIENIA",
                    color = AccentZwrotBez,
                    fontSize = 10.sp,
                    fontWeight = FontWeight.Bold,
                    letterSpacing = 0.4.sp,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                )
            }
        }
        ThreadDocStatus.DISPUTED -> {
            Surface(
                shape = RoundedCornerShape(6.dp),
                color = StatusError.copy(alpha = 0.22f),
                border = BorderStroke(1.dp, StatusError.copy(alpha = 0.65f))
            ) {
                Text(
                    text = "ZGŁOSZONO PROBLEM",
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
                    text = "ZAŁATWIONE",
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
    val isPending = thread.status == ThreadDocStatus.PENDING_SIGNATURE || thread.status == ThreadDocStatus.DISPUTED
    val isNeedsReply = thread.status == ThreadDocStatus.NEEDS_REPLY
    val isApproved = thread.status == ThreadDocStatus.APPROVED

    val borderColor = when {
        isPending && thread.unreadCount > 0 -> StatusError.copy(alpha = 0.85f)
        isPending -> StatusError.copy(alpha = 0.55f)
        isNeedsReply -> AccentZwrotBez.copy(alpha = 0.75f)
        isApproved && thread.unreadCount > 0 -> StatusOnline.copy(alpha = 0.7f)
        thread.unreadCount > 0 -> AccentZwrotBez.copy(alpha = 0.7f)
        else -> Slate800
    }

    val iconTint = when (thread.status) {
        ThreadDocStatus.PENDING_SIGNATURE, ThreadDocStatus.DISPUTED -> StatusError
        ThreadDocStatus.NEEDS_REPLY -> AccentZwrotBez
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

            Text(
                text = thread.subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = Slate400,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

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

@Composable
private fun MainSegmentedTabButton(
    label: String,
    selected: Boolean,
    unreadHint: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier
            .clip(RoundedCornerShape(10.dp))
            .clickable(onClick = onClick),
        shape = RoundedCornerShape(10.dp),
        color = if (selected) Slate100 else Slate950,
        border = BorderStroke(1.dp, if (selected) Slate100 else Slate700)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                color = if (selected) Slate950 else Slate400,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (unreadHint > 0 && !selected) {
                Spacer(Modifier.size(6.dp))
                Box(
                    modifier = Modifier
                        .size(8.dp)
                        .clip(CircleShape)
                        .background(StatusError)
                )
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun MessengerScreen(
    apiService: PesamApiService,
    serverUrl: String,
    isOnline: Boolean,
    initialDocumentId: String? = null,
    initialThreadId: String? = null,
    onConsumeInitialTarget: () -> Unit = {},
    onUnreadChanged: (Int) -> Unit = {},
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val keyboardController = LocalSoftwareKeyboardController.current
    val focusManager = LocalFocusManager.current
    var loading by remember { mutableStateOf(true) }
    var sending by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var infoMsg by remember { mutableStateOf<String?>(null) }
    var currentUserUid by remember { mutableStateOf("") }
    var contacts by remember { mutableStateOf<List<OsMessengerContactDto>>(emptyList()) }
    var messages by remember { mutableStateOf<List<OsMessengerMessageDto>>(emptyList()) }
    var docMetaMap by remember { mutableStateOf<Map<String, OsMessengerDocPreviewDto>>(emptyMap()) }
    var readThreadKeys by remember { mutableStateOf<Set<String>>(emptySet()) }
    var readDirectPeerUids by remember { mutableStateOf<Set<String>>(emptySet()) }

    // Nawigacja zadaniowa: Do załatwienia / Załatwione / Wszystkie + wyszukiwarka + FAB "Napisz"
    var selectedTab by remember { mutableStateOf(MessengerMainTab.DOCS) }
    var caseFilter by remember { mutableStateOf(MessengerCaseFilter.TODO) }
    var searchOpen by remember { mutableStateOf(false) }
    var searchQuery by remember { mutableStateOf("") }
    var newChatDialogOpen by remember { mutableStateOf(false) }
    var newChatQuery by remember { mutableStateOf("") }

    // Aktywny czat: albo sprawa dokumentowa (`selectedThreadKey`), albo rozmowa 1:1 (`selectedDirectPeerUid`)
    var selectedThreadKey by remember { mutableStateOf<String?>(null) }
    var selectedDirectPeerUid by remember { mutableStateOf<String?>(null) }
    var draftText by remember { mutableStateOf("") }

    // Document preview & sign dialog state + podgląd oryginału skanu / PDF
    var docPreviewLoading by remember { mutableStateOf(false) }
    var docPreviewError by remember { mutableStateOf<String?>(null) }
    var docPreview by remember { mutableStateOf<OsMessengerDocPreviewDto?>(null) }
    var docDialogOpen by remember { mutableStateOf(false) }
    var docActionBusy by remember { mutableStateOf(false) }
    var disputeComment by remember { mutableStateOf("") }
    var showDisputeInput by remember { mutableStateOf(false) }
    var scanBitmap by remember { mutableStateOf<Bitmap?>(null) }
    var scanLoading by remember { mutableStateOf(false) }
    var scanError by remember { mutableStateOf<String?>(null) }
    var fullScreenScanOpen by remember { mutableStateOf(false) }

    fun load(withUid: String? = null, markDocId: String? = null, silent: Boolean = false) {
        scope.launch {
            if (!silent) {
                loading = true
                errorMsg = null
            }
            try {
                val res = apiService.getMessengerMessages(withUid = withUid, markDocId = markDocId)
                val body = res.body()
                if (res.isSuccessful && body?.success == true) {
                    currentUserUid = body.currentUserUid
                    contacts = body.contacts
                    messages = body.messages
                } else if (!silent) {
                    errorMsg = body?.error ?: "Nie udało się pobrać wiadomości (${res.code()})."
                }
            } catch (e: Exception) {
                if (!silent) {
                    errorMsg = e.message ?: "Brak połączenia z serwerem."
                }
            } finally {
                if (!silent) loading = false
            }
        }
    }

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

    // Ciche auto-odświeżanie w tle co 20 s (gdy jest internet)
    LaunchedEffect(isOnline) {
        if (!isOnline) return@LaunchedEffect
        while (true) {
            delay(20_000L)
            if (!sending && !docActionBusy) {
                load(silent = true)
            }
        }
    }

    // Ładowanie oryginału skanu / strony 1 PDF w podglądzie dokumentu
    LaunchedEffect(docDialogOpen, docPreview?.documentId, docPreview?.storagePath, docPreview?.driveFileId) {
        val doc = docPreview
        if (!docDialogOpen || doc == null || (doc.storagePath.isBlank() && doc.driveFileId.isBlank())) {
            scanBitmap = null
            scanError = null
            scanLoading = false
            return@LaunchedEffect
        }
        scanLoading = true
        scanError = null
        scanBitmap = null
        val loaded = withContext(Dispatchers.IO) {
            try {
                val resp = apiService.downloadDocumentPreview(
                    storagePath = doc.storagePath.takeIf { it.isNotBlank() },
                    driveFileId = doc.driveFileId.takeIf { it.isNotBlank() }
                )
                if (!resp.isSuccessful) return@withContext Result.failure<Bitmap>(Exception("HTTP ${resp.code()}"))
                val body = resp.body() ?: return@withContext Result.failure<Bitmap>(Exception("Pusty plik"))
                val contentType = body.contentType()?.toString()?.lowercase().orEmpty()
                val bytes = body.bytes()
                val isPdf = contentType.contains("pdf") || doc.storagePath.lowercase().endsWith(".pdf")
                if (isPdf) {
                    val tmpFile = File.createTempFile("pesam_preview_", ".pdf", context.cacheDir)
                    try {
                        FileOutputStream(tmpFile).use { it.write(bytes) }
                        ParcelFileDescriptor.open(tmpFile, ParcelFileDescriptor.MODE_READ_ONLY).use { pfd ->
                            PdfRenderer(pfd).use { renderer ->
                                if (renderer.pageCount <= 0) throw Exception("PDF bez stron")
                                renderer.openPage(0).use { page ->
                                    val maxDim = 1600
                                    val scale = minOf(
                                        maxDim.toFloat() / page.width.coerceAtLeast(1),
                                        maxDim.toFloat() / page.height.coerceAtLeast(1),
                                        2f
                                    )
                                    val w = (page.width * scale).toInt().coerceAtLeast(1)
                                    val h = (page.height * scale).toInt().coerceAtLeast(1)
                                    val bmp = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888)
                                    bmp.eraseColor(android.graphics.Color.WHITE)
                                    page.render(bmp, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                    Result.success(bmp)
                                }
                            }
                        }
                    } finally {
                        tmpFile.delete()
                    }
                } else {
                    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                    BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
                    var sample = 1
                    val maxSide = 1600
                    while (bounds.outWidth / sample > maxSide || bounds.outHeight / sample > maxSide) {
                        sample *= 2
                    }
                    val opts = BitmapFactory.Options().apply { inSampleSize = sample }
                    val bmp = BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
                        ?: throw Exception("Nie można odczytać obrazu")
                    Result.success(bmp)
                }
            } catch (e: Exception) {
                Result.failure<Bitmap>(e)
            }
        }
        loaded.onSuccess { scanBitmap = it }.onFailure { scanError = it.message ?: "Błąd ładowania skanu" }
        scanLoading = false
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

    val activeDirectRows = remember(contacts, messages, currentUserUid, readDirectPeerUids) {
        buildDirectContactRows(
            contacts = contacts,
            messages = messages,
            currentUserUid = currentUserUid,
            readDirectPeerUids = readDirectPeerUids,
            includeAllContacts = false
        )
    }

    val allDirectoryRows = remember(contacts, messages, currentUserUid, readDirectPeerUids) {
        buildDirectContactRows(
            contacts = contacts,
            messages = messages,
            currentUserUid = currentUserUid,
            readDirectPeerUids = readDirectPeerUids,
            includeAllContacts = true
        )
    }

    val totalDocsUnread = remember(allThreads) { allThreads.sumOf { it.unreadCount } }
    val totalDirectUnread = remember(activeDirectRows) { activeDirectRows.sumOf { it.unreadCount } }

    LaunchedEffect(totalDocsUnread, totalDirectUnread) {
        onUnreadChanged(maxOf(totalDocsUnread, totalDirectUnread))
    }

    val countAll = allThreads.size
    val countTodo = remember(allThreads) {
        allThreads.count {
            it.status == ThreadDocStatus.PENDING_SIGNATURE ||
                it.status == ThreadDocStatus.NEEDS_REPLY ||
                it.status == ThreadDocStatus.DISPUTED
        }
    }
    val countDone = remember(allThreads) {
        allThreads.count { it.status == ThreadDocStatus.APPROVED || it.status == ThreadDocStatus.GENERAL }
    }

    val normalizedQuery = searchQuery.trim().lowercase(PolishLocale)

    val filteredThreads = remember(allThreads, caseFilter, normalizedQuery) {
        allThreads.filter { t ->
            val filterMatch = when (caseFilter) {
                MessengerCaseFilter.TODO ->
                    t.status == ThreadDocStatus.PENDING_SIGNATURE ||
                        t.status == ThreadDocStatus.NEEDS_REPLY ||
                        t.status == ThreadDocStatus.DISPUTED
                MessengerCaseFilter.DONE ->
                    t.status == ThreadDocStatus.APPROVED || t.status == ThreadDocStatus.GENERAL
                MessengerCaseFilter.ALL -> true
            }
            val queryMatch = normalizedQuery.isBlank() ||
                t.title.lowercase(PolishLocale).contains(normalizedQuery) ||
                t.subtitle.lowercase(PolishLocale).contains(normalizedQuery) ||
                t.lastMessageText.lowercase(PolishLocale).contains(normalizedQuery) ||
                t.categoryLabel.lowercase(PolishLocale).contains(normalizedQuery)
            filterMatch && queryMatch
        }
    }

    val filteredDirectRows = remember(activeDirectRows, normalizedQuery) {
        if (normalizedQuery.isBlank()) {
            activeDirectRows
        } else {
            activeDirectRows.filter { r ->
                r.displayName.lowercase(PolishLocale).contains(normalizedQuery) ||
                    r.roleName.lowercase(PolishLocale).contains(normalizedQuery) ||
                    r.lastMessagePreview.lowercase(PolishLocale).contains(normalizedQuery)
            }
        }
    }

    val activeThread = remember(allThreads, selectedThreadKey) {
        selectedThreadKey?.let { key -> allThreads.firstOrNull { it.key == key } }
    }

    val activeDirectPeer = remember(allDirectoryRows, selectedDirectPeerUid) {
        selectedDirectPeerUid?.let { uid -> allDirectoryRows.firstOrNull { it.uid == uid } }
    }

    val directPeerMessages = remember(messages, activeDirectPeer, currentUserUid) {
        if (activeDirectPeer == null || currentUserUid.isBlank()) {
            emptyList()
        } else {
            messages.filter {
                (it.senderUid == currentUserUid && it.recipientUid == activeDirectPeer.uid) ||
                    (it.senderUid == activeDirectPeer.uid && it.recipientUid == currentUserUid)
            }.sortedBy { it.createdAtIso }
        }
    }

    val inChat = activeThread != null || activeDirectPeer != null
    val chatMessages = activeThread?.messages ?: directPeerMessages

    val listState = rememberLazyListState()
    val imeVisible = WindowInsets.isImeVisible
    LaunchedEffect(activeThread?.key, activeDirectPeer?.uid, chatMessages.size, imeVisible) {
        if (chatMessages.isNotEmpty()) {
            listState.animateScrollToItem(chatMessages.lastIndex)
        }
    }

    fun openCaseThread(thread: MessengerCaseThread) {
        selectedDirectPeerUid = null
        selectedThreadKey = thread.key
        if (thread.unreadCount > 0) {
            readThreadKeys = readThreadKeys + thread.key
            scope.launch {
                try {
                    if (!thread.isGeneral) {
                        apiService.getMessengerMessages(markDocId = thread.documentId ?: thread.key)
                    } else {
                        readDirectPeerUids = readDirectPeerUids + thread.peerUid
                        apiService.getMessengerMessages(withUid = thread.peerUid)
                    }
                } catch (_: Exception) {
                    // Lokalnie już oznaczone jako przeczytane
                }
            }
        }
    }

    // Deep-link z klikniętego powiadomienia Push (otwiera konkretną sprawę dokumentu)
    LaunchedEffect(initialDocumentId, initialThreadId, allThreads.size, loading) {
        if (loading) return@LaunchedEffect
        val docId = initialDocumentId?.takeIf { it.isNotBlank() }
        val tId = initialThreadId?.takeIf { it.isNotBlank() }
        if (docId == null && tId == null) return@LaunchedEffect
        val matched = when {
            docId != null -> allThreads.firstOrNull { it.documentId == docId || it.key == docId }
            tId != null -> allThreads.firstOrNull { it.messages.any { m -> m.threadId == tId } }
            else -> null
        }
        if (matched != null) {
            selectedTab = MessengerMainTab.DOCS
            openCaseThread(matched)
            onConsumeInitialTarget()
        } else if (allThreads.isNotEmpty() || messages.isNotEmpty()) {
            onConsumeInitialTarget()
        }
    }

    fun openDirectChat(row: DirectContactRow) {
        selectedThreadKey = null
        selectedDirectPeerUid = row.uid
        if (row.unreadCount > 0) {
            readDirectPeerUids = readDirectPeerUids + row.uid
            allThreads
                .filter { it.peerUid == row.uid }
                .forEach { readThreadKeys = readThreadKeys + it.key }
            scope.launch {
                try {
                    apiService.getMessengerMessages(withUid = row.uid)
                } catch (_: Exception) {
                    // Lokalnie już oznaczone jako przeczytane
                }
            }
        }
    }

    fun sendReply() {
        val text = draftText.trim()
        if (text.isBlank() || sending) return

        val req = when {
            activeThread != null -> OsMessengerSendRequest(
                recipientUid = activeThread.peerUid,
                recipientName = activeThread.peerName,
                recipientRole = activeThread.peerRole,
                kind = "TEXT",
                category = activeThread.latestCategory,
                categories = activeThread.latestCategories,
                text = text,
                sendPush = true,
                linkToKnowledge = !activeThread.isGeneral && activeThread.context != null,
                context = activeThread.context
            )
            activeDirectPeer != null -> OsMessengerSendRequest(
                recipientUid = activeDirectPeer.uid,
                recipientName = activeDirectPeer.displayName,
                recipientRole = activeDirectPeer.roleName,
                kind = "TEXT",
                text = text,
                sendPush = true,
                linkToKnowledge = false,
                context = null
            )
            else -> return
        }

        scope.launch {
            sending = true
            errorMsg = null
            try {
                val res = apiService.sendMessengerMessage(req)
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
        floatingActionButton = {
            if (!inChat) {
                ExtendedFloatingActionButton(
                    onClick = {
                        newChatQuery = ""
                        newChatDialogOpen = true
                    },
                    containerColor = AccentMeldunek,
                    contentColor = Slate950,
                    icon = { Icon(Icons.Default.Edit, contentDescription = null) },
                    text = { Text("Napisz", fontWeight = FontWeight.Bold) },
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.navigationBarsPadding()
                )
            }
        },
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = Slate900),
                navigationIcon = {
                    IconButton(onClick = {
                        when {
                            activeThread != null -> selectedThreadKey = null
                            activeDirectPeer != null -> selectedDirectPeerUid = null
                            else -> onBack()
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
                            text = when {
                                activeThread != null -> activeThread.title
                                activeDirectPeer != null -> activeDirectPeer.displayName
                                else -> "Komunikator PESAM"
                            },
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                            color = Slate50,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = when {
                                activeThread != null -> activeThread.subtitle
                                activeDirectPeer != null -> activeDirectPeer.roleName
                                else -> "Biuro, Magazyn & Kierownicy"
                            },
                            style = MaterialTheme.typography.bodySmall,
                            color = Slate400,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                },
                actions = {
                    if (!inChat) {
                        IconButton(onClick = {
                            searchOpen = !searchOpen
                            if (!searchOpen) searchQuery = ""
                        }) {
                            Icon(
                                imageVector = if (searchOpen) Icons.Default.Close else Icons.Default.Search,
                                contentDescription = "Szukaj",
                                tint = Slate100
                            )
                        }
                    }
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
                .consumeWindowInsets(padding)
                .imePadding()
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

            if (loading && messages.isEmpty() && contacts.isEmpty()) {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = AccentMeldunek)
                }
            } else if (!inChat) {
                // Opcjonalny pasek wyszukiwania
                if (searchOpen) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Slate900)
                            .padding(horizontal = 16.dp, vertical = 6.dp)
                    ) {
                        OutlinedTextField(
                            value = searchQuery,
                            onValueChange = { searchQuery = it },
                            modifier = Modifier.fillMaxWidth(),
                            placeholder = {
                                Text(
                                    if (selectedTab == MessengerMainTab.DOCS) {
                                        "Szukaj numeru WZ/FV, budowy..."
                                    } else {
                                        "Szukaj osoby, magazynu, roli..."
                                    },
                                    color = Slate400
                                )
                            },
                            singleLine = true,
                            leadingIcon = {
                                Icon(Icons.Default.Search, contentDescription = null, tint = Slate400)
                            },
                            trailingIcon = {
                                if (searchQuery.isNotBlank()) {
                                    IconButton(onClick = { searchQuery = "" }) {
                                        Icon(Icons.Default.Close, contentDescription = "Wyczyść", tint = Slate400)
                                    }
                                }
                            },
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = Slate50,
                                unfocusedTextColor = Slate50,
                                focusedBorderColor = AccentMeldunek,
                                unfocusedBorderColor = Slate700
                            ),
                            shape = RoundedCornerShape(12.dp)
                        )
                    }
                }

                // Główny przełącznik: tylko 2 czytelne zakładki (bez bombardowania chipami)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Slate900)
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    MainSegmentedTabButton(
                        label = "📄 Sprawy & WZ ($countAll)",
                        selected = selectedTab == MessengerMainTab.DOCS,
                        unreadHint = totalDocsUnread,
                        onClick = { selectedTab = MessengerMainTab.DOCS },
                        modifier = Modifier.weight(1f)
                    )
                    MainSegmentedTabButton(
                        label = "💬 Osoby (${activeDirectRows.size})",
                        selected = selectedTab == MessengerMainTab.PEOPLE,
                        unreadHint = totalDirectUnread,
                        onClick = { selectedTab = MessengerMainTab.PEOPLE },
                        modifier = Modifier.weight(1f)
                    )
                }

                if (selectedTab == MessengerMainTab.DOCS) {
                    LazyRow(
                        modifier = Modifier
                            .fillMaxWidth()
                            .background(Slate900)
                            .padding(start = 16.dp, end = 16.dp, bottom = 10.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(MessengerCaseFilter.entries) { filter ->
                            val cnt = when (filter) {
                                MessengerCaseFilter.TODO -> countTodo
                                MessengerCaseFilter.DONE -> countDone
                                MessengerCaseFilter.ALL -> countAll
                            }
                            val selected = caseFilter == filter
                            FilterChip(
                                selected = selected,
                                onClick = { caseFilter = filter },
                                label = {
                                    Text(
                                        text = "${filter.label} ($cnt)",
                                        fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                        maxLines = 1
                                    )
                                },
                                colors = FilterChipDefaults.filterChipColors(
                                    containerColor = Slate950,
                                    labelColor = Slate300,
                                    selectedContainerColor = if (filter == MessengerCaseFilter.TODO) {
                                        StatusError.copy(alpha = 0.28f)
                                    } else {
                                        AccentMeldunek.copy(alpha = 0.24f)
                                    },
                                    selectedLabelColor = Slate50
                                ),
                                border = FilterChipDefaults.filterChipBorder(
                                    enabled = true,
                                    selected = selected,
                                    borderColor = Slate700,
                                    selectedBorderColor = if (filter == MessengerCaseFilter.TODO) {
                                        StatusError
                                    } else {
                                        AccentMeldunek
                                    }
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
                                    if (caseFilter == MessengerCaseFilter.TODO) Icons.Default.CheckCircle else Icons.Default.Description,
                                    contentDescription = null,
                                    tint = if (caseFilter == MessengerCaseFilter.TODO) StatusOnline else Slate400,
                                    modifier = Modifier.size(44.dp)
                                )
                                Spacer(Modifier.height(10.dp))
                                Text(
                                    text = when {
                                        normalizedQuery.isNotBlank() -> "Brak spraw pasujących do wyszukiwania."
                                        caseFilter == MessengerCaseFilter.TODO -> "Wszystkie sprawy załatwione ✓"
                                        else -> "Brak wątków w tej zakładce."
                                    },
                                    color = if (caseFilter == MessengerCaseFilter.TODO) Slate100 else Slate400,
                                    fontWeight = FontWeight.SemiBold,
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                if (caseFilter == MessengerCaseFilter.TODO && countDone > 0 && normalizedQuery.isBlank()) {
                                    Spacer(Modifier.height(12.dp))
                                    OutlinedButton(onClick = { caseFilter = MessengerCaseFilter.DONE }) {
                                        Text("Zobacz załatwione ($countDone)", color = Slate100)
                                    }
                                }
                            }
                        }
                    } else {
                        LazyColumn(
                            contentPadding = PaddingValues(start = 16.dp, top = 12.dp, end = 16.dp, bottom = 88.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            items(filteredThreads, key = { it.key }) { thread ->
                                CaseThreadCard(
                                    thread = thread,
                                    onClick = { openCaseThread(thread) }
                                )
                            }
                        }
                    }
                } else {
                    HorizontalDivider(color = Slate800)
                    val groupedByDept = remember(filteredDirectRows) {
                        ContactDepartment.entries
                            .map { dept -> dept to filteredDirectRows.filter { it.department == dept } }
                            .filter { it.second.isNotEmpty() }
                    }

                    if (groupedByDept.isEmpty()) {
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
                                    text = if (normalizedQuery.isNotBlank()) {
                                        "Brak rozmów pasujących do wyszukiwania."
                                    } else {
                                        "Brak aktywnych rozmów bezpośrednich."
                                    },
                                    color = Slate400,
                                    style = MaterialTheme.typography.bodyMedium
                                )
                                Spacer(Modifier.height(14.dp))
                                Button(
                                    onClick = {
                                        newChatQuery = ""
                                        newChatDialogOpen = true
                                    },
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = AccentMeldunek,
                                        contentColor = Slate950
                                    )
                                ) {
                                    Icon(Icons.Default.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                                    Spacer(Modifier.size(6.dp))
                                    Text("Nowa rozmowa", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                    } else {
                        LazyColumn(
                            contentPadding = PaddingValues(start = 16.dp, top = 12.dp, end = 16.dp, bottom = 88.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            groupedByDept.forEach { (dept, deptRows) ->
                                item(key = "header_${dept.name}") {
                                    Text(
                                        text = dept.title,
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate300,
                                        letterSpacing = 0.6.sp,
                                        modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)
                                    )
                                }
                                items(deptRows, key = { "direct_${it.uid}" }) { row ->
                                    DirectContactCard(
                                        row = row,
                                        onClick = { openDirectChat(row) }
                                    )
                                }
                            }
                        }
                    }
                }
            } else {
                // Przyklejony nagłówek dokumentu w widoku sprawy WZ/FV
                if (activeThread != null && !activeThread.isGeneral && activeThread.documentId != null) {
                    DocumentStickyHeader(
                        thread = activeThread,
                        docMeta = docMetaMap[activeThread.documentId],
                        onOpenDocument = { openDocumentPreview(it) }
                    )
                }

                if (chatMessages.isEmpty()) {
                    Box(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth(),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = if (activeDirectPeer != null) {
                                "Napisz pierwszą wiadomość do: ${activeDirectPeer.displayName}"
                            } else {
                                "Brak wiadomości w tym wątku."
                            },
                            color = Slate400,
                            style = MaterialTheme.typography.bodyMedium
                        )
                    }
                } else {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier
                            .weight(1f)
                            .pointerInput(Unit) {
                                detectTapGestures(onTap = {
                                    focusManager.clearFocus()
                                    keyboardController?.hide()
                                })
                            },
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        items(chatMessages, key = { it.id }) { msg ->
                            val isMine = msg.senderUid == currentUserUid
                            val multiCats = msg.categories
                                ?.mapNotNull { categoryLabelPl(it).takeIf { lbl -> lbl.isNotBlank() } }
                                ?.joinToString(" · ")
                            val cat = multiCats?.takeIf { it.isNotBlank() } ?: categoryLabelPl(msg.category)
                            val kind = kindLabelPl(msg.kind)
                            val tag = listOf(kind, cat).filter { it.isNotBlank() }.joinToString(" • ")
                            val msgDocId = if (activeDirectPeer != null) {
                                msg.context?.documentId?.takeIf { it.isNotBlank() }
                            } else {
                                null
                            }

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
                                                text = tag.uppercase(PolishLocale),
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
                                        if (activeDirectPeer != null) {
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
                                            if (msgDocId != null) {
                                                Spacer(Modifier.height(8.dp))
                                                OutlinedButton(
                                                    onClick = { openDocumentPreview(msgDocId) },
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
                                        }
                                        Spacer(Modifier.height(4.dp))
                                        Text(
                                            text = shortTime(msg.createdAtIso),
                                            style = MaterialTheme.typography.labelSmall,
                                            color = if (isMine) Slate100.copy(alpha = 0.75f) else Slate400
                                        )
                                        if (!msg.resolvedByName.isNullOrBlank()) {
                                            Spacer(Modifier.height(2.dp))
                                            val resolvedLabel = when (msg.resolvedAction) {
                                                "SIGNED" -> "✓ Podpisane przez ${msg.resolvedByName}"
                                                "DISPUTED" -> "✓ Uwaga / odrzucenie: ${msg.resolvedByName}"
                                                else -> "✓ Odpowiedziane przez ${msg.resolvedByName}"
                                            }
                                            Text(
                                                text = resolvedLabel,
                                                style = MaterialTheme.typography.labelSmall,
                                                fontWeight = FontWeight.SemiBold,
                                                color = if (isMine) Slate100 else StatusOnline
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                // Pole odpowiedzi w stylu WhatsApp — zawsze odblokowane (można dopytać przed podpisem)
                Surface(
                    color = Slate900,
                    tonalElevation = 4.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = draftText,
                            onValueChange = { draftText = it },
                            modifier = Modifier.weight(1f),
                            placeholder = {
                                val hint = when {
                                    activeThread != null && !activeThread.isGeneral ->
                                        "Odpisz w sprawie ${activeThread.title}..."
                                    activeDirectPeer != null ->
                                        "Napisz do ${activeDirectPeer.displayName.substringBefore(" ")}..."
                                    else -> "Napisz wiadomość..."
                                }
                                Text(hint, color = Slate400, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            },
                            shape = RoundedCornerShape(24.dp),
                            maxLines = 4,
                            keyboardOptions = KeyboardOptions(imeAction = ImeAction.Default),
                            keyboardActions = KeyboardActions(onSend = { sendReply() }),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedTextColor = Slate50,
                                unfocusedTextColor = Slate50,
                                focusedContainerColor = Slate950,
                                unfocusedContainerColor = Slate950,
                                focusedBorderColor = AccentMeldunek,
                                unfocusedBorderColor = Slate700
                            )
                        )
                        val canSend = !sending && draftText.trim().isNotBlank() && isOnline
                        Box(
                            modifier = Modifier
                                .padding(bottom = 4.dp)
                                .size(48.dp)
                                .clip(CircleShape)
                                .background(if (canSend) AccentMeldunek else Slate800)
                                .clickable(enabled = canSend) { sendReply() },
                            contentAlignment = Alignment.Center
                        ) {
                            if (sending) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = Slate950,
                                    strokeWidth = 2.dp
                                )
                            } else {
                                Icon(
                                    Icons.AutoMirrored.Filled.Send,
                                    contentDescription = "Wyślij",
                                    tint = if (canSend) Slate950 else Slate400,
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    // Dialog nowej konwersacji (+) z wyszukiwarką i podziałem na działy
    if (newChatDialogOpen) {
        val normNewQuery = newChatQuery.trim().lowercase(PolishLocale)
        val matchingDirectory = remember(allDirectoryRows, normNewQuery) {
            if (normNewQuery.isBlank()) {
                allDirectoryRows
            } else {
                allDirectoryRows.filter { r ->
                    r.displayName.lowercase(PolishLocale).contains(normNewQuery) ||
                        r.roleName.lowercase(PolishLocale).contains(normNewQuery)
                }
            }
        }
        val groupedDirectory = remember(matchingDirectory) {
            ContactDepartment.entries
                .map { dept -> dept to matchingDirectory.filter { it.department == dept } }
                .filter { it.second.isNotEmpty() }
        }

        AlertDialog(
            onDismissRequest = { newChatDialogOpen = false },
            containerColor = Slate900,
            title = {
                Text("Nowa konwersacja", color = Slate50, fontWeight = FontWeight.Bold)
            },
            text = {
                Column(
                    modifier = Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedTextField(
                        value = newChatQuery,
                        onValueChange = { newChatQuery = it },
                        modifier = Modifier.fillMaxWidth(),
                        placeholder = { Text("Szukaj osoby, działu, magazynu...", color = Slate400) },
                        singleLine = true,
                        leadingIcon = {
                            Icon(Icons.Default.Search, contentDescription = null, tint = Slate400)
                        },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedTextColor = Slate50,
                            unfocusedTextColor = Slate50,
                            focusedBorderColor = AccentMeldunek,
                            unfocusedBorderColor = Slate700
                        ),
                        shape = RoundedCornerShape(12.dp)
                    )

                    if (groupedDirectory.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 20.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("Brak pasujących kontaktów.", color = Slate400)
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier
                                .fillMaxWidth()
                                .heightIn(max = 360.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            groupedDirectory.forEach { (dept, deptRows) ->
                                item(key = "dir_header_${dept.name}") {
                                    Text(
                                        text = dept.title,
                                        style = MaterialTheme.typography.labelSmall,
                                        fontWeight = FontWeight.Bold,
                                        color = Slate300,
                                        modifier = Modifier.padding(top = 6.dp, bottom = 2.dp)
                                    )
                                }
                                items(deptRows, key = { "dir_${it.uid}" }) { row ->
                                    DirectContactCard(
                                        row = row.copy(lastMessagePreview = ""),
                                        onClick = {
                                            newChatDialogOpen = false
                                            selectedTab = MessengerMainTab.PEOPLE
                                            openDirectChat(row)
                                        }
                                    )
                                }
                            }
                        }
                    }
                }
            },
            confirmButton = {},
            dismissButton = {
                TextButton(onClick = { newChatDialogOpen = false }) {
                    Text("Zamknij", color = Slate300)
                }
            }
        )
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
                        if (doc.storagePath.isNotBlank() || doc.driveFileId.isNotBlank()) {
                            HorizontalDivider(color = Slate700)
                            Text("Oryginał dokumentu (skan):", color = Slate300, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
                            when {
                                scanLoading -> {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(140.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Slate950),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        CircularProgressIndicator(color = AccentMeldunek, modifier = Modifier.size(28.dp))
                                    }
                                }
                                scanBitmap != null -> {
                                    Image(
                                        bitmap = scanBitmap!!.asImageBitmap(),
                                        contentDescription = "Podgląd oryginału dokumentu",
                                        contentScale = ContentScale.Fit,
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .heightIn(max = 220.dp)
                                            .clip(RoundedCornerShape(10.dp))
                                            .background(Color.White)
                                            .clickable { fullScreenScanOpen = true }
                                    )
                                    OutlinedButton(
                                        onClick = { fullScreenScanOpen = true },
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Text("Powiększ oryginał dokumentu", color = AccentMeldunek)
                                    }
                                }
                                !scanError.isNullOrBlank() -> {
                                    Text("Nie udało się pobrać skanu: $scanError", color = Slate400, style = MaterialTheme.typography.labelSmall)
                                }
                            }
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

    if (fullScreenScanOpen && scanBitmap != null) {
        Dialog(
            onDismissRequest = { fullScreenScanOpen = false },
            properties = DialogProperties(usePlatformDefaultWidth = false)
        ) {
            var scale by remember { mutableStateOf(1f) }
            var offset by remember { mutableStateOf(Offset.Zero) }
            val transformState = rememberTransformableState { zoomChange, panChange, _ ->
                scale = (scale * zoomChange).coerceIn(1f, 5f)
                offset = if (scale > 1f) offset + panChange else Offset.Zero
            }
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(Color.Black)
            ) {
                Image(
                    bitmap = scanBitmap!!.asImageBitmap(),
                    contentDescription = "Pełny skan dokumentu",
                    contentScale = ContentScale.Fit,
                    modifier = Modifier
                        .fillMaxSize()
                        .graphicsLayer(
                            scaleX = scale,
                            scaleY = scale,
                            translationX = offset.x,
                            translationY = offset.y
                        )
                        .transformable(state = transformState)
                )
                IconButton(
                    onClick = { fullScreenScanOpen = false },
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(16.dp)
                        .clip(CircleShape)
                        .background(Slate900.copy(alpha = 0.8f))
                ) {
                    Icon(Icons.Default.Close, contentDescription = "Zamknij", tint = Slate50)
                }
            }
        }
    }
}
