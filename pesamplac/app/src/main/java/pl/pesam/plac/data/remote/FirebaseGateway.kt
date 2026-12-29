package pl.pesam.plac.data.remote

import android.content.Context
import android.net.Uri
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.Source
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import kotlinx.coroutines.tasks.await
import pl.pesam.plac.domain.AccessoryItem
import pl.pesam.plac.domain.InventoryHistoryEntry
import pl.pesam.plac.domain.InventoryItem
import pl.pesam.plac.domain.OrderItem
import pl.pesam.plac.domain.OrderLineItem
import pl.pesam.plac.domain.PlacServerConfig
import pl.pesam.plac.domain.ProtocolRecord
import pl.pesam.plac.domain.ServerCameraConfig
import pl.pesam.plac.domain.ServerCategory
import pl.pesam.plac.domain.Site
import pl.pesam.plac.domain.StorageZone
import pl.pesam.plac.domain.TarnowDocEntry
import pl.pesam.plac.domain.TarnowRecord
import pl.pesam.plac.domain.UserProfile
import java.io.File
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

/**
 * Gateway to Firebase project `pesam-system-81165` (Auth, Firestore, Storage).
 * Mirrors web `AuthContext.tsx` & `permissions.ts` fail-closed RBAC semantics.
 */
class FirebaseGateway(private val context: Context) {

    fun isFirebaseConfigured(): Boolean {
        return try {
            FirebaseApp.getApps(context).isNotEmpty()
        } catch (_: Exception) {
            false
        }
    }

    private fun authOrNull(): FirebaseAuth? =
        if (isFirebaseConfigured()) FirebaseAuth.getInstance() else null

    private fun firestoreOrNull(): FirebaseFirestore? =
        if (isFirebaseConfigured()) FirebaseFirestore.getInstance() else null

    private fun storageOrNull(): FirebaseStorage? =
        if (isFirebaseConfigured()) FirebaseStorage.getInstance() else null

    fun currentUserEmail(): String? = authOrNull()?.currentUser?.email

    fun currentUserUid(): String? = authOrNull()?.currentUser?.uid

    fun currentUserDisplayName(): String {
        val user = authOrNull()?.currentUser
        return user?.displayName?.takeIf { it.isNotBlank() }
            ?: currentUserEmail()?.substringBefore("@")?.takeIf { it.isNotBlank() }
            ?: "Pracownik"
    }

    suspend fun getIdTokenBlockingOrNull(forceRefresh: Boolean = false): String? {
        val user = authOrNull()?.currentUser ?: return null
        return try {
            user.getIdToken(forceRefresh).await().token
        } catch (_: Exception) {
            null
        }
    }

