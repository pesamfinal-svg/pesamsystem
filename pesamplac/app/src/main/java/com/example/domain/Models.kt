package com.example.domain

import androidx.compose.runtime.Immutable

/**
 * Type-safe navigation destinations matching the PESAM PLAC web module routes.
 */
sealed interface Screen {
    data object Login : Screen
    data object Hub : Screen
    data object Meldunek : Screen
    data object Zamowienia : Screen
    data object Protokol : Screen
    data object ZwrotBezProtokolu : Screen
    data object Resztki : Screen
    data object Inwentaryzacja : Screen
    data object Tarnow : Screen
}

/**
 * Exact 7 RBAC permission keys matching permissions.ts on the Next.js backend.
 */
object PermissionKeys {
    const val MELDUNEK = "placMeldunek"
    const val ZAMOWIENIA = "placZamowienia"
    const val PROTOKOL = "placProtokol"
    const val ZWROT_BEZ_PROTOKOLU = "placZwrotBezProtokolu"
    const val RESZTKI = "placResztki"
    const val INWENTARYZACJA = "placInwentaryzacja"
    const val TARNOW = "placTarnow"

    val ALL = setOf(
        MELDUNEK,
        ZAMOWIENIA,
        PROTOKOL,
        ZWROT_BEZ_PROTOKOLU,
        RESZTKI,
        INWENTARYZACJA,
        TARNOW
    )
}

@Immutable
data class UserProfile(
    val uid: String,
    val email: String,
    val displayName: String,
    val roleName: String,
    val permissions: Set<String>,
    val isLocalPreview: Boolean = false
)

enum class MeldunekTrack(val label: String, val shortLabel: String, val description: String) {
    WZ("Dokument WZ", "WZ", "Wydanie zewnętrzne — zdjęcie lub głos"),
    INVOICE("Faktura / KSeF", "FAKTURA", "Faktura papierowa lub KSeF bez papieru"),
    PARAGON("Paragon", "PARAGON", "Zakup gotówkowy / kartą z kategorią")
}

enum class MeldunekMode(val apiCode: String, val label: String) {
    WZ_PHOTO("WZ_PHOTO", "Zdjęcie WZ"),
    WZ_VOICE("WZ_VOICE", "Meldunek głosowy WZ"),
    INVOICE_PHOTO("INVOICE_PHOTO", "Zdjęcie faktury"),
    KSEF_VOICE("KSEF_VOICE", "KSeF (głos / formularz)"),
    PARAGON_PHOTO("PARAGON_PHOTO", "Zdjęcie paragonu"),
    PARAGON_VOICE("PARAGON_VOICE", "Paragon (głosowo)")
}

enum class ParagonCategory(val code: String, val label: String) {
    MATERIAL("MATERIAL", "Materiał"),
    NAPRAWA("NAPRAWA", "Naprawa"),
    PALIWO("PALIWO", "Paliwo"),
    NARZEDZIA("NARZĘDZIA", "Narzędzia"),
    INNE("INNE", "Inne")
}

object QuickVendors {
    val LIST = listOf(
        "Ogrodnik Ruciak",
        "CMB Dębica",
        "Bricoman / Brico",
        "SIG",
        "Castorama"
    )
}

object SyncStatus {
    const val PENDING_SYNC = "PENDING_SYNC"
    const val SYNCING = "SYNCING"
    const val ERROR = "ERROR"
}

@Immutable
data class Site(
    val id: String,
    val name: String,
    val address: String = "",
    val active: Boolean = true
)

@Immutable
data class EquipmentItem(
    val id: String,
    val name: String,
    val category: String = "",
    val unit: String = "szt."
)

@Immutable
data class ImageQualityReport(
    val width: Int,
    val height: Int,
    val laplacianVariance: Double,
    val meanBrightness: Double,
    val isBlurry: Boolean,
    val isTooDark: Boolean,
    val isOverexposed: Boolean
) {
    val hasWarning: Boolean get() = isBlurry || isTooDark || isOverexposed

    fun summaryWarning(): String {
        val issues = mutableListOf<String>()
        if (isBlurry) issues.add("rozmyte")
        if (isTooDark) issues.add("za ciemne")
        if (isOverexposed) issues.add("prześwietlone")
        return if (issues.isEmpty()) "Jakość OK" else "Uwaga: zdjęcie ${issues.joinToString(", ")}"
    }
}

