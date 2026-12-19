# Audyt techniczny: Skaner dokumentów (ML Kit), przetwarzanie obrazu (OCR) i wysyłka do LLM (Flash)

Dokument opisuje faktyczny stan obecnej implementacji w aplikacji Android (`pesamplac/`) oraz backendzie Next.js (`src/`) — bez proponowania zmian.

---

## 1. Konfiguracja i wynik skanera

Skaner Google ML Kit Document Scanner jest opakowany w komponent Compose `DocumentScannerLauncher` w pliku `pesamplac/app/src/main/java/pl/pesam/plac/ui/components/CameraCaptureDialog.kt`.

### Inicjalizacja `GmsDocumentScanner` (`CameraCaptureDialog.kt`, linie 85–106)
```kotlin
val options = GmsDocumentScannerOptions.Builder()
    .setGalleryImportAllowed(true)
    .setPageLimit(maxPages.coerceIn(1, 20))
    .setResultFormats(GmsDocumentScannerOptions.RESULT_FORMAT_JPEG)
    .setScannerMode(GmsDocumentScannerOptions.SCANNER_MODE_FULL)
    .build()
val scanner = GmsDocumentScanning.getClient(options)
scanner.getStartScanIntent(activity)
    .addOnSuccessListener { intentSender ->
        try {
            scannerLauncher.launch(IntentSenderRequest.Builder(intentSender).build())
        } catch (_: Exception) {
            fallbackToSystemCamera = true
        }
    }
    .addOnFailureListener {
        fallbackToSystemCamera = true
    }
```
- `RESULT_FORMAT_JPEG` — skaner zwraca wyłącznie obrazy JPEG (bez PDF).
- `SCANNER_MODE_FULL` — pełny tryb z wykrywaniem krawędzi, prostowaniem perspektywy i ręczną korektą.
- W razie błędu lub braku Google Play Services następuje automatyczny fallback do natywnego aparatu systemowego (`CameraCaptureDialog`).

### Callback odbierający wynik skanowania (`CameraCaptureDialog.kt`, linie 51–75)
Z `GmsDocumentScanningResult` pobierane są wyłącznie `pages` i dla każdej strony `page.imageUri` (nie `pdf`). URI jest kopiowane do tymczasowego pliku w `context.cacheDir`:
```kotlin
val scannerLauncher = rememberLauncherForActivityResult(
    contract = ActivityResultContracts.StartIntentSenderForResult()
) { result ->
    if (result.resultCode == Activity.RESULT_OK) {
        val scanResult = GmsDocumentScanningResult.fromActivityResultIntent(result.data)
        val files = scanResult?.pages.orEmpty().mapNotNull { page ->
            try {
                val dest = File(context.cacheDir, "SCAN_${UUID.randomUUID()}.jpg")
                context.contentResolver.openInputStream(page.imageUri)?.use { input ->
                    FileOutputStream(dest).use { output -> input.copyTo(output) }
                }
                dest.takeIf { it.exists() && it.length() > 0L }
            } catch (_: Exception) {
                null
            }
        }
        if (files.isNotEmpty()) {
            onPagesScanned(files)
        } else {
            onDismiss()
        }
    } else {
        onDismiss()
    }
}
```

### Wywołanie w ekranie (`MeldunekScreen.kt`, linie 161–170)
```kotlin
if (showCamera) {
    DocumentScannerLauncher(
        maxPages = if (state.selectedTrack == MeldunekTrack.PARAGON) 3 else 10,
        onDismiss = { showCamera = false },
        onPagesScanned = { scannedFiles ->
            showCamera = false
            viewModel.onScannedPagesCaptured(context, scannedFiles, serverConfig.cameraConfig)
        }
    )
}
```

---

## 2. Co dzieje się ze zdjęciem po skanowaniu

