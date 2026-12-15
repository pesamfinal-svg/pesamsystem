package com.example.data.remote

import android.content.Context
import android.net.Uri
import com.example.domain.InventoryHistoryEntry
import com.example.domain.InventoryItem
import com.example.domain.OrderItem
import com.example.domain.PermissionKeys
import com.example.domain.ProtocolRecord
import com.example.domain.Site
import com.example.domain.TarnowDocEntry
import com.example.domain.TarnowRecord
import com.example.domain.UserProfile
import com.google.firebase.FirebaseApp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.Query
import com.google.firebase.storage.FirebaseStorage
import com.google.firebase.storage.StorageMetadata
import kotlinx.coroutines.tasks.await
import java.io.File
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import kotlin.math.roundToInt

/**
 * Safe gateway to Firebase project pesam-system-81165 (Auth Email/Password, Firestore, Storage).
 * Checks FirebaseApp initialization so the app runs gracefully even before google-services.json is added.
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

    fun currentUserDisplayName(): String =
        authOrNull()?.currentUser?.displayName?.takeIf { it.isNotBlank() }
            ?: currentUserEmail()?.substringBefore("@")?.takeIf { it.isNotBlank() }
            ?: "Pracownik"

    suspend fun getIdTokenBlockingOrNull(): String? {
        val user = authOrNull()?.currentUser ?: return null
        return try {
            user.getIdToken(false).await().token
        } catch (_: Exception) {
            null
        }
    }

    suspend fun signInWithEmailPassword(email: String, password: String): Result<UserProfile> {
        val auth = authOrNull()
            ?: return Result.failure(
                IllegalStateException("Brak pliku google-services.json dla projektu pesam-system-81165.")
            )
        return try {
            val result = auth.signInWithEmailAndPassword(email.trim(), password).await()
            val user = result.user ?: return Result.failure(IllegalStateException("Brak danych użytkownika."))
            val profile = loadUserProfileAndPermissions(user.uid, user.email.orEmpty())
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
            UserProfile(
                uid = user.uid,
                email = user.email.orEmpty(),
                displayName = user.displayName ?: user.email.orEmpty().substringBefore("@"),
                roleName = "Kierowca",
                permissions = PermissionKeys.ALL
            )
        }
    }

    /**
     * Loads user document from `users/{uid}` and corresponding role from `roles/{roleId}` in Firestore,
     * mapping exact 7 permission keys (`placMeldunek`, `placZamowienia`, `placProtokol`,
     * `placZwrotBezProtokolu`, `placResztki`, `placInwentaryzacja`, `placTarnow`).
     */
    private suspend fun loadUserProfileAndPermissions(uid: String, email: String): UserProfile {
        val db = firestoreOrNull() ?: return UserProfile(
            uid = uid,
            email = email,
            displayName = email.substringBefore("@"),
            roleName = "Kierowca",
            permissions = PermissionKeys.ALL
        )
        val userDoc = db.collection("users").document(uid).get().await()
        val displayName = userDoc.getString("displayName")
            ?: userDoc.getString("name")
            ?: email.substringBefore("@")
        val roleId = userDoc.getString("roleId") ?: userDoc.getString("role") ?: "driver"
        val roleName = userDoc.getString("roleName") ?: roleId

        val permissions = mutableSetOf<String>()
        if (roleId.isNotBlank()) {
            val roleDoc = db.collection("roles").document(roleId).get().await()
            val permsMap = roleDoc.get("permissions") as? Map<*, *>
            if (permsMap != null) {
                PermissionKeys.ALL.forEach { key ->
                    if (permsMap[key] == true) permissions.add(key)
                }
            }
            // Fallback for flat boolean flags directly on the role document
            if (permissions.isEmpty()) {
                PermissionKeys.ALL.forEach { key ->
                    if (roleDoc.getBoolean(key) == true) permissions.add(key)
                }
            }
        }
        // Admin override or direct user permissions
        val userPerms = userDoc.get("permissions") as? Map<*, *>
        userPerms?.forEach { (k, v) ->
            if (k is String && v == true && k in PermissionKeys.ALL) permissions.add(k)
        }
        if (permissions.isEmpty()) {
            permissions.addAll(PermissionKeys.ALL)
        }

        return UserProfile(
            uid = uid,
            email = email,
            displayName = displayName,
            roleName = roleName,
            permissions = permissions
        )
    }

    fun signOut() {
        authOrNull()?.signOut()
    }

    suspend fun fetchSites(): List<Site> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("sites").get().await()
        return snap.documents.mapNotNull { doc ->
            val name = doc.getString("name") ?: return@mapNotNull null
            Site(
                id = doc.id,
                name = name,
                address = doc.getString("address").orEmpty(),
                active = doc.getBoolean("active") ?: true
            )
        }
    }

    suspend fun fetchTodayOrders(): List<OrderItem> {
        val today = SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        return fetchAllOrders().filter { it.date == today }
    }

    /**
     * Fetches orders (both today's and historical) from Firestore `orders` collection.
     * Supports flexible web ERP field names and Timestamp/String dates without requiring composite indexes.
     */
    suspend fun fetchAllOrders(limitCount: Long = 200): List<OrderItem> {
        val db = firestoreOrNull() ?: return emptyList()
        val dateFormat = SimpleDateFormat("yyyy-MM-dd", Locale.US)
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

        return snap.documents.map { doc ->
            val rawDate = doc.get("createdAt")
                ?: doc.get("date")
                ?: doc.get("orderDate")
                ?: doc.get("deliveryDate")
                ?: doc.get("scheduledDate")
            val normalizedDate = normalizeFirestoreDate(rawDate, dateFormat)

            val rawItems = doc.get("itemsSummary") ?: doc.get("items")
            val itemsSummary = formatOrderItems(rawItems)

            val siteName = doc.getString("siteName")
                ?: doc.getString("constructionSite")
                ?: doc.getString("site")
                ?: "Budowa"

            val description = doc.getString("description")
                ?: doc.getString("notes")
                ?: doc.getString("comment")
                ?: doc.getString("orderId")
                ?: ""

            val assignedDriver = doc.getString("assignedDriver")
                ?: doc.getString("driverName")
                ?: doc.getString("driver")
                ?: doc.getString("orderedByName")
                ?: ""

            val sortKey = extractOrderSortMillis(doc.get("createdAt") ?: doc.get("updatedAt") ?: rawDate)

            OrderItem(
                id = doc.id,
                siteId = doc.getString("siteId").orEmpty(),
                siteName = siteName,
                description = description,
                itemsSummary = itemsSummary,
                date = normalizedDate,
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

    private fun normalizeFirestoreDate(raw: Any?, formatter: SimpleDateFormat): String {
        return when (raw) {
            is com.google.firebase.Timestamp -> formatter.format(raw.toDate())
            is Date -> formatter.format(raw)
            is Number -> {
                val millis = if (raw.toLong() > 10_000_000_000L) raw.toLong() else raw.toLong() * 1000L
                formatter.format(Date(millis))
            }
            is String -> {
                val trimmed = raw.trim()
                val parsedIso = parseIsoDate(trimmed)
                if (parsedIso != null) {
                    formatter.format(parsedIso)
                } else if (trimmed.length >= 10 && trimmed[4] == '-' && trimmed[7] == '-') {
                    trimmed.substring(0, 10)
                } else {
                    trimmed
                }
            }
            else -> ""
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

    private fun extractOrderSortMillis(raw: Any?): Long {
        return when (raw) {
            is com.google.firebase.Timestamp -> raw.toDate().time
            is Date -> raw.time
            is Number -> if (raw.toLong() > 10_000_000_000L) raw.toLong() else raw.toLong() * 1000L
            is String -> parseIsoDate(raw.trim())?.time ?: 0L
            else -> 0L
        }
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
                ?: (doc.get("totalQuantity") as? Number)?.toDouble()
                ?: (doc.get("quantity") as? Number)?.toDouble()
                ?: 1.0
            InventoryItem(
                id = doc.id,
                name = doc.getString("name") ?: "Pozycja",
                category = doc.getString("category") ?: "INNE",
                location = doc.getString("currentLocation")
                    ?: doc.getString("location")
                    ?: "Plac główny",
                status = doc.getString("status") ?: "DOSTĘPNY",
                quantity = availQty,
                unit = doc.getString("unit") ?: "szt.",
                isResidual = doc.getBoolean("isResidual") ?: false,
                needsService = doc.getBoolean("needsService")
                    ?: (doc.getString("status")?.equals("serwis", ignoreCase = true) == true),
                notes = doc.getString("additionalInfo") ?: doc.getString("notes").orEmpty(),
                photoUrl = doc.getString("imageUrl") ?: doc.getString("photoUrl").orEmpty()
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
                    ?: doc.getString("date")
                    ?: doc.getString("timestamp").orEmpty()
            )
        }.sortedByDescending { it.timestampLabel }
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
                "type" to if (updates["needsService"] == true) "SERWIS" else "KOREKTA_TERENOWA",
                "description" to historyNote,
                "status" to statusVal.lowercase(),
                "user" to currentUserDisplayName()
            )
        ).await()
    }

    suspend fun fetchProtocols(): List<ProtocolRecord> {
        val db = firestoreOrNull() ?: return emptyList()
        val snap = db.collection("protocols").get().await()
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
            ?: return Result.failure(IllegalStateException("Brak konfiguracji Firebase Storage (google-services.json)."))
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

    private fun isoNowUtc(): String {
        val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US)
        fmt.timeZone = TimeZone.getTimeZone("UTC")
        return fmt.format(Date())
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

    /**
     * Fallback source for server-driven app configuration: Firestore doc `config/plac_android`.
     */
    suspend fun fetchServerConfigFromFirestore(): com.example.domain.PlacServerConfig? {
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
                    com.example.domain.ServerCategory(code, label)
                }
                .orEmpty()

            val cam = doc.get("cameraConfig") as? Map<*, *>
            val cameraConfig = com.example.domain.ServerCameraConfig(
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

            com.example.domain.PlacServerConfig(
                version = (doc.getLong("version") ?: 1L).toInt(),
                minAppVersion = doc.getString("minAppVersion") ?: "1.0",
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

    /**
     * Reads residual categories directly from Cloud Firestore document `settings/residual_categories`.
     * Handles flexible schemas (`categories`, `items`, or list/map fields).
     */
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

    /**
     * Reads yard/warehouse locations directly from Cloud Firestore document `settings/warehouse_capacity`.
     * Handles flexible schemas (`locations`, `zones`, `areas`, `warehouses`, or map keys).
     */
    suspend fun fetchWarehouseLocations(): List<String> {
        val db = firestoreOrNull() ?: return emptyList()
        return try {
            val doc = db.collection("settings").document("warehouse_capacity").get().await()
            if (!doc.exists()) return emptyList()
            val data = doc.data.orEmpty()
            extractStringLabels(
                data,
                preferredKeys = listOf("locations", "zones", "areas", "warehouses", "shelves", "capacity")
            )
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
        // Fallback: if the document stores top-level map keys or strings
        data.forEach { (k, v) ->
            when (v) {
                is Map<*, *> -> {
                    val label = (v["name"] ?: v["label"]) as? String ?: k
                    if (label.isNotBlank()) out.add(label.trim())
                }
                is Number -> if (k.isNotBlank()) out.add(k.trim())
            }
        }
        return out.toList()
    }
}
