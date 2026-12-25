// src/lib/fintable/signatureState.ts
//
// Czysta, deterministyczna ocena stanu podpisów dla pakietu dokumentów Dyrektora
// (FV + podpięte WZ + ręcznie/AI podpięte dokumenty wspierające INNY/PROFORMA/PARAGON).

import { extractDocSignatureStatus } from './reportToolsEngine';
import type {
  DocumentApprovalStatus,
  DocumentType,
  IncomingDocumentRecord,
  LinkedSupportingDocumentRef,
  PackageSignatureSummary,
} from './types';

function round2(n: number): number {
  return Math.round((n + Number.EPSILON) * 100) / 100;
}

function isDocPhysicalPending(doc: IncomingDocumentRecord): boolean {
  if (doc.weryfikacjaPodpisuFizycznego?.status === 'OCZEKUJE_NA_ZATWIERDZENIE') {
    return true;
  }
  return Array.isArray(doc.fizycznePodpisy)
    ? doc.fizycznePodpisy.some((p) => p.status === 'OCZEKUJE_NA_ZATWIERDZENIE')
    : false;
}

export interface ResolvePackageSignatureInput {
  invoices: IncomingDocumentRecord[];
  wzDocs?: IncomingDocumentRecord[];
  linkedDocs?: Array<{
    doc: IncomingDocumentRecord;
    linkedByName: string;
    linkedAtIso: string;
    note?: string;
    siteName?: string;
  }>;
  fallbackGrossTotal?: number | null;
  fallbackFvStatus?: DocumentApprovalStatus | 'BRAK';
  fallbackFvSigned?: boolean;
  fallbackFvSignedBy?: string | null;
}