**Lokalny `TextRecognizer` (ML Kit OCR) NIE jest używany.** Na urządzeniu nie zachodzi żadne lokalne rozpoznawanie tekstu. Pomiędzy skanerem a wysłaniem żądania do API wykonywana jest wyłącznie lokalna archiwizacja oryginału HD, ocena jakości (ostrość/jasność), skalowanie oraz kompresja JPEG.

### Krok 1: Obsługa w ViewModel (`MeldunekViewModel.kt`, linie 502–542)
```kotlin
fun onScannedPagesCaptured(
    context: Context,
    scannedFiles: List<File>,
    cameraConfig: ServerCameraConfig
) {
    if (scannedFiles.isEmpty()) return
    viewModelScope.launch {
        _uiState.value = _uiState.value.copy(isProcessingImage = true, errorMessage = null)
        try {
            val preset = _uiState.value.compressionPreset
            val uid = container.firebaseGateway.currentUserUid()
            val startIndex = _uiState.value.pages.size + 1
            val newPages = withContext(Dispatchers.IO) {
                scannedFiles.mapIndexed { idx, file ->
                    val page = ImageProcessor.processScannedDocumentFile(
                        context = context,
                        scannedFile = file,
                        preset = preset,
                        pageIndex = startIndex + idx,
                        cameraConfig = cameraConfig,
                        userId = uid
                    )
                    if (file.absolutePath != page.hdOriginalPath) {
                        file.delete()
                    }
                    page
                }
            }
            _uiState.value = _uiState.value.copy(
                pages = _uiState.value.pages + newPages,
                isProcessingImage = false
            )
        } catch (e: Exception) {
            ...
        }
    }
}
```

### Krok 2: Dekodowanie, archiwizacja HD i kompresja (`ImageProcessor.kt`, linie 171–288, 290–319)
`processScannedDocumentFile` dekoduje obraz z uwzględnieniem rotacji EXIF (`decodeWithExifRotation`) i wywołuje `processBitmapInternal` z `quad = DocumentQuad.FULL_FRAME`, `flatten = false`, `enhancePaper = false` (ponieważ ML Kit Scanner już przyciął i wyprostował stronę):
```kotlin
fun processScannedDocumentFile(
    context: Context,
    scannedFile: File,
    preset: CompressionPreset,
    pageIndex: Int,
    cameraConfig: ServerCameraConfig = ServerCameraConfig(),
    userId: String? = null
): PhotoPage {
    val source = decodeWithExifRotation(scannedFile)
    val result = processBitmapInternal(
        context = context,
        sourceBitmap = source,
        hdOriginalFile = scannedFile,
        preset = preset,
        pageIndex = pageIndex,
        quad = DocumentQuad.FULL_FRAME,
        flatten = false,
        enhancePaper = false,
        cameraConfig = cameraConfig,
        userId = userId
    )
    source.recycle()
    return result
}
```

Wewnątrz `processBitmapInternal`:
1. Kopiuje oryginał HD do `filesDir/hd_originals/<uid>/HD_<yyyyMMdd_HHmmss>_<uuid6>.jpg`.
2. Ocenia jakość (`assessQuality` — wariancja Laplasjana dla rozmycia i średnia luminancja).
3. Skaluje dłuższy bok (`scaleDownToMaxEdge`):
   - `DOCUMENT`: `min(cameraConfig.documentMaxEdgePx, 1800)` px, jakość startowa `min(cameraConfig.documentJpegQuality, 82)`
   - `RECEIPT`: `min(cameraConfig.receiptMaxEdgePx, 1600)` px, jakość startowa `min(cameraConfig.receiptJpegQuality, 80)`
4. Kompresuje w pętli (`compressBitmapToTargetBytes`) do celu `AI_TARGET_MAX_BYTES = 380 * 1024` (380 KB; hard cap `420 * 1024`). Jeśli przy jakości `50` plik nadal przekracza `420 KB`, obraz jest zmniejszany do `1350 px` i kompresowany ponownie w zakresie jakości `72..48`.
5. Zapisuje skompresowany JPEG do `filesDir/ocr_compressed/OCR_<pageIndex>_<uuid>.jpg` i zwraca `PhotoPage(compressedPath = ..., hdOriginalPath = ...)`.

