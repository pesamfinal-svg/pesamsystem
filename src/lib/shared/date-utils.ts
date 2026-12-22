// src/lib/biuro/date-utils.ts
//
// Kanoniczne funkcje dat i czasu lokalnego Polski (Europe/Warsaw).
// Czyste funkcje domenowe bez zależności od React/Firestore.

const WARSAW_DATE_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

const WARSAW_DATETIME_FORMATTER = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Warsaw',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hour12: false,
});

const POLISH_MONTH_NAMES: Record<string, number> = {
  styczen: 1, stycznia: 1, styczniu: 1,
  luty: 2, lutego: 2, lutym: 2,
  marzec: 3, marca: 3, marcu: 3,
  kwiecien: 4, kwietnia: 4, kwietniu: 4,
  maj: 5, maja: 5, maju: 5,
  czerwiec: 6, czerwca: 6, czerwcu: 6,
  lipiec: 7, lipca: 7, lipcu: 7,
  sierpien: 8, sierpnia: 8, sierpniu: 8,
  wrzesien: 9, wrzesnia: 9, wrzesniu: 9,
  pazdziernik: 10, pazdziernika: 10, pazdzierniku: 10,
  listopad: 11, listopada: 11, listopadzie: 11,
  grudzien: 12, grudnia: 12, grudniu: 12,
};

function stripPolishDiacritics(text: string): string {
  return text
    .toLowerCase()
    .replace(/ą/g, 'a')
    .replace(/ć/g, 'c')
    .replace(/ę/g, 'e')
    .replace(/ł/g, 'l')
    .replace(/ń/g, 'n')
    .replace(/ó/g, 'o')
    .replace(/ś/g, 's')
    .replace(/ź|ż/g, 'z');
}

function isValidYmd(year: number, month: number, day: number): boolean {
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) return false;
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Konwertuje dowolną datę (ISO timestamp, YYYY-MM-DD, DD.MM.YYYY, Date) na klucz daty YYYY-MM-DD
 * w strefie czasowej Europe/Warsaw.
 * Przykład: '2026-11-30T23:30:00Z' -> '2026-12-01'
 */
export function toWarsawDateKey(input: string | Date | null | undefined): string | null {
  if (!input) return null;

  if (input instanceof Date) {
    if (Number.isNaN(input.getTime())) return null;
    return WARSAW_DATE_FORMATTER.format(input);
  }

  const trimmed = String(input).trim();
  if (!trimmed) return null;

  // Czysta data kalendarzowa YYYY-MM-DD (bez czasu/strefy) — zachowaj bez przesunięcia UTC
  const pureIsoMatch = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (pureIsoMatch) {
    const y = Number(pureIsoMatch[1]);
    const m = Number(pureIsoMatch[2]);
    const d = Number(pureIsoMatch[3]);
    return isValidYmd(y, m, d) ? trimmed : null;
  }

  // Format DD.MM.YYYY lub D.MM.YYYY lub DD-MM-YYYY lub DD/MM/YYYY
  const plMatch = trimmed.match(/^(\d{1,2})[.\-/](\d{1,2})[.\-/](\d{4})$/);
  if (plMatch) {
    const d = Number(plMatch[1]);
    const m = Number(plMatch[2]);
    const y = Number(plMatch[3]);
    if (!isValidYmd(y, m, d)) return null;
    return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  }

  // Pełny ISO timestamp lub inny format parsowalny przez Date
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return WARSAW_DATE_FORMATTER.format(parsed);
}

/**
 * Zwraca dzisiejszą datę YYYY-MM-DD w strefie czasowej Europe/Warsaw.
 */
export function getTodayWarsaw(): string {
  return WARSAW_DATE_FORMATTER.format(new Date());
}

/**
 * Zwraca aktualny znacznik czasu w strefie Europe/Warsaw (YYYY-MM-DD HH:mm:ss).
 */
export function getNowWarsawTimestamp(): string {
  return WARSAW_DATETIME_FORMATTER.format(new Date());
}

