import Big from 'big.js';
import type { ContextDocumentRecord } from './contextDocumentTypes';
import type {
  ContractorTemplate,
  ExtractedFinancialDocument,
  IncomingDocumentRecord,
  MathVerificationReport,
} from './types';

export type ResolvedSignatureStatus = 'SIGNED' | 'NOT_REQUIRED' | 'REQUIRED_MISSING';

export interface SignatureStatusResolution {
  status: ResolvedSignatureStatus;
  reasonPl: string;
  source?: 'DIGITAL' | 'PAPER_SCAN' | 'TEMPLATE_POLICY' | 'DOC_DECISION' | 'MISSING';
}

export interface DocumentLineDiscrepancy {
  lineNo: number;
  productName: string;
  quantity: number;
  unit: string;
  unitNetPrice: number;
  expectedNet: number;
  actualNet: number;
  diffNet: number;
  explanationPl: string;
}

export interface DocumentDecisionSummary {
  hasMathIssue: boolean;
  mathAcceptedByBiuro: boolean;
  mathAcceptedBy?: string | null;
  mathAcceptedAtIso?: string | null;
  mathAcceptedNote?: string | null;
  summaryTotalsConsistent: boolean;
  summaryTotalsTextPl: string | null;
  discrepancies: DocumentLineDiscrepancy[];
  primaryTitlePl: string;
  primaryDetailPl: string;
  printedTotalNet: number | null;
  focusLineNo: number | null;
  signature: SignatureStatusResolution;
  needsAnyDecision: boolean;
  /** Podpowiedź z pasującej umowy podwykonawcy (stawka, wyliczona kwota, termin płatności, kaucja). */
  contractHintPl?: string | null;
}

function fmtPln(val: number | null | undefined): string {
  if (typeof val !== 'number' || !Number.isFinite(val)) return '—';
  return `${val.toLocaleString('pl-PL', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })} zł`;
}

function round2(b: Big): number {
  return Number(b.toFixed(2));
}

/**
 * Jedno źródło prawdy dla statusu podpisu kierownika w całym systemie
 * (Szuflada dokumentu, Eksplorator, Karta Decyzji, Filtry).
 */
export function resolveSignatureStatus(
  record?: IncomingDocumentRecord | null,
  matchedTemplate?: ContractorTemplate | null
): SignatureStatusResolution {
  if (!record) {
    return {
      status: 'REQUIRED_MISSING',
      reasonPl: 'Brak danych obiegu podpisów.',
      source: 'MISSING',
    };
  }

  const wf = record.obiegPodpisow;
  if (
    wf?.status === 'PODPISANY_AUTOMATYCZNIE' ||
    wf?.status === 'PODPISANY_RECZNIE' ||
    Boolean(wf?.podpisal) ||
    wf?.podpisNaPapierzePotwierdzony === true ||
    record.polaDodatkowe?.podpisFizycznyNaSkanie === true ||
    record.weryfikacjaPodpisuFizycznego?.status === 'DOPASOWANO_DO_PRACOWNIKA'
  ) {
    return {
      status: 'SIGNED',
      reasonPl: wf?.podpisal
        ? `Podpisano (${wf.podpisal})`
        : wf?.podpisNaPapierzePotwierdzony || record.polaDodatkowe?.podpisFizycznyNaSkanie
          ? 'Podpis fizyczny potwierdzony ze skanu'
          : wf?.powodStatusu || 'Podpis potwierdzony',
      source:
        wf?.podpisNaPapierzePotwierdzony || record.polaDodatkowe?.podpisFizycznyNaSkanie
          ? 'PAPER_SCAN'
          : 'DIGITAL',
    };
  }

  if (
    wf?.status === 'NIE_WYMAGA_PODPISU' ||
    record.polaDodatkowe?.wymagaPodpisuKierownika === false ||
    record.polaDodatkowe?.requireManagerSignature === false
  ) {
    return {
      status: 'NOT_REQUIRED',
      reasonPl:
        wf?.powodBrakuWymogu ||
        wf?.powodStatusu ||
        'Nie wymaga podpisu kierownika (np. rozliczane umową / rezerwacją).',
      source: 'DOC_DECISION',
    };
  }

  const tplPolicy =
    matchedTemplate?.signaturePolicy ??
    matchedTemplate?.extractionRules?.versioning?.signaturePolicy;
  if (tplPolicy?.managerSignature === 'NOT_REQUIRED') {
    return {
      status: 'NOT_REQUIRED',
      reasonPl:
        tplPolicy.reason?.trim() ||
        `Nie wymaga podpisu kierownika wg zasad wzorca dostawcy (${matchedTemplate?.templateName || 'wzorzec'}).`,
      source: 'TEMPLATE_POLICY',
    };
  }

  return {
    status: 'REQUIRED_MISSING',
    reasonPl: wf?.powodStatusu || 'Oczekuje na podpis kierownika budowy.',
    source: 'MISSING',
  };
}