### Krok 3: Wysyłka z Androida na backend Next.js (`PesamRepository.kt` / `SyncWorkers.kt`)
Skompresowany plik `page.compressedPath` (`OCR_*.jpg`) jest pakowany jako `MultipartBody.Part` z MIME `image/jpeg` i wysyłany na:
- `POST /api/plac/ingest` (pole `"files"` — `PesamRepository.previewMeldunekIngest` w linii 674 lub w tle `MeldunekSyncWorker` w `SyncWorkers.kt`, linia 64),
- `POST /api/plac/parse-receipt` (pole `"image"` — `PesamRepository.previewReceipt` w linii 741).

Na backendzie (`src/app/api/plac/ingest/route.ts`, linie 853–867) plik z `formData` jest konwertowany na `Buffer` i `base64`, a następnie przekazywany do `runFinancialDocumentAgent`:
```ts
for (const file of files) {
  const buffer = Buffer.from(await file.arrayBuffer());
  const base64 = buffer.toString('base64');
  const mimeType = file.type || 'image/jpeg';
  fileBuffersForBackground.push({ base64, mimeType });

  const agentRes = await runFinancialDocumentAgent({
    imageBase64: base64,
    mimeType,
    knownTemplates,
    constructionSites: sites,
    strategy: 'economical',
    uploadedBy: uploader.operatorProfile,
    fastPathOnly: previewOnly,
  });
```

---

## 3. Skąd bierze się plik o nazwie `ocr`

W projekcie nazwa `ocr` przy tworzeniu/zapisie plików występuje wyłącznie po stronie aplikacji Android i oznacza **skompresowany binarny obraz JPEG** (nie plik tekstowy ani JSON):

1. **`pesamplac/app/src/main/java/pl/pesam/plac/data/media/ImageProcessor.kt` (linie 270–275):**
   - Katalog: `File(context.filesDir, "ocr_compressed")` (wewnętrzny katalog aplikacji: `<filesDir>/ocr_compressed/`).
   - Nazwa pliku: `"OCR_${pageIndex}_${UUID.randomUUID()}.jpg"`.
   - Rozszerzenie i typ zawartości: `.jpg` — binarny obraz JPEG (`Bitmap.CompressFormat.JPEG`), docelowo ~300–400 KB.
   ```kotlin
   val ocrDir = File(context.filesDir, "ocr_compressed").apply { mkdirs() }
   val compressedFile = File(ocrDir, "OCR_${pageIndex}_${UUID.randomUUID()}.jpg")
   val compressedBytes = compressBitmapToTargetBytes(finalBitmap, jpegQuality)
   FileOutputStream(compressedFile).use { fos ->
       fos.write(compressedBytes)
   }
   ```
2. **`pesamplac/app/src/main/res/xml/file_paths.xml` (linia 4):**
   - Deklaracja ścieżki dla `FileProvider`:
   ```xml
   <files-path name="ocr_compressed" path="ocr_compressed/" />
   ```
3. **`pesamplac/app/src/test/java/pl/pesam/plac/ImageProcessorTest.kt` (linie 56–64):**
   - Test jednostkowy weryfikujący, że `compressedPath` zawiera `"ocr_compressed"` i `"OCR_1_"`.
4. **Backend / Web (`src/`):**
   - Nie tworzy plików dyskowych o nazwie `ocr`. Otrzymany z Androida plik `OCR_*.jpg` jest odczytywany w pamięci do `Buffer` / `base64`.
   - W kodzie webowym występują jedynie pola metadanych/JSON z frazą `ocr` (np. `ocr_raw_name`, `original_ocr_name` w `src/components/plac/meldunek/DocPreviewStep.tsx`, linie 234–235, 302–307) przechowujące tekst zwrócony przez LLM.

---

## 4. Payload wysyłany do modelu Flash

