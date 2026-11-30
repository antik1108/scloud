package expo.modules.lumiovision

import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.net.Uri
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.segmentation.Segmentation
import com.google.mlkit.vision.segmentation.selfie.SelfieSegmenterOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.nio.ByteOrder
import kotlin.math.roundToInt

private const val MAX_OUTPUT_EDGE = 2048
private const val MAX_MODEL_EDGE = 512
private const val BLUR_EDGE = 160
private const val BLUR_RADIUS = 8

class LumioVisionModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LumioVision")

    AsyncFunction("blurBackground") Coroutine { uri: String ->
      val cache = appContext.cacheDirectory.canonicalFile
      withContext(Dispatchers.IO) {
        val input = Uri.parse(uri)
        val path = requireNotNull(input.path)
        val source = File(path).canonicalFile
        require(input.scheme == "file" && source.toPath().startsWith(cache.toPath()) && source.isFile) {
          "Expected an image in Lumio's cache"
        }

        val original = decodeBounded(source)
        try {
          val mask = createSubjectMask(original)
          try {
            val result = composite(original, mask)
            try {
              val output = File.createTempFile("lumio-blur-", ".jpg", cache)
              try {
                output.outputStream().use { stream ->
                  check(result.compress(Bitmap.CompressFormat.JPEG, 94, stream)) {
                    "Could not save the blurred image"
                  }
                }
                Uri.fromFile(output).toString()
              } catch (error: Exception) {
                output.delete()
                throw error
              }
            } finally {
              result.recycle()
            }
          } finally {
            mask.recycle()
          }
        } finally {
          original.recycle()
        }
      }
    }
  }

  private fun decodeBounded(file: File): Bitmap {
    val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
    BitmapFactory.decodeFile(file.path, bounds)
    val longEdge = maxOf(bounds.outWidth, bounds.outHeight)
    require(bounds.outWidth > 0 && bounds.outHeight > 0) { "Could not read this image" }

    var sample = 1
    while (longEdge / sample > 3072) sample *= 2
    val options = BitmapFactory.Options().apply {
      inSampleSize = sample
      inPreferredConfig = Bitmap.Config.ARGB_8888
    }
    val decoded = requireNotNull(BitmapFactory.decodeFile(file.path, options))
    val sized = fit(decoded, MAX_OUTPUT_EDGE)
    if (sized !== decoded) decoded.recycle()
    return sized
  }

  private fun fit(bitmap: Bitmap, longEdge: Int): Bitmap {
    val scale = longEdge.toDouble() / maxOf(bitmap.width, bitmap.height)
    if (scale >= 1) return bitmap
    return Bitmap.createScaledBitmap(
      bitmap,
      (bitmap.width * scale).roundToInt().coerceAtLeast(1),
      (bitmap.height * scale).roundToInt().coerceAtLeast(1),
      true,
    )
  }

  private fun createSubjectMask(original: Bitmap): Bitmap {
    val input = fit(original, MAX_MODEL_EDGE)
    val options = SelfieSegmenterOptions.Builder()
      .setDetectorMode(SelfieSegmenterOptions.SINGLE_IMAGE_MODE)
      .enableRawSizeMask()
      .build()
    val segmenter = Segmentation.getClient(options)
    try {
      val result = Tasks.await(segmenter.process(InputImage.fromBitmap(input, 0)))
      val confidence = result.buffer.order(ByteOrder.nativeOrder()).asFloatBuffer()
      val pixels = IntArray(result.width * result.height)
      var foreground = 0
      for (i in pixels.indices) {
        val value = confidence.get()
        if (value >= 0.6f) foreground++
        val feather = ((value - 0.15f) / 0.7f).coerceIn(0f, 1f)
        pixels[i] = Color.argb((feather * 255).roundToInt(), 0, 0, 0)
      }
      if (foreground < maxOf(1, pixels.size / 100)) {
        throw CodedException("ERR_NO_SUBJECT", "No clear foreground subject was found", null)
      }
      return Bitmap.createBitmap(pixels, result.width, result.height, Bitmap.Config.ARGB_8888)
    } finally {
      segmenter.close()
      if (input !== original) input.recycle()
    }
  }

  private fun composite(original: Bitmap, mask: Bitmap): Bitmap {
    val thumbnail = fit(original, BLUR_EDGE)
    val width = thumbnail.width
    val height = thumbnail.height
    val pixels = IntArray(width * height)
    thumbnail.getPixels(pixels, 0, width, 0, 0, width, height)
    if (thumbnail !== original) thumbnail.recycle()

    var effect = pixels
    repeat(3) {
      val horizontal = blurRows(effect, width, height)
      val vertical = blurRows(transpose(horizontal, width, height), height, width)
      effect = transpose(vertical, height, width)
    }
    val blurred = Bitmap.createBitmap(effect, width, height, Bitmap.Config.ARGB_8888)

    try {
      val result = Bitmap.createBitmap(original.width, original.height, Bitmap.Config.ARGB_8888)
      val canvas = Canvas(result)
      val bounds = Rect(0, 0, result.width, result.height)
      val paint = Paint(Paint.FILTER_BITMAP_FLAG)
      canvas.drawBitmap(blurred, null, bounds, paint)
      // Mask only the foreground layer so the blurred image underneath stays visible.
      val foregroundLayer = canvas.saveLayer(0f, 0f, result.width.toFloat(), result.height.toFloat(), null)
      canvas.drawBitmap(original, null, bounds, paint)
      paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.DST_IN)
      canvas.drawBitmap(mask, null, bounds, paint)
      canvas.restoreToCount(foregroundLayer)
      return result
    } finally {
      blurred.recycle()
    }
  }

  private fun transpose(input: IntArray, width: Int, height: Int): IntArray {
    val result = IntArray(input.size)
    for (y in 0 until height) {
      for (x in 0 until width) result[x * height + y] = input[y * width + x]
    }
    return result
  }

  private fun blurRows(input: IntArray, width: Int, height: Int): IntArray {
    val output = IntArray(input.size)
    val window = BLUR_RADIUS * 2 + 1

    for (y in 0 until height) {
      val rowStart = y * width
      var red = 0
      var green = 0
      var blue = 0
      for (x in -BLUR_RADIUS..BLUR_RADIUS) {
        val pixel = input[rowStart + x.coerceIn(0, width - 1)]
        red += Color.red(pixel)
        green += Color.green(pixel)
        blue += Color.blue(pixel)
      }
      for (x in 0 until width) {
        output[rowStart + x] = Color.rgb(red / window, green / window, blue / window)
        val leaving = input[rowStart + (x - BLUR_RADIUS).coerceAtLeast(0)]
        val entering = input[rowStart + (x + BLUR_RADIUS + 1).coerceAtMost(width - 1)]
        red += Color.red(entering) - Color.red(leaving)
        green += Color.green(entering) - Color.green(leaving)
        blue += Color.blue(entering) - Color.blue(leaving)
      }
    }
    return output
  }
}
