import assert from 'node:assert/strict';
import test from 'node:test';
import { resolvePackageSignatureState } from './signatureState';
import type { DocumentApprovalStatus, DocumentType, IncomingDocumentRecord } from './types';

function makeDoc(params: {
  id: string;
  num: string;
  type: DocumentType;
  net?: number;
  gross?: number;
  status?: DocumentApprovalStatus;
  signedBy?: string;
  decidedBy?: string;
  reason?: string;
  physicalStatus?: 'DOPASOWANO_DO_PRACOWNIKA' | 'OCZEKUJE_NA_ZATWIERDZENIE';
}): IncomingDocumentRecord {
  return {
    meta: {
      documentId: params.id,
      processedAtIso: '2026-12-10T10:00:00.000Z',
      templateId: 'tpl_1',
      templateName: 'TPL',
      templateVersion: 1,
      templateLifecycleStatus: 'ACTIVE',
      routingPath: 'FAST_PATH',
      modelStrategy: 'test',
    },
    dostawca: { nazwa: 'Ogrodnik Sp.j.', nip: '1234567890' },
    nabywca: { nazwa: 'PESAM', nip: '9876543210' },
    dokument: {
      typ: params.type,
      numer: params.num,
      dataWystawienia: '2026-12-01',
      waluta: 'PLN',
    },
    tabelaPozycji: [],
    podsumowanie: {
      razemNetto: params.net ?? 100,
      razemVat: 23,
      razemBrutto: params.gross ?? 123,
    },
    walidacjaMatematyczna: { poprawna: true, liczbaBledow: 0, liczbaTestow: 1, liczbaPozytywnych: 1 },
    polaDodatkowe: { przypisanaBudowa: 'MAGAZYN' },
    ...(params.status
      ? {
          obiegPodpisow: {
            status: params.status,
            wprowadzil: { osoba: 'Biuro', rola: 'BIURO', czasIso: '2026-12-10T10:00:00.000Z' },
            ...(params.signedBy ? { podpisal: params.signedBy, podpisanoIso: '2026-12-10T11:00:00.000Z' } : {}),
            ...(params.decidedBy
              ? {
                  decyzjaPrzez: {
                    osoba: params.decidedBy,
                    czasIso: '2026-12-10T10:05:00.000Z',
                  },
                }
              : {}),
            ...(params.reason ? { powodBrakuWymogu: params.reason } : {}),
            powodStatusu: 'test',
          },
        }
      : {}),
    ...(params.physicalStatus
      ? {
          weryfikacjaPodpisuFizycznego: {
            status: params.physicalStatus,
            pracownikNazwa: params.signedBy || 'Jan Kowalski',
            score: 0.85,
            skala: 1,
            obrotStopnie: 0,
            bladSredniPx: 1,
            bladProcentRozmiaru: 1,
            zweryfikowanoIso: '2026-12-10T10:30:00.000Z',
          },
        }
      : {}),
  } as unknown as IncomingDocumentRecord;
}

test('FV + WZ all signed -> OK even when KSeF FV itself is unsigned; sums brutto', () => {
  const fv = makeDoc({ id: 'fv1', num: 'FA/1/2026', type: 'FAKTURA_VAT', gross: 111.07, status: 'OCZEKUJE_NA_PODPIS' });
  const wz1 = makeDoc({ id: 'wz1', num: 'WZ/1/2026', type: 'WZ', status: 'PODPISANY_AUTOMATYCZNIE', signedBy: 'Jan Kowalski' });
  const wz2 = makeDoc({ id: 'wz2', num: 'WZ/2/2026', type: 'WZ', status: 'PODPISANY_RECZNIE', signedBy: 'Piotr Nowak' });

  const state = resolvePackageSignatureState({ invoices: [fv], wzDocs: [wz1, wz2] });
  assert.equal(state.verdict, 'OK');
  assert.equal(state.wzSignedCount, 2);
  assert.equal(state.wzTotalCount, 2);
  assert.equal(state.sumaFakturBrutto, 111.07);
  assert.deepEqual(state.unsignedDocs, []);
  assert.equal(state.signers.length, 2);
});

