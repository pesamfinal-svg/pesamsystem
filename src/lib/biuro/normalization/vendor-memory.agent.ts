// src/lib/biuro/normalization/vendor-memory.agent.ts
//
// Podagent Profili Dostawców (Vendor Dialect Memory per NIP)
// Pamięć Firestore: vendor_catalogs/{nip}/items/{item_hash}
// Czysta baza: przechowuje wyłącznie rzeczywiste reguły z Firestore (bez sztucznych danych).

import { adminDb } from '@/lib/firebase/admin';
import { FieldValue } from 'firebase-admin/firestore';
import { VendorCatalogItem } from '@/types/biuro/vendorCatalog.types';

export class VendorMemoryAgent {
  private static localCache: Map<string, VendorCatalogItem> = new Map();

  /**
   * Oczyszcza nazwę towaru do znormalizowanego klucza słownikowego
   */
  static cleanKey(rawName: string): string {
    return rawName
      .toUpperCase()
      .replace(/[ąćęłńóśźż]/g, (match) => {
        const map: Record<string, string> = {
          'ą': 'A', 'ć': 'C', 'ę': 'E', 'ł': 'L', 'ń': 'N',
          'ó': 'O', 'ś': 'S', 'ź': 'Z', 'ż': 'Z'
        };
        return map[match] || match;
      })
      .replace(/[^A-Z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .substring(0, 80);
  }

  /**
   * Generuje unikalny klucz w cache i Firestore.
   * E4: Izolacja pamięci dostawców bez NIP — nigdy nie współdzielimy klucza 'UNKNOWN::...' między różnymi dostawcami.
   */
  static createCacheKey(vendorNip: string, cleanKey: string, vendorName?: string): string {
    const sanitizedNip = (vendorNip || '').replace(/\D/g, '');
    if (sanitizedNip) {
      return `${sanitizedNip}::${cleanKey}`;
    }
    const cleanVendor = vendorName ? this.cleanKey(vendorName) : '';
    if (cleanVendor) {
      return `NO_NIP_${cleanVendor}::${cleanKey}`;
    }
    return `EPHEMERAL_${Date.now()}_${Math.random().toString(36).slice(2, 8)}::${cleanKey}`;
  }

  /**
   * E5: Wykrywa zmianę wielkości opakowania (np. 50 szt -> 100 szt) względem zapamiętanej reguły.
   */
  static detectPackSizeChange(
    rule: VendorCatalogItem & { last_unit_price_net?: number | null },
    currentRawName: string,
    currentUnitPriceNet?: number | null
  ): { changed: boolean; code?: 'PACK_SIZE_CHANGE_DETECTED'; reason?: string } {
    const packMatch = (currentRawName || '').match(/(\d+(?:[.,]\d+)?)\s*(?:SZT|PCS|M2|MB|KG|L)\b/i);
    const rememberedMultiplier = rule.conversion_rule?.multiplier ?? 1;
    if (packMatch && rememberedMultiplier > 1) {
      const parsedPack = parseFloat(packMatch[1].replace(',', '.'));
      if (Number.isFinite(parsedPack) && parsedPack > 0 && Math.abs(parsedPack - rememberedMultiplier) > 0.01) {
        return {
          changed: true,
          code: 'PACK_SIZE_CHANGE_DETECTED',
          reason: `Zmiana wielkości opakowania dla "${currentRawName}": wykryto ${parsedPack}, a zapamiętano ${rememberedMultiplier}. Wymagana akceptacja HITL.`,
        };
      }
    }

    if (
      typeof rule.last_unit_price_net === 'number' &&
      rule.last_unit_price_net > 0 &&
      typeof currentUnitPriceNet === 'number' &&
      currentUnitPriceNet > 0
    ) {
      const ratio = currentUnitPriceNet / rule.last_unit_price_net;
      if (ratio >= 1.75 || ratio <= 0.58) {
        return {
          changed: true,
          code: 'PACK_SIZE_CHANGE_DETECTED',
          reason: `Podejrzenie zmiany wielkości opakowania dla "${currentRawName}": cena jednostkowa zmieniła się z ${rule.last_unit_price_net.toFixed(2)} na ${currentUnitPriceNet.toFixed(2)} zł.`,
        };
      }
    }

    return { changed: false };
  }

  /**
   * Wyszukuje pozycję w pamięci danego NIP-u (najpierw Cache w RAM, potem Firestore)
   */
  static async lookupItem(vendorNip: string, rawName: string, vendorName?: string): Promise<VendorCatalogItem | null> {
    const cleanLookupKey = this.cleanKey(rawName);
    const sanitizedNip = (vendorNip || '').replace(/\D/g, '');
    if (!sanitizedNip) {
      // E4: Brak NIP -> nie czytamy współdzielonego cache 'UNKNOWN::...'
      if (!vendorName) return null;
      const isolatedKey = this.createCacheKey('', cleanLookupKey, vendorName);
      return this.localCache.get(isolatedKey) || null;
    }
    const cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey);

    // 1. Sprawdzenie szybkiej pamięci lokalnej (Fast RAM Cache)
    if (this.localCache.has(cacheKey)) {
      const item = this.localCache.get(cacheKey)!;
      item.usage_count += 1;
      item.last_used_at = new Date().toISOString();
      return item;
    }

    // 2. Sprawdzenie kolekcji Firestore: vendor_catalogs/{nip}/items/{cleanLookupKey}
    try {
      if (sanitizedNip) {
        const itemDocRef = adminDb.doc(`vendor_catalogs/${sanitizedNip}/items/${cleanLookupKey}`);
        const snapshot = await itemDocRef.get();
        if (snapshot.exists) {
          const data = snapshot.data() as VendorCatalogItem;
          this.localCache.set(cacheKey, data);
          itemDocRef.update({
            usage_count: FieldValue.increment(1),
            last_used_at: new Date().toISOString()
          }).catch(() => {});
          return data;
        }
      }
    } catch (err) {
      console.warn('[VendorMemoryAgent] Firestore lookup warning:', err);
    }

    return null;
  }

  /**
   * Zapisuje nowo poznaną regułę w Firestore oraz w cache RAM
   */
  static async saveLearnedRule(item: VendorCatalogItem, vendorName?: string): Promise<void> {
    const sanitizedNip = (item.vendor_nip || '').replace(/\D/g, '');
    const cleanLookupKey = item.clean_lookup_key || this.cleanKey(item.vendor_raw_name);
    const cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey, vendorName);

    const enrichedItem: VendorCatalogItem = {
      ...item,
      clean_lookup_key: cleanLookupKey,
      vendor_nip: sanitizedNip,
      usage_count: item.usage_count || 1,
      last_used_at: new Date().toISOString(),
    };

    // Zapis w pamięci RAM
    this.localCache.set(cacheKey, enrichedItem);

    // Zapis w Firestore
    try {
      if (sanitizedNip) {
        // Upewnij się, że dokument nadrzędny dostawcy istnieje (do listowania dostawców)
        const vendorDocRef = adminDb.doc(`vendor_catalogs/${sanitizedNip}`);
        await vendorDocRef.set({
          nip: sanitizedNip,
          ...(vendorName ? { name: vendorName } : {}),
          updated_at: new Date().toISOString(),
        }, { merge: true });

        const itemDocRef = adminDb.doc(`vendor_catalogs/${sanitizedNip}/items/${cleanLookupKey}`);
        await itemDocRef.set(enrichedItem, { merge: true });
      }
    } catch (err) {
      console.warn('[VendorMemoryAgent] Failed to persist learned rule in Firestore:', err);
    }
  }

