package pl.pesam.plac.data.media

import android.content.Context
import android.media.MediaRecorder
import android.os.Build
import java.io.File
import java.util.UUID

/**
 * Simple AAC (.m4a) audio recorder wrapper for voice notes and protocol residual recordings.
 */
class AudioRecorderHelper(private val context: Context) {

    private var recorder: MediaRecorder? = null
    private var outputFile: File? = null
    private var startTimeMs: Long = 0L

    fun startRecording(): Result<File> {
        return try {
            stopAndDiscard()
            val dir = File(context.filesDir, "audio_recordings").apply { mkdirs() }
            val file = File(dir, "REC_${UUID.randomUUID()}.m4a")

            val rec = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                MediaRecorder(context)
            } else {
                @Suppress("DEPRECATION")
                MediaRecorder()
            }

            rec.apply {
                setAudioSource(MediaRecorder.AudioSource.MIC)
                setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
                setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
                setAudioEncodingBitRate(64_000)
                setAudioSamplingRate(22_050)
                setOutputFile(file.absolutePath)
                prepare()
                start()
            }

            recorder = rec
            outputFile = file
            startTimeMs = System.currentTimeMillis()
            Result.success(file)
        } catch (e: Exception) {
            stopAndDiscard()
            Result.failure(e)
        }
    }

    fun stopRecording(): Pair<File?, Int> {
        val durationSec = ((System.currentTimeMillis() - startTimeMs) / 1000L).toInt().coerceAtLeast(1)
        val file = outputFile
        try {
            recorder?.apply {
                stop()
                release()
            }
        } catch (_: Exception) {
            try {
                recorder?.release()
            } catch (_: Exception) {
            }
        }
        recorder = null
        outputFile = null
        return if (file != null && file.exists() && file.length() > 0) {
            file to durationSec
        } else {
            null to 0
        }
    }

    fun stopAndDiscard() {
        try {
            recorder?.apply {
                stop()
                release()
            }
        } catch (_: Exception) {
            try {
                recorder?.release()
            } catch (_: Exception) {
            }
        }
        recorder = null
        outputFile?.delete()
        outputFile = null
    }
}