test('FV + partial WZ stays PARTIAL even if FV itself is signed by manager', () => {
  const fv = makeDoc({ id: 'fv1', num: 'FA/2/2026', type: 'FAKTURA_VAT', status: 'PODPISANY_AUTOMATYCZNIE', signedBy: 'Jan Kowalski' });
  const wz1 = makeDoc({ id: 'wz1', num: 'WZ/10', type: 'WZ', status: 'PODPISANY_AUTOMATYCZNIE', signedBy: 'Jan Kowalski' });
  const wz2 = makeDoc({ id: 'wz2', num: 'WZ/11', type: 'WZ', status: 'OCZEKUJE_NA_PODPIS' });

  const state = resolvePackageSignatureState({ invoices: [fv], wzDocs: [wz1, wz2] });
  assert.equal(state.verdict, 'PARTIAL');
  assert.equal(state.wzSignedCount, 1);
  assert.equal(state.wzTotalCount, 2);
  assert.equal(state.unsignedDocs[0].number, 'WZ/11');
});

test('FV + linked INNY reservation signed -> OK', () => {
  const fv = makeDoc({ id: 'fv3', num: 'FA/3/2026', type: 'FAKTURA_VAT', gross: 500, status: 'OCZEKUJE_NA_PODPIS' });
  const resDoc = makeDoc({ id: 'rez1', num: 'REZ/99', type: 'INNY', status: 'PODPISANY_RECZNIE', signedBy: 'Anna K.' });

  const state = resolvePackageSignatureState({
    invoices: [fv],
    linkedDocs: [{ doc: resDoc, linkedByName: 'Anna K.', linkedAtIso: '2026-12-10T12:00:00.000Z' }],
  });
  assert.equal(state.verdict, 'OK');
  assert.equal(state.linkedSupportingDocs.length, 1);
  assert.equal(state.linkedSupportingDocs[0].signed, true);
});

test('Standalone FV variants: signed -> OK, NOT_REQUIRED -> NOT_REQUIRED, pending decision -> NEEDS_DECISION, unsigned -> MISSING', () => {
  assert.equal(
    resolvePackageSignatureState({
      invoices: [makeDoc({ id: 'f1', num: 'FA/A', type: 'FAKTURA_VAT', status: 'PODPISANY_RECZNIE', signedBy: 'Jan' })],
    }).verdict,
    'OK'
  );
  const notReq = resolvePackageSignatureState({
    invoices: [
      makeDoc({
        id: 'f2',
        num: 'FA/B',
        type: 'FAKTURA_VAT',
        status: 'NIE_WYMAGA_PODPISU',
        decidedBy: 'Anna Nowak',
        reason: 'Media',
      }),
    ],
  });
  assert.equal(notReq.verdict, 'NOT_REQUIRED');
  assert.match(notReq.detailReason, /Media/);

  assert.equal(
    resolvePackageSignatureState({
      invoices: [makeDoc({ id: 'f3', num: 'FA/C', type: 'FAKTURA_VAT', status: 'DO_DECYZJI_BIURA' })],
    }).verdict,
    'NEEDS_DECISION'
  );

  assert.equal(
    resolvePackageSignatureState({
      invoices: [makeDoc({ id: 'f4', num: 'FA/D', type: 'FAKTURA_VAT', status: 'OCZEKUJE_NA_PODPIS' })],
    }).verdict,
    'MISSING'
  );

  assert.equal(
    resolvePackageSignatureState({
      invoices: [makeDoc({ id: 'f5', num: 'FA/E', type: 'FAKTURA_VAT', status: 'OCZEKUJE_NA_PODPIS', physicalStatus: 'OCZEKUJE_NA_ZATWIERDZENIE' })],
    }).verdict,
    'PENDING_REVIEW'
  );
});
