import { formatCategoryFullLabel } from './categoryCatalog';
import { extractSiteLabel } from './documentsDatabaseAnalytics';
import type {
  ConstructionSite,
  DocumentType,
  FunctionItemHit,
  FunctionSignatureHit,
  FunctionSummaryRow,
  IncomingDocumentRecord,
  OperatorRole,
  PhysicalSignatureVerification,
  WorkspaceFunction,
  WorkspaceFunctionExecutionResult,
  WorkspaceFunctionSpec,
} from './types';

function normalizePolish(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/\s+/g, ' ')
    .trim();
}

function toNumberOrNull(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val;
  if (typeof val === 'string') {
    const cleaned = val.replace(/\s+/g, '').replace(',', '.');
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function pickField(
  row: { zWydruku: Record<string, string | number | null>; wirtualneWyliczone: Record<string, string | number | null> },
  regex: RegExp
): string | number | null {
  for (const [k, v] of Object.entries(row.zWydruku)) {
    if (v !== null && v !== '' && regex.test(k)) return v;
  }
  for (const [k, v] of Object.entries(row.wirtualneWyliczone)) {
    if (v !== null && v !== '' && regex.test(k)) return v;
  }
  return null;
}

function matchesKeywordFlex(haystack: string, keyword: string): boolean {
  const h = normalizePolish(haystack);
  const k = normalizePolish(keyword);
  if (!k) return true;
  if (h.includes(k)) return true;
  // Simple Polish inflection stem match for words >= 5 chars (e.g. "styropianem" -> "styropia", "worki" -> "work")
  if (k.length >= 5) {
    const stem = k.slice(0, Math.max(4, k.length - 2));
    if (h.includes(stem)) return true;
  }
  return false;
}

function matchesAnyKeyword(haystack: string, keywords?: string[]): boolean {
  if (!keywords || keywords.length === 0) return true;
  return keywords.some((kw) => matchesKeywordFlex(haystack, kw));
}

function isDocumentSigned(rec: IncomingDocumentRecord): boolean {
  const st = rec.obiegPodpisow?.status;
  return st === 'PODPISANY_AUTOMATYCZNIE' || st === 'PODPISANY_RECZNIE';
}

function getAllDocumentSignatures(rec: IncomingDocumentRecord): PhysicalSignatureVerification[] {
  const list: PhysicalSignatureVerification[] = [];
  if (Array.isArray(rec.fizycznePodpisy) && rec.fizycznePodpisy.length > 0) {
    list.push(...rec.fizycznePodpisy);
  }
  if (rec.weryfikacjaPodpisuFizycznego) {
    const primary = rec.weryfikacjaPodpisuFizycznego;
    const already = list.some(
      (s) =>
        s.zweryfikowanoIso === primary.zweryfikowanoIso &&
        s.wycinekEtykieta === primary.wycinekEtykieta
    );
    if (!already) list.unshift(primary);
  }
  return list;
}

function matchesSignerName(haystack: string, query: string): boolean {
  const h = normalizePolish(haystack);
  const q = normalizePolish(query);
  if (!q) return true;
  if (!h) return false;
  if (h.includes(q)) return true;
  // Handle Polish genitive/declension (e.g. "Wacka" -> "wac", "Moniki" -> "monik", "Marka" -> "mar")
  const tokens = q.split(/\s+/).filter((t) => t.length >= 3);
  return tokens.some((tok) => {
    const stem = tok.length >= 5 ? tok.slice(0, tok.length - 2) : tok.slice(0, 3);
    return h.includes(stem);
  });
}

function filterDocumentsBySpec(
  records: IncomingDocumentRecord[],
  spec: WorkspaceFunctionSpec
): IncomingDocumentRecord[] {
  return records.filter((rec) => {
    if (spec.docTypes && spec.docTypes.length > 0 && !spec.docTypes.includes(rec.dokument.typ)) {
      return false;
    }
    if (spec.supplierQuery) {
      const supText = `${rec.dostawca.nazwa} ${rec.dostawca.nip}`;
      if (!matchesKeywordFlex(supText, spec.supplierQuery)) return false;
    }
    if (spec.siteQuery) {
      const siteLabel = extractSiteLabel(rec);
      const extraText = `${siteLabel} ${Object.values(rec.polaDodatkowe ?? {}).join(' ')}`;
      if (!matchesKeywordFlex(extraText, spec.siteQuery)) return false;
    }
    if (spec.approvalStatus === 'UNSIGNED' && isDocumentSigned(rec)) return false;
    if (spec.approvalStatus === 'SIGNED' && !isDocumentSigned(rec)) return false;
    if (
      spec.approvalStatus === 'QUESTIONED' &&
      rec.obiegPodpisow?.status !== 'ZAKWESTIONOWANY'
    ) {
      return false;
    }

    const sigs = getAllDocumentSignatures(rec);
    if (spec.physicalSignatureStatus === 'VERIFIED') {
      if (!sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA')) return false;
    } else if (spec.physicalSignatureStatus === 'UNVERIFIED') {
      if (sigs.some((s) => s.status === 'DOPASOWANO_DO_PRACOWNIKA')) return false;
    } else if (spec.physicalSignatureStatus === 'PENDING_APPROVAL') {
      if (!sigs.some((s) => s.status === 'OCZEKUJE_NA_ZATWIERDZENIE')) return false;
    } else if (spec.physicalSignatureStatus === 'REJECTED') {
      if (!sigs.some((s) => s.status === 'ODRZUCONO_PODPIS')) return false;
    }

    if (spec.signerQuery) {
      const hasSigner = sigs.some((s) =>
        matchesSignerName(
          `${s.pracownikNazwa ?? ''} ${s.wzorzecEtykieta ?? ''} ${s.wycinekEtykieta ?? ''}`,
          spec.signerQuery!
        )
      );
      if (!hasSigner) return false;
    }

    if (spec.minSignatureScore !== undefined) {
      if (!sigs.some((s) => s.score >= spec.minSignatureScore!)) return false;
    }
    if (spec.maxSignatureScore !== undefined) {
      if (!sigs.some((s) => s.score <= spec.maxSignatureScore!)) return false;
    }

    if (spec.onlyWithAlerts && !rec.kontrolaZasadBudowy?.maNaruszenia) return false;
    if (
      spec.onlyMathErrors &&
      rec.audytMatematyczny.status === 'SPÓJNY_MATEMATYCZNIE'
    ) {
      return false;
    }
    const gross = rec.podsumowanie.razemBrutto ?? 0;
    if (spec.minGross !== undefined && gross < spec.minGross) return false;
    if (spec.maxGross !== undefined && gross > spec.maxGross) return false;

    if (spec.kind === 'SEARCH_DOCUMENTS' && spec.keywords && spec.keywords.length > 0) {
      const docHaystack = [
        rec.dokument.numer,
        rec.dokument.typ,
        rec.dostawca.nazwa,
        rec.dostawca.nip,
        extractSiteLabel(rec),
        ...sigs.map((s) => `${s.pracownikNazwa ?? ''} ${s.wzorzecEtykieta ?? ''}`),
        ...rec.tabelaPozycji.map((r) => String(pickField(r, /nazwa|towar|produkt|opis|asortyment/i) ?? '')),
      ].join(' ');
      if (!matchesAnyKeyword(docHaystack, spec.keywords)) return false;
    }
    return true;
  });
}

/**
 * Deterministic 0-PLN executor for any compiled WorkspaceFunction (bookmark or live widget).
 */
export function executeWorkspaceFunction(
  fn: WorkspaceFunction,
  records: IncomingDocumentRecord[],
  _sites: ConstructionSite[] = []
): WorkspaceFunctionExecutionResult {
  const started = Date.now();
  const { spec } = fn;
  const limit = spec.limit && spec.limit > 0 ? spec.limit : 40;

  if (spec.kind === 'SEARCH_ITEMS') {
    const candidateDocs = filterDocumentsBySpec(records, { ...spec, keywords: undefined });
    const hits: FunctionItemHit[] = [];

    for (const rec of candidateDocs) {
      const siteLabel = extractSiteLabel(rec);
      for (const row of rec.tabelaPozycji) {
        const productName = String(
          pickField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
            Object.values(row.zWydruku).find((v) => typeof v === 'string' && v.trim().length > 1) ??
            `Pozycja #${row.lp}`
        );
        const codeText = String(pickField(row, /kod|indeks|pkwiu|symbol/i) ?? '');
        const catId = row.klasyfikacja?.categoryId ?? '';
        const catLabel = catId ? formatCategoryFullLabel(catId) : '';

        if (spec.categoryPrefix && !catId.startsWith(spec.categoryPrefix)) continue;

        const itemHaystack = `${productName} ${codeText} ${catId} ${catLabel} ${row.klasyfikacja?.usageTag ?? ''}`;
        if (!matchesAnyKeyword(itemHaystack, spec.keywords)) continue;

        const qty = toNumberOrNull(pickField(row, /ilo[śs][ćc]|qty|szt/i));
        const unit = String(pickField(row, /^j\.?m\.?$|jedn/i) ?? 'szt.');
        const net = toNumberOrNull(
          pickField(row, /wart.*netto|netto.*wart|^netto$|kwota.*netto/i)
        );
        const gross = toNumberOrNull(
          pickField(row, /wart.*brutto|brutto.*wart|^brutto$|kwota.*brutto/i)
        );

        if (spec.minGross !== undefined && (gross ?? 0) < spec.minGross) continue;
        if (spec.maxGross !== undefined && (gross ?? 0) > spec.maxGross) continue;

        hits.push({
          documentId: rec.meta.documentId,
          documentNumber: rec.dokument.numer,
          documentType: rec.dokument.typ,
          issueDate: rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10),
          supplierName: rec.dostawca.nazwa,
          siteLabel,
          lineLp: row.lp,
          productName,
          quantity: qty,
          unit,
          netValue: net,
          grossValue: gross,
          categoryLabel: catId ? `${catId} ${catLabel}` : undefined,
          bbox: row.bbox,
        });
      }
    }

    const trimmed = hits.slice(0, limit);
    const totalNet = trimmed.reduce((s, h) => s + (h.netValue ?? 0), 0);
    const totalGross = trimmed.reduce((s, h) => s + (h.grossValue ?? 0), 0);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        hits.length === 0
          ? 'Brak pasujących pozycji w bazie dokumentów.'
          : `Znaleziono ${hits.length} ${hits.length === 1 ? 'pozycję' : hits.length < 5 ? 'pozycje' : 'pozycji'} w dokumentach.`,
      totalNet: Number(totalNet.toFixed(2)),
      totalGross: Number(totalGross.toFixed(2)),
      items: trimmed,
    };
  }

  if (spec.kind === 'SITE_SUMMARY') {
    const filtered = filterDocumentsBySpec(records, spec);
    const bySite = new Map<string, FunctionSummaryRow>();
    for (const rec of filtered) {
      const label = extractSiteLabel(rec);
      const cur = bySite.get(label) ?? {
        label,
        docCount: 0,
        unsignedCount: 0,
        alertCount: 0,
        totalNet: 0,
        totalGross: 0,
      };
      cur.docCount += 1;
      if (!isDocumentSigned(rec)) cur.unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia) {
        cur.alertCount += rec.kontrolaZasadBudowy.naruszenia.length;
      }
      cur.totalNet += rec.podsumowanie.razemNetto ?? 0;
      cur.totalGross += rec.podsumowanie.razemBrutto ?? 0;
      bySite.set(label, cur);
    }
    const rows = Array.from(bySite.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: `Zestawienie ${rows.length} budów (${filtered.length} dok.).`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SUPPLIER_SUMMARY') {
    const filtered = filterDocumentsBySpec(records, spec);
    const bySup = new Map<string, FunctionSummaryRow>();
    for (const rec of filtered) {
      const key = rec.dostawca.nip || rec.dostawca.nazwa;
      const cur = bySup.get(key) ?? {
        label: rec.dostawca.nazwa,
        sublabel: rec.dostawca.nip ? `NIP ${rec.dostawca.nip}` : undefined,
        docCount: 0,
        unsignedCount: 0,
        alertCount: 0,
        totalNet: 0,
        totalGross: 0,
      };
      cur.docCount += 1;
      if (!isDocumentSigned(rec)) cur.unsignedCount += 1;
      if (rec.kontrolaZasadBudowy?.maNaruszenia) {
        cur.alertCount += rec.kontrolaZasadBudowy.naruszenia.length;
      }
      cur.totalNet += rec.podsumowanie.razemNetto ?? 0;
      cur.totalGross += rec.podsumowanie.razemBrutto ?? 0;
      bySup.set(key, cur);
    }
    const rows = Array.from(bySup.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: `Zestawienie ${rows.length} dostawców (${filtered.length} dok.).`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SEARCH_SIGNATURES') {
    const candidateDocs = filterDocumentsBySpec(records, {
      ...spec,
      keywords: undefined,
      signerQuery: undefined,
      physicalSignatureStatus: undefined,
      minSignatureScore: undefined,
      maxSignatureScore: undefined,
    });
    const sigHits: FunctionSignatureHit[] = [];
    const matchedDocIds = new Set<string>();

    for (const rec of candidateDocs) {
      const sigs = getAllDocumentSignatures(rec);
      const siteLabel = extractSiteLabel(rec);
      for (const sig of sigs) {
        if (spec.physicalSignatureStatus === 'VERIFIED' && sig.status !== 'DOPASOWANO_DO_PRACOWNIKA') {
          continue;
        }
        if (
          spec.physicalSignatureStatus === 'PENDING_APPROVAL' &&
          sig.status !== 'OCZEKUJE_NA_ZATWIERDZENIE'
        ) {
          continue;
        }
        if (spec.physicalSignatureStatus === 'REJECTED' && sig.status !== 'ODRZUCONO_PODPIS') {
          continue;
        }
        if (
          spec.physicalSignatureStatus === 'UNVERIFIED' &&
          sig.status === 'DOPASOWANO_DO_PRACOWNIKA'
        ) {
          continue;
        }
        if (
          spec.signerQuery &&
          !matchesSignerName(
            `${sig.pracownikNazwa ?? ''} ${sig.wzorzecEtykieta ?? ''} ${sig.wycinekEtykieta ?? ''}`,
            spec.signerQuery
          )
        ) {
          continue;
        }
        if (spec.minSignatureScore !== undefined && sig.score < spec.minSignatureScore) {
          continue;
        }
        if (spec.maxSignatureScore !== undefined && sig.score > spec.maxSignatureScore) {
          continue;
        }
        sigHits.push({
          documentId: rec.meta.documentId,
          documentNumber: rec.dokument.numer,
          documentType: rec.dokument.typ,
          issueDate: rec.dokument.dataWystawienia || rec.meta.processedAtIso.slice(0, 10),
          supplierName: rec.dostawca.nazwa,
          siteLabel,
          totalGross: rec.podsumowanie.razemBrutto,
          verification: sig,
        });
        matchedDocIds.add(rec.meta.documentId);
      }
    }

    sigHits.sort((a, b) => b.verification.score - a.verification.score);
    const trimmedHits = sigHits.slice(0, limit);
    const matchedDocs = candidateDocs.filter((d) => matchedDocIds.has(d.meta.documentId));
    const totalNet = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemNetto ?? 0), 0);
    const totalGross = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemBrutto ?? 0), 0);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        trimmedHits.length === 0
          ? spec.signerQuery
            ? `Brak zapisanych podpisów fizycznych dla „${spec.signerQuery}”. Otwórz skan WZ i uruchom Lupę AI, aby przypisać podpis do JSON dokumentu.`
            : 'Brak zapisanych podpisów fizycznych spełniających wybrane kryteria.'
          : `Znaleziono ${trimmedHits.length} ${
              trimmedHits.length === 1 ? 'podpis fizyczny' : trimmedHits.length < 5 ? 'podpisy fizyczne' : 'podpisów fizycznych'
            } w JSON dokumentów.`,
      totalNet: Number(totalNet.toFixed(2)),
      totalGross: Number(totalGross.toFixed(2)),
      signatureHits: trimmedHits,
      documents: matchedDocs,
    };
  }

  if (spec.kind === 'CATEGORY_SUMMARY') {
    const candidateDocs = filterDocumentsBySpec(records, { ...spec, keywords: undefined });
    const byCat = new Map<string, FunctionSummaryRow>();

    for (const rec of candidateDocs) {
      for (const row of rec.tabelaPozycji) {
        const productName = String(
          pickField(row, /nazwa|towar|produkt|opis|asortyment|pozycja/i) ??
            Object.values(row.zWydruku).find((v) => typeof v === 'string' && v.trim().length > 1) ??
            `Pozycja #${row.lp}`
        );
        const catId = row.klasyfikacja?.categoryId ?? '';
        const catLabel = catId ? formatCategoryFullLabel(catId) : 'Bez kategorii';
        if (spec.categoryPrefix && !catId.startsWith(spec.categoryPrefix)) continue;

        const haystack = `${productName} ${catId} ${catLabel} ${row.klasyfikacja?.usageTag ?? ''}`;
        if (!matchesAnyKeyword(haystack, spec.keywords)) continue;

        const net =
          toNumberOrNull(pickField(row, /wart.*netto|netto.*wart|^netto$|kwota.*netto/i)) ?? 0;
        const gross =
          toNumberOrNull(pickField(row, /wart.*brutto|brutto.*wart|^brutto$|kwota.*brutto/i)) ??
          net;

        // When specific keywords are given, group by product name for a sharp material ranking; otherwise group by category
        const groupKey =
          spec.keywords && spec.keywords.length > 0 ? productName.slice(0, 56) : catLabel;
        const cur = byCat.get(groupKey) ?? {
          label: groupKey,
          sublabel: spec.keywords && spec.keywords.length > 0 ? catLabel : catId || undefined,
          docCount: 0,
          unsignedCount: 0,
          alertCount: 0,
          totalNet: 0,
          totalGross: 0,
        };
        cur.docCount += 1;
        cur.totalNet += net;
        cur.totalGross += gross;
        byCat.set(groupKey, cur);
      }
    }

    const rows = Array.from(byCat.values())
      .map((r) => ({
        ...r,
        totalNet: Number(r.totalNet.toFixed(2)),
        totalGross: Number(r.totalGross.toFixed(2)),
      }))
      .sort((a, b) => b.totalGross - a.totalGross)
      .slice(0, limit);

    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline:
        rows.length === 0
          ? 'Brak pozycji pasujących do rankingu materiałów.'
          : `Ranking ${rows.length} ${
              spec.keywords && spec.keywords.length > 0 ? 'materiałów' : 'kategorii zakupowych'
            }.`,
      totalNet: Number(rows.reduce((s, r) => s + r.totalNet, 0).toFixed(2)),
      totalGross: Number(rows.reduce((s, r) => s + r.totalGross, 0).toFixed(2)),
      summaryRows: rows,
    };
  }

  if (spec.kind === 'SYSTEM_ACTION') {
    return {
      fn,
      executedAtIso: new Date().toISOString(),
      durationMs: Math.max(1, Date.now() - started),
      headline: fn.summary || fn.name,
      totalNet: 0,
      totalGross: 0,
      actionNotice: fn.summary,
    };
  }

  // Default: SEARCH_DOCUMENTS
  const matchedDocs = filterDocumentsBySpec(records, spec).slice(0, limit);
  const totalNet = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemNetto ?? 0), 0);
  const totalGross = matchedDocs.reduce((s, d) => s + (d.podsumowanie.razemBrutto ?? 0), 0);

  return {
    fn,
    executedAtIso: new Date().toISOString(),
    durationMs: Math.max(1, Date.now() - started),
    headline:
      matchedDocs.length === 0
        ? 'Brak dokumentów spełniających kryteria.'
        : `Znaleziono ${matchedDocs.length} ${matchedDocs.length === 1 ? 'dokument' : matchedDocs.length < 5 ? 'dokumenty' : 'dokumentów'}.`,
    totalNet: Number(totalNet.toFixed(2)),
    totalGross: Number(totalGross.toFixed(2)),
    documents: matchedDocs,
  };
}

