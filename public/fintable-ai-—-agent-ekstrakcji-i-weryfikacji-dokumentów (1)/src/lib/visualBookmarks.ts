import { normalizeNip } from './mathEngine';
import type {
  BoundingBox,
  ContractorTemplate,
  DocumentType,
  IncomingDocumentRecord,
  VisualCommandBookmark,
  VisualSchemaCandidate,
} from './types';

function normalizePolish(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ł/g, 'l')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Detects explicit user intent rejecting a previous cutout or asking to scan the whole scan fresh.
 */
export function isExplicitFullRescanPhrase(query: string): boolean {
  const norm = normalizePolish(query);
  if (!norm) return false;
  const patterns = [
    /\btam nie ma\b/,
    /\bnie ma tam\b/,
    /\bnic tam nie ma\b/,
    /\bpusto\b/,
    /\bprzeszukaj\b/,
    /\bcaly dokument\b/,
    /\bcaly skan\b/,
    /\bszukaj jeszcze raz\b/,
    /\bsprawdz jeszcze raz\b/,
    /\bszukaj wszedzie\b/,
    /\bznajdz na nowo\b/,
    /\bnie trafilo\b/,
    /\bzly wycinek\b/,
    /\binne miejsce\b/,
  ];
  return patterns.some((re) => re.test(norm));
}

/**
 * Detects whether a document/template is a Polish electronic KSeF invoice
 * (where physical handwritten signatures & paper stamps do not exist).
 */
export function isElectronicKsefDocument(
  record?: IncomingDocumentRecord | null,
  template?: ContractorTemplate | null
): boolean {
  const haystacks: string[] = [];

  if (record?.meta?.templateName) haystacks.push(record.meta.templateName);
  if (record?.meta?.matcherDiagnostics?.matchedPattern) {
    haystacks.push(record.meta.matcherDiagnostics.matchedPattern);
  }
  if (record?.polaDodatkowe) {
    for (const [k, v] of Object.entries(record.polaDodatkowe)) {
      haystacks.push(k);
      if (typeof v === 'string') haystacks.push(v);
    }
  }
  if (template?.templateName) haystacks.push(template.templateName);
  const cp = template?.extractionRules?.classificationProfile;
  if (cp) {
    if (cp.detectedErpSoftware) haystacks.push(cp.detectedErpSoftware);
    if (cp.documentSubtype) haystacks.push(cp.documentSubtype);
    if (cp.accountingMeaning) haystacks.push(cp.accountingMeaning);
    for (const p of cp.evidencePhrases ?? []) haystacks.push(p);
  }

  const combined = normalizePolish(haystacks.join(' '));
  return (
    /\bksef\b/.test(combined) ||
    combined.includes('krajowy system e faktur') ||
    combined.includes('numer ksef') ||
    combined.includes('e faktura ksef')
  );
}

/**
 * Identifies bookmarks searching for physical handwritten signatures or paper stamps.
 */
export function isPhysicalSignatureBookmark(bm: VisualCommandBookmark): boolean {
  const combined = normalizePolish(
    [bm.name, bm.summary, bm.searchPrompt, ...(bm.commandTriggers ?? [])].join(' ')
  );
  return (
    combined.includes('podpis') ||
    combined.includes('paraf') ||
    combined.includes('odreczn') ||
    combined.includes('signature')
  );
}

function inferBookmarkDocumentType(bm: VisualCommandBookmark): DocumentType | undefined {
  if (bm.documentType) return bm.documentType;
  const tpl = (bm.templateId || '').toLowerCase();
  if (!tpl) return undefined;
  if (/(^|[_-])wz([_-]|$)/.test(tpl) || tpl.includes('wydanie')) return 'WZ';
  if (tpl.includes('korekta')) return 'KOREKTA';
  if (tpl.includes('proforma')) return 'PROFORMA';
  if (tpl.includes('paragon')) return 'PARAGON';
  if (/(^|[_-])(fv|fa|faktura)([_-]|$)/.test(tpl) || tpl.includes('faktura_vat')) {
    return 'FAKTURA_VAT';
  }
  return undefined;
}

/**
 * Returns deduplicated bookmarks strictly applicable to the current document:
 * - Supplier bookmarks must match templateId (when both exist) and documentType (never bleed WZ -> FV).
 * - On KSeF electronic invoices, physical handwritten signature bookmarks are excluded.
 * - Duplicate names are collapsed to the most relevant/newest bookmark.
 */
