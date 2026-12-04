// src/lib/biuro/site-aliases.ts
// Pamięć skrótów/aliasów nazw budów z wyborów użytkownika (`biuro_site_aliases`)

import { adminDb } from '@/lib/firebase/admin';
import {
  canonicalizeSiteText,
  matchSiteFromHint,
  type SiteAliasRule,
  type SiteRecord,
} from './site-matcher';

const COLLECTION = 'biuro_site_aliases';

export async function loadSiteAliases(): Promise<SiteAliasRule[]> {
  try {
    const snap = await adminDb.collection(COLLECTION).limit(200).get();
    return snap.docs.map(d => ({
      id: d.id,
      ...(d.data() as Omit<SiteAliasRule, 'id'>),
    }));
  } catch (err) {
    console.warn('[loadSiteAliases] Błąd odczytu aliasów:', err);
    return [];
  }
}

/**
 * Zapisuje alias budowy w `biuro_site_aliases`, o ile:
 * 1) `rawHint` po oczyszczeniu ma >= 4 znaki i nie jest "NIE PRZYPISANO"
 * 2) `matchSiteFromHint(rawHint, activeSites)` NIE zwraca AMBIGUOUS z wieloma kandydatami
 *    (aby np. dwuliterowe "TC" lub niejednoznaczny skrót nigdy nie nadpisały przyszłych WZ na jedną halę).
 */
export async function saveSiteAliasIfSpecific(
  rawHint: string | null | undefined,
  siteId: string,
  siteName: string,
  activeSites: SiteRecord[]
): Promise<boolean> {
  const trimmed = (rawHint || '').trim();
  const canonical = canonicalizeSiteText(trimmed);
  if (!canonical || canonical.length < 4 || canonical === 'NIE PRZYPISANO') {
    return false;
  }

  const check = matchSiteFromHint(trimmed, activeSites);
  if (check.status === 'AMBIGUOUS' && check.candidates.length > 1) {
    return false;
  }

  const docId = canonical.replace(/[^A-Z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 80);
  if (!docId || docId.length < 4) return false;

  const docRef = adminDb.collection(COLLECTION).doc(docId);
  const existing = await docRef.get();
  const prevCount = existing.exists ? Number(existing.data()?.usage_count || 1) : 0;

  await docRef.set(
    {
      raw_hint: trimmed,
      canonical_hint: canonical,
      target_site_id: siteId,
      target_site_name: siteName,
      created_at: existing.exists ? existing.data()?.created_at || new Date().toISOString() : new Date().toISOString(),
      updated_at: new Date().toISOString(),
      usage_count: prevCount + 1,
    },
    { merge: true }
  );

  return true;
}