export function resolvePackageSignatureState(
  input: ResolvePackageSignatureInput
): PackageSignatureSummary {
  const invoices = input.invoices.filter(Boolean);
  const wzDocs = (input.wzDocs ?? []).filter(Boolean);
  const linkedInput = (input.linkedDocs ?? []).filter((l) => Boolean(l.doc));

  // Deduplicate supporting docs by documentId (if a WZ is also in linkedDocs, count it once)
  const supportingMap = new Map<string, IncomingDocumentRecord>();
  for (const w of wzDocs) {
    supportingMap.set(w.meta.documentId, w);
  }
  for (const l of linkedInput) {
    if (!supportingMap.has(l.doc.meta.documentId)) {
      supportingMap.set(l.doc.meta.documentId, l.doc);
    }
  }
  const supportingDocs = Array.from(supportingMap.values());

  // Compute sumaFakturBrutto from invoice docs
  let grossSum: number | null = null;
  const grossValues = invoices
    .map((inv) => inv.podsumowanie?.razemBrutto)
    .filter((v): v is number => typeof v === 'number' && Number.isFinite(v));
  if (grossValues.length > 0) {
    grossSum = round2(grossValues.reduce((acc, v) => acc + v, 0));
  } else if (typeof input.fallbackGrossTotal === 'number' && Number.isFinite(input.fallbackGrossTotal)) {
    grossSum = round2(input.fallbackGrossTotal);
  }

  // Linked supporting refs metadata
  const linkedSupportingDocs: LinkedSupportingDocumentRef[] = linkedInput.map((item) => {
    const sig = extractDocSignatureStatus(item.doc);
    const notReq = item.doc.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU';
    const siteName =
      item.siteName ||
      (typeof item.doc.polaDodatkowe?.przypisanaBudowa === 'string'
        ? item.doc.polaDodatkowe.przypisanaBudowa
        : 'Nieprzypisana');
    return {
      documentId: item.doc.meta.documentId,
      documentNumber: item.doc.dokument?.numer || item.doc.meta.documentId,
      docType: (item.doc.dokument?.typ || 'INNY') as DocumentType,
      siteName,
      issueDate: item.doc.dokument?.dataWystawienia || '',
      totalNet:
        typeof item.doc.podsumowanie?.razemNetto === 'number'
          ? round2(item.doc.podsumowanie.razemNetto)
          : null,
      totalGross:
        typeof item.doc.podsumowanie?.razemBrutto === 'number'
          ? round2(item.doc.podsumowanie.razemBrutto)
          : null,
      signed: sig.signed && !notReq,
      notRequired: notReq,
      signedBy: sig.signedBy,
      linkedByName: item.linkedByName,
      linkedAtIso: item.linkedAtIso,
      ...(item.note ? { note: item.note } : {}),
    };
  });

  // Invoice status summary
  const primaryInv = invoices[0] ?? null;
  const fvStatus: DocumentApprovalStatus | 'BRAK' =
    primaryInv?.obiegPodpisow?.status ?? input.fallbackFvStatus ?? 'BRAK';
  const fvDecidedBy = primaryInv?.obiegPodpisow?.decyzjaPrzez?.osoba ?? null;
  const fvNotRequiredReason = primaryInv?.obiegPodpisow?.powodBrakuWymogu ?? null;

  const signersSet = new Set<string>();
  const unsignedDocs: Array<{ id: string; number: string; docType: DocumentType }> = [];

  // CASE A: Package has supporting documents (WZ and/or Stage-2 linked docs)
  // Confirmed rule: Site Manager signature on FV itself does NOT replace missing WZ/supporting doc signatures.
  if (supportingDocs.length > 0) {
    let signedCount = 0;
    let notRequiredCount = 0;
    let pendingReviewCount = 0;

    for (const sDoc of supportingDocs) {
      const sig = extractDocSignatureStatus(sDoc);
      const isNotReq = sDoc.obiegPodpisow?.status === 'NIE_WYMAGA_PODPISU';
      if (isNotReq) {
        notRequiredCount += 1;
        if (sDoc.obiegPodpisow?.decyzjaPrzez?.osoba) {
          signersSet.add(`Nie wymaga (${sDoc.obiegPodpisow.decyzjaPrzez.osoba})`);
        }
      } else if (sig.signed) {
        signedCount += 1;
        if (sig.signedBy) signersSet.add(sig.signedBy);
      } else if (isDocPhysicalPending(sDoc)) {
        pendingReviewCount += 1;
        unsignedDocs.push({
          id: sDoc.meta.documentId,
          number: sDoc.dokument?.numer || sDoc.meta.documentId,
          docType: (sDoc.dokument?.typ || 'WZ') as DocumentType,
        });
      } else {
        unsignedDocs.push({
          id: sDoc.meta.documentId,
          number: sDoc.dokument?.numer || sDoc.meta.documentId,
          docType: (sDoc.dokument?.typ || 'WZ') as DocumentType,
        });
      }
    }

    const total = supportingDocs.length;
    const satisfied = signedCount + notRequiredCount;
    const allAreWz = supportingDocs.every((d) => d.dokument?.typ === 'WZ');
    const unitLabel = allAreWz ? 'WZ' : 'dok.';

    if (satisfied === total) {
      if (signedCount === 0 && notRequiredCount === total) {
        return {
          verdict: 'NOT_REQUIRED',
          label: `Nie wymaga podpisu (${unitLabel} ${total})`,
          detailReason: 'Wszystkie podpięte dokumenty zostały oznaczone jako niewymagające podpisu.',
          wzSignedCount: satisfied,
          wzTotalCount: total,
          unsignedDocs: [],
          signers: Array.from(signersSet),
          fvStatus,
          fvDecidedBy,
          fvNotRequiredReason,
          linkedSupportingDocs,
          sumaFakturBrutto: grossSum,
        };
      }
      return {
        verdict: 'OK',
        label: `Podpisy OK (${unitLabel} ${satisfied}/${total})`,
        detailReason: `Wszystkie wymagane dokumenty (${satisfied}/${total}) są podpisane lub zwolnione z podpisu.`,
        wzSignedCount: satisfied,
        wzTotalCount: total,
        unsignedDocs: [],
        signers: Array.from(signersSet),
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }

    if (satisfied === 0 && pendingReviewCount > 0) {
      return {
        verdict: 'PENDING_REVIEW',
        label: `Podpis do zatwierdzenia (${pendingReviewCount}/${total})`,
        detailReason: `Wykryto odręczny podpis na skanie oczekujący na potwierdzenie Tak/Nie.`,
        wzSignedCount: 0,
        wzTotalCount: total,
        unsignedDocs,
        signers: Array.from(signersSet),
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }

    if (satisfied > 0) {
      const missingNums = unsignedDocs.map((u) => u.number).slice(0, 3).join(', ');
      return {
        verdict: pendingReviewCount > 0 && satisfied + pendingReviewCount === total ? 'PENDING_REVIEW' : 'PARTIAL',
        label:
          pendingReviewCount > 0 && satisfied + pendingReviewCount === total
            ? `Do zatwierdzenia (${unitLabel} ${satisfied}/${total})`
            : `${unitLabel} ${satisfied}/${total} podpisane`,
        detailReason: `Brakuje podpisu na: ${missingNums || `${total - satisfied} dok.`}. Podpis na FV nie zastępuje brakujących WZ/dokumentów.`,
        wzSignedCount: satisfied,
        wzTotalCount: total,
        unsignedDocs,
        signers: Array.from(signersSet),
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }

    return {
      verdict: 'MISSING',
      label: `Brak podpisów (${unitLabel} 0/${total})`,
      detailReason: `Żaden z podpiętych dokumentów (${total}) nie ma jeszcze podpisu kierownika.`,
      wzSignedCount: 0,
      wzTotalCount: total,
      unsignedDocs,
      signers: Array.from(signersSet),
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }

  // CASE B: Standalone invoice(s) with NO supporting documents (e.g. fueling, media)
  if (invoices.length === 0) {
    if (fvStatus === 'NIE_WYMAGA_PODPISU') {
      return {
        verdict: 'NOT_REQUIRED',
        label: 'Nie wymaga podpisu',
        detailReason: fvNotRequiredReason || 'Oznaczono jako niewymagające podpisu kierownika.',
        wzSignedCount: 0,
        wzTotalCount: 0,
        unsignedDocs: [],
        signers: [],
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }
    if (fvStatus === 'DO_DECYZJI_BIURA') {
      return {
        verdict: 'NEEDS_DECISION',
        label: 'Do decyzji Biura',
        detailReason: 'Dokument czeka na decyzję Biura w sprawie wymogu podpisu kierownika.',
        wzSignedCount: 0,
        wzTotalCount: 0,
        unsignedDocs: [],
        signers: [],
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }
    if (input.fallbackFvSigned) {
      return {
        verdict: 'OK',
        label: 'FV podpisana',
        detailReason: input.fallbackFvSignedBy
          ? `Podpisana przez: ${input.fallbackFvSignedBy}.`
          : 'Faktura posiada podpis.',
        wzSignedCount: 0,
        wzTotalCount: 0,
        unsignedDocs: [],
        signers: input.fallbackFvSignedBy ? [input.fallbackFvSignedBy] : [],
        fvStatus,
        fvDecidedBy,
        fvNotRequiredReason,
        linkedSupportingDocs,
        sumaFakturBrutto: grossSum,
      };
    }
    return {
      verdict: 'MISSING',
      label: 'FV bez podpisu',
      detailReason: 'Samodzielna faktura (bez WZ/dok.) wymaga podpisu kierownika lub decyzji Biura.',
      wzSignedCount: 0,
      wzTotalCount: 0,
      unsignedDocs: [],
      signers: [],
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }

  let invSigned = 0;
  let invNotReq = 0;
  let invNeedsDecision = 0;
  let invPending = 0;

  for (const inv of invoices) {
    const status = inv.obiegPodpisow?.status;
    if (status === 'NIE_WYMAGA_PODPISU') {
      invNotReq += 1;
      if (inv.obiegPodpisow?.decyzjaPrzez?.osoba) {
        signersSet.add(`Nie wymaga (${inv.obiegPodpisow.decyzjaPrzez.osoba})`);
      }
      continue;
    }
    if (status === 'DO_DECYZJI_BIURA') {
      invNeedsDecision += 1;
      unsignedDocs.push({
        id: inv.meta.documentId,
        number: inv.dokument?.numer || inv.meta.documentId,
        docType: (inv.dokument?.typ || 'FAKTURA_VAT') as DocumentType,
      });
      continue;
    }
    const sig = extractDocSignatureStatus(inv);
    if (sig.signed) {
      invSigned += 1;
      if (sig.signedBy) signersSet.add(sig.signedBy);
    } else if (isDocPhysicalPending(inv)) {
      invPending += 1;
      unsignedDocs.push({
        id: inv.meta.documentId,
        number: inv.dokument?.numer || inv.meta.documentId,
        docType: (inv.dokument?.typ || 'FAKTURA_VAT') as DocumentType,
      });
    } else {
      unsignedDocs.push({
        id: inv.meta.documentId,
        number: inv.dokument?.numer || inv.meta.documentId,
        docType: (inv.dokument?.typ || 'FAKTURA_VAT') as DocumentType,
      });
    }
  }

  const invTotal = invoices.length;
  if (invNotReq === invTotal) {
    const byWho = fvDecidedBy ? ` (${fvDecidedBy})` : '';
    return {
      verdict: 'NOT_REQUIRED',
      label: 'Nie wymaga podpisu',
      detailReason: `${fvNotRequiredReason || 'Decyzja Biura — nie wymaga podpisu kierownika'}${byWho}.`,
      wzSignedCount: 0,
      wzTotalCount: 0,
      unsignedDocs: [],
      signers: Array.from(signersSet),
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }
  if (invSigned + invNotReq === invTotal) {
    return {
      verdict: 'OK',
      label: invTotal === 1 ? 'FV podpisana' : `FV podpisane (${invSigned + invNotReq}/${invTotal})`,
      detailReason:
        signersSet.size > 0
          ? `Podpisana przez: ${Array.from(signersSet).join(', ')}.`
          : 'Samodzielna faktura posiada podpis.',
      wzSignedCount: 0,
      wzTotalCount: 0,
      unsignedDocs: [],
      signers: Array.from(signersSet),
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }
  if (invNeedsDecision > 0) {
    return {
      verdict: 'NEEDS_DECISION',
      label: 'Do decyzji Biura',
      detailReason: 'Faktura czeka na decyzję Biura: wyślij do podpisu, podpis na papierze lub nie wymaga.',
      wzSignedCount: 0,
      wzTotalCount: 0,
      unsignedDocs,
      signers: Array.from(signersSet),
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }
  if (invPending > 0) {
    return {
      verdict: 'PENDING_REVIEW',
      label: 'Podpis do zatwierdzenia',
      detailReason: 'Wykryto odręczny podpis na fakturze oczekujący na potwierdzenie Tak/Nie.',
      wzSignedCount: 0,
      wzTotalCount: 0,
      unsignedDocs,
      signers: Array.from(signersSet),
      fvStatus,
      fvDecidedBy,
      fvNotRequiredReason,
      linkedSupportingDocs,
      sumaFakturBrutto: grossSum,
    };
  }

  return {
    verdict: 'MISSING',
    label: invTotal === 1 ? 'FV bez podpisu' : `FV bez podpisu (${invSigned}/${invTotal})`,
    detailReason: 'Samodzielna faktura (brak WZ i podpiętych dokumentów) wymaga podpisu kierownika lub decyzji Biura.',
    wzSignedCount: 0,
    wzTotalCount: 0,
    unsignedDocs,
    signers: Array.from(signersSet),
    fvStatus,
    fvDecidedBy,
    fvNotRequiredReason,
    linkedSupportingDocs,
    sumaFakturBrutto: grossSum,
  };
}