/**
 * Built-in starter functions seeded for different user roles (Szef vs Biuro/Monika vs Kierownik).
 * Users can pin/unpin any of these AND create unlimited new ones via the Function Builder Agent!
 */
export const DEFAULT_WORKSPACE_FUNCTIONS: WorkspaceFunction[] = [
  {
    id: 'fn_builtin_unsigned_wz',
    name: 'WZ oczekujące na podpis',
    summary: 'Dokumenty WZ, które nie zostały jeszcze podpisane przez kierownika budowy.',
    sourcePrompt: 'Pokaż WZ oczekujące na podpis kierownika',
    commandTriggers: ['wz bez podpisu', 'niepodpisane wz', 'oczekujace na podpis', 'do podpisu'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      docTypes: ['WZ'],
      approvalStatus: 'UNSIGNED',
      limit: 20,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss'],
    defaultForRoles: ['SZEF', 'KIEROWNIK'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_site_costs',
    name: 'Koszty według budów',
    summary: 'Zestawienie łącznych kosztów netto/brutto i brakujących podpisów na każdej budowie.',
    sourcePrompt: 'Pokaż podsumowanie kosztów na budowach',
    commandTriggers: ['koszty budow', 'podsumowanie budow', 'ile wydalismy na budowach'],
    spec: {
      kind: 'SITE_SUMMARY',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss'],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_all_recent_docs',
    name: 'Ostatnie dokumenty (WZ i FV)',
    summary: 'Bieżąca lista wszystkich spływających dokumentów do rozliczenia w biurze.',
    sourcePrompt: 'Pokaż wszystkie ostatnie dokumenty WZ i FV',
    commandTriggers: ['ostatnie dokumenty', 'pokaz wszystkie dokumenty', 'lista dokumentow'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      approvalStatus: 'ALL',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_office'],
    defaultForRoles: ['BIURO', 'ZAOPATRZENIE'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_supplier_spend',
    name: 'Wydatki u dostawców',
    summary: 'Suma zakupów i liczba dokumentów w podziale na hurtownie i kontrahentów.',
    sourcePrompt: 'Pokaż zestawienie wydatków u dostawców',
    commandTriggers: ['wydatki u dostawcow', 'zestawienie dostawcow', 'hurtownie'],
    spec: {
      kind: 'SUPPLIER_SUMMARY',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_office', 'op_procurement'],
    defaultForRoles: ['BIURO', 'ZAOPATRZENIE'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_rule_alerts',
    name: 'Alerty zasad zakupowych',
    summary: 'Dokumenty zawierające pozycje naruszające wytyczne zakupowe szefa.',
    sourcePrompt: 'Pokaż dokumenty z alertami zasad budowy',
    commandTriggers: ['alerty zasad', 'naruszenia zasad', 'niezgodne zakupy'],
    spec: {
      kind: 'SEARCH_DOCUMENTS',
      onlyWithAlerts: true,
      limit: 20,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_signature_approvals',
    name: 'Podpisy fizyczne do zatwierdzenia',
    summary: 'Kolejka decyzyjna Tak/Nie dla odręcznych podpisów ze strefy niepewności (np. 0.72–0.90).',
    sourcePrompt: 'Pokaż fizyczne podpisy oczekujące na zatwierdzenie Tak/Nie',
    commandTriggers: [
      'podpisy do zatwierdzenia',
      'zatwierdzanie podpisow',
      'kolejka podpisow fizycznych',
    ],
    spec: {
      kind: 'SEARCH_SIGNATURES',
      physicalSignatureStatus: 'PENDING_APPROVAL',
      preferredView: 'DECISION_QUEUE',
      limit: 25,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: ['op_boss', 'op_office'],
    defaultForRoles: ['SZEF', 'BIURO', 'KIEROWNIK'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
  {
    id: 'fn_builtin_category_ranking',
    name: 'Ranking materiałów i kategorii',
    summary: 'Wykres rankingowy wydatków brutto według kategorii materiałów budowlanych.',
    sourcePrompt: 'Pokaż wykres rankingowy wydatków według kategorii materiałów',
    commandTriggers: ['ranking materialow', 'ranking kategorii', 'wykres kategorii'],
    spec: {
      kind: 'CATEGORY_SUMMARY',
      preferredView: 'CHART_RANKING',
      limit: 15,
    },
    scope: 'SHARED',
    pinnedByOperatorIds: [],
    defaultForRoles: ['SZEF'],
    createdAtIso: '2026-01-01T00:00:00.000Z',
    createdByModel: 'built-in',
  },
];

/**
 * Fast 0-PLN local matching of a user command against saved functions OR instant system actions
 * before calling the AI Function Builder Agent.
 */
export function matchSavedFunctionOrInstantAction(
  query: string,
  savedFunctions: WorkspaceFunction[],
  activeOperatorId: string
): WorkspaceFunction | null {
  const norm = normalizePolish(query);
  if (!norm) return null;

  // 1. Instant upload command (0 zł AI)
  if (
    /^(wgraj|dodaj|zaladuj|zeskanuj|wrzuc)\s+(nowy\s+)?(dokument|skan|plik|pdf|wz|fakture|fv)\b/.test(
      norm
    )
  ) {
    return {
      id: `act_upload_${Date.now()}`,
      name: 'Wgraj nowy dokument',
      summary: 'Otwiera okno wyboru pliku PDF / skanu do analizy AI.',
      sourcePrompt: query,
      commandTriggers: ['wgraj nowy dokument'],
      spec: { kind: 'SYSTEM_ACTION', actionType: 'UPLOAD_DOCUMENT' },
      scope: 'PERSONAL',
      ownerOperatorId: activeOperatorId,
      pinnedByOperatorIds: [],
      createdAtIso: new Date().toISOString(),
      createdByModel: '0 zł AI (akcja natychmiastowa)',
    };
  }

  // 2. Exact/trigger match against user's saved bookmarks & shared functions (0 zł AI)
  const visible = savedFunctions.filter(
    (f) => f.scope === 'SHARED' || f.ownerOperatorId === activeOperatorId
  );
  for (const fn of visible) {
    if (normalizePolish(fn.name) === norm || normalizePolish(fn.sourcePrompt) === norm) {
      return fn;
    }
    for (const trigger of fn.commandTriggers) {
      const nt = normalizePolish(trigger);
      if (nt.length >= 4 && (norm === nt || (norm.includes(nt) && norm.length <= nt.length + 14))) {
        return fn;
      }
    }
  }

  return null;
}

export function getPinnedFunctionsForOperator(
  functions: WorkspaceFunction[],
  operatorId: string,
  operatorRole: OperatorRole,
  hasCustomizedPins: boolean
): WorkspaceFunction[] {
  const explicitlyPinned = functions.filter((f) => f.pinnedByOperatorIds.includes(operatorId));
  if (explicitlyPinned.length > 0 || hasCustomizedPins) {
    return explicitlyPinned;
  }
  return functions.filter((f) => f.defaultForRoles?.includes(operatorRole)).slice(0, 3);
}