@Immutable
data class PhotoPage(
    val id: String,
    val compressedPath: String,
    val hdOriginalPath: String,
    val quality: ImageQualityReport,
    val pageIndex: Int
)

@Immutable
data class OrderItem(
    val id: String,
    val siteId: String,
    val siteName: String,
    val description: String,
    val itemsSummary: String,
    val date: String,
    val status: String,
    val assignedDriver: String = "",
    val priority: String = "NORMAL"
)

@Immutable
data class InventoryItem(
    val id: String,
    val name: String,
    val category: String,
    val location: String,
    val status: String,
    val quantity: Double,
    val unit: String = "szt.",
    val isResidual: Boolean = false,
    val needsService: Boolean = false,
    val notes: String = "",
    val photoUrl: String = ""
)

@Immutable
data class InventoryHistoryEntry(
    val id: String,
    val action: String,
    val details: String,
    val author: String,
    val timestampLabel: String
)

@Immutable
data class ProtocolRecord(
    val id: String,
    val siteName: String,
    val direction: String,
    val date: String,
    val status: String,
    val author: String = "",
    val notes: String = ""
)

@Immutable
data class TarnowDocEntry(
    val nazwa: String = "",
    val ilosc: Int = 1,
    val uwagi: String = ""
)

@Immutable
data class TarnowRecord(
    val id: String,
    val title: String,
    val date: String,
    val status: String,
    val summary: String,
    val docxUrl: String = "",
    val videoUrl: String = "",
    val pracownik: String = "",
    val teczkaOpis: String = "",
    val dataOd: String = "",
    val dataDo: String = "",
    val uwagi: String = "",
    val videoSizeMb: Double = 0.0,
    val createdBy: String = "",
    val dokumenty: List<TarnowDocEntry> = emptyList()
)

@Immutable
data class VendorCheckWarning(
    val code: String = "",
    val message: String = "",
    val severity: String = "WARNING"
)

@Immutable
data class ExtractedDocDraft(
    val id: String = "",
    val docType: String = "WZ",
    val docNumber: String = "",
    val vendorName: String = "",
    val vendorNip: String = "",
    val eventDate: String = "",
    val netAmount: String = "",
    val grossAmount: String = "",
    val itemsSummary: String = "",
    val mathVerified: Boolean = false,
    val driverStatus: String = "WAITING_BIURO",
    val isExtraPayload: Boolean = false
)

@Immutable
data class ReceiptPreviewDraft(
    val amount: String = "",
    val vendor: String = "",
    val description: String = "",
    val category: String = "MATERIAL",
    val eventDate: String = ""
)

@Immutable
data class DriverSubmission(
    val id: String,
    val docType: String,
    val docNumber: String,
    val vendor: String,
    val siteName: String,
    val timeLabel: String,
    val status: String,
    val hdArchived: Boolean,
    val driverStatus: String = "WAITING_BIURO", // BOOKED | WAITING_BIURO | REJECTED_BIURO
    val sourceType: String = "", // driver-note | documentAudit | site_expense
    val isEditable: Boolean = false,
    val rawText: String = ""
)

@Immutable
data class RecoveryQueueItem(
    val id: String,
    val docNumber: String,
    val reason: String,
    val siteName: String,
    val status: String
)

@Immutable
data class ChatMessage(
    val id: String,
    val isUser: Boolean,
    val text: String,
    val timestamp: Long = System.currentTimeMillis()
)

@Immutable
data class VoiceReplyState(
    val speechReply: String,
    val quickReplies: List<String> = emptyList(),
    val navigateTo: String? = null
)

fun mapNavigateRoute(route: String?): Screen? {
    if (route.isNullOrBlank()) return null
    val normalized = route.lowercase()
    return when {
        normalized.contains("meldunek") -> Screen.Meldunek
        normalized.contains("zamowienia") || normalized.contains("zamówienia") -> Screen.Zamowienia
        normalized.contains("zwrot-bez") || normalized.contains("zwrot_bez") -> Screen.ZwrotBezProtokolu
        normalized.contains("protokol") || normalized.contains("protokół") -> Screen.Protokol
        normalized.contains("resztki") -> Screen.Resztki
        normalized.contains("inwentaryzacja") -> Screen.Inwentaryzacja
        normalized.contains("tarnow") || normalized.contains("tarnów") -> Screen.Tarnow
        normalized == "/plac" || normalized == "hub" -> Screen.Hub
        else -> null
    }
}
