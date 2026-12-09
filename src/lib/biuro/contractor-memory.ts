// src/lib/biuro/contractor-memory.ts
//
// Pamięć stałych kontrahentów (`biuro_verified_vendors`) + walidacja NIP + lekkie reguły numerów WZ:
// - Rozdzielenie pól stałych (NIP + Nazwa -> autokorekta po sumie kontrolnej i embeddingu)
//   od zmiennych (Numer WZ -> twarde filtry błędów OCR + elastyczne szkielety wielowzorcowe, bez twardych blokad).
// - Nowy kontrahent (brak w `biuro_verified_vendors`) jest oznaczany flagą `is_new_vendor: true`,
//   żeby pierwszy kontrakt zawsze potwierdziła osoba w Biurze.

import { adminDb } from '@/lib/firebase/admin';
import { cosineSimilarity, generateBatchEmbeddings } from '@/lib/biuro/normalization/item-embedding.service';
import type { RecoveryVendorCheck, VendorBillingHints, VerifiedVendorProfile } from '@/types/biuro/recoveryQueue.types';

const VERIFIED_VENDORS_COLLECTION = 'biuro_verified_vendors';

export function cleanNip(raw: string | null | undefined): string {
    return (raw || '')
        .toUpperCase()
        .replace(/^PL/, '')
        .replace(/[^0-9]/g, '')
        .trim();
}

/**
 * Matematyczna weryfikacja polskiego numeru NIP (wagi 6, 5, 7, 2, 3, 4, 5, 6, 7 mod 11).
 */
export function validatePolishNip(raw: string | null | undefined): { valid: boolean; cleaned: string; reason?: string } {
    const cleaned = cleanNip(raw);
    if (!cleaned) {
        return { valid: false, cleaned: '', reason: 'Brak numeru NIP' };
    }
    if (cleaned.length !== 10) {
        return { valid: false, cleaned, reason: `NIP musi mieć 10 cyfr (odczytano ${cleaned.length})` };
    }
    if (/^(\d)\1{9}$/.test(cleaned)) {
        return { valid: false, cleaned, reason: 'Nieprawidłowy NIP (ciąg jednakowych cyfr)' };
    }

    const weights = [6, 5, 7, 2, 3, 4, 5, 6, 7];
    let sum = 0;
    for (let i = 0; i < 9; i++) {
        sum += Number(cleaned[i]) * weights[i];
    }
    const control = sum % 11;
    if (control === 10 || control !== Number(cleaned[9])) {
        return { valid: false, cleaned, reason: 'Błędna suma kontrolna NIP (prawdopodobna literówka OCR)' };
    }

    return { valid: true, cleaned };
}