/**
 * Buduje czytelną listę decyzji dla człowieka po polsku (bez żargonu i kodów enum).
 */
export function buildDocumentDecisions(input: {
  record?: IncomingDocumentRecord | null;
  document?: ExtractedFinancialDocument | null;
  mathReport?: MathVerificationReport | null;
  matchedTemplate?: ContractorTemplate | null;
  contextDocuments?: ContextDocumentRecord[];
}): DocumentDecisionSummary {
  const { record, document: doc, mathReport, matchedTemplate, contextDocuments = [] } = input;
  const signature = resolveSignatureStatus(record, matchedTemplate);

  const mathAcceptedByBiuro = Boolean(
    record?.audytMatematyczny?.zaakceptowanoPrzezBiuro ||
      record?.obiegKorekty?.status === 'ZATWIERDZONY_PO_KOREKCIE'
  );
  const mathAcceptedBy =
    record?.audytMatematyczny?.zaakceptowanoPrzezBiuro?.osoba ||
    record?.obiegKorekty?.approvedByName ||
    null;
  const mathAcceptedAtIso =
    record?.audytMatematyczny?.zaakceptowanoPrzezBiuro?.czasIso ||
    record?.obiegKorekty?.approvedAtIso ||
    null;
  const mathAcceptedNote =
    record?.audytMatematyczny?.zaakceptowanoPrzezBiuro?.notatka ||
    record?.obiegKorekty?.correctionNote ||
    null;

  const discrepancies: DocumentLineDiscrepancy[] = [];

  if (doc && doc.mathMode !== 'QUANTITY_ONLY' && doc.mathMode !== 'BRUTTO_DRIVEN') {
    for (const li of doc.lineItems ?? []) {
      if (
        typeof li.quantity === 'number' &&
        Number.isFinite(li.quantity) &&
        typeof li.unitNetPrice === 'number' &&
        Number.isFinite(li.unitNetPrice) &&
        typeof li.netValue === 'number' &&
        Number.isFinite(li.netValue)
      ) {
        const expected = round2(new Big(li.quantity).times(new Big(li.unitNetPrice)));
        const diff = round2(new Big(li.netValue).minus(new Big(expected)));
        if (Math.abs(diff) > 0.02) {
          const sign = diff > 0 ? '+' : '';
          discrepancies.push({
            lineNo: li.lineNo,
            productName: li.productName || `Pozycja ${li.lineNo}`,
            quantity: li.quantity,
            unit: li.unit || 'szt.',
            unitNetPrice: li.unitNetPrice,
            expectedNet: expected,
            actualNet: li.netValue,
            diffNet: diff,
            explanationPl: `Z ilości i ceny wynika ${li.quantity} ${li.unit || 'szt.'} × ${fmtPln(li.unitNetPrice)} = ${fmtPln(expected)} netto, a na fakturze wpisano ${fmtPln(li.netValue)} netto (różnica ${sign}${fmtPln(diff)}).`,
          });
        }
      }
    }
  } else if (record) {
    const parseNum = (v: unknown): number | null => {
      if (typeof v === 'number' && Number.isFinite(v)) return v;
      if (typeof v === 'string') {
        const cleaned = v.replace(/\s+/g, '').replace(',', '.').replace(/[^0-9.-]/g, '');
        if (!cleaned) return null;
        const n = Number(cleaned);
        return Number.isFinite(n) ? n : null;
      }
      return null;
    };
    const pickField = (
      row: IncomingDocumentRecord['tabelaPozycji'][number],
      keys: string[]
    ): unknown => {
      const merged = { ...(row.wirtualneWyliczone ?? {}), ...(row.zWydruku ?? {}) };
      for (const k of keys) {
        if (merged[k] !== undefined && merged[k] !== null && String(merged[k]).trim() !== '') {
          return merged[k];
        }
      }
      for (const [k, v] of Object.entries(merged)) {
        const lk = k.toLowerCase();
        if (keys.some((want) => lk.includes(want.toLowerCase())) && v !== undefined && v !== null) {
          return v;
        }
      }
      return null;
    };
    for (const row of record.tabelaPozycji ?? []) {
      const qty = parseNum(pickField(row, ['quantity', 'ilosc', 'ilość']));
      const unitNet = parseNum(pickField(row, ['unitNetPrice', 'cenaNetto', 'cena netto', 'cena jedn']));
      const netVal = parseNum(pickField(row, ['netValue', 'wartoscNetto', 'wartość netto', 'wart. netto']));
      const nameVal = String(pickField(row, ['productName', 'nazwa', 'towar', 'usluga', 'usługa']) || `Pozycja ${row.lp}`);
      const unitVal = String(pickField(row, ['unit', 'jm', 'j.m.']) || 'szt.');
      if (qty !== null && unitNet !== null && netVal !== null) {
        const expected = round2(new Big(qty).times(new Big(unitNet)));
        const diff = round2(new Big(netVal).minus(new Big(expected)));
        if (Math.abs(diff) > 0.02) {
          const sign = diff > 0 ? '+' : '';
          discrepancies.push({
            lineNo: row.lp,
            productName: nameVal,
            quantity: qty,
            unit: unitVal,
            unitNetPrice: unitNet,
            expectedNet: expected,
            actualNet: netVal,
            diffNet: diff,
            explanationPl: `Z ilości i ceny wynika ${qty} ${unitVal} × ${fmtPln(unitNet)} = ${fmtPln(expected)} netto, a na fakturze wpisano ${fmtPln(netVal)} netto (różnica ${sign}${fmtPln(diff)}).`,
          });
        }
      }
    }
  }

  const totalNet = doc?.summary?.totalNet ?? record?.podsumowanie?.razemNetto ?? null;
  const totalVat = doc?.summary?.totalVat ?? record?.podsumowanie?.razemVat ?? null;
  const totalGross = doc?.summary?.totalGross ?? record?.podsumowanie?.razemBrutto ?? null;

  let summaryTotalsConsistent = true;
  let summaryTotalsTextPl: string | null = null;
  if (
    typeof totalNet === 'number' &&
    typeof totalVat === 'number' &&
    typeof totalGross === 'number'
  ) {
    const expectedGross = round2(new Big(totalNet).plus(new Big(totalVat)));
    summaryTotalsConsistent = Math.abs(expectedGross - totalGross) <= 0.02;
    summaryTotalsTextPl = summaryTotalsConsistent
      ? `Podsumowanie VAT (${fmtPln(totalNet)} + ${fmtPln(totalVat)} = ${fmtPln(totalGross)}) jest spójne.`
      : `Podsumowanie VAT się nie zgadza: ${fmtPln(totalNet)} + ${fmtPln(totalVat)} = ${fmtPln(expectedGross)}, a na fakturze jest ${fmtPln(totalGross)}.`;
  }

  const rawMathFailed = mathReport
    ? !mathReport.isVerified
    : record
      ? record.audytMatematyczny.status !== 'SPÓJNY_MATEMATYCZNIE'
      : discrepancies.length > 0;

  const hasMathIssue = rawMathFailed && !mathAcceptedByBiuro;
  const firstDisc = discrepancies[0] ?? null;

  let primaryTitlePl = 'Dokument spójny i gotowy';
  let primaryDetailPl = summaryTotalsTextPl || 'Wszystkie wyliczenia na dokumencie są zgodne.';

  if (mathAcceptedByBiuro && rawMathFailed) {
    primaryTitlePl = 'Kwota z faktury zatwierdzona przez Biuro';
    primaryDetailPl = [
      mathAcceptedBy ? `Zatwierdził(a): ${mathAcceptedBy}` : null,
      mathAcceptedNote ? `Uwaga: ${mathAcceptedNote}` : null,
      firstDisc ? `(Pierwotna różnica w poz. ${firstDisc.lineNo}: ${fmtPln(firstDisc.expectedNet)} vs ${fmtPln(firstDisc.actualNet)})` : null,
    ]
      .filter(Boolean)
      .join(' · ');
  } else if (hasMathIssue) {
    if (firstDisc) {
      primaryTitlePl = `Różnica w wyliczeniu pozycji Lp. ${firstDisc.lineNo} („${firstDisc.productName}”)`;
      primaryDetailPl = `${firstDisc.explanationPl}${summaryTotalsTextPl && summaryTotalsConsistent ? ` ${summaryTotalsTextPl}` : ''}`;
    } else if (!summaryTotalsConsistent && summaryTotalsTextPl) {
      primaryTitlePl = 'Niezgodność w podsumowaniu Netto + VAT = Brutto';
      primaryDetailPl = summaryTotalsTextPl;
    } else {
      primaryTitlePl = 'Wymagana weryfikacja kwoty na dokumencie';
      primaryDetailPl =
        mathReport?.summaryMessage ||
        record?.audytMatematyczny?.podsumowanie ||
        'Sprawdź wyliczenia w tabeli pozycji i potwierdź, czy kwota jest poprawna.';
    }
  }

  // Optional hint from matching contractor UMOWA / ZLECENIE (0 zł AI)
  let contractHintPl: string | null = null;
  if (contextDocuments.length > 0 && (record || doc)) {
    const invNip = String(record?.dostawca?.nip || doc?.seller?.nip || '').replace(/\D+/g, '');
    const invSite = String(
      record?.polaDodatkowe?.przypisanaBudowa || doc?.siteMatch?.matchedSiteName || ''
    )
      .trim()
      .toLowerCase();
    const matchedContract = contextDocuments.find((c) => {
      if (c.dokument.typ !== 'UMOWA' && c.dokument.typ !== 'ZLECENIE') return false;
      const cNip = String(c.dostawca?.nip || '').replace(/\D+/g, '');
      if (!invNip || invNip.length < 6 || cNip !== invNip) return false;
      const cSite = String(c.budowa?.przypisanaBudowa || '').trim().toLowerCase();
      return !cSite || !invSite || cSite === invSite;
    });
    if (matchedContract) {
      const parts: string[] = [];
      const firstRate = matchedContract.tabelaPozycjiUmownych?.find(
        (it) => typeof it.cenaJednNetto === 'number' && Number.isFinite(it.cenaJednNetto)
      );
      if (firstRate && typeof firstRate.cenaJednNetto === 'number') {
        parts.push(`stawka ${fmtPln(firstRate.cenaJednNetto)}/${firstRate.jm || 'j.'}`);
        const firstQty =
          doc?.lineItems?.[0]?.quantity ??
          discrepancies[0]?.quantity ??
          null;
        if (typeof firstQty === 'number' && firstQty > 0) {
          parts.push(`dla ${firstQty} ${firstRate.jm || 'j.'} = ${fmtPln(round2(new Big(firstQty).times(firstRate.cenaJednNetto)))}`);
        }
      }
      if (typeof matchedContract.warunkiFinansowe?.terminPlatnosciDni === 'number') {
        parts.push(`termin płatności ${matchedContract.warunkiFinansowe.terminPlatnosciDni} dni`);
      }
      if (matchedContract.warunkiFinansowe?.kaucjaGwarancyjna) {
        parts.push(`kaucja ${matchedContract.warunkiFinansowe.kaucjaGwarancyjna}`);
      }
      if (parts.length > 0) {
        contractHintPl = `Wg umowy ${matchedContract.dokument.numer}: ${parts.join(' · ')}`;
      }
    }
  }

  return {
    hasMathIssue,
    mathAcceptedByBiuro,
    mathAcceptedBy,
    mathAcceptedAtIso,
    mathAcceptedNote,
    summaryTotalsConsistent,
    summaryTotalsTextPl,
    discrepancies,
    primaryTitlePl,
    primaryDetailPl,
    printedTotalNet: totalNet,
    focusLineNo: firstDisc?.lineNo ?? null,
    signature,
    needsAnyDecision: hasMathIssue || signature.status === 'REQUIRED_MISSING',
    contractHintPl,
  };
}
