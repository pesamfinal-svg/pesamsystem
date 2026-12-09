// src/lib/biuro/normalization/gtin-validator.ts
//
// Deterministyczna walidacja kodów GTIN/EAN (GS1 modulo 10: GTIN-8, GTIN-12, EAN-13, GTIN-14)
// oraz normalizacja wymiarów fizycznych z nazw pozycji budowlanych.

export function cleanGtinDigits(raw: string | null | undefined): string {
  return String(raw || '').replace(/\D/g, '');
}

/**
 * Waliduje sumę kontrolną kodu GTIN/EAN zgodnie ze standardem GS1 modulo 10.
 * Od prawej strony (przed ostatnią cyfrą kontrolną) naprzemiennie wagi 3 i 1.
 */
export function validateGtinChecksum(raw: string | null | undefined): {
  valid: boolean;
  normalized: string | null;
  reason?: string;
} {
  const digits = cleanGtinDigits(raw);
  if (!digits) {
    return { valid: false, normalized: null, reason: 'Brak cyfr w kodzie GTIN/EAN.' };
  }

  if (digits.length !== 8 && digits.length !== 12 && digits.length !== 13 && digits.length !== 14) {
    return {
      valid: false,
      normalized: null,
      reason: `Nieprawidłowa długość GTIN/EAN (${digits.length} cyfr; dozwolone: 8, 12, 13, 14).`,
    };
  }

  if (/^0+$/.test(digits)) {
    return { valid: false, normalized: null, reason: 'Kod GTIN składa się wyłącznie z zer.' };
  }

  const checkDigit = Number(digits[digits.length - 1]);
  let sum = 0;
  let weight = 3;
  for (let i = digits.length - 2; i >= 0; i--) {
    sum += Number(digits[i]) * weight;
    weight = weight === 3 ? 1 : 3;
  }

  const expectedCheckDigit = (10 - (sum % 10)) % 10;
  if (expectedCheckDigit !== checkDigit) {
    return {
      valid: false,
      normalized: null,
      reason: `Błędna cyfra kontrolna GTIN/EAN (oczekiwano ${expectedCheckDigit}, odczytano ${checkDigit}).`,
    };
  }

  return { valid: true, normalized: digits };
}

/**
 * Wyciąga ujednolicony token wymiaru z nazwy wyrobu (np. "Diva 10x100" -> "10x100",
 * "Kołek rozp. Fischer Ø10×100 mm" -> "10x100", "Wkładka 30/30" -> "30/30", "Worki 240L" -> "240l").
 */
export function extractDimensionsTokens(text: string | null | undefined): string | null {
  const src = String(text || '')
    .toLowerCase()
    .replace(/,/g, '.')
    .replace(/[×*]/g, 'x');

  if (!src.trim()) return null;

  // Wymiar 3D lub 2D: 10x100, 10x100x20, 4.8x35
  const multiDim = src.match(/(?:ø|fi\s*)?(\d+(?:\.\d+)?)\s*x\s*(\d+(?:\.\d+)?)(?:\s*x\s*(\d+(?:\.\d+)?))?/i);
  if (multiDim) {
    return multiDim[3]
      ? `${multiDim[1]}x${multiDim[2]}x${multiDim[3]}`
      : `${multiDim[1]}x${multiDim[2]}`;
  }

  // Wymiar wkładki typu 30/30 lub 30/45
  const slashDim = src.match(/\b(\d{2,3})\s*\/\s*(\d{2,3})\b/);
  if (slashDim) {
    return `${slashDim[1]}/${slashDim[2]}`;
  }

  // Pojedynczy wymiar z jednostką (np. 240l, 25kg, fi12, 125mm)
  const singleDim = src.match(/\b(\d+(?:\.\d+)?)\s*(mm|cm|m|kg|g|l|ml)\b/i);
  if (singleDim) {
    return `${singleDim[1]}${singleDim[2].toLowerCase()}`;
  }

  return null;
}
