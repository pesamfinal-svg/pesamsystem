// src/lib/plac/image-compress.ts
// Kompresja zdjęć z aparatu telefonu przed szybkim wysłaniem do OCR + lokalny test ostrości i jasności.
// - WZ / Faktura papierowa: dłuższy bok max 2400px, image/jpeg, jakość 0.85 (~1-1.5 MB — kompromis czytelny dla OCR na LTE)
// - Paragon: dłuższy bok max 1800px, image/jpeg, jakość 0.84 (~300-500 KB)
// Pełny 100% Oryginał HD z matrycy trafia dodatkowo do kolejki `pending_hd_uploads` (Dexie -> Google Drive).

export type CompressPreset = 'DOCUMENT' | 'RECEIPT';

export interface ImageQualityAssessment {
  sharpnessScore: number;
  brightnessAvg: number;
  isBlurry: boolean;
  isTooDark: boolean;
  isOverexposed: boolean;
  warning: string | null;
}

const PRESET_CONFIG: Record<CompressPreset, { maxSide: number; quality: number }> = {
  DOCUMENT: { maxSide: 2400, quality: 0.85 },
  RECEIPT: { maxSide: 1800, quality: 0.84 },
};

async function loadBitmapOrImage(
  file: Blob
): Promise<{ width: number; height: number; draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void; cleanup: () => void }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
      return {
        width: bitmap.width,
        height: bitmap.height,
        draw: (ctx, w, h) => ctx.drawImage(bitmap, 0, 0, w, h),
        cleanup: () => bitmap.close(),
      };
    } catch {
      // Fallback do HTMLImageElement dla starszych przeglądarek
    }
  }

  const url = URL.createObjectURL(file);
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Nie udało się odczytać obrazu.'));
    el.src = url;
  });

  return {
    width: img.naturalWidth || img.width,
    height: img.naturalHeight || img.height,
    draw: (ctx, w, h) => ctx.drawImage(img, 0, 0, w, h),
    cleanup: () => URL.revokeObjectURL(url),
  };
}

/**
 * Szybki (~20-35 ms) lokalny test ostrości (wariancja dyskretnego Laplasjana)
 * oraz jasności na zmniejszonej próbce 360px.
 */
export async function assessPlacImageQuality(file: File | Blob): Promise<ImageQualityAssessment> {
  const mime = file.type || '';
  const name = file instanceof File ? file.name.toLowerCase() : '';
  if (mime === 'application/pdf' || name.endsWith('.pdf') || typeof document === 'undefined') {
    return {
      sharpnessScore: 999,
      brightnessAvg: 180,
      isBlurry: false,
      isTooDark: false,
      isOverexposed: false,
      warning: null,
    };
  }

  const loaded = await loadBitmapOrImage(file);
  try {
    const sampleMax = 360;
    const scale = Math.min(1, sampleMax / Math.max(loaded.width, loaded.height, 1));
    const w = Math.max(32, Math.round(loaded.width * scale));
    const h = Math.max(32, Math.round(loaded.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return {
        sharpnessScore: 500,
        brightnessAvg: 160,
        isBlurry: false,
        isTooDark: false,
        isOverexposed: false,
        warning: null,
      };
    }

    loaded.draw(ctx, w, h);
    const { data } = ctx.getImageData(0, 0, w, h);
    const gray = new Float32Array(w * h);
    let lumSum = 0;
    for (let i = 0, p = 0; i < gray.length; i++, p += 4) {
      const lum = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
      gray[i] = lum;
      lumSum += lum;
    }
    const brightnessAvg = lumSum / gray.length;

    // Wariancja Laplasjana (4-sąsiedztwo) na środkowym obszarze kadru (gdzie jest tekst dokumentu)
    let lapSum = 0;
    let lapSqSum = 0;
    let count = 0;
    const xStart = Math.max(1, Math.floor(w * 0.1));
    const xEnd = Math.min(w - 1, Math.ceil(w * 0.9));
    const yStart = Math.max(1, Math.floor(h * 0.1));
    const yEnd = Math.min(h - 1, Math.ceil(h * 0.9));

    for (let y = yStart; y < yEnd; y++) {
      const row = y * w;
      for (let x = xStart; x < xEnd; x++) {
        const idx = row + x;
        const lap =
          gray[idx - 1] +
          gray[idx + 1] +
          gray[idx - w] +
          gray[idx + w] -
          4 * gray[idx];
        lapSum += lap;
        lapSqSum += lap * lap;
        count++;
      }
    }

    const mean = count > 0 ? lapSum / count : 0;
    const variance = count > 0 ? lapSqSum / count - mean * mean : 500;
    const sharpnessScore = Math.round(Math.max(0, variance));

    const isBlurry = sharpnessScore < 42;
    const isTooDark = brightnessAvg < 52;
    const isOverexposed = brightnessAvg > 246;

    let warning: string | null = null;
    if (isBlurry) {
      warning = 'Zdjęcie wygląda na rozmazane — drobne cyfry mogą być nieczytelne. Zrób wyraźniejsze lub wyślij mimo to.';
    } else if (isTooDark) {
      warning = 'Zdjęcie jest bardzo ciemne — włącz lampę lub doświetl kartkę, aby cyfry były czytelne.';
    } else if (isOverexposed) {
      warning = 'Zdjęcie jest prześwietlone (odbicie światła) — zmień kąt lub wyślij mimo to.';
    }

    return {
      sharpnessScore,
      brightnessAvg: Math.round(brightnessAvg),
      isBlurry,
      isTooDark,
      isOverexposed,
      warning,
    };
  } finally {
    loaded.cleanup();
  }
}

export async function compressPlacImage(
  file: File | Blob,
  preset: CompressPreset = 'DOCUMENT'
): Promise<File> {
  const fileName = file instanceof File ? file.name : `zdjecie-${Date.now()}.jpg`;
  const mime = file.type || '';

  // Pliki PDF przepuszczamy bez rekompresji
  if (mime === 'application/pdf' || fileName.toLowerCase().endsWith('.pdf')) {
    return file instanceof File ? file : new File([file], fileName, { type: 'application/pdf' });
  }

  const { maxSide, quality } = PRESET_CONFIG[preset];
  const loaded = await loadBitmapOrImage(file);

  try {
    const srcW = loaded.width;
    const srcH = loaded.height;
    if (!srcW || !srcH) {
      throw new Error('Pusty obraz z aparatu.');
    }

    const longer = Math.max(srcW, srcH);
    const scale = longer > maxSide ? maxSide / longer : 1;
    const targetW = Math.max(1, Math.round(srcW * scale));
    const targetH = Math.max(1, Math.round(srcH * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Brak kontekstu 2D Canvas w przeglądarce.');
    }

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);
    loaded.draw(ctx, targetW, targetH);

    const compressedBlob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        blob => {
          if (!blob) reject(new Error('Nie udało się skompresować zdjęcia.'));
          else resolve(blob);
        },
        'image/jpeg',
        quality
      );
    });

    const baseName = fileName.replace(/\.[^.]+$/, '') || `strona-${Date.now()}`;
    return new File([compressedBlob], `${baseName}.jpg`, {
      type: 'image/jpeg',
      lastModified: Date.now(),
    });
  } finally {
    loaded.cleanup();
  }
}
