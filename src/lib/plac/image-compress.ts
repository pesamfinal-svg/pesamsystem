// src/lib/plac/image-compress.ts
// Kompresja zdjęć z aparatu telefonu przed wysłaniem do API Biura i Paragonów.
// - WZ / Faktura papierowa: dłuższy bok max 2000px, image/jpeg, jakość 0.80 (~300-500 KB)
// - Paragon: dłuższy bok max 1600px, image/jpeg, jakość 0.80 (~200-350 KB)

export type CompressPreset = 'DOCUMENT' | 'RECEIPT';

const PRESET_CONFIG: Record<CompressPreset, { maxSide: number; quality: number }> = {
  DOCUMENT: { maxSide: 2000, quality: 0.80 },
  RECEIPT: { maxSide: 1600, quality: 0.80 },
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

    // Białe tło dla ewentualnych obrazów z kanałem alfa (PNG)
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