Do modelu Flash (oraz modelu fallbackowego) wysyłany jest **binarny obraz JPEG zakodowany jako Base64 (`inlineData`)** wraz z promptem tekstowym i schematem JSON — **nie** tekst z lokalnego OCR.

### Ścieżka WZ / Faktura (`src/lib/fintable/server/agentEngine.ts`, linie 1355–1361 oraz 1495–1512)
```ts
const cleanBase64 = base64Data.includes('base64,') ? base64Data.split('base64,')[1] : base64Data;
const mediaPart = {
  inlineData: {
    mimeType,
    data: cleanBase64,
  },
};
```
Wywołanie Etapu 1 (dla `strategy === 'economical'` wartość `skeletonPrimaryModel` to `'gemini-3.5-flash-lite'`, z fallbackiem do `'gemini-4-hydrogen'`):
```ts
let skeletonRes = await generateJsonWithRetry(
  ai,
  {
    model: skeletonPrimaryModel,
    contents: {
      parts: [mediaPart, { text: stage1Prompt }],
    },
    config: {
      ...(skeletonPrimaryModel === 'gemini-4-hydrogen'
        ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } }
        : {}),
      maxOutputTokens: 4096,
      responseMimeType: 'application/json',
      responseSchema: stage1Schema,
    },
  },
  skeletonPrimaryModel === 'gemini-4-hydrogen' ? 'gemini-3.5-flash-lite' : 'gemini-4-hydrogen'
);
```

### Ścieżka Paragon (`src/app/api/plac/parse-receipt/route.ts`, linie 46–108)
```ts
const parts: Array<{ inlineData?: { mimeType: string; data: string }; text?: string }> = [];
if (opts.imageBuffer && opts.imageBuffer.length > 0) {
  parts.push({
    inlineData: {
      mimeType: opts.imageMime || 'image/jpeg',
      data: opts.imageBuffer.toString('base64'),
    },
  });
}
if (opts.audioBuffer && opts.audioBuffer.length > 0) {
  parts.push({
    inlineData: {
      mimeType: opts.audioMime || 'audio/webm',
      data: opts.audioBuffer.toString('base64'),
    },
  });
}

parts.push({
  text: `Jesteś asystentem rozliczeń budowlanych PESAM. Przeanalizuj paragon lub głosowy/tekstowy meldunek o drobnym wydatku kierowcy. ...`,
});

const response = await generateContentWithRetry(
  ai,
  {
    model: 'gemini-2.5-flash',
    contents: [{ role: 'user', parts }],
    config: {
      temperature: 0.1,
      responseMimeType: 'application/json',
      responseSchema: { ... },
    },
  },
  { label: 'parse-receipt' }
);
```

---

## 5. Używane biblioteki i wersje

### Android (`pesamplac/gradle/libs.versions.toml` i `pesamplac/app/build.gradle.kts`)
- **ML Kit Document Scanner:** `com.google.android.gms:play-services-mlkit-document-scanner` — wersja `16.0.0`
- **Lokalny ML Kit OCR (`text-recognition`):** brak w projekcie
- **SDK do LLM na Androidzie:** brak (aplikacja wysyła obrazy przez HTTP multipart do API Next.js przy użyciu `com.squareup.retrofit2:retrofit:2.12.0`, `com.squareup.okhttp3:okhttp:4.10.0`, `com.squareup.moshi:moshi-kotlin:1.15.2`)
- **Powiązane biblioteki obrazu/aparatu:**
  - `androidx.camera:camera-camera2`, `camera-core`, `camera-lifecycle`, `camera-view` — wersja `1.5.0`
  - `androidx.exifinterface:exifinterface` — wersja `1.4.0`

### Backend Next.js (`package.json`)
- **`@google/genai`:** `^3.9.0` (używane bezpośrednio do wywołań modeli Gemini/Flash w `agentEngine.ts` i `parse-receipt/route.ts`)
- **`@google-cloud/vertexai`:** `^1.12.0` (zainstalowane w zależnościach `package.json`)