export function getApplicableBookmarks(
  bookmarks: VisualCommandBookmark[],
  contractorNip?: string,
  templateId?: string,
  documentType?: DocumentType,
  options?: { isKsef?: boolean; onlyWithRegions?: boolean }
): VisualCommandBookmark[] {
  const normNip = contractorNip ? normalizeNip(contractorNip) : '';
  const supplierMatches: VisualCommandBookmark[] = [];
  const globalMatches: VisualCommandBookmark[] = [];

  for (const bm of bookmarks) {
    if (options?.isKsef && isPhysicalSignatureBookmark(bm)) {
      continue;
    }
    if (options?.onlyWithRegions && bm.defaultRegions.length === 0) {
      continue;
    }

    const bmDocType = inferBookmarkDocumentType(bm);

    if (bm.scope === 'GLOBAL') {
      if (documentType && bm.documentType && bm.documentType !== documentType) {
        continue;
      }
      globalMatches.push(bm);
      continue;
    }

    // SUPPLIER-scoped bookmark: enforce strict template & documentType isolation
    const bmNip = bm.contractorNip ? normalizeNip(bm.contractorNip) : '';
    const hasExactTemplateMatch = Boolean(templateId && bm.templateId && bm.templateId === templateId);
    const hasConflictingTemplate = Boolean(templateId && bm.templateId && bm.templateId !== templateId);
    const hasConflictingDocType = Boolean(documentType && bmDocType && bmDocType !== documentType);

    if (hasConflictingTemplate || hasConflictingDocType) {
      continue;
    }

    if (hasExactTemplateMatch) {
      supplierMatches.push(bm);
      continue;
    }

    // Legacy bookmark without templateId: match by NIP only if documentType doesn't conflict
    if (!bm.templateId && normNip && bmNip && bmNip === normNip) {
      supplierMatches.push(bm);
    }
  }

  // Deduplicate by normalized name, preferring supplier-specific + having regions + newest timestamp
  const ordered = [...supplierMatches, ...globalMatches].sort((a, b) => {
    const aScope = a.scope === 'SUPPLIER' ? 1 : 0;
    const bScope = b.scope === 'SUPPLIER' ? 1 : 0;
    if (aScope !== bScope) return bScope - aScope;
    const aReg = a.defaultRegions.length > 0 ? 1 : 0;
    const bReg = b.defaultRegions.length > 0 ? 1 : 0;
    if (aReg !== bReg) return bReg - aReg;
    const aTime = a.updatedAtIso || a.createdAtIso || '';
    const bTime = b.updatedAtIso || b.createdAtIso || '';
    return bTime.localeCompare(aTime);
  });

  const seenNames = new Set<string>();
  const deduped: VisualCommandBookmark[] = [];
  for (const bm of ordered) {
    const key = normalizePolish(bm.name) || bm.id;
    if (seenNames.has(key)) continue;
    seenNames.add(key);
    deduped.push(bm);
  }

  return deduped;
}

/**
 * Builds the complete ordered list of 0-AI CUT candidates from:
 *  1) User's saved VisualCommandBookmarks (strictly matched to template/documentType)
 *  2) ContractorTemplate customMetadataRules that already carry a saved regionHint bbox
 *  3) ContractorTemplate layoutBlueprint zones (table, summary, document title)
 */
