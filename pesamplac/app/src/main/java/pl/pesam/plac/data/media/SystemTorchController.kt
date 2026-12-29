package pl.pesam.plac.data.media

import android.content.Context
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CameraManager
import android.util.Log

/**
 * Controls the device's hardware LED flash (system torch) via Camera2 [CameraManager].
 * Used to automatically illuminate documents right before launching the document scanner
 * and cleanly switch the LED off as soon as scanning ends or is cancelled.
 */
object SystemTorchController {
    private const val TAG = "SystemTorchController"

    @Volatile
    private var activeCameraId: String? = null

    /**
     * Turns on the rear camera's LED torch if available on this device.
     * Fails silently on devices without a flash unit or when hardware access is restricted.
     */
    fun turnOn(context: Context): Boolean {
        val manager = context.applicationContext.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
            ?: return false
        val cameraId = findTorchCameraId(manager) ?: return false
        return try {
            manager.setTorchMode(cameraId, true)
            activeCameraId = cameraId
            true
        } catch (e: Exception) {
            Log.w(TAG, "Unable to turn on system torch for camera $cameraId", e)
            false
        }
    }

    /**
     * Turns off the LED torch if it was activated (or on the primary rear flash camera).
     */
    fun turnOff(context: Context) {
        val manager = context.applicationContext.getSystemService(Context.CAMERA_SERVICE) as? CameraManager
            ?: return
        val cameraId = activeCameraId ?: findTorchCameraId(manager) ?: return
        try {
            manager.setTorchMode(cameraId, false)
        } catch (e: Exception) {
            Log.w(TAG, "Unable to turn off system torch for camera $cameraId", e)
        } finally {
            activeCameraId = null
        }
    }

    private fun findTorchCameraId(manager: CameraManager): String? {
        return try {
            val ids = manager.cameraIdList
            var fallbackFlashId: String? = null
            for (id in ids) {
                val chars = manager.getCameraCharacteristics(id)
                val hasFlash = chars.get(CameraCharacteristics.FLASH_INFO_AVAILABLE) == true
                if (!hasFlash) continue
                val facing = chars.get(CameraCharacteristics.LENS_FACING)
                if (facing == CameraCharacteristics.LENS_FACING_BACK) {
                    return id
                }
                if (fallbackFlashId == null) {
                    fallbackFlashId = id
                }
            }
            fallbackFlashId
        } catch (e: Exception) {
            Log.w(TAG, "Unable to query camera list for torch", e)
            null
        }
    }
}
