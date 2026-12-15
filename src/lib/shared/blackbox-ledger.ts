// src/lib/biuro/blackbox-ledger.ts
//
// Append-only dziennik księgowo-decyzyjny (Czarna Skrzynka miesiąca)
// Kolekcja Firestore: biuro_blackbox/{YYYY-MM}/events (brak operacji DELETE).

import { adminDb } from '@/lib/firebase/admin';
import { getNowWarsawTimestamp, getTodayWarsaw, getYearMonth, toWarsawDateKey } from '@/lib/shared/date-utils';
import type {
  BlackboxActor,
  BlackboxEntityRef,
  BlackboxEventRecord,
  BlackboxEventType,
} from '@/types/shared/blackbox.types';

export interface RecordBlackboxEventInput {
  month_key?: string | null;
  document_date?: string | null;
  actor: BlackboxActor;
  event_type: BlackboxEventType;
  entity: BlackboxEntityRef;
  reason_code: string;
  summary?: string;
  before_snapshot?: Record<string, unknown> | null;
  after_snapshot?: Record<string, unknown> | null;
  evidence?: Record<string, unknown> | null;
  seq?: number;
}

/**
 * Wyznacza poprawny month_key (YYYY-MM) dla zdarzenia czarnej skrzynki
 * na podstawie jawnego month_key lub daty dokumentu (nigdy z daty wgrania, jeśli znana jest data dokumentu).
 */
export function resolveBlackboxMonthKey(monthKey?: string | null, documentDate?: string | null): string {
  const cleanMonth = (monthKey || '').trim();
  if (/^\d{4}-\d{2}$/.test(cleanMonth)) {
    return cleanMonth;
  }
  const docKey = toWarsawDateKey(documentDate);
  if (docKey) {
    return docKey.slice(0, 7);
  }
  return getYearMonth(getTodayWarsaw());
}

/**
 * Czysta funkcja budująca rekord zdarzenia czarnej skrzynki (bez zapisu do bazy).
 */
export function buildBlackboxEventRecord(input: RecordBlackboxEventInput): BlackboxEventRecord {
  const monthKey = resolveBlackboxMonthKey(input.month_key, input.document_date);
  return {
    seq: typeof input.seq === 'number' && Number.isFinite(input.seq) ? input.seq : Date.now(),
    timestamp_warsaw: getNowWarsawTimestamp(),
    month_key: monthKey,
    actor: input.actor,
    event_type: input.event_type,
    entity: input.entity,
    reason_code: input.reason_code,
    ...(input.summary ? { summary: input.summary } : {}),
    before_snapshot: input.before_snapshot ?? null,
    after_snapshot: input.after_snapshot ?? null,
    evidence: input.evidence ?? null,
  };
}

/**
 * Czysty filtr zdarzeń czarnej skrzynki używany przez narzędzia AI oraz UI.
 */
export function filterBlackboxEvents(
  events: BlackboxEventRecord[],
  filters?: {
    event_type?: BlackboxEventType | BlackboxEventType[];
    actor?: BlackboxActor;
    entity_kind?: BlackboxEntityRef['kind'];
    entity_id?: string;
    vendor_nip?: string;
    site_id?: string;
    reason_code?: string;
  }
): BlackboxEventRecord[] {
  if (!filters) return events;
  const typeSet = filters.event_type
    ? new Set(Array.isArray(filters.event_type) ? filters.event_type : [filters.event_type])
    : null;

  return events.filter(ev => {
    if (typeSet && !typeSet.has(ev.event_type)) return false;
    if (filters.actor && ev.actor !== filters.actor) return false;
    if (filters.entity_kind && ev.entity?.kind !== filters.entity_kind) return false;
    if (filters.entity_id && ev.entity?.id !== filters.entity_id) return false;
    if (filters.vendor_nip && ev.entity?.vendor_nip !== filters.vendor_nip) return false;
    if (filters.site_id && ev.entity?.site_id !== filters.site_id) return false;
    if (filters.reason_code && ev.reason_code !== filters.reason_code) return false;
    return true;
  });
}

/**
 * Dopisuje niekasowalne zdarzenie do Czarnej Skrzynki miesiąca w Firestore.
 * Używa transakcji dla zachowania monotonicznego `seq` w obrębie miesiąca.
 */
export async function recordBlackboxEvent(input: RecordBlackboxEventInput): Promise<BlackboxEventRecord> {
  const monthKey = resolveBlackboxMonthKey(input.month_key, input.document_date);
  const monthDocRef = adminDb.collection('biuro_blackbox').doc(monthKey);
  const eventsColRef = monthDocRef.collection('events');
  const newEventRef = eventsColRef.doc();

  try {
    const created = await adminDb.runTransaction(async tx => {
      const monthSnap = await tx.get(monthDocRef);
      const currentSeq = monthSnap.exists ? Number(monthSnap.data()?.last_seq || 0) : 0;
      const nextSeq = currentSeq + 1;

      const record = buildBlackboxEventRecord({
        ...input,
        month_key: monthKey,
        seq: nextSeq,
      });

      tx.set(
        monthDocRef,
        {
          month_key: monthKey,
          last_seq: nextSeq,
          updated_at_warsaw: record.timestamp_warsaw,
        },
        { merge: true }
      );
      tx.set(newEventRef, record);

      return { id: newEventRef.id, ...record };
    });

    return created;
  } catch (err) {
    console.warn('[Blackbox] Nie udało się zapisać zdarzenia do Firestore:', err);
    return {
      id: `local-${Date.now()}`,
      ...buildBlackboxEventRecord({ ...input, month_key: monthKey }),
    };
  }
}

/**
 * Pobiera zdarzenia Czarnej Skrzynki dla wskazanego miesiąca (YYYY-MM).
 */
export async function getMonthBlackboxEvents(
  monthKey: string,
  filters?: Parameters<typeof filterBlackboxEvents>[1],
  limitCount = 500
): Promise<BlackboxEventRecord[]> {
  const cleanMonth = resolveBlackboxMonthKey(monthKey);
  const snap = await adminDb
    .collection('biuro_blackbox')
    .doc(cleanMonth)
    .collection('events')
    .orderBy('seq', 'asc')
    .limit(limitCount)
    .get();

  const events: BlackboxEventRecord[] = snap.docs.map(doc => ({
    id: doc.id,
    ...(doc.data() as Omit<BlackboxEventRecord, 'id'>),
  }));

  return filterBlackboxEvents(events, filters);
}
