import { normalizeNip, parsePolishNumber } from './mathEngine';
import type {
  DocumentCorrectionHistoryEntry,
  DocumentCorrectionStatus,
  DocumentCorrectionWorkflow,
  DocumentMessengerNote,
  DocumentSettlementState,
  DocumentSettlementStatus,
  IncomingDocumentRecord,
} from './types';

function round2OrNull(val: unknown): string {
  if (typeof val === 'number' && Number.isFinite(val)) return val.toFixed(2);
  if (typeof val === 'string') {
    const parsed = parsePolishNumber(val);
    if (parsed !== null && Number.isFinite(parsed)) return parsed.toFixed(2);
  }
  return 'null';
}

function readNormalizedField(
  row: IncomingDocumentRecord['tabelaPozycji'][number],
  regex: RegExp
): string | number | null {
  for (const dict of [row.zWydruku ?? {}, row.wirtualneWyliczone ?? {}]) {
    for (const [k, v] of Object.entries(dict)) {
      if (v !== null && v !== undefined && v !== '' && regex.test(k)) {
        return v;
      }
    }
  }
  return null;
}

function normalizeRowName(val: string | number | null): string {
  if (val === null) return '';
  return String(val).trim().toLowerCase().replace(/\s+/g, ' ');
}

function isSignedStatus(status?: string | null): boolean {
  return (
    status === 'PODPISANY_RECZNIE' ||
    status === 'PODPISANY_AUTOMATYCZNIE' ||
    status === 'NIE_WYMAGA_PODPISU'
  );
}

function settlementRank(status?: DocumentSettlementStatus): number {
  if (status === 'ROZLICZONA') return 3;
  if (status === 'CZESCIOWO_ROZLICZONA') return 2;
  return 1;
}

function correctionRank(status?: DocumentCorrectionStatus): number {
  if (status === 'ZATWIERDZONY_PO_KOREKCIE') return 3;
  if (status === 'DO_WERYFIKACJI_KSIEGOWEJ') return 2;
  return 1;
}

/**
 * Deterministyczny klucz biznesowy dokumentu: `typ::nip_lub_nazwa::numer`.
 * Zwraca pusty ciąg dla dokumentów bez numeru (lub z numerem BRAK / BRAK-NR),
 * aby nigdy nie scalać różnych nienumerowanych dokumentów.
 */
export function buildDocumentBusinessKey(rec: IncomingDocumentRecord): string {
  const docType = String(rec.dokument?.typ || 'INNY').trim().toUpperCase();
  const docNum = String(rec.dokument?.numer || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!docNum || docNum === 'BRAK' || docNum === 'BRAK-NR') {
    return '';
  }

  const nip = normalizeNip(rec.dostawca?.nip || '');
  const supplierKey =
    nip.length === 10
      ? nip
      : String(rec.dostawca?.nazwa || '')
          .trim()
          .toLowerCase()
          .replace(/\s+/g, ' ');

  return `${docType}::${supplierKey}::${docNum}`;
}

/**
 * Deterministyczny odcisk treści finansowej i pozycji dokumentu.
 * Służy do ochrony podpisów: podpis ze starej kopii może być zachowany tylko wtedy,
 * gdy kwoty i pozycje są identyczne.
 */
export function computeDocumentContentSignature(rec: IncomingDocumentRecord): string {
  const totals = [
    round2OrNull(rec.podsumowanie?.razemNetto),
    round2OrNull(rec.podsumowanie?.razemVat),
    round2OrNull(rec.podsumowanie?.razemBrutto),
  ].join('|');

  const rows = (rec.tabelaPozycji ?? []).map((row) => {
    const productName = normalizeRowName(
      readNormalizedField(row, /nazwa|towar|produkt|opis|productname/i)
    );
    const quantity = round2OrNull(readNormalizedField(row, /ilo[sś][cć]|quantity/i));
    const unitNetPrice = round2OrNull(
      readNormalizedField(row, /cena.*netto|unitnetprice/i)
    );
    const netValue = round2OrNull(
      readNormalizedField(row, /(warto|wart|kwota).*netto|^netvalue$/i)
    );
    const grossValue = round2OrNull(
      readNormalizedField(row, /(warto|wart|kwota).*brutto|^grossvalue$/i)
    );
    return `${productName}|${quantity}|${unitNetPrice}|${netValue}|${grossValue}`;
  });

  return `${totals}::${rows.length}::${rows.join(';')}`;
}

/**
 * Sprawdza, czy dwie kopie dokumentu mają identyczną treść finansową i pozycyjną.
 */
export function hasSameDocumentContent(
  a: IncomingDocumentRecord,
  b: IncomingDocumentRecord
): boolean {
  return computeDocumentContentSignature(a) === computeDocumentContentSignature(b);
}

function scoreRecordQuality(rec: IncomingDocumentRecord): number {
  let score = 0;
  if (rec.audytMatematyczny?.status === 'SPÓJNY_MATEMATYCZNIE') score += 20;
  if (Number(rec.podsumowanie?.razemBrutto ?? 0) > 0) score += 10;
  if (rec.stanRozliczenia?.status === 'ROZLICZONA') score += 8;
  else if (rec.stanRozliczenia?.status === 'CZESCIOWO_ROZLICZONA') score += 4;
  if (isSignedStatus(rec.obiegPodpisow?.status)) score += 6;
  if (rec.obiegKorekty?.status) score += 4;
  return score;
}