  /**
   * Pobiera wszystkie rzeczywiste reguły z Firestore (dla danego NIP-u lub wszystkich dostawców)
   */
  static async fetchAllFromFirestore(vendorNip?: string): Promise<{
    vendors: Array<{ nip: string; name?: string }>;
    rules: VendorCatalogItem[];
  }> {
    const sanitizedFilterNip = vendorNip ? vendorNip.replace(/\D/g, '') : null;
    const vendors: Array<{ nip: string; name?: string }> = [];
    const rules: VendorCatalogItem[] = [];

    try {
      const vendorsSnap = await adminDb.collection('vendor_catalogs').get();
      for (const vDoc of vendorsSnap.docs) {
        const vData = vDoc.data();
        const nip = vDoc.id;
        vendors.push({ nip, name: vData.name });

        if (!sanitizedFilterNip || nip === sanitizedFilterNip) {
          const itemsSnap = await adminDb.collection(`vendor_catalogs/${nip}/items`).get();
          for (const iDoc of itemsSnap.docs) {
            const rule = iDoc.data() as VendorCatalogItem;
            rules.push(rule);
            this.localCache.set(this.createCacheKey(nip, rule.clean_lookup_key), rule);
          }
        }
      }
    } catch (err) {
      console.warn('[VendorMemoryAgent] Firestore fetchAll warning:', err);
    }

    return { vendors, rules };
  }

  /**
   * Usuwa konkretną regułę dialektu z Firestore i z cache RAM
   */
  static async deleteRule(vendorNip: string, cleanLookupKey: string): Promise<void> {
    const sanitizedNip = (vendorNip || '').replace(/\D/g, '');
    const cacheKey = this.createCacheKey(sanitizedNip, cleanLookupKey);
    this.localCache.delete(cacheKey);

    if (sanitizedNip && cleanLookupKey) {
      const itemDocRef = adminDb.doc(`vendor_catalogs/${sanitizedNip}/items/${cleanLookupKey}`);
      await itemDocRef.delete();

      // Jeśli dostawca nie ma już żadnych pozycji, usuń też dokument nadrzędny
      const remaining = await adminDb.collection(`vendor_catalogs/${sanitizedNip}/items`).get();
      if (remaining.empty) {
        await adminDb.doc(`vendor_catalogs/${sanitizedNip}`).delete();
      }
    }
  }
}
