package pl.pesam.plac.domain

import androidx.compose.runtime.Immutable

/**
 * Exact 7 permission keys matching `src/lib/auth/permissions.ts` in pesam-system.
 */
object PermissionKeys {
    const val MELDUNEK = "placMeldunek"
    const val ZAMOWIENIA = "placZamowienia"
    const val PROTOKOL = "placProtokol"
    const val ZWROT_BEZ_PROTOKOLU = "placZwrotBezProtokolu"
    const val RESZTKI = "placResztki"
    const val INWENTARYZACJA = "placInwentaryzacja"
    const val TARNOW = "placTarnow"

    val ALL = listOf(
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
    val firstName: String = "",
    val lastName: String = "",
    val displayName: String,
    val roleId: String = "",
    val roleName: String = "Pracownik placu",
    val rolePermissions: Map<String, Boolean> = emptyMap(),
    val permissionOverrides: Map<String, Boolean> = emptyMap(),
    val assignedSites: List<String> = emptyList()
) {
    /**
     * Exact parity with `hasPermission()` in `src/lib/auth/permissions.ts`:
     * 1) `permissionOverrides` takes precedence over role permissions.
     * 2) Falls back to `rolePermissions`.
     * 3) Strict fail-closed default (`false`) when a key is not present.
     */
    fun hasPermission(key: String): Boolean {
        if (permissionOverrides.containsKey(key)) {
            return permissionOverrides[key] == true
        }
        if (rolePermissions.containsKey(key)) {
            return rolePermissions[key] == true
        }
        return false
    }

    fun hasAnyPlacPermission(): Boolean = PermissionKeys.ALL.any { hasPermission(it) }
}

enum class PlacRoute(val route: String) {
    LOGIN("login"),
    HUB("hub"),
    MELDUNEK("plac/meldunek"),
    ZAMOWIENIA("plac/zamowienia"),
    PROTOKOL("plac/protokol"),
    ZWROT_BEZ_PROTOKOLU("plac/zwrot-bez-protokolu"),
    RESZTKI("plac/resztki"),
    INWENTARYZACJA("plac/inwentaryzacja"),
    TARNOW("plac/tarnow"),
    MESSENGER("plac/messenger")
}

object SyncStatus {
    const val WAITING_FOR_INGEST = "WAITING_FOR_INGEST"
    const val PENDING_SYNC = "PENDING_SYNC"
    const val SYNCING = "SYNCING"
    const val ERROR = "ERROR"
}

enum class MeldunekTrack(val label: String, val subtitle: String) {
    WZ("WZ (Dostawa)", "Dokument WZ ze zdjęciem dla Fintable AI lub głos"),
    INVOICE("Faktura bez WZ", "Zakup bezpośredni ze zdjęciem lub na KSeF bez papieru"),
    PARAGON("Paragon", "Drobny wydatek z budowy lub paliwo")
}

enum class MeldunekMode(val apiCode: String, val label: String) {
    WZ_PHOTO("WZ_PHOTO", "WZ (Zdjęcie)"),
    WZ_VOICE("WZ_VOICE", "WZ (Głos / Notatka)"),
    INVOICE_PHOTO("INVOICE_PHOTO", "Faktura (Zdjęcie)"),
    KSEF_VOICE("KSEF_VOICE", "KSeF (Bez papieru)"),
    PARAGON_PHOTO("PARAGON_PHOTO", "Paragon (Zdjęcie)"),
    PARAGON_VOICE("PARAGON_VOICE", "Paragon (Głos / Opis)")
}

enum class ParagonCategory(val code: String, val label: String) {
    MATERIAL("MATERIAL", "Materiały"),
    PALIWO("PALIWO", "Paliwo"),
    NAPRAWA("NAPRAWA", "Naprawa / Serwis"),
    NARZEDZIA("NARZEDZIA", "Narzędzia"),
    INNE("INNE", "Inne")
}

object QuickVendors {
    val LIST = listOf(
        "Castorama",
        "Leroy Merlin",
        "PSB Mrówka",
        "Bricomarché",
        "Obi",
        "Orlen",
        "BP",
        "Circle K",
        "Hilti",
        "Würth",
        "Budmat",
        "Hurtownia lokalna"
    )
}

@Immutable
data class Site(
    val id: String,
    val name: String,
    val address: String = "",
    val active: Boolean = true,
    val managerName: String = ""
)

@Immutable
data class PhotoPage(
    val pageIndex: Int,
    val compressedPath: String,
    val hdOriginalPath: String,
    val blurScore: Double,
    val brightness: Double,
    val isBlurry: Boolean,
    val isDark: Boolean,
    val isOverexposed: Boolean
)

@Immutable
data class ExtractedLineItem(
    val lp: Int = 1,
    val rawName: String = "",
    val quantity: Double = 0.0,
    val rawUnit: String = "szt",
    val unitPriceNet: Double? = null,
    val totalNet: Double? = null,
    val vatRate: Double? = null,
    val discountPct: Double? = null
)

@Immutable
data class ExtractedDocDraft(
    val id: String,
    val docType: String,
    val docNumber: String,
    val vendorName: String,
    val vendorNip: String,
    val eventDate: String,
    val netAmount: String,
    val vatAmount: String = "",
    val grossAmount: String,
    val currency: String = "PLN",
    val items: List<ExtractedLineItem> = emptyList(),
    val itemsSummary: String,
    val mathVerified: Boolean,
    val driverStatus: String,
    val isExtraPayload: Boolean = false
)

@Immutable
data class VendorCheckWarning(
    val code: String,
    val message: String,
    val severity: String
)

@Immutable
data class ReceiptPreviewDraft(
    val amount: String = "",
    val vendor: String = "",
    val description: String = "",
    val category: String = ParagonCategory.MATERIAL.code,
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
    val driverStatus: String,
    val sourceType: String,
    val isEditable: Boolean,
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
data class EquipmentItem(
    val id: String,
    val name: String,
    val category: String,
    val unit: String = "szt."
)

@Immutable
data class OrderLineItem(
    val id: String = "",
    val name: String,
    val quantity: Double = 1.0,
    val unit: String = "szt.",
    val category: String = ""
)

@Immutable
data class OrderItem(
    val id: String,
    val orderId: String = "",
    val siteId: String,
    val siteName: String,
    val description: String,
    val itemsSummary: String,
    val lineItems: List<OrderLineItem> = emptyList(),
    val date: String,
    val timeLabel: String = "--:--",
    val dayType: String = "TODAY",
    val status: String,
    val assignedDriver: String = "",
    val priority: String = "NORMAL"
)

@Immutable
data class AccessoryItem(
    val name: String,
    val quantity: Int = 1,
    val mustReturn: Boolean = false
)

@Immutable
data class InventoryItem(
    val id: String,
    val name: String,
    val type: String = "BULK",
    val inventoryNumber: String = "",
    val category: String,
    val subcategory: String = "",
    val location: String,
    val status: String,
    val quantity: Double,
    val totalQuantity: Double = quantity,
    val unit: String = "szt.",
    val isResidual: Boolean = false,
    val needsService: Boolean = false,
    val notes: String = "",
    val photoUrl: String = "",
    val allocations: Map<String, Int> = emptyMap(),
    val accessories: List<AccessoryItem> = emptyList()
)

@Immutable
data class StorageZone(
    val id: String,
    val name: String,
    val description: String = "",
    val totalCapacity: Int = 20,
    val currentOccupied: Int = 0,
    val categories: List<String> = emptyList()
) {
    val occupancyPercent: Int
        get() = if (totalCapacity > 0) ((currentOccupied * 100.0) / totalCapacity).toInt().coerceIn(0, 100) else 0
}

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
    val author: String,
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
    val summary: String = "",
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
data class VoiceReplyState(
    val speechReply: String = "",
    val quickReplies: List<String> = emptyList(),
    val navigateTo: String? = null
)

object ResidualCategoriesCatalog {
    val DEFAULT = listOf(
        "pustaki" to "Pustaki i cegły",
        "kable-elektryka" to "Kable i elektryka",
        "szalunki" to "Szalunki i drewno",
        "stal-ogrodzenia" to "Stal i ogrodzenia",
        "kanalizacja-odwodnienia" to "Kanalizacja i odwodnienia",
        "farby-chemia" to "Farby i chemia",
        "pianki-silikony" to "Pianki i silikony",
        "kleje" to "Kleje i zaprawy",
        "plyty-gk" to "Płyty GK i profile",
        "gipsy-gladzie" to "Gipsy i gładzie",
        "izolacje-folie" to "Izolacje i folie",
        "inne" to "Inne materiały"
    )
}