function mergeNotes(group: IncomingDocumentRecord[]): DocumentMessengerNote[] | undefined {
  const seen = new Set<string>();
  const merged: DocumentMessengerNote[] = [];
  for (const rec of group) {
    for (const n of rec.notatkiKomunikatora ?? []) {
      const key = `${n.id || ''}|${n.createdAtIso || ''}|${n.from || ''}|${n.text || ''}`;
      if (!seen.has(key)) {
        seen.add(key);
        merged.push(n);
      }
    }
  }
  if (merged.length === 0) return undefined;
  return merged.sort((a, b) => (a.createdAtIso || '').localeCompare(b.createdAtIso || ''));
}

function mergeSettlement(group: IncomingDocumentRecord[]): DocumentSettlementState | undefined {
  const states = group
    .map((r) => r.stanRozliczenia)
    .filter((s): s is DocumentSettlementState => Boolean(s));
  if (states.length === 0) return undefined;

  states.sort((a, b) => settlementRank(b.status) - settlementRank(a.status));
  const best = states[0];
  const linkedDocs = new Set<string>();
  const linkedIds = new Set<string>();
  for (const st of states) {
    for (const d of st.powiazaneDokumenty ?? []) linkedDocs.add(d);
    for (const id of st.powiazaneDokumentyIds ?? []) linkedIds.add(id);
  }
  return {
    ...best,
    powiazaneDokumenty: Array.from(linkedDocs),
    powiazaneDokumentyIds: Array.from(linkedIds),
  };
}

function mergeCorrection(group: IncomingDocumentRecord[]): DocumentCorrectionWorkflow | undefined {
  const workflows = group
    .map((r) => r.obiegKorekty)
    .filter((c): c is DocumentCorrectionWorkflow => Boolean(c));
  if (workflows.length === 0) return undefined;

  workflows.sort((a, b) => correctionRank(b.status) - correctionRank(a.status));
  const best = workflows[0];
  const seenHistory = new Set<string>();
  const mergedHistory: DocumentCorrectionHistoryEntry[] = [];
  for (const wf of workflows) {
    for (const entry of wf.history ?? []) {
      const key = `${entry.atIso || ''}|${entry.action || ''}|${entry.actorName || ''}`;
      if (!seenHistory.has(key)) {
        seenHistory.add(key);
        mergedHistory.push(entry);
      }
    }
  }
  return {
    ...best,
    ...(mergedHistory.length > 0
      ? {
          history: mergedHistory.sort((a, b) => (a.atIso || '').localeCompare(b.atIso || '')),
        }
      : {}),
  };
}

/**
 * Deduplikuje rekordy wyłącznie W PAMIĘCI (bez modyfikowania obiektów wejściowych ani JSON-ów w bazie).
 * - Zachowuje najwyżej ocenianą kopię w każdej grupie `(typ, nip/nazwa, numer)`.
 * - Scala notatki (`notatkiKomunikatora`), stan rozliczenia (`stanRozliczenia`) i korekty (`obiegKorekty`).
 * - OCHRONA PODPISU: przenosi podpis z przegrywającej kopii WYŁĄCZNIE wtedy, gdy
 *   `hasSameDocumentContent(winner, signedCopy) === true`. Nigdy nie przenosi podpisu na zmienioną treść!
 */
export function deduplicateIncomingDocuments<T extends IncomingDocumentRecord>(records: T[]): T[] {
  const groups = new Map<string, T[]>();
  const order: string[] = [];

  for (const rec of records) {
    const bizKey = buildDocumentBusinessKey(rec);
    const groupKey = bizKey || `id:${rec.meta?.documentId || Math.random()}`;
    let bucket = groups.get(groupKey);
    if (!bucket) {
      bucket = [];
      groups.set(groupKey, bucket);
      order.push(groupKey);
    }
    bucket.push(rec);
  }

  const result: T[] = [];
  for (const key of order) {
    const group = groups.get(key)!;
    if (group.length === 1) {
      result.push(group[0]);
      continue;
    }

    const sorted = [...group].sort((a, b) => {
      const diff = scoreRecordQuality(b) - scoreRecordQuality(a);
      if (diff !== 0) return diff;
      return (b.meta?.processedAtIso || '').localeCompare(a.meta?.processedAtIso || '');
    });
    const winner = sorted[0];
    const merged: T = { ...winner };

    const mergedNotes = mergeNotes(group);
    if (mergedNotes) {
      merged.notatkiKomunikatora = mergedNotes;
    }

    const mergedSettlement = mergeSettlement(group);
    if (mergedSettlement) {
      merged.stanRozliczenia = mergedSettlement;
    }

    const mergedCorrection = mergeCorrection(group);
    if (mergedCorrection) {
      merged.obiegKorekty = mergedCorrection;
    }

    // Strict signature carryover guard: never transfer a signature onto modified content!
    if (!isSignedStatus(winner.obiegPodpisow?.status)) {
      const matchingSignedCopy = sorted
        .slice(1)
        .find(
          (cand) =>
            isSignedStatus(cand.obiegPodpisow?.status) && hasSameDocumentContent(winner, cand)
        );
      if (matchingSignedCopy?.obiegPodpisow) {
        merged.obiegPodpisow = matchingSignedCopy.obiegPodpisow;
        const candWithLegacySig = matchingSignedCopy as T & { manager_signature?: unknown };
        if (candWithLegacySig.manager_signature !== undefined) {
          (merged as T & { manager_signature?: unknown }).manager_signature =
            candWithLegacySig.manager_signature;
        }
      }
    }

    result.push(merged);
  }

  return result;
}