    suspend fun signInWithEmailPassword(email: String, password: String): Result<UserProfile> {
        val auth = authOrNull()
            ?: return Result.failure(IllegalStateException("Brak pliku google-services.json dla projektu pesam-system-81165."))
        return try {
            val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
            val user = result.user ?: return Result.failure(IllegalStateException("Brak danych użytkownika."))
            val profile = loadUserProfileAndPermissions(user.uid, user.email.orEmpty())
                ?: return Result.failure(IllegalStateException("Brak dokumentu użytkownika w bazie PESAM."))
            Result.success(profile)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun loadCurrentUserProfile(): UserProfile? {
        val user = authOrNull()?.currentUser ?: return null
        return try {
            loadUserProfileAndPermissions(user.uid, user.email.orEmpty())
        } catch (_: Exception) {
            null
        }
    }

    /**
     * Exact parity with `src/lib/auth/AuthContext.tsx`:
     * reads `users/{uid}` (`firstName`, `lastName`, `roleId`, `permissionOverrides`, `assignedSites`)
     * and `roles/{roleId}` (`name`, `permissions`). Never grants wildcard permissions on error.
     */
    private suspend fun loadUserProfileAndPermissions(uid: String, email: String): UserProfile? {
        val db = firestoreOrNull() ?: return null
        val userDoc = db.collection("users").document(uid).get().await()
        if (!userDoc.exists()) return null

        val firstName = userDoc.getString("firstName").orEmpty().trim()
        val lastName = userDoc.getString("lastName").orEmpty().trim()
        val fullName = listOf(firstName, lastName).filter { it.isNotBlank() }.joinToString(" ")
        val displayName = fullName.ifBlank {
            userDoc.getString("displayName")
                ?: userDoc.getString("name")
                ?: email.substringBefore("@")
        }

        val roleId = userDoc.getString("roleId") ?: userDoc.getString("role").orEmpty()
        var roleName = userDoc.getString("roleName") ?: "Pracownik placu"
        val rolePermissions = mutableMapOf<String, Boolean>()

        if (roleId.isNotBlank()) {
            val roleDoc = db.collection("roles").document(roleId).get().await()
            if (roleDoc.exists()) {
                roleName = roleDoc.getString("name") ?: roleName
                val permsMap = roleDoc.get("permissions") as? Map<*, *>
                permsMap?.forEach { (k, v) ->
                    if (k is String && v is Boolean) {
                        rolePermissions[k] = v
                    }
                }
            }
        }

        val permissionOverrides = mutableMapOf<String, Boolean>()
        val rawOverrides = (userDoc.get("permissionOverrides") ?: userDoc.get("permissions")) as? Map<*, *>
        rawOverrides?.forEach { (k, v) ->
            if (k is String && v is Boolean) {
                permissionOverrides[k] = v
            }
        }

        val assignedSites = (userDoc.get("assignedSites") as? List<*>)
            ?.filterIsInstance<String>()
            .orEmpty()

        return UserProfile(
            uid = uid,
            email = email,
            firstName = firstName,
            lastName = lastName,
            displayName = displayName,
            roleId = roleId,
            roleName = roleName,
            rolePermissions = rolePermissions,
            permissionOverrides = permissionOverrides,
            assignedSites = assignedSites
        )
    }

    fun signOut() {
        authOrNull()?.signOut()
    }

    suspend fun fetchSites(fromServer: Boolean = false): List<Site> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = if (fromServer) {
            try {
                db.collection("sites").get(Source.SERVER).await()
            } catch (_: Exception) {
                db.collection("sites").get(Source.DEFAULT).await()
            }
        } else {
            db.collection("sites").get().await()
        }
        return snap.documents.mapNotNull { doc ->
            val name = doc.getString("name") ?: doc.getString("siteName") ?: return@mapNotNull null
            Site(
                id = doc.id,
                name = name,
                address = doc.getString("location") ?: doc.getString("address").orEmpty(),
                active = doc.getBoolean("active") ?: (doc.getString("status")?.lowercase() != "zakonczona"),
                managerName = doc.getString("managerName").orEmpty()
            )
        }.sortedBy { it.name.lowercase() }
    }

    suspend fun fetchAllOrders(limitCount: Long = 200): List<OrderItem> {
        val db = firestoreOrNull() ?: return emptyList()
        val dateFormat = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        val timeFormat = SimpleDateFormat("HH:mm", Locale.US)

        val snap = try {
            db.collection("orders")
                .orderBy("createdAt", Query.Direction.DESCENDING)
                .limit(limitCount)
                .get()
                .await()
        } catch (_: Exception) {
            db.collection("orders")
                .limit(limitCount)
                .get()
                .await()
        }

        val todayCal = Calendar.getInstance()
        val todayKey = dateFormat.format(todayCal.time)
        val yesterdayCal = Calendar.getInstance().apply { add(Calendar.DAY_OF_YEAR, -1) }
        val yesterdayKey = dateFormat.format(yesterdayCal.time)

        return snap.documents.map { doc ->
            val rawDate = doc.get("createdAt")
                ?: doc.get("date")
                ?: doc.get("orderDate")
                ?: doc.get("deliveryDate")
                ?: doc.get("scheduledDate")
            val parsedDateObj = parseFirestoreDateObj(rawDate)
            val normalizedDate = parsedDateObj?.let { dateFormat.format(it) } ?: ""
            val timeLabel = parsedDateObj?.let { timeFormat.format(it) } ?: "--:--"
            val dayType = when {
                normalizedDate == todayKey || normalizedDate > todayKey -> "TODAY"
                normalizedDate == yesterdayKey -> "YESTERDAY"
                else -> "OLDER"
            }

            val rawItems = doc.get("items") ?: doc.get("itemsSummary")
            val parsedLineItems = parseOrderLineItems(rawItems)
            val itemsSummary = formatOrderItems(rawItems)

            val siteName = doc.getString("siteName")
                ?: doc.getString("constructionSite")
                ?: doc.getString("site")
                ?: "Budowa"

            val description = doc.getString("description")
                ?: doc.getString("notes")
                ?: doc.getString("comment")
                ?: ""

            val assignedDriver = doc.getString("assignedDriver")
                ?: doc.getString("driverName")
                ?: doc.getString("driver")
                ?: doc.getString("orderedByName")
                ?: ""

            val sortKey = parsedDateObj?.time ?: 0L

            OrderItem(
                id = doc.id,
                orderId = doc.getString("orderId") ?: doc.id,
                siteId = doc.getString("siteId").orEmpty(),
                siteName = siteName,
                description = description,
                itemsSummary = itemsSummary,
                lineItems = parsedLineItems,
                date = normalizedDate,
                timeLabel = timeLabel,
                dayType = dayType,
                status = (doc.getString("status") ?: "NOWE").trim(),
                assignedDriver = assignedDriver,
                priority = doc.getString("priority") ?: "NORMAL"
            ) to sortKey
        }
            .sortedWith(
                compareByDescending<Pair<OrderItem, Long>> { it.first.date }
                    .thenByDescending { it.second }
            )
            .map { it.first }
    }

    private fun parseOrderLineItems(raw: Any?): List<OrderLineItem> {
        if (raw is String) {
            return raw.split(Regex("[\r\n,;]+"))
                .map { it.trim() }
                .filter { it.isNotBlank() }
                .mapIndexed { idx, part ->
                    OrderLineItem(id = "str_$idx", name = part, quantity = 1.0, unit = "szt.")
                }
        }
        val list = raw as? List<*> ?: return emptyList()
        return list.mapIndexedNotNull { idx, entry ->
            when (entry) {
                is String -> entry.takeIf { it.isNotBlank() }?.let {
                    OrderLineItem(id = "line_$idx", name = it.trim())
                }
                is Map<*, *> -> {
                    val name = (entry["name"] ?: entry["material"] ?: entry["title"] ?: entry["item"])?.toString()?.trim()
                    if (name.isNullOrBlank()) null
                    else OrderLineItem(
                        id = entry["id"]?.toString()?.takeIf { it.isNotBlank() } ?: "line_$idx",
                        name = name,
                        quantity = (entry["quantity"] as? Number)?.toDouble()
                            ?: (entry["qty"] as? Number)?.toDouble()
                            ?: (entry["amount"] as? Number)?.toDouble()
                            ?: 1.0,
                        unit = entry["unit"]?.toString()?.trim().orEmpty().ifBlank { "szt." },
                        category = entry["category"]?.toString().orEmpty()
                    )
                }
                else -> null
            }
        }
    }

    private fun parseFirestoreDateObj(raw: Any?): Date? {
        return when (raw) {
            is com.google.firebase.Timestamp -> raw.toDate()
            is Date -> raw
            is Number -> {
                val millis = if (raw.toLong() > 10_000_000_000L) raw.toLong() else raw.toLong() * 1000L
                Date(millis)
            }
            is String -> {
                val trimmed = raw.trim()
                parseIsoDate(trimmed) ?: run {
                    if (trimmed.length >= 10 && trimmed[4] == '-' && trimmed[7] == '-') {
                        try {
                            SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(trimmed.substring(0, 10))
                        } catch (_: Exception) {
                            null
                        }
                    } else null
                }
            }
            else -> null
        }
    }

    private fun parseIsoDate(value: String): Date? {
        if (!value.contains("T")) return null
        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
            "yyyy-MM-dd'T'HH:mm:ss'Z'",
            "yyyy-MM-dd'T'HH:mm:ss.SSS",
            "yyyy-MM-dd'T'HH:mm:ss"
        )
        for (pattern in patterns) {
            try {
                val fmt = SimpleDateFormat(pattern, Locale.US)
                if (pattern.endsWith("'Z'")) fmt.timeZone = TimeZone.getTimeZone("UTC")
                return fmt.parse(value)
            } catch (_: Exception) {
            }
        }
        return null
    }

