package com.example.domain

import androidx.compose.runtime.Immutable
import com.squareup.moshi.JsonClass

/**
 * Server-driven configuration fetched from GET /api/plac/config
 * (with fallback to Firestore document config/plac_android).
 * Allows controlling enabled modules, vendors, categories, banners,
 * and document scanner / CameraX parameters remotely without rebuilding the APK.
 */
@Immutable
@JsonClass(generateAdapter = true)
data class ServerCameraConfig(
    val documentMaxEdgePx: Int = 2400,
    val documentJpegQuality: Int = 85,
    val receiptMaxEdgePx: Int = 1800,
    val receiptJpegQuality: Int = 84,
    val blurThreshold: Double = 95.0,
    val darkThreshold: Double = 55.0,
    val overexposedThreshold: Double = 218.0,
    val autoFlattenDocument: Boolean = true,
    val autoCropBackground: Boolean = true,
    val enhanceContrast: Boolean = true,
    val autoShutterWhenFocused: Boolean = false
)

@Immutable
@JsonClass(generateAdapter = true)
data class ServerCategory(
    val code: String,
    val label: String
)

@Immutable
@JsonClass(generateAdapter = true)
data class PlacServerConfig(
    val version: Int = 1,
    val minAppVersion: String = "1.0",
    val announcement: String? = null,
    val maintenanceMode: Boolean = false,
    val maintenanceMessage: String? = null,
    val enabledModules: Map<String, Boolean> = emptyMap(),
    val moduleLabels: Map<String, String> = emptyMap(),
    val vendors: List<String> = emptyList(),
    val paragonCategories: List<ServerCategory> = emptyList(),
    val cameraConfig: ServerCameraConfig = ServerCameraConfig(),
    val source: String = "default",
    val syncedAtMs: Long = 0L
) {
    fun effectiveVendors(): List<String> =
        vendors.filter { it.isNotBlank() }.ifEmpty { QuickVendors.LIST }

    fun effectiveCategories(): List<ServerCategory> =
        paragonCategories.filter { it.code.isNotBlank() }.ifEmpty {
            ParagonCategory.entries.map { ServerCategory(it.code, it.label) }
        }

    fun isModuleEnabledByServer(permissionKey: String): Boolean {
        return enabledModules[permissionKey] ?: true
    }

    fun labelFor(permissionKey: String, defaultLabel: String): String {
        return moduleLabels[permissionKey]?.takeIf { it.isNotBlank() } ?: defaultLabel
    }
}
