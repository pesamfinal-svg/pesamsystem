// src/lib/biuro/normalization/invoice-id.ts
//
// Bezpieczny, unikalny identyfikator dokumentu faktury w Firestore (`reconciled_invoices`).
// Zawiera NIP dostawcy + numer faktury (`{nip}__{cleanInvNo}`), dzięki czemu dwie różne
// hurtownie wystawiające fakturę o tym samym numerze (np. "FV/1/12/2026") nigdy się nie nadpisują.
// Zapewnia też kompatybilność wsteczną dla starszych dokumentów zapisanych pod samym numerem.

// Brak top-level importu adminDb — czyste funkcje `buildInvoiceDocId` działają bez inicjalizacji Firebase (m.in. w testach)

export function buildLegacyInvoiceDocId(invoiceNumber: string): string {
  return (invoiceNumber || `FV-${Date.now()}`).replace(/[^A-Za-z0-9]/g, '_');
}

export function buildInvoiceDocId(vendorNip: string | null | undefined, invoiceNumber: string): string {
  const cleanInv = buildLegacyInvoiceDocId(invoiceNumber);
  const cleanNip = (vendorNip || '').replace(/\D/g, '');
  if (!cleanNip) return cleanInv;
  return `${cleanNip}__${cleanInv}`;
}

/**
 * Odszukuje istniejący dokument faktury w `reconciled_invoices` (najpierw po nowym kluczu NIP__NR,
 * potem fallback do starego klucza NR jeśli NIP pasuje lub jest pusty).
 */
export async function resolveInvoiceDocRef(
  vendorNip: string | null | undefined,
  invoiceNumber: string
): Promise<{
  docId: string;
  ref: FirebaseFirestore.DocumentReference;
  snap: FirebaseFirestore.DocumentSnapshot;
}> {
  const { adminDb } = await import('@/lib/firebase/admin');
  const col = adminDb.collection('reconciled_invoices');
  const cleanNip = (vendorNip || '').replace(/\D/g, '');
  const primaryId = buildInvoiceDocId(cleanNip, invoiceNumber);
  const primaryRef = col.doc(primaryId);
  const primarySnap = await primaryRef.get();

  if (primarySnap.exists) {
    return { docId: primaryId, ref: primaryRef, snap: primarySnap };
  }

  const legacyId = buildLegacyInvoiceDocId(invoiceNumber);
  if (legacyId !== primaryId) {
    const legacyRef = col.doc(legacyId);
    const legacySnap = await legacyRef.get();
    if (legacySnap.exists) {
      const legacyNip = String((legacySnap.data() as { vendor_nip?: string } | undefined)?.vendor_nip || '').replace(/\D/g, '');
      if (!cleanNip || !legacyNip || legacyNip === cleanNip) {
        return { docId: legacyId, ref: legacyRef, snap: legacySnap };
      }
    }
  }

  return { docId: primaryId, ref: primaryRef, snap: primarySnap };
}