    private fun formatOrderItems(raw: Any?): String {
        return when (raw) {
            is String -> raw.trim()
            is List<*> -> raw.mapNotNull { entry ->
                when (entry) {
                    is String -> entry.takeIf { it.isNotBlank() }
                    is Map<*, *> -> {
                        val name = (entry["name"] ?: entry["material"] ?: entry["title"] ?: entry["item"])?.toString()?.trim()
                        val qty = entry["quantity"] ?: entry["qty"] ?: entry["amount"]
                        val unit = entry["unit"]?.toString()?.trim().orEmpty()
                        if (name.isNullOrBlank()) null
                        else if (qty != null) "$name ($qty${if (unit.isNotBlank()) " $unit" else ""})"
                        else name
                    }
                    else -> null
                }
            }.joinToString(", ")
            else -> ""
        }
    }

    suspend fun fetchInventory(): List<InventoryItem> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("inventory").get().await()
        return snap.documents.map { doc ->
            val availQty = (doc.get("availableQuantity") as? Number)?.toDouble()
                ?: (doc.get("quantity") as? Number)?.toDouble()
                ?: (doc.get("totalQuantity") as? Number)?.toDouble()
                ?: 1.0
            val totalQty = (doc.get("totalQuantity") as? Number)?.toDouble() ?: availQty

            val allocs = mutableMapOf<String, Int>()
            (doc.get("allocations") as? Map<*, *>)?.forEach { (k, v) ->
                if (k is String && v is Number) allocs[k] = v.toInt()
            }

            val accList = (doc.get("accessories") as? List<*>)?.mapNotNull { entry ->
                val map = entry as? Map<*, *> ?: return@mapNotNull null
                val accName = map["name"] as? String ?: return@mapNotNull null
                AccessoryItem(
                    name = accName,
                    quantity = (map["quantity"] as? Number)?.toInt() ?: 1,
                    mustReturn = map["mustReturn"] as? Boolean ?: false
                )
            }.orEmpty()

            val rawType = doc.getString("type")?.uppercase()
                ?: if (!doc.getString("inventoryNumber").isNullOrBlank()) "UNIQUE" else "BULK"

            InventoryItem(
                id = doc.id,
                name = doc.getString("name") ?: "Pozycja",
                type = rawType,
                inventoryNumber = doc.getString("inventoryNumber").orEmpty(),
                category = doc.getString("category") ?: "INNE",
                subcategory = doc.getString("subcategory").orEmpty(),
                location = doc.getString("currentLocation")
                    ?: doc.getString("location")
                    ?: "Plac główny",
                status = doc.getString("status") ?: "sprawne",
                quantity = availQty,
                totalQuantity = totalQty,
                unit = doc.getString("unit") ?: "szt.",
                isResidual = doc.getBoolean("isResidual") ?: false,
                needsService = doc.getBoolean("needsService")
                    ?: (doc.getString("status")?.equals("serwis", ignoreCase = true) == true),
                notes = doc.getString("additionalInfo") ?: doc.getString("notes").orEmpty(),
                photoUrl = doc.getString("imageUrl") ?: doc.getString("photoUrl").orEmpty(),
                allocations = allocs,
                accessories = accList
            )
        }.sortedBy { it.name.lowercase() }
    }

    suspend fun fetchInventoryHistory(itemId: String): List<InventoryHistoryEntry> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("inventory")
            .document(itemId)
            .collection("history")
            .get()
            .await()
        return snap.documents.map { doc ->
            InventoryHistoryEntry(
                id = doc.id,
                action = doc.getString("type") ?: doc.getString("action") ?: "ZMIANA",
                details = doc.getString("description") ?: doc.getString("details").orEmpty(),
                author = doc.getString("user") ?: doc.getString("author").orEmpty(),
                timestampLabel = doc.getString("documentDate")
                    ?: doc.getString("date")?.take(10)
                    ?: doc.getString("timestamp").orEmpty()
            )
        }.sortedByDescending { it.timestampLabel }
    }

    /**
     * Transactional service entry matching `src/app/plac/inwentaryzacja/page.tsx`.
     */
    suspend fun addInventoryServiceEntry(
        itemId: String,
        date: String,
        newStatus: String,
        description: String,
        costPln: String,
        authorName: String
    ) {
        val db = firestoreOrNull() ?: return
        val normalizedStatus = newStatus.trim().lowercase()
        val fullDesc = buildString {
            append(description.trim().ifBlank { "Zmiana statusu / Wpis serwisowy (mobilnie)" })
            if (costPln.isNotBlank()) {
                append(" | Koszt: ${costPln.trim()} PLN")
            }
        }
        val entryDateIso = if (date.isNotBlank()) "${date}T12:00:00.000Z" else isoNowUtc()
        val docDate = date.ifBlank { entryDateIso.take(10) }

        db.runTransaction { transaction ->
            val itemRef = db.collection("inventory").document(itemId)
            val historyRef = db.collection("inventory").document(itemId).collection("history").document()
            transaction.update(
                itemRef,
                mapOf(
                    "status" to normalizedStatus,
                    "needsService" to (normalizedStatus == "serwis"),
                    "updatedAt" to isoNowUtc()
                )
            )
            transaction.set(
                historyRef,
                mapOf(
                    "date" to entryDateIso,
                    "documentDate" to docDate,
                    "type" to "SERWIS",
                    "description" to fullDesc,
                    "status" to normalizedStatus,
                    "user" to authorName
                )
            )
        }.await()
    }

    /**
     * Transactional BULK stock adjustment matching `src/app/plac/inwentaryzacja/page.tsx`.
     */
    suspend fun adjustBulkInventoryQuantity(
        itemId: String,
        isAbsoluteSet: Boolean,
        isAddition: Boolean,
        qtyValue: Double,
        authorName: String
    ): Pair<Double, Double> {
        val db = firestoreOrNull() ?: return 0.0 to 0.0
        var resultAvail = 0.0
        var resultTotal = 0.0

        db.runTransaction { transaction ->
            val itemRef = db.collection("inventory").document(itemId)
            val snap = transaction.get(itemRef)
            val curAvail = (snap.get("availableQuantity") as? Number)?.toDouble() ?: 0.0
            val curTotal = (snap.get("totalQuantity") as? Number)?.toDouble() ?: curAvail
            val statusStr = snap.getString("status") ?: "sprawne"

            val newAvail: Double
            val newTotal: Double
            val desc: String

            if (isAbsoluteSet) {
                val diff = qtyValue - curAvail
                newAvail = qtyValue.coerceAtLeast(0.0)
                newTotal = (curTotal + diff).coerceAtLeast(newAvail)
                desc = "Spis z natury na placu. Ustawiono fizyczny stan: $newAvail (Dostępne) / $newTotal (Suma)"
            } else {
                val delta = if (isAddition) qtyValue else -qtyValue
                newAvail = (curAvail + delta).coerceAtLeast(0.0)
                newTotal = (curTotal + delta).coerceAtLeast(newAvail)
                val sign = if (isAddition) "+" else "-"
                desc = "Korekta placu ($sign$qtyValue). Nowy stan: $newAvail (Dostępne) / $newTotal (Suma)"
            }

            transaction.update(
                itemRef,
                mapOf(
                    "availableQuantity" to newAvail,
                    "totalQuantity" to newTotal,
                    "updatedAt" to isoNowUtc()
                )
            )
            val historyRef = db.collection("inventory").document(itemId).collection("history").document()
            transaction.set(
                historyRef,
                mapOf(
                    "date" to isoNowUtc(),
                    "documentDate" to SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date()),
                    "type" to "KOREKTA",
                    "description" to desc,
                    "status" to statusStr,
                    "user" to authorName
                )
            )
            resultAvail = newAvail
            resultTotal = newTotal
        }.await()

        return resultAvail to resultTotal
    }

    suspend fun updateInventoryItem(itemId: String, updates: Map<String, Any>, historyNote: String) {
        val db = firestoreOrNull() ?: return
        val nowIso = isoNowUtc()
        val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        val mappedUpdates = updates.toMutableMap().apply {
            put("updatedAt", nowIso)
            if (containsKey("quantity")) {
                val qtyVal = get("quantity")!!
                put("availableQuantity", qtyVal)
                put("totalQuantity", qtyVal)
            }
            if (containsKey("location")) {
                put("currentLocation", get("location")!!)
            }
            if (containsKey("photoUrl")) {
                put("imageUrl", get("photoUrl")!!)
            }
        }
        db.collection("inventory").document(itemId).update(mappedUpdates).await()
        val statusVal = (updates["status"] as? String) ?: "zaktualizowano"
        db.collection("inventory").document(itemId).collection("history").add(
            mapOf(
                "date" to nowIso,
                "documentDate" to todayStr,
                "type" to "KOREKTA_TERENOWA",
                "description" to historyNote,
                "status" to statusVal.lowercase(),
                "user" to currentUserDisplayName()
            )
        ).await()
    }

    suspend fun fetchProtocols(): List<ProtocolRecord> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("protocols").limit(120).get().await()
        return snap.documents.map { doc ->
            ProtocolRecord(
                id = doc.id,
                siteName = doc.getString("siteName")
                    ?: doc.getString("sourceName")
                    ?: "Budowa",
                direction = doc.getString("direction")
                    ?: doc.getString("type")
                    ?: "ZWROT",
                date = doc.getString("date")
                    ?: doc.getString("documentDate")
                    ?: doc.getString("createdAt")?.take(10).orEmpty(),
                status = doc.getString("status") ?: "SZKIC",
                author = doc.getString("createdByName")
                    ?: doc.getString("driverName")
                    ?: doc.getString("author").orEmpty(),
                notes = doc.getString("notes").orEmpty()
            )
        }.sortedByDescending { it.date }
    }

    suspend fun saveDriverDraft(data: Map<String, Any>): String? {
        val db = firestoreOrNull() ?: return null
        val ref = db.collection("driver_drafts").add(data).await()
        return ref.id
    }

    suspend fun saveZwrotProtocol(payload: Map<String, Any>): String? {
        val db = firestoreOrNull() ?: return null
        val ref = db.collection("protocols").add(payload).await()
        val mirror = payload.toMutableMap().apply { put("id", ref.id) }
        db.collection("returns_without_protocol").document(ref.id).set(mirror).await()
        return ref.id
    }

    suspend fun fetchTarnowArchive(): List<TarnowRecord> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("tarnow_archive").get().await()
        return snap.documents.map { doc ->
            val pracownik = doc.getString("pracownik").orEmpty()
            val teczkaOpis = doc.getString("teczkaOpis").orEmpty()
            val uwagi = doc.getString("uwagi").orEmpty()
            val dateStr = doc.getString("dataWypelnienia")
                ?: doc.getString("createdAt")?.take(10)
                ?: doc.getString("date").orEmpty()
            val rawDocs = (doc.get("dokumenty") as? List<*>)?.mapNotNull { entry ->
                val map = entry as? Map<*, *> ?: return@mapNotNull null
                TarnowDocEntry(
                    nazwa = (map["nazwa"] as? String).orEmpty(),
                    ilosc = (map["ilosc"] as? Number)?.toInt() ?: 1,
                    uwagi = (map["uwagi"] as? String).orEmpty()
                )
            }.orEmpty()

            val summaryText = buildString {
                if (rawDocs.isNotEmpty()) {
                    append("Dokumenty (${rawDocs.size}): ")
                    append(rawDocs.take(4).joinToString(", ") {
                        if (it.ilosc > 1) "${it.nazwa} (${it.ilosc} szt.)" else it.nazwa
                    })
                    if (rawDocs.size > 4) append("…")
                }
                if (uwagi.isNotBlank()) {
                    if (isNotEmpty()) append("\n")
                    append(uwagi)
                }
                if (isEmpty() && teczkaOpis.isNotBlank()) {
                    append(teczkaOpis)
                }
            }

            TarnowRecord(
                id = doc.id,
                title = pracownik.ifBlank { doc.getString("title") ?: teczkaOpis.ifBlank { "Teczka Tarnów" } },
                date = dateStr,
                status = doc.getString("status") ?: "DO_PRZETWORZENIA",
                summary = summaryText.ifBlank { doc.getString("summary").orEmpty() },
                docxUrl = doc.getString("docxUrl").orEmpty(),
                videoUrl = doc.getString("videoUrl").orEmpty(),
                pracownik = pracownik,
                teczkaOpis = teczkaOpis,
                dataOd = doc.getString("dataOd").orEmpty(),
                dataDo = doc.getString("dataDo").orEmpty(),
                uwagi = uwagi,
                videoSizeMb = (doc.get("videoSizeMb") as? Number)?.toDouble() ?: 0.0,
                createdBy = doc.getString("createdBy").orEmpty(),
                dokumenty = rawDocs
            )
        }.sortedByDescending { it.date }
    }

    suspend fun uploadTarnowVideoToArchive(
        localFile: File,
        pracownikLabel: String,
        onProgress: (Int) -> Unit = {}
    ): Result<String> {
        val storage = storageOrNull()
            ?: return Result.failure(IllegalStateException("Brak konfiguracji Firebase Storage."))
        val db = firestoreOrNull()
            ?: return Result.failure(IllegalStateException("Brak konfiguracji Firestore."))
        return try {
            val uid = currentUserUid() ?: "anon"
            val ts = System.currentTimeMillis()
            val ext = localFile.extension.lowercase().let { if (it == "webm") "webm" else "mp4" }
            val remotePath = "tarnow_archive/${uid}_${ts}.$ext"
            val mime = if (ext == "webm") "video/webm" else "video/mp4"
            val metadata = StorageMetadata.Builder().setContentType(mime).build()
            val ref = storage.reference.child(remotePath)

            val task = ref.putFile(Uri.fromFile(localFile), metadata)
            task.addOnProgressListener { snap ->
                val total = snap.totalByteCount
                if (total > 0L) {
                    val pct = ((snap.bytesTransferred.toDouble() / total.toDouble()) * 100.0)
                        .roundToInt()
                        .coerceIn(0, 100)
                    onProgress(pct)
                }
            }
            task.await()
            val downloadUrl = ref.downloadUrl.await().toString()

            val sizeMb = ((localFile.length().toDouble() / (1024.0 * 1024.0)) * 10.0).roundToInt() / 10.0
            val todayStr = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
            val docRef = db.collection("tarnow_archive").add(
                mapOf(
                    "pracownik" to pracownikLabel.trim(),
                    "teczkaOpis" to "Teczka akt osobowych",
                    "dataOd" to "",
                    "dataDo" to "",
                    "dokumenty" to emptyList<Map<String, Any>>(),
                    "uwagi" to "",
                    "dataWypelnienia" to todayStr,
                    "videoUrl" to downloadUrl,
                    "videoPath" to remotePath,
                    "videoSizeMb" to sizeMb,
                    "createdBy" to currentUserDisplayName(),
                    "createdAt" to isoNowUtc(),
                    "status" to "DO_PRZETWORZENIA"
                )
            ).await()
            Result.success(docRef.id)
        } catch (e: Exception) {
            Result.failure(e)
        }
    }

    suspend fun updateTarnowArchiveWithAi(docId: String, data: TarnowAnalyzedDataDto) {
        val db = firestoreOrNull() ?: return
        val docsList = data.dokumenty.map {
            mapOf("nazwa" to it.nazwa, "ilosc" to it.ilosc, "uwagi" to it.uwagi)
        }
        db.collection("tarnow_archive").document(docId).update(
            mapOf(
                "pracownik" to data.pracownik,
                "teczkaOpis" to data.teczkaOpis,
                "dataOd" to data.dataOd,
                "dataDo" to data.dataDo,
                "dokumenty" to docsList,
                "uwagi" to data.uwagi,
                "status" to "PRZEANALIZOWANO"
            )
        ).await()
    }

    suspend fun uploadFileToStorage(remotePath: String, localFile: File): String? {
        val storage = storageOrNull() ?: return null
        val ref = storage.reference.child(remotePath)
        ref.putFile(Uri.fromFile(localFile)).await()
        return ref.downloadUrl.await().toString()
    }

    suspend fun saveResidualItem(data: Map<String, Any>): String? {
        val db = firestoreOrNull() ?: return null
        val ref = db.collection("inventory").add(data).await()
        return ref.id
    }

    suspend fun fetchServerConfigFromFirestore(): PlacServerConfig? {
        val db = firestoreOrNull() ?: return null
        return try {
            val doc = db.collection("config").document("plac_android").get().await()
            if (!doc.exists()) return null

            val enabledModules = (doc.get("enabledModules") as? Map<*, *>)
                ?.mapNotNull { (k, v) -> if (k is String && v is Boolean) k to v else null }
                ?.toMap()
                .orEmpty()
            val moduleLabels = (doc.get("moduleLabels") as? Map<*, *>)
                ?.mapNotNull { (k, v) -> if (k is String && v is String) k to v else null }
                ?.toMap()
                .orEmpty()
            val vendors = (doc.get("vendors") as? List<*>)
                ?.filterIsInstance<String>()
                .orEmpty()
            val categories = (doc.get("paragonCategories") as? List<*>)
                ?.mapNotNull { entry ->
                    val map = entry as? Map<*, *> ?: return@mapNotNull null
                    val code = map["code"] as? String ?: return@mapNotNull null
                    val label = map["label"] as? String ?: code
                    ServerCategory(code, label)
                }
                .orEmpty()

            val cam = doc.get("cameraConfig") as? Map<*, *>
            val cameraConfig = ServerCameraConfig(
                documentMaxEdgePx = (cam?.get("documentMaxEdgePx") as? Number)?.toInt() ?: 2400,
                documentJpegQuality = (cam?.get("documentJpegQuality") as? Number)?.toInt() ?: 85,
                receiptMaxEdgePx = (cam?.get("receiptMaxEdgePx") as? Number)?.toInt() ?: 1800,
                receiptJpegQuality = (cam?.get("receiptJpegQuality") as? Number)?.toInt() ?: 84,
                blurThreshold = (cam?.get("blurThreshold") as? Number)?.toDouble() ?: 95.0,
                darkThreshold = (cam?.get("darkThreshold") as? Number)?.toDouble() ?: 55.0,
                overexposedThreshold = (cam?.get("overexposedThreshold") as? Number)?.toDouble() ?: 218.0,
                autoFlattenDocument = cam?.get("autoFlattenDocument") as? Boolean ?: true,
                autoCropBackground = cam?.get("autoCropBackground") as? Boolean ?: true,
                enhanceContrast = cam?.get("enhanceContrast") as? Boolean ?: true,
                autoShutterWhenFocused = cam?.get("autoShutterWhenFocused") as? Boolean ?: false
            )

            PlacServerConfig(
                version = (doc.getLong("version") ?: 1L).toInt(),
                minAppVersion = doc.getString("minAppVersion") ?: "2.0.0",
                announcement = doc.getString("announcement"),
                maintenanceMode = doc.getBoolean("maintenanceMode") ?: false,
                maintenanceMessage = doc.getString("maintenanceMessage"),
                enabledModules = enabledModules,
                moduleLabels = moduleLabels,
                vendors = vendors,
                paragonCategories = categories,
                cameraConfig = cameraConfig,
                source = "firestore",
                syncedAtMs = System.currentTimeMillis()
            )
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchResidualCategories(): List<String> {
        val db = firestoreOrNull() ?: return emptyList()
        return try {
            val doc = db.collection("settings").document("residual_categories").get().await()
            if (!doc.exists()) return emptyList()
            val data = doc.data.orEmpty()
            extractStringLabels(data, preferredKeys = listOf("categories", "items", "list", "names"))
        } catch (_: Exception) {
            emptyList()
        }
    }

    suspend fun fetchStorageZones(): List<StorageZone> {
        val db = firestoreOrNull() ?: return emptyList()
        return try {
            val doc = db.collection("settings").document("warehouse_capacity").get().await()
            if (!doc.exists()) return emptyList()
            val rawLocs = doc.get("locations") as? List<*> ?: return emptyList()
            rawLocs.mapIndexedNotNull { idx, entry ->
                val map = entry as? Map<*, *> ?: return@mapIndexedNotNull null
                val name = (map["name"] ?: map["label"])?.toString()?.trim() ?: return@mapIndexedNotNull null
                StorageZone(
                    id = map["id"]?.toString() ?: "zone_$idx",
                    name = name,
                    description = map["description"]?.toString().orEmpty(),
                    totalCapacity = (map["totalCapacity"] as? Number)?.toInt() ?: 20,
                    currentOccupied = (map["currentOccupied"] as? Number)?.toInt() ?: 0,
                    categories = (map["categories"] as? List<*>)?.filterIsInstance<String>().orEmpty()
                )
            }
        } catch (_: Exception) {
            emptyList()
        }
    }

    private fun extractStringLabels(data: Map<String, Any>, preferredKeys: List<String>): List<String> {
        val out = linkedSetOf<String>()
        for (key in preferredKeys) {
            when (val value = data[key]) {
                is List<*> -> value.forEach { item ->
                    when (item) {
                        is String -> if (item.isNotBlank()) out.add(item.trim())
                        is Map<*, *> -> {
                            val label = (item["name"] ?: item["label"] ?: item["title"] ?: item["id"]) as? String
                            if (!label.isNullOrBlank()) out.add(label.trim())
                        }
                    }
                }
                is Map<*, *> -> value.keys.forEach { k ->
                    if (k is String && k.isNotBlank()) out.add(k.trim())
                }
            }
            if (out.isNotEmpty()) return out.toList()
        }
        return out.toList()
    }

    private fun isoNowUtc(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date())
    }
}