export function buildSchemaCandidatesForDocument(input: {
  record?: IncomingDocumentRecord | null;
  template?: ContractorTemplate | null;
  bookmarks?: VisualCommandBookmark[];
}): VisualSchemaCandidate[] {
  const candidates: VisualSchemaCandidate[] = [];
  const seenIds = new Set<string>();

  const contractorNip = input.record?.dostawca?.nip || input.template?.contractorNip;
  const templateId = input.record?.meta?.templateId || input.template?.id;
  const documentType = input.record?.dokument?.typ || input.template?.documentType;
  const isKsef = isElectronicKsefDocument(input.record, input.template);

  const applicableBookmarks = getApplicableBookmarks(
    input.bookmarks ?? [],
    contractorNip,
    templateId,
    documentType,
    { isKsef }
  );

  for (const bm of applicableBookmarks) {
    const id = `bm_${bm.id.replace(/[^A-Za-z0-9_-]/g, '_')}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);
    candidates.push({
      id,
      kind: 'BOOKMARK',
      name: bm.name,
      description: bm.summary || bm.searchPrompt,
      commandTriggers: bm.commandTriggers,
      searchPrompt: bm.searchPrompt,
      regions: bm.defaultRegions,
      bookmarkId: bm.id,
      scope: bm.scope,
    });
  }

  const tpl = input.template;
  if (tpl) {
    const customRules = tpl.extractionRules?.customMetadataRules ?? [];
    for (const rule of customRules) {
      if (!rule.regionHint || rule.regionHint.length !== 4) continue;
      const ruleText = normalizePolish(`${rule.label} ${rule.fieldKey} ${rule.verbalInstruction}`);
      if (isKsef && (ruleText.includes('podpis') || ruleText.includes('paraf'))) {
        continue;
      }
      const id = `rule_${rule.fieldKey.replace(/[^A-Za-z0-9_-]/g, '_')}`;
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      candidates.push({
        id,
        kind: 'TEMPLATE_CUSTOM_RULE',
        name: rule.label || rule.fieldKey,
        description: rule.verbalInstruction,
        commandTriggers: [rule.label, rule.fieldKey].filter(Boolean),
        searchPrompt: rule.verbalInstruction,
        regions: [{ label: rule.label || rule.fieldKey, bbox: rule.regionHint }],
      });
    }

    const blueprint = tpl.extractionRules?.layoutBlueprint;
    if (blueprint?.summaryRegionHint && blueprint.summaryRegionHint.length === 4) {
      candidates.push({
        id: 'zone_summary_vat',
        kind: 'SCHEMA_ZONE',
        name: 'Podsumowanie finansowe i VAT',
        description:
          'Blok podsumowania dokumentu z kwotami Razem Netto, VAT, Brutto i stawkami VAT.',
        commandTriggers: ['podsumowanie', 'razem brutto', 'suma vat', 'tabela vat', 'kwota koncowa'],
        searchPrompt: 'Znajdź blok podsumowania dokumentu z sumami Netto, VAT i Brutto.',
        regions: [{ label: 'Podsumowanie i VAT', bbox: blueprint.summaryRegionHint }],
      });
    }
    if (blueprint?.tableRegionHint && blueprint.tableRegionHint.length === 4) {
      candidates.push({
        id: 'zone_items_table',
        kind: 'SCHEMA_ZONE',
        name: 'Tabela pozycji towarowych',
        description: 'Główna tabela z listą pozycji, ilościami, cenami i wartościami.',
        commandTriggers: ['tabela pozycji', 'lista towarow', 'pozycje na dokumencie'],
        searchPrompt: 'Znajdź główną tabelę pozycji towarowych na dokumencie.',
        regions: [{ label: 'Tabela pozycji', bbox: blueprint.tableRegionHint }],
      });
    }

    const titleBbox = tpl.extractionRules?.classificationProfile?.titleBbox;
    if (titleBbox && titleBbox.length === 4) {
      candidates.push({
        id: 'zone_header_title',
        kind: 'SCHEMA_ZONE',
        name: 'Nagłówek i numer dokumentu',
        description: 'Górna strefa z tytułem dokumentu, numerem WZ/FV i datą wystawienia.',
        commandTriggers: ['naglowek', 'tytul dokumentu', 'numer dokumentu', 'data wystawienia'],
        searchPrompt: 'Znajdź nagłówek, tytuł i numer dokumentu.',
        regions: [{ label: 'Nagłówek i numer', bbox: titleBbox }],
      });
    }
  }

  return candidates;
}

/**
 * Formats a VisualCommandBookmark into a clean Polish JSON preview object
 * (matching the Boss Purchase Rules & Contractor Template JSON aesthetic).
 */
export function formatBookmarkAsJsonSpec(bookmark: VisualCommandBookmark) {
  return {
    id: bookmark.id,
    nazwaZakladki: bookmark.name,
    zasieg: bookmark.scope === 'SUPPLIER' ? 'DOSTAWCA_SCHEMAT' : 'GLOBALNA',
    ...(bookmark.documentType ? { typDokumentu: bookmark.documentType } : {}),
    ...(bookmark.contractorNip ? { nipDostawcy: bookmark.contractorNip } : {}),
    streszczenie: bookmark.summary,
    poleceniaWyzwalajace: bookmark.commandTriggers,
    instrukcjaSkanuFlashLite: bookmark.searchPrompt,
    zapisaneWycinkiCut: bookmark.defaultRegions.map((r, idx) => ({
      nr: idx + 1,
      etykieta: r.label,
      bbox: r.bbox,
    })),
    ...(bookmark.customRule
      ? {
          regulaWzorcaJson: {
            klucz: bookmark.customRule.fieldKey,
            typ: bookmark.customRule.dataType,
            instrukcja: bookmark.customRule.verbalInstruction,
          },
        }
      : {}),
  };
}

export function sanitizeBboxArray(raw: unknown): BoundingBox | undefined {
  if (!Array.isArray(raw) || raw.length !== 4) return undefined;
  const nums = raw.map((v) => Number(v));
  if (nums.some((n) => !Number.isFinite(n))) return undefined;
  const [ymin, xmin, ymax, xmax] = nums.map((n) => Math.max(0, Math.min(1000, Math.round(n))));
  if (ymax <= ymin || xmax <= xmin) return undefined;
  return [ymin, xmin, ymax, xmax];
}
