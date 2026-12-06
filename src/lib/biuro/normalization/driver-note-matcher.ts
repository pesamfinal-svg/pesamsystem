// src/lib/biuro/normalization/driver-note-matcher.ts
//
// Czysty moduł serwerowy dopasowywania nagrań kierowców (`driver_wz_notes`) do dokumentów WZ
// z twardym oknem czasowym ±2 dni (konfigurowalnym w `policy.voice_rules.driver_note_date_window_days`).

import { BiuroMatchingPolicy, DEFAULT_BIURO_MATCHING_POLICY } from '@/types/biuro/matchingPolicy.types';
import { DriverAuditInfo } from '@/types/biuro/reconciledDelivery.types';
import {
  matchSiteFromHint,
  type SiteAliasRule,
  type SiteCandidate,
  type SiteMatchStatus,
  type SiteRecord,
} from '@/lib/biuro/site-matcher';
import { VoiceAnchorMatcher } from './voice-anchor.matcher';
import type { DriverNoteCandidate } from './ksef-reconciler';
import { normalizeAndMatchWzNumber } from '@/lib/biuro/wz-search';
import { businessDaysDiff, calendarDaysDiff, getTodayWarsaw, toWarsawDateKey } from '@/lib/biuro/date-utils';

function normalizeDocRef(val: string | null | undefined): string {
  return (val || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
}

function canonicalizeVendorName(val: string | null | undefined): string {
  return (val || '')
    .toUpperCase()
    .replace(/[ĄĆĘŁŃÓŚŹŻ]/g, ch => {
      const m: Record<string, string> = {
        'Ą': 'A', 'Ć': 'C', 'Ę': 'E', 'Ł': 'L', 'Ń': 'N',
        'Ó': 'O', 'Ś': 'S', 'Ź': 'Z', 'Ż': 'Z',
      };
      return m[ch] || ch;
    })
    .replace(/\b(SP\.?\s*Z\s*O\.?\s*O\.?|S\.?\s*A\.?|SP\.?\s*K\.?|SPÓŁKA|SPOLKA|FIRMA|HURTOWNIA|SKLAD|SKŁAD|BUDOWLANY|P\.?\s*H\.?\s*U\.?|F\.?\s*H\.?\s*U\.?)\b/g, ' ')
    .replace(/[^A-Z0-9]+/g, ' ')
    .trim();
}

/**
 * Porównuje wyłącznie datę kalendarzową YYYY-MM-DD (ignorując godzinę).
 * Zwraca true gdy |docDate - noteDate| <= maxDays.
 * Gdy allowWeekendBridge = true, liczy dni robocze (businessDaysDiff <= maxDays),
 * dzięki czemu piątek -> poniedziałek = 1 dzień roboczy (mieści się w ±2 dni).
 */
export function isCalendarDateInWindow(
  noteDateIso: string | null | undefined,
  docDateIso: string | null | undefined,
  maxDays = 2,
  options?: { allowWeekendBridge?: boolean }
): boolean {
  const nKey = toWarsawDateKey(noteDateIso);
  const dKey = toWarsawDateKey(docDateIso);
  if (!nKey || !dKey) return false;
  if (options?.allowWeekendBridge) {
    return businessDaysDiff(nKey, dKey) <= maxDays;
  }
  return calendarDaysDiff(nKey, dKey) <= maxDays;
}

/**
 * Sprawdza czy notatka kierowcy mieści się w oknie czasowym ±maxDays od daty dokumentu.
 * Używa `note.event_date || note.created_at_iso?.slice(0, 10)`.
 */
export function isDriverNoteInDateWindow(
  note: Pick<DriverNoteCandidate, 'event_date' | 'created_at_iso'>,
  docDateIso: string | null | undefined,
  maxDays = 2,
  options?: { allowWeekendBridge?: boolean }
): boolean {
  const noteDate = note.event_date || note.created_at_iso?.slice(0, 10);
  return isCalendarDateInWindow(noteDate, docDateIso, maxDays, options);
}

export type DriverNoteAgingStatus = 'FRESH' | 'REMINDER_3D' | 'REMINDER_7D' | 'OVERDUE_30D';

/**
 * Klasyfikuje wiek niepowiązanego meldunku kierowcy (B19) — bez automatycznego zamykania.
 */
export function classifyDriverNoteAging(
  note: Pick<DriverNoteCandidate, 'event_date' | 'created_at_iso'>,
  todayWarsaw?: string
): { status: DriverNoteAgingStatus; ageDays: number } {
  const noteDate = toWarsawDateKey(note.event_date || note.created_at_iso);
  const today = toWarsawDateKey(todayWarsaw) || getTodayWarsaw();
  if (!noteDate) return { status: 'FRESH', ageDays: 0 };
  const ageDays = calendarDaysDiff(noteDate, today);
  if (ageDays >= 30) return { status: 'OVERDUE_30D', ageDays };
  if (ageDays >= 7) return { status: 'REMINDER_7D', ageDays };
  if (ageDays >= 3) return { status: 'REMINDER_3D', ageDays };
  return { status: 'FRESH', ageDays };
}

/**
 * Buduje ujednolicony tekst meldunku dla VoiceAnchorMatcher.verify, łącząc `raw_text`
 * z wyklikanymi w kreatorze polami (liczba pozycji, pozycje kotwiczące, budowa).
 */
export function buildDriverNoteTextForVerification(note: DriverNoteCandidate): string {
  const parts: string[] = [];
  if (note.raw_text && note.raw_text.trim()) {
    parts.push(note.raw_text.trim());
  }
  if (
    typeof note.declared_line_count === 'number' &&
    note.declared_line_count > 0 &&
    !(/\d+\s*(?:pozycj|wiersz)/i.test(note.raw_text || ''))
  ) {
    parts.push(`${note.declared_line_count} pozycji`);
  }
  if (Array.isArray(note.items) && note.items.length > 0) {
    const itemsStr = note.items
      .filter(it => it && it.name)
      .map(it =>
        typeof it.quantity === 'number' && Number.isFinite(it.quantity)
          ? `${it.quantity} ${it.unit || 'szt'} ${it.name}`
          : it.name
      )
      .join(', ');
    if (itemsStr && !(note.raw_text || '').toLowerCase().includes(note.items[0].name.toLowerCase())) {
      parts.push(`w tym ${itemsStr}`);
    }
  }
  if (note.site_hint && !(note.raw_text || '').toLowerCase().includes(note.site_hint.toLowerCase())) {
    parts.push(`na ${note.site_hint}`);
  }
  return parts.join(', ');
}

function checkVendorCompatibility(
  note: DriverNoteCandidate,
  wzVendorName?: string | null,
  wzVendorNip?: string | null
): 'MATCH' | 'MISMATCH' | 'NEUTRAL' {
  const noteNip = (note.vendor_nip_hint || '').replace(/\D/g, '');
  const wzNip = (wzVendorNip || '').replace(/\D/g, '');
  if (noteNip && wzNip) {
    return noteNip === wzNip ? 'MATCH' : 'MISMATCH';
  }

  const noteVendor = canonicalizeVendorName(note.vendor_hint);
  const wzVendor = canonicalizeVendorName(wzVendorName);
  if (!noteVendor || !wzVendor) return 'NEUTRAL';

  if (wzVendor.includes(noteVendor) || noteVendor.includes(wzVendor)) {
    return 'MATCH';
  }

  const noteTokens = noteVendor.split(' ').filter(t => t.length >= 3);
  const wzTokens = new Set(wzVendor.split(' ').filter(t => t.length >= 3));
  const common = noteTokens.filter(t => wzTokens.has(t) || wzVendor.includes(t));
  if (common.length > 0) return 'MATCH';

  return 'MISMATCH';
}

export interface FindBestDriverNoteForWzParams {
  wzNumber?: string | null;
  documentDate?: string | null;
  createdAt?: string | null;
  vendorName?: string | null;
  vendorNip?: string | null;
  targetSiteId?: string | null;
  targetSiteName?: string | null;
  siteMatchStatus?: SiteMatchStatus;
  siteCandidates?: SiteCandidate[];
  items: Array<{
    lp: number;
    name: string;
    quantity: number;
    unit?: string;
    total_net?: number | null;
  }>;
  driverNotes: DriverNoteCandidate[];
  policy?: BiuroMatchingPolicy;
  activeSites?: SiteRecord[];
  siteAliases?: SiteAliasRule[];
}

export interface MatchedDriverNoteForWzResult {
  note: DriverNoteCandidate;
  score: number;
  matchedByExactWzRef: boolean;
  verificationText: string;
  verification: DriverAuditInfo;
  resolvedSite: {
    siteId: string;
    siteName: string;
    candidates: SiteCandidate[];
  } | null;
}

/**
 * Automatycznie wyszukuje najlepiej pasujące nagranie kierowcy dla dokumentu WZ
 * z uwzględnieniem twardego okna czasowego `±2 dni` (lub `policy.voice_rules.driver_note_date_window_days`).
 */
export function findBestDriverNoteForWz(
  params: FindBestDriverNoteForWzParams
): MatchedDriverNoteForWzResult | null {
  const {
    wzNumber,
    documentDate,
    createdAt,
    vendorName,
    vendorNip,
    targetSiteId,
    targetSiteName,
    siteMatchStatus,
    siteCandidates = [],
    items,
    driverNotes,
    policy = DEFAULT_BIURO_MATCHING_POLICY,
    activeSites = [],
    siteAliases = [],
  } = params;

  if (!driverNotes || driverNotes.length === 0) return null;

  const maxDays = policy.voice_rules?.driver_note_date_window_days ?? 2;
  const docDate = (documentDate || createdAt || '').slice(0, 10);
  const wzRefNorm = normalizeDocRef(wzNumber);

  let best: MatchedDriverNoteForWzResult | null = null;

  for (const note of driverNotes) {
    const noteRefNorm = normalizeDocRef(note.wz_ref);
    const isTechnicalRef =
      !noteRefNorm ||
      noteRefNorm === 'WZPENDING' ||
      noteRefNorm === 'DIRECTKSEF';
    const matchedByExactWzRef = Boolean(
      !isTechnicalRef &&
        wzNumber &&
        note.wz_ref &&
        normalizeAndMatchWzNumber(wzNumber, note.wz_ref, { allowPrefix: true })
    );

    // Krok 1: Twarde okno ±2 dni robocze (z mostkiem weekendowym piątek->poniedziałek, wyjątek: dokładny numer WZ)
    if (!matchedByExactWzRef) {
      if (!docDate || !isDriverNoteInDateWindow(note, docDate, maxDays, { allowWeekendBridge: true })) {
        continue;
      }
    }

    // Krok 2: Tryb — pomijamy jednoznaczne DIRECT_KSEF (chyba że kierowca podał dokładny numer WZ)
    const isExplicitDirectKsef =
      note.purchase_mode === 'DIRECT_KSEF' || note.wz_ref === 'DIRECT_KSEF';
    if (isExplicitDirectKsef && !matchedByExactWzRef) {
      continue;
    }

    // Krok 3: Kontekst hurtowni i budowy + VoiceAnchorMatcher.verify
    let score = 0;
    if (matchedByExactWzRef) score += 100;

    const vendorCompat = checkVendorCompatibility(note, vendorName, vendorNip);
    if (vendorCompat === 'MATCH') score += 40;
    else if (vendorCompat === 'MISMATCH' && !matchedByExactWzRef) {
      // Ewidentnie inna hurtownia — odrzucenie
      continue;
    }

    // Rozpoznanie budowy z notatki
    let noteResolvedSite: { siteId: string; siteName: string; candidates: SiteCandidate[] } | null = null;
    if (note.site_id) {
      const fromList = activeSites.find(s => s.id === note.site_id);
      if (fromList) {
        const sName = fromList.name || fromList.id;
        noteResolvedSite = {
          siteId: fromList.id,
          siteName: sName,
          candidates: [{ id: fromList.id, name: sName, location: fromList.location }],
        };
      } else if (note.site_hint) {
        noteResolvedSite = {
          siteId: note.site_id,
          siteName: note.site_hint,
          candidates: [{ id: note.site_id, name: note.site_hint }],
        };
      }
    } else if (note.site_hint && activeSites.length > 0) {
      const candidatePool =
        siteMatchStatus === 'AMBIGUOUS' && siteCandidates.length > 0
          ? activeSites.filter(s => siteCandidates.some(c => c.id === s.id))
          : activeSites;
      const hintMatch = matchSiteFromHint(
        note.site_hint,
        candidatePool.length > 0 ? candidatePool : activeSites,
        siteAliases
      );
      if (hintMatch.status === 'MATCHED' && hintMatch.matchedSiteId) {
        noteResolvedSite = {
          siteId: hintMatch.matchedSiteId,
          siteName: hintMatch.matchedSiteName,
          candidates: hintMatch.candidates,
        };
      }
    }

    // Sprawdzenie zgodności / konfliktu budowy z WZ
    if (siteMatchStatus === 'MATCHED' && targetSiteId) {
      if (noteResolvedSite) {
        if (noteResolvedSite.siteId === targetSiteId) {
          score += 35;
        } else {
          // Nagranie na zupełnie inną pewną budowę -> odrzucenie
          continue;
        }
      }
    } else if (siteMatchStatus === 'AMBIGUOUS' && siteCandidates.length > 0 && noteResolvedSite) {
      if (siteCandidates.some(c => c.id === noteResolvedSite!.siteId)) {
        score += 35;
      }
    } else if (noteResolvedSite) {
      score += 15;
    }

    const verificationText = buildDriverNoteTextForVerification(note);
    const verification = VoiceAnchorMatcher.verify({
      driverText: verificationText,
      driverName: note.driver_name,
      wzItems: items,
      wzVendorName: vendorName || undefined,
      wzVendorNip: vendorNip || undefined,
      wzTargetSite: noteResolvedSite?.siteName || targetSiteName || undefined,
      wzSiteMatchStatus: noteResolvedSite ? 'MATCHED' : siteMatchStatus,
      wzSiteCandidates: noteResolvedSite ? noteResolvedSite.candidates : siteCandidates,
      anchorItems: note.items,
      matchedByExactWzRef,
      policy,
    });

    if (verification.is_physically_confirmed) {
      score += 50;
    } else if (!matchedByExactWzRef && vendorCompat !== 'MATCH') {
      // Jeśli ani nie potwierdzono fizycznie, ani nie pasuje hurtownia, ani exact wz_ref -> zbyt słabe dopasowanie
      continue;
    }

    // Wymagamy minimalnego sensu dopasowania (potwierdzona kotwica/liczba pozycji lub dokładny numer WZ)
    if (!verification.is_physically_confirmed && !matchedByExactWzRef) {
      continue;
    }

    if (!best || score > best.score) {
      best = {
        note,
        score,
        matchedByExactWzRef,
        verificationText,
        verification,
        resolvedSite: noteResolvedSite,
      };
    }
  }

  return best;
}
