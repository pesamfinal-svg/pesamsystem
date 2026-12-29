import { adminDb } from '@/lib/firebase/admin';
import {
  CONTEXT_DOCUMENTS_COLLECTION,
  findDuplicateContextDocument,
  normalizeContractBlankFields,
  type ContextDocumentRecord,
} from '@/lib/fintable/contextDocumentTypes';
import {
  ContextSpecialistHandoffSignal,
  runFinancialDocumentAgent,
} from '@/lib/fintable/server/agentEngine';
import { runDoclingFinancialDocumentAgent } from '@/lib/fintable/server/doclingAgent';
import { formatGeminiErrorMessage } from '@/lib/fintable/server/apiHelpers';
import { runContextDocumentAgent } from '@/lib/fintable/server/contextDocumentAgent';
import { refreshSiteDossierInFirestore } from '@/lib/fintable/server/siteDossierServer';
import { AI_MODELS } from '@/lib/ai/ai-models.config';
import {
  GATEKEEPER_CONFIDENCE_THRESHOLD,
  drawerLabelPl,
  sanitizeDualDrawerAssignment,
} from '@/lib/fintable/gatekeeperEngine';
import {
  loadFreshGatekeeperCategoriesFromFirestore,
  runIngestGatekeeper,
  runSiteKnowledgeExtractor,
} from '@/lib/fintable/server/gatekeeperServer';
import type {
  AgentTraceStep,
  ConstructionSite,
  ContractorTemplate,
  DocumentGatekeeperClassification,
  GatekeeperCategoryRecord,
  GatekeeperResolutionOverride,
  GatekeeperSecondaryAssignment,
  OperatorProfile,
  ProductCategoryMemoryEntry,
} from '@/lib/fintable/types';

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefinedDeep(v);
      }
    }
    return out as T;
  }
  return value;
}

async function loadFreshTemplatesFromFirestore(): Promise<ContractorTemplate[]> {
  try {
    const snap = await adminDb.collection('contractorTemplates').limit(200).get();
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const rules = (data.extractionRules || {}) as Record<string, unknown>;
      const clsProfile = rules.classificationProfile as { documentType?: string } | undefined;
      return {
        id: d.id,
        ownerId: typeof data.ownerId === 'string' ? data.ownerId : undefined,
        contractorNip: String(data.contractorNip ?? ''),
        contractorName: String(data.contractorName ?? ''),
        documentType:
          clsProfile?.documentType === 'FAKTURA_ZALICZKOWA'
            ? 'FAKTURA_ZALICZKOWA'
            : ((data.documentType as ContractorTemplate['documentType']) || 'FAKTURA_VAT'),
        templateName: String(data.templateName ?? ''),
        verbalDescription: String(data.verbalDescription ?? ''),
        mathMode: (data.mathMode as ContractorTemplate['mathMode']) || 'NETTO_DRIVEN',
        vatAggregationMode:
          (data.vatAggregationMode as ContractorTemplate['vatAggregationMode']) || 'PER_BUCKET',
        columns: Array.isArray(data.columns)
          ? (data.columns as ContractorTemplate['columns'])
          : [],
        mathProfile:
          (rules.mathProfile as ContractorTemplate['mathProfile']) ??
          (data.mathProfile as ContractorTemplate['mathProfile']) ??
          undefined,
        extractionRules: {
          headerKeywords: Array.isArray(rules.headerKeywords)
            ? rules.headerKeywords.map(String)
            : [],
          unitMultipliers:
            rules.unitMultipliers && typeof rules.unitMultipliers === 'object'
              ? (rules.unitMultipliers as Record<string, number>)
              : {},
          priceBasisPerUnit:
            (rules.priceBasisPerUnit as ContractorTemplate['extractionRules']['priceBasisPerUnit']) ||
            'PER_STATED_UNIT',
          discountHandling:
            (rules.discountHandling as ContractorTemplate['extractionRules']['discountHandling']) ||
            'NONE',
          currencyDefault: String(rules.currencyDefault ?? 'PLN'),
          summaryKeywords: Array.isArray(rules.summaryKeywords)
            ? rules.summaryKeywords.map(String)
            : [],
          ...(rules.layoutBlueprint
            ? {
                layoutBlueprint:
                  rules.layoutBlueprint as ContractorTemplate['extractionRules']['layoutBlueprint'],
              }
            : {}),
          ...(Array.isArray(rules.customMetadataRules)
            ? {
                customMetadataRules:
                  rules.customMetadataRules as ContractorTemplate['extractionRules']['customMetadataRules'],
              }
            : {}),
          ...(rules.classificationProfile
            ? {
                classificationProfile:
                  rules.classificationProfile as ContractorTemplate['extractionRules']['classificationProfile'],
              }
            : {}),
          ...(rules.versioning
            ? {
                versioning:
                  rules.versioning as ContractorTemplate['extractionRules']['versioning'],
              }
            : {}),
        },
        sampleCount: Number(data.sampleCount ?? 1),
        source: 'firestore',
      };
    });
  } catch (err) {
    console.warn('[/api/fintable/agent/analyze-stream] Firestore templates fallback:', err);
    return [];
  }
}

function mergeClientAndCloudTemplates(
  clientTemplates: ContractorTemplate[],
  cloudTemplates: ContractorTemplate[]
): ContractorTemplate[] {
  const byId = new Map<string, ContractorTemplate>();
  for (const tpl of clientTemplates) {
    if (tpl?.id) byId.set(tpl.id, tpl);
  }
  // Świeże wzorce z Firestore mają zawsze wyższy priorytet niż cache przeglądarki
  for (const cloudTpl of cloudTemplates) {
    if (cloudTpl?.id) byId.set(cloudTpl.id, cloudTpl);
  }
  return Array.from(byId.values());
}