/**
 * Zwraca YYYY-MM dla podanego klucza daty (YYYY-MM-DD lub ISO).
 */
export function getYearMonth(dateKeyOrIso: string | Date | null | undefined): string {
  const key = toWarsawDateKey(dateKeyOrIso);
  return key ? key.slice(0, 7) : '';
}

/**
 * Zwraca poprzedni miesiąc w formacie YYYY-MM (np. '2026-01' -> '2025-12').
 */
export function getPreviousYearMonth(yearMonth: string): string {
  const m = (yearMonth || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  let year = Number(m[1]);
  let month = Number(m[2]) - 1;
  if (month < 1) {
    month = 12;
    year -= 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Zwraca kolejny miesiąc w formacie YYYY-MM (np. '2026-12' -> '2027-01').
 */
export function getNextYearMonth(yearMonth: string): string {
  const m = (yearMonth || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return '';
  let year = Number(m[1]);
  let month = Number(m[2]) + 1;
  if (month > 12) {
    month = 1;
    year += 1;
  }
  return `${year}-${String(month).padStart(2, '0')}`;
}

/**
 * Liczba dni kalendarzowych (bez znaku) między dwoma datami YYYY-MM-DD.
 * Zwraca Infinity jeśli któraś data jest niepoprawna.
 */
export function calendarDaysDiff(dateA: string | null | undefined, dateB: string | null | undefined): number {
  const keyA = toWarsawDateKey(dateA);
  const keyB = toWarsawDateKey(dateB);
  if (!keyA || !keyB) return Number.POSITIVE_INFINITY;
  const msA = Date.parse(`${keyA}T00:00:00Z`);
  const msB = Date.parse(`${keyB}T00:00:00Z`);
  return Math.round(Math.abs(msB - msA) / 86_400_000);
}

/**
 * Liczba dni kalendarzowych ze znakiem (dateB - dateA) w dniach.
 */
export function signedCalendarDaysDiff(dateA: string | null | undefined, dateB: string | null | undefined): number {
  const keyA = toWarsawDateKey(dateA);
  const keyB = toWarsawDateKey(dateB);
  if (!keyA || !keyB) return NaN;
  const msA = Date.parse(`${keyA}T00:00:00Z`);
  const msB = Date.parse(`${keyB}T00:00:00Z`);
  return Math.round((msB - msA) / 86_400_000);
}

/**
 * Liczy dni robocze (z pominięciem sobót i niedziel) między dwiema datami.
 * Przykład: piątek (2026-11-27) -> poniedziałek (2026-11-30) = 1 dzień roboczy.
 */
export function businessDaysDiff(dateA: string | null | undefined, dateB: string | null | undefined): number {
  const keyA = toWarsawDateKey(dateA);
  const keyB = toWarsawDateKey(dateB);
  if (!keyA || !keyB) return Number.POSITIVE_INFINITY;
  if (keyA === keyB) return 0;

  let startMs = Date.parse(`${keyA}T00:00:00Z`);
  let endMs = Date.parse(`${keyB}T00:00:00Z`);
  if (startMs > endMs) {
    const tmp = startMs;
    startMs = endMs;
    endMs = tmp;
  }

  let count = 0;
  let cur = startMs + 86_400_000;
  while (cur <= endMs) {
    const day = new Date(cur).getUTCDay();
    if (day !== 0 && day !== 6) {
      count += 1;
    }
    cur += 86_400_000;
  }
  return count;
}

/**
 * Przesuwa datę YYYY-MM-DD o deltaDays dni kalendarzowych w strefie Warsaw.
 */
export function addCalendarDays(dateKey: string, deltaDays: number): string | null {
  const key = toWarsawDateKey(dateKey);
  if (!key) return null;
  const ms = Date.parse(`${key}T12:00:00Z`) + deltaDays * 86_400_000;
  return WARSAW_DATE_FORMATTER.format(new Date(ms));
}

/**
 * Wyznacza relatywną datę zdarzenia z polskiej wypowiedzi kierowcy ("wczoraj", "przedwczoraj",
 * "w piątek", "w poniedziałek" itd.) względem podanej daty bazowej (domyślnie getTodayWarsaw()).
 */
export function resolveRelativePolishDate(
  utterance: string | null | undefined,
  baseDateWarsaw?: string
): string | null {
  const text = stripPolishDiacritics((utterance || '').trim());
  const base = toWarsawDateKey(baseDateWarsaw) || getTodayWarsaw();
  if (!text) return null;

  if (/\bprzedwczoraj\b/.test(text)) {
    return addCalendarDays(base, -2);
  }
  if (/\bwczoraj\b/.test(text)) {
    return addCalendarDays(base, -1);
  }
  if (/\bdzis(iaj)?\b/.test(text)) {
    return base;
  }

  const weekdayMap: Array<{ regex: RegExp; dow: number }> = [
    { regex: /\b(w\s+)?niedziel[eiaę]?\b/, dow: 0 },
    { regex: /\b(w\s+)?poniedzial(ek|ku)?\b/, dow: 1 },
    { regex: /\b(we\s+)?wtor(ek|ku)?\b/, dow: 2 },
    { regex: /\b(w\s+)?srod[eiaę]?\b/, dow: 3 },
    { regex: /\b(w\s+)?czwart(ek|ku)?\b/, dow: 4 },
    { regex: /\b(w\s+)?piat(ek|ku)?\b/, dow: 5 },
    { regex: /\b(w\s+)?sobot[eiaę]?\b/, dow: 6 },
  ];

  const baseDow = new Date(`${base}T12:00:00Z`).getUTCDay();
  for (const item of weekdayMap) {
    if (item.regex.test(text)) {
      let diff = baseDow - item.dow;
      if (diff <= 0) diff += 7;
      return addCalendarDays(base, -diff);
    }
  }

  return null;
}

/**
 * Wyciąga jawny miesiąc rozliczeniowy z dopisku/uwag typu "za listopad", "za 11/2026", "za 11.2026".
 */
export function extractExplicitMonthFromText(
  text: string | null | undefined,
  referenceDateKey?: string | null
): string | null {
  const raw = stripPolishDiacritics((text || '').trim());
  if (!raw) return null;

  // Wzorzec liczbowy: "za 11/2026" lub "za 11.2026" lub "za 2026-11"
  const numMatch = raw.match(/\bza\s+(?:miesiac\s+)?(\d{1,2})[./-](\d{4})\b/);
  if (numMatch) {
    const mm = Number(numMatch[1]);
    const yyyy = Number(numMatch[2]);
    if (mm >= 1 && mm <= 12 && yyyy >= 2020 && yyyy <= 2099) {
      return `${yyyy}-${String(mm).padStart(2, '0')}`;
    }
  }

  const isoNumMatch = raw.match(/\bza\s+(?:miesiac\s+)?(\d{4})[./-](\d{1,2})\b/);
  if (isoNumMatch) {
    const yyyy = Number(isoNumMatch[1]);
    const mm = Number(isoNumMatch[2]);
    if (mm >= 1 && mm <= 12 && yyyy >= 2020 && yyyy <= 2099) {
      return `${yyyy}-${String(mm).padStart(2, '0')}`;
    }
  }

  // Wzorzec słowny: "za listopad", "za grudzien 2026"
  const refKey = toWarsawDateKey(referenceDateKey) || getTodayWarsaw();
  const refYear = Number(refKey.slice(0, 4));
  const refMonth = Number(refKey.slice(5, 7));

  for (const [word, mm] of Object.entries(POLISH_MONTH_NAMES)) {
    const re = new RegExp(`\\bza\\s+(?:miesiac\\s+)?${word}(?:\\s+(\\d{4}))?\\b`);
    const m = raw.match(re);
    if (m) {
      let yyyy = m[1] ? Number(m[1]) : refYear;
      // Np. w styczniu 2027 faktura "za grudzien" bez podanego roku -> grudzień 2026
      if (!m[1] && mm > refMonth && refMonth <= 2 && mm >= 11) {
        yyyy -= 1;
      }
      return `${yyyy}-${String(mm).padStart(2, '0')}`;
    }
  }

  return null;
}

export interface ResolveBillingMonthInput {
  issueDate?: string | null;
  deliveryDate?: string | null;
  rawHint?: string | null;
  notes?: string | null;
  hasCurrentMonthWz?: boolean;
  hasPreviousMonthWz?: boolean;
}

/**
 * Wyznacza miesiąc rozliczeniowy faktury (YYYY-MM) wg reguł PESAM:
 * Priorytet 1: delivery_date (P_6 / data dostawy/sprzedaży)
 * Priorytet 2: jawny dopisek w treści ("za listopad", "za 11/2026")
 * Priorytet 3: faktura z pierwszych dni miesiąca (1..5, w tym 01.01..05.01 -> grudzień poprzedniego roku)
 *              przy braku WZ z nowego miesiąca i pasujących WZ z poprzedniego
 * Fallback: issue_date (P_1)
 */
export function resolveInvoiceBillingMonth(input: ResolveBillingMonthInput): string {
  const deliveryKey = toWarsawDateKey(input.deliveryDate);
  if (deliveryKey) {
    return deliveryKey.slice(0, 7);
  }

  const issueKey = toWarsawDateKey(input.issueDate);
  const explicit = extractExplicitMonthFromText(
    [input.rawHint, input.notes].filter(Boolean).join(' '),
    issueKey
  );
  if (explicit) {
    return explicit;
  }

  if (issueKey) {
    const day = Number(issueKey.slice(8, 10));
    const currentMonth = issueKey.slice(0, 7);
    if (day >= 1 && day <= 5 && !input.hasCurrentMonthWz && input.hasPreviousMonthWz) {
      return getPreviousYearMonth(currentMonth);
    }
    return currentMonth;
  }

  return getYearMonth(getTodayWarsaw());
}

/**
 * Etykieta dokumentu, którego daty wystawienia nie da się poprawnie odczytać.
 * Taki dokument NIE jest po cichu przypisywany do miesiąca wgrania.
 */
export const UNREADABLE_DOCUMENT_DATE_LABEL = 'Data do sprawdzenia';

/**
 * Odczytuje datę dokumentu (DD.MM.YYYY, D.MM.YYYY, YYYY-MM-DD, ISO) jako YYYY-MM-DD
 * bez cichego podstawiania daty wgrania. Zwraca '' gdy daty nie da się odczytać.
 */
export function resolveDocumentDateKey(
  rawDate: string | Date | null | undefined
): string {
  return toWarsawDateKey(rawDate) ?? '';
}

/**
 * Odczytuje miesiąc dokumentu (YYYY-MM) bez cichego podstawiania miesiąca wgrania.
 * Zwraca '' gdy daty nie da się odczytać.
 */
export function resolveDocumentMonthKey(
  rawDate: string | Date | null | undefined
): string {
  const key = resolveDocumentDateKey(rawDate);
  return key ? key.slice(0, 7) : '';
}

/**
 * Czy surowa data dokumentu parsuje się do poprawnej daty kalendarzowej YYYY-MM-DD.
 */
export function hasValidDocumentDate(
  rawDate: string | Date | null | undefined
): boolean {
  return resolveDocumentDateKey(rawDate).length === 10;
}

/**
 * Chronologiczne porównanie dwóch dat dokumentów (rozumie DD.MM.YYYY i YYYY-MM-DD).
 * Daty puste/nieczytelne traktowane są spójnie jako '' (przed poprawnymi przy rosnącym).
 */
export function compareDocumentDates(
  aDate: string | Date | null | undefined,
  bDate: string | Date | null | undefined
): number {
  const ka = resolveDocumentDateKey(aDate);
  const kb = resolveDocumentDateKey(bDate);
  if (ka === kb) return 0;
  if (!ka) return -1;
  if (!kb) return 1;
  return ka.localeCompare(kb);
}
