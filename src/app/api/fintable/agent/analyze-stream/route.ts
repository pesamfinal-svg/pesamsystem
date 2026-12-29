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
import type {
  AgentTraceStep,
  ConstructionSite,
  ContractorTemplate,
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
                allowContextSpecialistHandoff: Boolean(body.imageBase64),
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

          writeEvent({ type: 'result', data: result });
        } catch (innerErr) {
          if (innerErr instanceof ContextSpecialistHandoffSignal && body.imageBase64) {
            const tSpec = Date.now();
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
              let safeId = sanitizeId(ctxRes.record.meta.documentId);
              let mergedDuplicate: ContextDocumentRecord | null = null;
              try {
                const existingSnap = await adminDb
                  .collection(CONTEXT_DOCUMENTS_COLLECTION)
                  .limit(100)
                  .get();
                const existingDocs = existingSnap.docs.map(
                  (d) => d.data() as ContextDocumentRecord
                );
                mergedDuplicate = findDuplicateContextDocument(ctxRes.record, existingDocs);
                if (mergedDuplicate) {
                  safeId = sanitizeId(mergedDuplicate.meta.documentId);
                }
              } catch {
                // fail-soft deduplication
              }

              const baseBlanks = normalizeContractBlankFields(ctxRes.record);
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
                ...ctxRes.record,
                meta: {
                  ...ctxRes.record.meta,
                  documentId: safeId,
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
                /do\s+uzup|brak-nr|\.\.\./i.test(ctxRes.record.dokument.numer)
                  ? {
                      dokument: {
                        ...ctxRes.record.dokument,
                        numer: mergedDuplicate.dokument.numer,
                      },
                    }
                  : {}),
                ...(mergedDuplicate && mergedDuplicate.budowa.przypisanaBudowa && !ctxRes.record.budowa.przypisanaBudowa
                  ? { budowa: mergedDuplicate.budowa }
                  : {}),
                ...(mergedDuplicate?.protocolPolicy ? { protocolPolicy: mergedDuplicate.protocolPolicy } : {}),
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
