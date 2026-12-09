// src/lib/biuro/v2/embedding-bridges.service.ts
//
// Trwałe mostki między sprzecznymi nazwami i ich embeddingami pod konkretnym NIP-em dostawcy
// (`biuro_embedding_bridges`). Przykład: "DIVA 10x100" <-> "Kołek rozp. Fischer 10x100"
// lub pozycja faktury "Roboty zbrojarskie" <-> "Umowa z firmą Ryszard na zbrojenie".
// Po zapisaniu mostka kolejna faktura spina się deterministycznie w Warstwie 0 zł.

// Brak top-level importu adminDb — czyste funkcje działają bez inicjalizacji Firebase (np. w testach)
import { cosineSimilarity } from '@/lib/biuro/normalization/item-embedding.service';
import type { VendorEmbeddingBridge } from '@/types/biuro/knowledgeGraph.types';

const COLLECTION = 'biuro_embedding_bridges';

export function cleanBridgeLookupKey(rawName: string): string {
  return (rawName || '')
    .toUpperCase()
    .replace(/[ąćęłńóśźż]/g, match => {
      const map: Record<string, string> = {
        ą: 'A', ć: 'C', ę: 'E', ł: 'L', ń: 'N', ó: 'O', ś: 'S', ź: 'Z', ż: 'Z',
      };
      return map[match] || match;
    })
    .replace(/[^A-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .substring(0, 80);
}

export function buildEmbeddingBridgeId(
  vendorNip: string,
  invoiceCleanKey: string,
  targetCleanKey: string
): string {
  const nip = vendorNip.replace(/\D/g, '') || 'NO_NIP';
  return `${nip}__${invoiceCleanKey.slice(0, 36)}__${targetCleanKey.slice(0, 36)}`;
}

/**
 * Deterministyczne sprawdzenie w pamięci, czy para (pozycja FV <-> pozycja WZ/Umowa)
 * ma już zapisany trwały mostek pod danym dostawcą (po kluczu nazwy lub wektorze mostka >= 0.92).
 */
export function findMatchingEmbeddingBridgeInMemory(params: {
  invoiceRawName: string;
  invoiceEmbedding?: number[] | null;
  targetRawName: string;
  targetEmbedding?: number[] | null;
  bridges: VendorEmbeddingBridge[];
}): VendorEmbeddingBridge | null {
  if (!params.bridges || params.bridges.length === 0) return null;
  const invKey = cleanBridgeLookupKey(params.invoiceRawName);
  const tgtKey = cleanBridgeLookupKey(params.targetRawName);

  for (const b of params.bridges) {
    const exactKeyPair =
      (b.invoice_clean_key === invKey && b.target_clean_key === tgtKey) ||
      (b.invoice_clean_key === tgtKey && b.target_clean_key === invKey);
    if (exactKeyPair) return b;

    // Dopasowanie przez wektory obu stron mostka (odporność na drobne warianty pisowni)
    if (
      params.invoiceEmbedding &&
      b.invoice_embedding_256d &&
      params.targetEmbedding &&
      b.target_embedding_256d
    ) {
      const simInv = cosineSimilarity(params.invoiceEmbedding, b.invoice_embedding_256d);
      const simTgt = cosineSimilarity(params.targetEmbedding, b.target_embedding_256d);
      if (simInv >= 0.92 && simTgt >= 0.92) {
        return b;
      }
    }
  }

  return null;
}

export async function loadVendorEmbeddingBridges(
  vendorNip: string | null | undefined
): Promise<VendorEmbeddingBridge[]> {
  const nip = (vendorNip || '').replace(/\D/g, '');
  if (nip.length !== 10) return [];
  try {
    const { adminDb } = await import('@/lib/firebase/admin');
    const snap = await adminDb
      .collection(COLLECTION)
      .where('vendor_nip', '==', nip)
      .limit(300)
      .get();
    return snap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<VendorEmbeddingBridge, 'id'>),
    }));
  } catch (err) {
    console.warn('[embedding-bridges] Błąd odczytu mostków:', err);
    return [];
  }
}

export async function saveVendorEmbeddingBridge(
  params: Omit<VendorEmbeddingBridge, 'id' | 'invoice_clean_key' | 'target_clean_key' | 'usage_count' | 'created_at' | 'updated_at'>
): Promise<VendorEmbeddingBridge> {
  const { adminDb } = await import('@/lib/firebase/admin');
  const nip = (params.vendor_nip || '').replace(/\D/g, '');
  const invoiceCleanKey = cleanBridgeLookupKey(params.invoice_raw_name);
  const targetCleanKey = cleanBridgeLookupKey(params.target_raw_name);
  const id = buildEmbeddingBridgeId(nip, invoiceCleanKey, targetCleanKey);
  const now = new Date().toISOString();

  const docRef = adminDb.collection(COLLECTION).doc(id);
  const existing = await docRef.get();
  const prev = existing.exists ? (existing.data() as Partial<VendorEmbeddingBridge>) : null;

  const record: VendorEmbeddingBridge = {
    id,
    vendor_nip: nip,
    invoice_raw_name: params.invoice_raw_name.trim(),
    invoice_clean_key: invoiceCleanKey,
    ...(params.invoice_embedding_256d ? { invoice_embedding_256d: params.invoice_embedding_256d } : {}),
    target_raw_name: params.target_raw_name.trim(),
    target_clean_key: targetCleanKey,
    ...(params.target_embedding_256d ? { target_embedding_256d: params.target_embedding_256d } : {}),
    bridge_kind: params.bridge_kind,
    web_search_proof: params.web_search_proof ?? prev?.web_search_proof ?? null,
    approved_by: params.approved_by,
    usage_count: (prev?.usage_count || 0) + 1,
    created_at: prev?.created_at || now,
    updated_at: now,
  };

  await docRef.set(record, { merge: true });

  // Równoległy zapis aliasu w `vendor_catalogs/{nip}/items/{targetCleanKey}` (synergia z V1!)
  if (nip.length === 10 && params.bridge_kind === 'MATERIAL_ITEM_ALIAS') {
    try {
      const catRef = adminDb.doc(`vendor_catalogs/${nip}/items/${targetCleanKey}`);
      const catSnap = await catRef.get();
      if (catSnap.exists) {
        const prevData = catSnap.data() as { aliases?: string[]; alias_keys?: string[] };
        const nextAliases = Array.from(new Set([...(prevData.aliases || []), params.invoice_raw_name.trim()]));
        const nextAliasKeys = Array.from(new Set([...(prevData.alias_keys || []), invoiceCleanKey]));
        await catRef.set(
          {
            aliases: nextAliases,
            alias_keys: nextAliasKeys,
            last_used_at: now,
          },
          { merge: true }
        );
      }
    } catch {
      // non-fatal sync with V1 catalog
    }
  }

  return record;
}