export const maxDuration = 600;

export async function POST(req: Request) {
  const body = (await req.json()) as {
    imageBase64?: string;
    mimeType?: string;
    fileName?: string;
    preselectedSiteId?: string;
    localAssetPath?: string;
    knownTemplates?: ContractorTemplate[];
    constructionSites?: ConstructionSite[];
    strategy?: 'economical' | 'precise';
    ocrEngine?: 'standard' | 'docling' | 'document_ai';
    uploadedBy?: OperatorProfile;
    productCategoryMemory?: ProductCategoryMemoryEntry[];
    gatekeeperOverride?: GatekeeperResolutionOverride;
  };

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const tStart = Date.now();
      const writeEvent = (payload: unknown) => {
        try {
          controller.enqueue(encoder.encode(`${JSON.stringify(payload)}\n`));
        } catch {
          // stream closed
        }
      };

      const heartbeat = setInterval(() => {
        writeEvent({ type: 'ping', ts: Date.now() });
      }, 15_000);

      try {
        const clientTemplates = Array.isArray(body.knownTemplates) ? body.knownTemplates : [];
        const cloudTemplates = await loadFreshTemplatesFromFirestore();
        const freshTemplates = mergeClientAndCloudTemplates(clientTemplates, cloudTemplates);
        const sitesList = Array.isArray(body.constructionSites) ? body.constructionSites : [];
        const preselectedSite = body.preselectedSiteId
          ? sitesList.find((s) => s.id === body.preselectedSiteId) ?? null
          : null;

        const useDocAi = body.ocrEngine === 'docling' || body.ocrEngine === 'document_ai';
        const gatekeeperCategories = await loadFreshGatekeeperCategoriesFromFirestore();
        const catById = new Map<string, GatekeeperCategoryRecord>(
          gatekeeperCategories.map((c) => [c.id, c])
        );

        let resolvedClassification: DocumentGatekeeperClassification | null = null;
        let gatekeeperTraceStep: AgentTraceStep | null = null;

        const saveContextDocumentHelper = async (
          ctxRec: ContextDocumentRecord,
          classification: DocumentGatekeeperClassification | null
        ): Promise<ContextDocumentRecord> => {
          let safeId = sanitizeId(ctxRec.meta.documentId);
          let mergedDuplicate: ContextDocumentRecord | null = null;
          try {
            const existingSnap = await adminDb
              .collection(CONTEXT_DOCUMENTS_COLLECTION)
              .limit(100)
              .get();
            const existingDocs = existingSnap.docs.map((d) => d.data() as ContextDocumentRecord);
            mergedDuplicate = findDuplicateContextDocument(ctxRec, existingDocs);
            if (mergedDuplicate) {
              safeId = sanitizeId(mergedDuplicate.meta.documentId);
            }
          } catch {
            // fail-soft deduplication
          }

          const baseBlanks = normalizeContractBlankFields(ctxRec);
          const mergedBlanks = mergedDuplicate
            ? (() => {
                const prevBlanks = normalizeContractBlankFields(mergedDuplicate);
                const prevById = new Map(prevBlanks.map((b) => [b.id, b]));
                return baseBlanks.map((b) => {
                  const prev = prevById.get(b.id);
                  if (prev?.value && (!b.value || !b.value.trim())) {
                    return { ...b, value: prev.value };
                  }
                  return b;
                });
              })()
            : baseBlanks;

          const cleanRecord: ContextDocumentRecord = stripUndefinedDeep({
            ...ctxRec,
            meta: {
              ...ctxRec.meta,
              documentId: safeId,
              ...(classification ? { klasyfikacjaBramkarza: classification } : {}),
              ...(mergedDuplicate
                ? {
                    updatedExistingDuplicate: true,
                    duplicateOfDocumentId: mergedDuplicate.meta.documentId,
                  }
                : {}),
            },
            ...(mergedDuplicate &&
            mergedDuplicate.dokument.numer &&
            !/do\s+uzup|brak-nr|\.\.\./i.test(mergedDuplicate.dokument.numer) &&
            /do\s+uzup|brak-nr|\.\.\./i.test(ctxRec.dokument.numer)
              ? {
                  dokument: {
                    ...ctxRec.dokument,
                    numer: mergedDuplicate.dokument.numer,
                  },
                }
              : {}),
            ...(mergedDuplicate &&
            mergedDuplicate.budowa.przypisanaBudowa &&
            !ctxRec.budowa.przypisanaBudowa
              ? { budowa: mergedDuplicate.budowa }
              : {}),
            ...(mergedDuplicate?.protocolPolicy
              ? { protocolPolicy: mergedDuplicate.protocolPolicy }
              : {}),
            ...(mergedBlanks.length > 0 ? { polaWykropkowane: mergedBlanks } : {}),
          });

          await adminDb
            .collection(CONTEXT_DOCUMENTS_COLLECTION)
            .doc(safeId)
            .set(cleanRecord, { merge: true })
            .catch((dbErr) =>
              console.warn('[/api/fintable/agent/analyze-stream] context save warning:', dbErr)
            );

          const contractSite = String(cleanRecord.budowa?.przypisanaBudowa || '').trim();
          if (contractSite && contractSite !== 'Nieprzypisana') {
            await refreshSiteDossierInFirestore(contractSite).catch(() => {});
          }
          return cleanRecord;
        };

        const runSecondaryDrawerIfPresent = async (
          classification: DocumentGatekeeperClassification
        ): Promise<void> => {
          const sec = classification.secondaryAssignment;
          if (!sec || !body.imageBase64) return;
          const secCat = catById.get(sec.categoryId);
          if (!secCat) return;
          try {
            if (sec.drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS') {
              const secCtx = await runContextDocumentAgent({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType || 'image/png',
                fileName: body.fileName,
                actorName: body.uploadedBy?.name || 'Biuro',
                constructionSites: sitesList,
                preselectedSite,
              });
              if (!secCtx.rerouteToFinancialAgent) {
                await saveContextDocumentHelper(secCtx.record, {
                  ...classification,
                  categoryId: sec.categoryId,
                  categoryLabel: sec.categoryLabel,
                  drawer: sec.drawer,
                  mappedContextDocType: sec.mappedContextDocType,
                  confidence: sec.confidence,
                  rationalePl: sec.rationalePl,
                  secondaryAssignment: null,
                });
              }
            } else if (sec.drawer === 'DRAWER_3_SITE_KNOWLEDGE') {
              await runSiteKnowledgeExtractor({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType || 'image/png',
                fileName: body.fileName,
                category: secCat,
                classification: {
                  ...classification,
                  categoryId: sec.categoryId,
                  categoryLabel: sec.categoryLabel,
                  drawer: sec.drawer,
                  mappedDossierTaxonomyKey: sec.mappedDossierTaxonomyKey,
                  confidence: sec.confidence,
                  rationalePl: sec.rationalePl,
                  secondaryAssignment: null,
                },
                constructionSites: sitesList,
                preselectedSite,
                actorName: body.uploadedBy?.name || 'Biuro',
              });
            }
          } catch (secErr) {
            console.warn('[/api/fintable/agent/analyze-stream] secondary drawer warning:', secErr);
          }
        };

        // =================================================================
        // WSPÓLNY KROK 0: Bramkarz Wejściowy (`gemini-3.5-flash`)
        // Działa identycznie dla Document AI i Standard, zanim ruszy OCR!
        // =================================================================
        if (body.imageBase64) {
          if (body.gatekeeperOverride) {
            const ov = body.gatekeeperOverride;
            const pCat =
              catById.get(ov.primaryCategoryId) ??
              catById.get('sys_rezerwacja_towaru') ??
              gatekeeperCategories[0];
            const sCat = ov.secondaryCategoryId ? catById.get(ov.secondaryCategoryId) ?? null : null;
            const primaryAssign: GatekeeperSecondaryAssignment = {
              categoryId: pCat.id,
              categoryLabel: pCat.label,
              drawer: pCat.drawer,
              ...(pCat.mappedSystemDocType ? { mappedSystemDocType: pCat.mappedSystemDocType } : {}),
              ...(pCat.mappedContextDocType
                ? { mappedContextDocType: pCat.mappedContextDocType }
                : {}),
              ...(pCat.mappedDossierTaxonomyKey
                ? { mappedDossierTaxonomyKey: pCat.mappedDossierTaxonomyKey }
                : {}),
              confidence: Math.max(0, Math.min(100, Math.round(ov.confidence ?? 100))),
              rationalePl:
                ov.rationalePl?.trim() ||
                `Potwierdzono ręcznie przez operatora jako ${pCat.label}.`,
            };
            const secCandidate: GatekeeperSecondaryAssignment | null = sCat
              ? {
                  categoryId: sCat.id,
                  categoryLabel: sCat.label,
                  drawer: sCat.drawer,
                  ...(sCat.mappedSystemDocType
                    ? { mappedSystemDocType: sCat.mappedSystemDocType }
                    : {}),
                  ...(sCat.mappedContextDocType
                    ? { mappedContextDocType: sCat.mappedContextDocType }
                    : {}),
                  ...(sCat.mappedDossierTaxonomyKey
                    ? { mappedDossierTaxonomyKey: sCat.mappedDossierTaxonomyKey }
                    : {}),
                  confidence: 100,
                  rationalePl: `Drugie przypisanie potwierdzone przez operatora (${sCat.label}).`,
                }
              : null;
            const sanitizedOv = sanitizeDualDrawerAssignment({
              primary: primaryAssign,
              secondary: secCandidate,
              threshold: 0,
            });
            resolvedClassification = {
              gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
              rawTitleFromDoc: ov.rawTitleFromDoc || body.fileName || pCat.label,
              categoryId: sanitizedOv.primary.categoryId,
              categoryLabel: sanitizedOv.primary.categoryLabel,
              drawer: sanitizedOv.primary.drawer,
              ...(sanitizedOv.primary.mappedSystemDocType
                ? { mappedSystemDocType: sanitizedOv.primary.mappedSystemDocType }
                : {}),
              ...(sanitizedOv.primary.mappedContextDocType
                ? { mappedContextDocType: sanitizedOv.primary.mappedContextDocType }
                : {}),
              ...(sanitizedOv.primary.mappedDossierTaxonomyKey
                ? { mappedDossierTaxonomyKey: sanitizedOv.primary.mappedDossierTaxonomyKey }
                : {}),
              confidence: sanitizedOv.primary.confidence,
              rationalePl: sanitizedOv.primary.rationalePl,
              decidedBy: ov.decidedBy || 'HUMAN_CONFIRMED',
              secondaryAssignment: sanitizedOv.secondary,
            };
            gatekeeperTraceStep = {
              stepNo: 1,
              skillName: 'Bramkarz Wejściowy (Krok 0 · decyzja Biura)',
              toolName: 'run_ingest_gatekeeper',
              modelUsed: 'human-confirmed',
              durationMs: 1,
              inputSummary: body.fileName || 'dokument',
              outputSummary: `${resolvedClassification.categoryLabel} (${drawerLabelPl(resolvedClassification.drawer)})${resolvedClassification.secondaryAssignment ? ` + ${resolvedClassification.secondaryAssignment.categoryLabel}` : ''}`,
              status: 'success',
            };
          } else {
            writeEvent({
              type: 'progress',
              nodeId: 'module0_router',
              status: 'active',
              detail: 'Bramkarz Wejściowy (Krok 0): całościowa ocena kontekstu dokumentu...',
              engine: AI_MODELS.VISION_PRIMARY,
              timestampMs: Date.now() - tStart,
            });
            try {
              const gkRes = await runIngestGatekeeper({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType || 'image/jpeg',
                fileName: body.fileName,
                categories: gatekeeperCategories,
              });
              resolvedClassification = gkRes.classification;
              gatekeeperTraceStep = {
                stepNo: 1,
                skillName: 'Bramkarz Wejściowy (Krok 0 · 3 szuflady)',
                toolName: 'run_ingest_gatekeeper',
                modelUsed: gkRes.modelUsed,
                durationMs: gkRes.durationMs,
                inputSummary: `„${gkRes.classification.rawTitleFromDoc}” · ${gatekeeperCategories.length} kategorii`,
                outputSummary: `${gkRes.classification.categoryLabel} (${gkRes.classification.confidence}%)${gkRes.classification.secondaryAssignment ? ` + ${gkRes.classification.secondaryAssignment.categoryLabel}` : ''}`,
                status:
                  gkRes.classification.confidence >= GATEKEEPER_CONFIDENCE_THRESHOLD
                    ? 'success'
                    : 'warning',
              };

              if (gkRes.needsHumanDecision && gkRes.decisionPayload) {
                writeEvent({
                  type: 'progress',
                  nodeId: 'module0_router',
                  status: 'warning',
                  detail:
                    gkRes.decisionPayload.reason === 'DUAL_DRAWER_PROPOSAL'
                      ? `Wykryto dokument podwójny: ${gkRes.classification.categoryLabel} + ${gkRes.decisionPayload.secondaryMatch?.categoryLabel}`
                      : `Niska pewność (${gkRes.classification.confidence}%) — czekam na decyzję Biura`,
                  engine: gkRes.modelUsed,
                  durationMs: gkRes.durationMs,
                  timestampMs: Date.now() - tStart,
                });
                writeEvent({
                  type: 'gatekeeper_decision_required',
                  decisionPayload: gkRes.decisionPayload,
                  trace: [gatekeeperTraceStep],
                  totalDurationMs: Math.max(1, Date.now() - tStart),
                });
                return;
              }
            } catch (gkErr) {
              console.warn('[/api/fintable/agent/analyze-stream] Gatekeeper fallback:', gkErr);
            }
          }

          if (resolvedClassification) {
            writeEvent({
              type: 'progress',
              nodeId: 'module0_router',
              status: 'done',
              detail: `Bramkarz: ${resolvedClassification.categoryLabel} (${resolvedClassification.confidence}%)`,
              engine: gatekeeperTraceStep?.modelUsed || AI_MODELS.VISION_PRIMARY,
              durationMs: gatekeeperTraceStep?.durationMs ?? 1,
              timestampMs: Date.now() - tStart,
            });
          }

          // GAŁĄŹ SZUFLADA 3: Teczka Wiedzy Budowy / Negocjacje (omija Google Layout Parsera!)
          if (resolvedClassification?.drawer === 'DRAWER_3_SITE_KNOWLEDGE') {
            const tSiteKnow = Date.now();
            const cat =
              catById.get(resolvedClassification.categoryId) ??
              gatekeeperCategories.find((c) => c.drawer === 'DRAWER_3_SITE_KNOWLEDGE')!;
            writeEvent({
              type: 'progress',
              nodeId: 'fast_path_flash',
              status: 'skipped',
              detail: 'Szuflada 3 (Teczka Wiedzy Budowy) — pominięto OCR kosztowy',
              branchTaken: 'module1_heavy',
              timestampMs: Date.now() - tStart,
            });
            writeEvent({
              type: 'progress',
              nodeId: 'module1_heavy',
              status: 'active',
              detail: `Ekstraktor Szuflady 3: zapisuję „${cat.label}” do Teczki Budowy...`,
              engine: AI_MODELS.VISION_PRIMARY,
              branchTaken: 'module1_heavy',
              timestampMs: Date.now() - tStart,
            });
            const extracted = await runSiteKnowledgeExtractor({
              imageBase64: body.imageBase64,
              mimeType: body.mimeType || 'image/jpeg',
              fileName: body.fileName,
              category: cat,
              classification: resolvedClassification,
              constructionSites: sitesList,
              preselectedSite,
              actorName: body.uploadedBy?.name || 'Biuro',
            });
            await runSecondaryDrawerIfPresent(resolvedClassification);
            const extractMs = Math.max(1, Date.now() - tSiteKnow);
            writeEvent({
              type: 'progress',
              nodeId: 'module1_heavy',
              status: 'done',
              detail: `Zapisano fiszkę wiedzy (${extracted.siteName} → ${cat.label})`,
              engine: extracted.modelUsed,
              branchTaken: 'module1_heavy',
              durationMs: extractMs,
              timestampMs: Date.now() - tStart,
            });
            writeEvent({
              type: 'progress',
              nodeId: 'module2_json',
              status: 'done',
              detail: `Teczka Budowy ${extracted.siteName} · ksiegujJakoKoszt: false`,
              engine: '0 zł AI',
              durationMs: 1,
              timestampMs: Date.now() - tStart,
            });
            const knowTrace: AgentTraceStep = {
              stepNo: gatekeeperTraceStep ? 2 : 1,
              skillName: `Ekstraktor Szuflady 3 (${cat.label})`,
              toolName: 'run_site_knowledge_extractor',
              modelUsed: extracted.modelUsed,
              durationMs: extractMs,
              inputSummary: `${body.fileName || resolvedClassification.rawTitleFromDoc}`,
              outputSummary: `Zapisano do Teczki Budowy „${extracted.siteName}” (sekcja: ${extracted.taxonomyKey}, ksiegujJakoKoszt: false)`,
              status: 'success',
            };
            writeEvent({
              type: 'site_knowledge_result',
              siteName: extracted.siteName,
              taxonomyKey: extracted.taxonomyKey,
              categoryLabel: cat.label,
              entry: extracted.entry,
              classification: resolvedClassification,
              trace: [...(gatekeeperTraceStep ? [gatekeeperTraceStep] : []), knowTrace],
              totalDurationMs: Math.max(1, Date.now() - tStart),
            });
            return;
          }

          // GAŁĄŹ SZUFLADA 2: Umowy / Aneksy / Protokoły (omija Google Layout Parsera!)
          if (resolvedClassification?.drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS') {
            const tSpec = Date.now();
            writeEvent({
              type: 'progress',
              nodeId: 'fast_path_flash',
              status: 'skipped',
              detail: 'Szuflada 2 (Umowy i Protokoły) — pominięto Layout Parser',
              branchTaken: 'module1_heavy',
              timestampMs: Date.now() - tStart,
            });
            writeEvent({
              type: 'progress',
              nodeId: 'module1_heavy',
              status: 'active',
              detail:
                'Przełączono na Specjalistę ds. Umów i Protokołów — analizuję paragrafy, etapy, obmiary i warunki rozliczenia...',
              engine: 'context-document-specialist',
              branchTaken: 'module1_heavy',
              timestampMs: Date.now() - tStart,
            });
            const ctxRes = await runContextDocumentAgent({
              imageBase64: body.imageBase64,
              mimeType: body.mimeType || 'image/png',
              fileName: body.fileName,
              actorName: body.uploadedBy?.name || 'Biuro',
              constructionSites: sitesList,
              preselectedSite,
            });
            if (!ctxRes.rerouteToFinancialAgent) {
              const cleanRecord = await saveContextDocumentHelper(
                ctxRes.record,
                resolvedClassification
              );
              await runSecondaryDrawerIfPresent(resolvedClassification);
              const specDurationMs = Math.max(1, Date.now() - tSpec);
              writeEvent({
                type: 'progress',
                nodeId: 'module1_heavy',
                status: 'done',
                detail: `Specjalista ds. Umów ułożył dokument: ${cleanRecord.dokument.typ} (${cleanRecord.warunkiFinansowe.modelRozliczenia})`,
                engine: cleanRecord.meta.modelUsed,
                durationMs: specDurationMs,
                timestampMs: Date.now() - tStart,
              });
              writeEvent({
                type: 'progress',
                nodeId: 'module2_json',
                status: 'done',
                detail: `Zapisano kontrakt (${cleanRecord.tabelaPozycjiUmownych.length} etapów/poz. · ksiegujJakoKoszt: false)`,
                engine: '0 zł AI',
                durationMs: 1,
                timestampMs: Date.now() - tStart,
              });
              const specialistTrace: AgentTraceStep = {
                stepNo: gatekeeperTraceStep ? 2 : 1,
                skillName: 'Specjalista ds. Umów, Aneksów i Protokołów Odbioru',
                toolName: 'run_context_document_agent',
                modelUsed: cleanRecord.meta.modelUsed,
                durationMs: specDurationMs,
                inputSummary: `Bramkarz: ${resolvedClassification.categoryLabel} (${resolvedClassification.confidence}%)`,
                outputSummary: `${cleanRecord.dokument.typ} ${cleanRecord.dokument.numer} · Wykonawca: ${cleanRecord.dostawca.nazwa} · Model: ${cleanRecord.warunkiFinansowe.modelRozliczenia}`,
                status: 'success',
              };
              writeEvent({
                type: 'context_document_result',
                record: cleanRecord,
                trace: [...(gatekeeperTraceStep ? [gatekeeperTraceStep] : []), specialistTrace],
                totalDurationMs: Math.max(1, Date.now() - tStart),
              });
              return;
            }
          }
        }

        // GAŁĄŹ SZUFLADA 1: Rozliczenia i Koszty (Document AI lub Standard)
        const allowHandoffToContract =
          Boolean(body.imageBase64) && !body.gatekeeperOverride;
        try {
          let result;
          let fellBackFromDocAiError = false;

          if (useDocAi) {
            try {
              result = await runDoclingFinancialDocumentAgent({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType,
                fileName: body.fileName,
                knownTemplates: freshTemplates,
                constructionSites: sitesList,
                preselectedSiteId: preselectedSite?.id,
                strategy: body.strategy,
                uploadedBy: body.uploadedBy,
                productCategoryMemory: Array.isArray(body.productCategoryMemory)
                  ? body.productCategoryMemory
                  : [],
                allowContextSpecialistHandoff: allowHandoffToContract,
                onProgress: (progressEvent) => {
                  writeEvent(progressEvent);
                },
              });
            } catch (docAiErr) {
              if (docAiErr instanceof ContextSpecialistHandoffSignal || !body.imageBase64) {
                throw docAiErr;
              }
              fellBackFromDocAiError = true;
              const errMsg = docAiErr instanceof Error ? docAiErr.message : String(docAiErr);
              writeEvent({
                type: 'progress',
                nodeId: 'module1_heavy',
                status: 'active',
                detail: `Document AI zgłosił błąd (${errMsg.slice(0, 90)}) — automatyczne przełączenie na silnik Standard...`,
                engine: 'standard-cross-engine-cb',
                branchTaken: 'module1_heavy',
                circuitBreakerEscalated: true,
                timestampMs: Date.now() - tStart,
              });
              result = await runFinancialDocumentAgent({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType,
                localAssetPath: body.localAssetPath,
                knownTemplates: freshTemplates,
                constructionSites: sitesList,
                strategy: body.strategy,
                uploadedBy: body.uploadedBy,
                productCategoryMemory: Array.isArray(body.productCategoryMemory)
                  ? body.productCategoryMemory
                  : [],
                allowContextSpecialistHandoff: Boolean(body.imageBase64),
                onProgress: (progressEvent) => {
                  writeEvent(progressEvent);
                },
              });
              const fallbackTraceStep: AgentTraceStep = {
                stepNo: 1,
                skillName: 'Cross-Engine Circuit Breaker (błąd Document AI → Standard)',
                toolName: 'cross_engine_standard_fallback',
                modelUsed: result.modelStrategy,
                durationMs: Date.now() - tStart,
                inputSummary: `Błąd Document AI: ${errMsg.slice(0, 120)}`,
                outputSummary: `Standard przejął przetwarzanie: ${result.mathReport.documentStatus} (${result.document.lineItems.length} poz.)`,
                status: result.mathReport.isVerified ? 'success' : 'warning',
              };
              const mergedTrace: AgentTraceStep[] = [
                fallbackTraceStep,
                ...result.trace.map((s, idx) => ({ ...s, stepNo: idx + 2 })),
              ];
              const combinedStrategy = `Document AI (błąd) → Standard · ${result.modelStrategy}`;
              if (result.incomingDocumentRecord) {
                result.incomingDocumentRecord.agentTrace = mergedTrace;
                result.incomingDocumentRecord.meta.modelStrategy = combinedStrategy;
                result.incomingDocumentRecord.meta.routingPath = 'ESCALATED_AFTER_CIRCUIT_BREAKER';
              }
              result = {
                ...result,
                trace: mergedTrace,
                modelStrategy: combinedStrategy,
                routingPath: 'ESCALATED_AFTER_CIRCUIT_BREAKER',
                totalDurationMs: Date.now() - tStart,
              };
            }
          } else {
            result = await runFinancialDocumentAgent({
              imageBase64: body.imageBase64,
              mimeType: body.mimeType,
              localAssetPath: body.localAssetPath,
              knownTemplates: freshTemplates,
              constructionSites: sitesList,
              strategy: body.strategy,
              uploadedBy: body.uploadedBy,
              productCategoryMemory: Array.isArray(body.productCategoryMemory)
                ? body.productCategoryMemory
                : [],
              allowContextSpecialistHandoff: Boolean(body.imageBase64),
              onProgress: (progressEvent) => {
                writeEvent(progressEvent);
              },
            });
          }

          // Cross-Engine Circuit Breaker (Document AI -> Standard):
          // Jeśli Document AI nie zweryfikował matematyki lub zwrócił 0 pozycji, wzywamy Standard
          // i pozwalamy deterministycznemu sędziemu big.js wybrać lepszy wynik.
          if (
            useDocAi &&
            !fellBackFromDocAiError &&
            body.imageBase64 &&
            (!result.mathReport.isVerified || result.document.lineItems.length === 0)
          ) {
            const crossStart = Date.now();
            writeEvent({
              type: 'progress',
              nodeId: 'module1_heavy',
              status: 'active',
              detail:
                'Cross-Engine Circuit Breaker: Document AI nie uzyskał 100% PASS — wzywam silnik Standard do weryfikacji wizualnej...',
              engine: 'standard-cross-engine-cb',
              branchTaken: 'module1_heavy',
              circuitBreakerEscalated: true,
              timestampMs: Date.now() - tStart,
            });
            try {
              const standardRes = await runFinancialDocumentAgent({
                imageBase64: body.imageBase64,
                mimeType: body.mimeType,
                localAssetPath: body.localAssetPath,
                knownTemplates: freshTemplates,
                constructionSites: sitesList,
                strategy: body.strategy,
                uploadedBy: body.uploadedBy,
                productCategoryMemory: Array.isArray(body.productCategoryMemory)
                  ? body.productCategoryMemory
                  : [],
                allowContextSpecialistHandoff: false,
                onProgress: (progressEvent) => {
                  writeEvent(progressEvent);
                },
              });

              const standardWins =
                standardRes.mathReport.isVerified ||
                standardRes.document.lineItems.length > result.document.lineItems.length ||
                (standardRes.document.lineItems.length > 0 &&
                  standardRes.mathReport.confidenceScore > result.mathReport.confidenceScore);

              const crossMs = Math.max(1, Date.now() - crossStart);
              if (standardWins) {
                const preservedDoclingMd = result.document.doclingMarkdown;
                const preservedLayoutJson = result.document.doclingLayoutJson;
                const crossTraceStep: AgentTraceStep = {
                  stepNo: 1,
                  skillName: 'Cross-Engine Circuit Breaker (Document AI → Standard)',
                  toolName: 'cross_engine_standard_fallback',
                  modelUsed: standardRes.modelStrategy,
                  durationMs: crossMs,
                  inputSummary: `Document AI: ${result.mathReport.documentStatus} (${result.document.lineItems.length} poz.)`,
                  outputSummary: `Standard wygrał w audycie big.js: ${standardRes.mathReport.documentStatus} (${standardRes.document.lineItems.length} poz.)`,
                  status: standardRes.mathReport.isVerified ? 'success' : 'warning',
                };
                const mergedTrace: AgentTraceStep[] = [
                  crossTraceStep,
                  ...standardRes.trace.map((s, idx) => ({ ...s, stepNo: idx + 2 })),
                ];
                if (preservedDoclingMd || preservedLayoutJson) {
                  standardRes.document = {
                    ...standardRes.document,
                    ...(preservedDoclingMd ? { doclingMarkdown: preservedDoclingMd } : {}),
                    ...(preservedLayoutJson ? { doclingLayoutJson: preservedLayoutJson } : {}),
                  };
                  if (standardRes.incomingDocumentRecord) {
                    standardRes.incomingDocumentRecord = {
                      ...standardRes.incomingDocumentRecord,
                      ...(preservedDoclingMd ? { doclingMarkdown: preservedDoclingMd } : {}),
                      ...(preservedLayoutJson ? { doclingLayoutJson: preservedLayoutJson } : {}),
                    };
                  }
                }
                const combinedStrategy = `Document AI → Standard (Cross-Engine CB) · ${standardRes.modelStrategy}`;
                if (standardRes.incomingDocumentRecord) {
                  standardRes.incomingDocumentRecord.agentTrace = mergedTrace;
                  standardRes.incomingDocumentRecord.meta.modelStrategy = combinedStrategy;
                  standardRes.incomingDocumentRecord.meta.routingPath =
                    'ESCALATED_AFTER_CIRCUIT_BREAKER';
                }
                result = {
                  ...standardRes,
                  trace: mergedTrace,
                  modelStrategy: combinedStrategy,
                  routingPath: 'ESCALATED_AFTER_CIRCUIT_BREAKER',
                  totalDurationMs: Date.now() - tStart,
                };
              } else {
                result.trace.push({
                  stepNo: result.trace.length + 1,
                  skillName: 'Cross-Engine Circuit Breaker (Document AI → Standard)',
                  toolName: 'cross_engine_standard_fallback',
                  modelUsed: standardRes.modelStrategy,
                  durationMs: crossMs,
                  inputSummary: `Druga opinia Standard dla ${result.mathReport.documentStatus}`,
                  outputSummary: `Standard potwierdził rozbieżność (${standardRes.mathReport.documentStatus}) — zachowano wynik Document AI`,
                  status: 'warning',
                });
                writeEvent({
                  type: 'progress',
                  nodeId: 'module1_heavy',
                  status: 'warning',
                  detail: 'Cross-Engine CB: Standard potwierdził rozbieżność na wydruku',
                  engine: standardRes.modelStrategy,
                  branchTaken: 'module1_heavy',
                  circuitBreakerEscalated: true,
                  durationMs: crossMs,
                  timestampMs: Date.now() - tStart,
                });
              }
            } catch (crossErr) {
              writeEvent({
                type: 'progress',
                nodeId: 'module1_heavy',
                status: 'warning',
                detail: `Cross-Engine CB (Standard) nie powiódł się: ${crossErr instanceof Error ? crossErr.message.slice(0, 80) : 'błąd'}`,
                engine: 'standard-cross-engine-cb',
                branchTaken: 'module1_heavy',
                circuitBreakerEscalated: true,
                durationMs: Math.max(1, Date.now() - crossStart),
                timestampMs: Date.now() - tStart,
              });
            }
          }

          if (resolvedClassification) {
            result.document = {
              ...result.document,
              gatekeeperClassification: resolvedClassification,
              ...(resolvedClassification.mappedSystemDocType &&
              result.document.documentType === 'INNY' &&
              resolvedClassification.mappedSystemDocType !== 'INNY'
                ? { documentType: resolvedClassification.mappedSystemDocType }
                : {}),
            };
            if (result.incomingDocumentRecord) {
              result.incomingDocumentRecord.meta.klasyfikacjaBramkarza = resolvedClassification;
              if (
                resolvedClassification.mappedSystemDocType &&
                result.incomingDocumentRecord.dokument.typ === 'INNY' &&
                resolvedClassification.mappedSystemDocType !== 'INNY'
              ) {
                result.incomingDocumentRecord.dokument.typ =
                  resolvedClassification.mappedSystemDocType;
              }
            }
            if (gatekeeperTraceStep) {
              const mergedWithGk = [
                gatekeeperTraceStep,
                ...result.trace.map((s, idx) => ({ ...s, stepNo: idx + 2 })),
              ];
              result = { ...result, trace: mergedWithGk };
              if (result.incomingDocumentRecord) {
                result.incomingDocumentRecord.agentTrace = mergedWithGk;
              }
            }
            await runSecondaryDrawerIfPresent(resolvedClassification);
          }

          writeEvent({ type: 'result', data: result });
        } catch (innerErr) {
          if (innerErr instanceof ContextSpecialistHandoffSignal && body.imageBase64) {
            const tSpec = Date.now();
            writeEvent({
              type: 'progress',
              nodeId: 'module0_router',
              status: 'done',
              detail: 'Przekierowano do Specjalisty ds. Umów i Protokołów',
              engine: 'context-handoff',
              branchTaken: 'module1_heavy',
              durationMs: Math.max(1, Date.now() - tStart),
              timestampMs: Date.now() - tStart,
            });
            writeEvent({
              type: 'progress',
              nodeId: 'module1_heavy',
              status: 'active',
              detail:
                'Przełączono na Specjalistę ds. Umów i Protokołów — analizuję paragrafy, etapy, obmiary i warunki rozliczenia...',
              engine: 'context-document-specialist',
              timestampMs: Date.now() - tStart,
            });

            const ctxRes = await runContextDocumentAgent({
              imageBase64: body.imageBase64,
              mimeType: body.mimeType || 'image/png',
              fileName: body.fileName,
              actorName: body.uploadedBy?.name || 'Biuro',
              constructionSites: sitesList,
              preselectedSite,
            });

            if (ctxRes.rerouteToFinancialAgent) {
              writeEvent({
                type: 'progress',
                nodeId: 'module1_heavy',
                status: 'active',
                detail: `Specjalista rozpoznał dokument księgowy (${ctxRes.suggestedFinancialDocType}) — powrót do silnika finansowego...`,
                engine: '0 zł AI',
                timestampMs: Date.now() - tStart,
              });
              const finFallback = useDocAi
                ? await runDoclingFinancialDocumentAgent({
                    imageBase64: body.imageBase64,
                    mimeType: body.mimeType,
                    fileName: body.fileName,
                    knownTemplates: freshTemplates,
                    constructionSites: sitesList,
                    preselectedSiteId: preselectedSite?.id,
                    strategy: body.strategy,
                    uploadedBy: body.uploadedBy,
                    productCategoryMemory: Array.isArray(body.productCategoryMemory)
                      ? body.productCategoryMemory
                      : [],
                    allowContextSpecialistHandoff: false,
                    onProgress: (progressEvent) => {
                      writeEvent(progressEvent);
                    },
                  })
                : await runFinancialDocumentAgent({
                    imageBase64: body.imageBase64,
                    mimeType: body.mimeType,
                    localAssetPath: body.localAssetPath,
                    knownTemplates: freshTemplates,
                    constructionSites: sitesList,
                    strategy: body.strategy,
                    uploadedBy: body.uploadedBy,
                    productCategoryMemory: Array.isArray(body.productCategoryMemory)
                      ? body.productCategoryMemory
                      : [],
                    allowContextSpecialistHandoff: false,
                    onProgress: (progressEvent) => {
                      writeEvent(progressEvent);
                    },
                  });
              writeEvent({ type: 'result', data: finFallback });
            } else {
              const cleanRecord = await saveContextDocumentHelper(
                ctxRes.record,
                resolvedClassification
              );

              const specDurationMs = Math.max(1, Date.now() - tSpec);
              writeEvent({
                type: 'progress',
                nodeId: 'module1_heavy',
                status: 'done',
                detail: `Specjalista ds. Umów ułożył dokument: ${cleanRecord.dokument.typ} (${cleanRecord.warunkiFinansowe.modelRozliczenia})`,
                engine: cleanRecord.meta.modelUsed,
                durationMs: specDurationMs,
                timestampMs: Date.now() - tStart,
              });
              writeEvent({
                type: 'progress',
                nodeId: 'module2_json',
                status: 'done',
                detail: `Zapisano kontrakt (${cleanRecord.tabelaPozycjiUmownych.length} etapów/poz. · ksiegujJakoKoszt: false)`,
                engine: '0 zł AI',
                durationMs: 1,
                timestampMs: Date.now() - tStart,
              });

              const specialistTrace: AgentTraceStep = {
                stepNo: innerErr.stage1Trace.length + 1,
                skillName: 'Specjalista ds. Umów, Aneksów i Protokołów Odbioru',
                toolName: 'run_context_document_agent',
                modelUsed: cleanRecord.meta.modelUsed,
                durationMs: specDurationMs,
                inputSummary: `${innerErr.reason} · ${body.fileName || body.mimeType || 'dokument'}`,
                outputSummary: `${cleanRecord.dokument.typ} ${cleanRecord.dokument.numer} · Wykonawca: ${cleanRecord.dostawca.nazwa} · Model: ${cleanRecord.warunkiFinansowe.modelRozliczenia} · Etapy/pozycje: ${cleanRecord.tabelaPozycjiUmownych.length}${(cleanRecord.polaDoUzupelnienia?.length ?? 0) > 0 ? ` · Do uzupełnienia: ${cleanRecord.polaDoUzupelnienia!.length}` : ''}`,
                status: 'success',
              };

              writeEvent({
                type: 'context_document_result',
                record: cleanRecord,
                trace: [...innerErr.stage1Trace, specialistTrace],
                totalDurationMs: Math.max(1, Date.now() - tStart),
              });
            }
          } else {
            throw innerErr;
          }
        }
      } catch (error) {
        console.error('[/api/fintable/agent/analyze-stream] Error:', error);
        writeEvent({
          type: 'error',
          error: formatGeminiErrorMessage(error, 'Błąd wykonania agenta AI.'),
        });
      } finally {
        clearInterval(heartbeat);
        try {
          controller.close();
        } catch {
          // already closed
        }
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'application/x-ndjson; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