export function normalizeVendorNameForCompare(name: string | null | undefined): string {
    return (name || '')
        .toLowerCase()
        .replace(/[ąćęłńóśźż]/g, ch => {
            const map: Record<string, string> = {
                ą: 'a',
                ć: 'c',
                ę: 'e',
                ł: 'l',
                ń: 'n',
                ó: 'o',
                ś: 's',
                ź: 'z',
                ż: 'z',
            };
            return map[ch] || ch;
        })
        .replace(/\b(sp\.?\s*z\s*o\.?\s*o\.?|spolka\s+z\s+ograniczona\s+odpowiedzialnoscia|s\.a\.?|sp\.?\s*j\.?|sp\.?\s*k\.?|p\.p\.h\.u\.?|f\.h\.u\.?|s\.c\.?)\b/g, ' ')
        .replace(/[^a-z0-9]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

/**
 * Twardy filtr ewidentnych błędów OCR dla numerów dokumentów WZ (bez zgadywania i bez embeddingów).
 */
export function checkWzHardSanity(rawDocNumber: string | null | undefined): {
    ok: boolean;
    issues: string[];
} {
    const issues: string[] = [];
    const trimmed = (rawDocNumber || '').trim();

    if (!trimmed) {
        return { ok: false, issues: ['Pusty numer dokumentu WZ'] };
    }

    const alnumOnly = trimmed.replace(/[^A-Za-z0-9]/g, '');
    if (alnumOnly.length < 2) {
        issues.push('Numer WZ jest podejrzanie krótki');
    }

    if (!/\d/.test(trimmed)) {
        issues.push('Numer WZ nie zawiera żadnej cyfry (wygląda na sam prefiks lub nagłówek)');
    }

    if (/^(WZ|WZT|WZP|PZ|RW|MM|NR|DOKUMENT|FAKTURA)$/i.test(alnumOnly)) {
        issues.push('Odczytano wyłącznie skrót typu dokumentu bez numeru');
    }

    if (/^\d{10}$/.test(trimmed)) {
        issues.push('Odczytany numer ma 10 cyfr — wygląda jak NIP zamiast numeru WZ');
    }

    if (/^\d{13}$/.test(trimmed)) {
        issues.push('Odczytany numer ma 13 cyfr — wygląda jak kod kreskowy EAN');
    }

    if (/^(\d{4}[-/.]\d{2}[-/.]\d{2}|\d{2}[-/.]\d{2}[-/.]\d{4})$/.test(trimmed)) {
        issues.push('W polu numeru WZ odczytano datę zamiast numeru dokumentu');
    }

    if (/[│┌┐└┘├┤┬┴┼═║■□▪▫~^]/.test(trimmed)) {
        issues.push('Numer WZ zawiera znaki graficzne / artefakty ramki z OCR');
    }

    // Wykrycie liter O/I/l wklejonych w środek segmentu liczbowego (np. "2O26" zamiast "2026")
    const segments = trimmed.split(/[/\-\s_.]+/).filter(Boolean);
    for (const seg of segments) {
        if (/\d+[OIl]\d+/i.test(seg) || /^2[O]2\d$/i.test(seg)) {
            issues.push(`Podejrzana litera w segmencie liczbowym ("${seg}") — możliwa pomyłka OCR (0/O lub 1/I)`);
            break;
        }
    }

    return {
        ok: issues.length === 0,
        issues,
    };
}

/**
 * Buduje elastyczny szkielet strukturalny numeru WZ, odporny na:
 * - zmianę długości licznika (np. 456789 vs 2323322 -> {NUM}),
 * - zmianę nazwy oddziału/miejsca dostawy (np. pesamtuchow vs pesamryglice -> {TXT}),
 * - podwójne ukośniki (// -> /).
 */
export function extractWzSkeleton(rawDocNumber: string | null | undefined): string | null {
    const trimmed = (rawDocNumber || '').trim().toUpperCase();
    if (!trimmed || !/\d/.test(trimmed)) return null;

    const segments = trimmed
        .split(/[/\-\s_.]+/)
        .map(s => s.trim())
        .filter(Boolean)
        .slice(0, 8);

    if (segments.length === 0) return null;

    const mapped = segments.map((seg, idx) => {
        if (/^(19|20)\d{2}$/.test(seg)) return '{Y4}';
        if (/^\d{1,2}$/.test(seg)) return '{D1_2}';
        if (/^\d{3,}$/.test(seg)) return '{NUM}';
        if (idx === 0 && /^[A-Z]{1,5}$/.test(seg)) return seg;
        if (/^[A-Z]+$/.test(seg)) return '{TXT}';
        return '{ALNUM}';
    });

    return mapped.join('/');
}

export function doesWzMatchKnownSkeletons(
    wzNumber: string | null | undefined,
    knownSkeletons: string[] | undefined
): { observedSkeleton: string | null; matchesKnown: boolean } {
    const observedSkeleton = extractWzSkeleton(wzNumber);
    if (!observedSkeleton || !knownSkeletons || knownSkeletons.length === 0) {
        return { observedSkeleton, matchesKnown: false };
    }
    return {
        observedSkeleton,
        matchesKnown: knownSkeletons.includes(observedSkeleton),
    };
}

export interface VendorResolutionResult {
    resolvedName: string;
    resolvedNip: string;
    vendorCheck: RecoveryVendorCheck;
    matchedProfile: VerifiedVendorProfile | null;
}

/**
 * Rozpoznaje stałego kontrahenta z kolekcji `biuro_verified_vendors`:
 * 1. Najpierw po zwalidowanym NIP (100% pewności),
 * 2. Jeśli NIP był pusty/błędny lub nieznany — po aliasie albo wektorze semantycznym nazwy,
 *    z autokorektą literówek OCR na nazwę (i na uszkodzony NIP, o ile nie koliduje z innym poprawnym NIP-em).
 */
export async function resolveAndAutoCorrectVendor(params: {
    ocrVendorName: string | null | undefined;
    ocrVendorNip: string | null | undefined;
    docNumber?: string | null;
    docType?: string | null;
}): Promise<VendorResolutionResult> {
    const rawName = (params.ocrVendorName || '').trim();
    const rawNip = (params.ocrVendorNip || '').trim();
    const nipValidation = validatePolishNip(rawNip);

    const wzSanity =
        params.docType === 'WZ' || !params.docType
            ? checkWzHardSanity(params.docNumber)
            : { ok: Boolean((params.docNumber || '').trim()), issues: (params.docNumber || '').trim() ? [] : ['Brak numeru dokumentu'] };

    let profiles: VerifiedVendorProfile[] = [];
    try {
        const snap = await adminDb.collection(VERIFIED_VENDORS_COLLECTION).limit(500).get();
        profiles = snap.docs.map(d => d.data() as VerifiedVendorProfile);
    } catch {
        profiles = [];
    }

    let matchedProfile: VerifiedVendorProfile | null = null;
    let matchMethod: 'EXACT_NIP' | 'EMBEDDING_NAME' | 'UNRECOGNIZED' = 'UNRECOGNIZED';
    let similarityScore = 0;

    // 1. Dopasowanie po poprawnym NIP-ie
    if (nipValidation.valid) {
        const byNip = profiles.find(p => cleanNip(p.nip) === nipValidation.cleaned);
        if (byNip) {
            matchedProfile = byNip;
            matchMethod = 'EXACT_NIP';
            similarityScore = 1;
        }
    }

    // 2. Dopasowanie po znormalizowanej nazwie / aliasach / embeddingu
    if (!matchedProfile && rawName.length >= 3 && profiles.length > 0) {
        const normInput = normalizeVendorNameForCompare(rawName);
        const exactAliasMatch = profiles.find(p => {
            if (normalizeVendorNameForCompare(p.canonical_name) === normInput) return true;
            return (p.aliases || []).some(a => normalizeVendorNameForCompare(a) === normInput);
        });

        if (exactAliasMatch) {
            // Jeśli OCR ma INNY, matematycznie poprawny NIP — nie łączymy na siłę dwóch różnych podmiotów
            if (!nipValidation.valid || cleanNip(exactAliasMatch.nip) === nipValidation.cleaned) {
                matchedProfile = exactAliasMatch;
                matchMethod = 'EMBEDDING_NAME';
                similarityScore = 0.99;
            }
        } else if (normInput.length >= 3) {
            const embMap = await generateBatchEmbeddings([normInput]);
            const queryEmb = embMap.get(normInput);
            if (queryEmb) {
                let bestProfile: VerifiedVendorProfile | null = null;
                let bestSim = 0;
                for (const p of profiles) {
                    if (!p.name_embedding || p.name_embedding.length === 0) continue;
                    const sim = cosineSimilarity(queryEmb, p.name_embedding);
                    if (sim > bestSim) {
                        bestSim = sim;
                        bestProfile = p;
                    }
                }
                if (bestProfile && bestSim >= 0.88) {
                    if (!nipValidation.valid || cleanNip(bestProfile.nip) === nipValidation.cleaned) {
                        matchedProfile = bestProfile;
                        matchMethod = 'EMBEDDING_NAME';
                        similarityScore = Math.round(bestSim * 1000) / 1000;
                    }
                }
            }
        }
    }

    if (matchedProfile) {
        const profileNip = cleanNip(matchedProfile.nip);
        const nameChanged =
            rawName.length > 0 &&
            normalizeVendorNameForCompare(rawName) !== normalizeVendorNameForCompare(matchedProfile.canonical_name);
        const nipCorrected = !nipValidation.valid && profileNip.length === 10;
        const vendorAutoCorrected = nameChanged || nipCorrected || !rawName;

        const skeletonCheck = doesWzMatchKnownSkeletons(params.docNumber, matchedProfile.wz_skeletons);

        return {
            resolvedName: matchedProfile.canonical_name,
            resolvedNip: profileNip,
            matchedProfile,
            vendorCheck: {
                is_new_vendor: false,
                nip_valid: true,
                vendor_auto_corrected: vendorAutoCorrected,
                original_ocr_name: rawName || null,
                original_ocr_nip: rawNip || null,
                matched_profile_nip: profileNip,
                matched_profile_name: matchedProfile.canonical_name,
                match_method: matchMethod,
                similarity_score: similarityScore,
                wz_skeleton_observed: skeletonCheck.observedSkeleton,
                wz_skeleton_known: skeletonCheck.matchesKnown,
                wz_sanity_ok: wzSanity.ok,
                wz_sanity_issues: wzSanity.issues,
            },
        };
    }

    // Nowy lub nierozpoznany kontrahent
    const observedSkeleton = extractWzSkeleton(params.docNumber);

    return {
        resolvedName: rawName,
        resolvedNip: nipValidation.cleaned,
        matchedProfile: null,
        vendorCheck: {
            is_new_vendor: true,
            nip_valid: nipValidation.valid,
            vendor_auto_corrected: false,
            original_ocr_name: rawName || null,
            original_ocr_nip: rawNip || null,
            matched_profile_nip: null,
            matched_profile_name: null,
            match_method: 'UNRECOGNIZED',
            wz_skeleton_observed: observedSkeleton,
            wz_skeleton_known: false,
            wz_sanity_ok: wzSanity.ok,
            wz_sanity_issues: wzSanity.issues,
        },
    };
}

/**
 * Zapisuje lub aktualizuje zweryfikowanego kontrahenta w `biuro_verified_vendors/{nip}`
 * po zatwierdzeniu kontraktu przez Biuro (albo dopisuje nowy szkielet WZ przy zmianie programu hurtowni).
 */
export async function registerOrUpdateVerifiedVendor(params: {
    nip: string;
    canonicalName: string;
    aliasName?: string | null;
    wzNumber?: string | null;
    docType?: string | null;
    defaultCategory?: 'MATERIAL_PURCHASE' | 'SUBCONTRACTOR_SERVICE';
    billingHints?: VendorBillingHints | null;
    approvedByName?: string | null;
}): Promise<void> {
    const nipCheck = validatePolishNip(params.nip);
    const name = (params.canonicalName || '').trim();
    if (!nipCheck.valid || !name) return;

    const ref = adminDb.collection(VERIFIED_VENDORS_COLLECTION).doc(nipCheck.cleaned);
    const existingSnap = await ref.get();
    const nowIso = new Date().toISOString();

    const observedSkeleton =
        !params.docType || params.docType === 'WZ' ? extractWzSkeleton(params.wzNumber) : null;

    if (!existingSnap.exists) {
        const normName = normalizeVendorNameForCompare(name);
        const embMap = normName ? await generateBatchEmbeddings([normName]) : null;
        const embedding = normName ? embMap?.get(normName) : undefined;

        const aliases =
            params.aliasName &&
                params.aliasName.trim() &&
                normalizeVendorNameForCompare(params.aliasName) !== normName
                ? [params.aliasName.trim()]
                : [];

        const profile: VerifiedVendorProfile = {
            nip: nipCheck.cleaned,
            canonical_name: name,
            aliases,
            ...(embedding ? { name_embedding: embedding } : {}),
            wz_skeletons: observedSkeleton ? [observedSkeleton] : [],
            ...(params.defaultCategory ? { default_invoice_category: params.defaultCategory } : {}),
            ...(params.billingHints ? { billing_hints: params.billingHints } : {}),
            first_approved_at: nowIso,
            first_approved_by: params.approvedByName || 'Biuro',
            last_seen_at: nowIso,
            usage_count: 1,
        };

        await ref.set(profile);
        return;
    }

    const prev = existingSnap.data() as VerifiedVendorProfile;
    const aliases = new Set<string>(prev.aliases || []);
    if (
        params.aliasName &&
        params.aliasName.trim() &&
        normalizeVendorNameForCompare(params.aliasName) !== normalizeVendorNameForCompare(prev.canonical_name)
    ) {
        aliases.add(params.aliasName.trim());
    }

    const skeletons = [...(prev.wz_skeletons || [])];
    if (observedSkeleton && !skeletons.includes(observedSkeleton)) {
        skeletons.push(observedSkeleton);
    }
    const cappedSkeletons = skeletons.slice(-10);

    const updates: Partial<VerifiedVendorProfile> = {
        aliases: Array.from(aliases).slice(0, 20),
        wz_skeletons: cappedSkeletons,
        ...(params.billingHints ? { billing_hints: params.billingHints } : {}),
        ...(params.defaultCategory ? { default_invoice_category: params.defaultCategory } : {}),
        last_seen_at: nowIso,
        usage_count: (prev.usage_count || 0) + 1,
    };

    if (normalizeVendorNameForCompare(name) !== normalizeVendorNameForCompare(prev.canonical_name)) {
        const normName = normalizeVendorNameForCompare(name);
        const embMap = normName ? await generateBatchEmbeddings([normName]) : null;
        const embedding = normName ? embMap?.get(normName) : undefined;
        updates.canonical_name = name;
        if (embedding) updates.name_embedding = embedding;
    }

    await ref.set(updates, { merge: true });
}
