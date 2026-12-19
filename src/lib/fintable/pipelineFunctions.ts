// src/lib/fintable/pipelineFunctions.ts
//
// Bezpieczny rejestr i deterministyczny runner kompozytowych funkcji w Firestore (`os_pipeline_functions`).
// Model (`gemini-3.5-flash`) składa funkcję raz z zaufanych klocków narzędziowych;
// każde kolejne uruchomienie (w tym wywołanie innej zapisanej funkcji przez `CALL_SAVED_FUNCTION`)
// wykonuje się w 100% lokalnie za 0 zł AI — zero dowolnego kodu JS.

import {
  evaluateSiteAuditDeterministically,
  executeSiteDataRetriever,
  type SiteAuditEvaluationRule,
  type SiteAuditResult,
  type SiteRetrieverOutput,
  type SiteRetrieverQuerySpec,
} from './siteAuditSkills';
import type { BoundingBox, DocumentType, IncomingDocumentRecord } from './types';

export type PipelineToolId =
  | 'CROP_REGION_ADAPTIVE'
  | 'EXTRACT_SIGNATURE_SVG'
  | 'MATCH_EMPLOYEE_SIGNATURE'
  | 'RETRIEVE_SITE_DOCS'
  | 'EVALUATE_SITE_RULE'
  | 'CALL_SAVED_FUNCTION';

export interface PipelineStepSpec {
  stepId: string;
  tool: PipelineToolId;
  params: Record<string, unknown>;
}

export interface SavedPipelineFunction {
  id: string;
  name: string;
  summary: string;
  domain: 'LOUPE_VISUAL' | 'SITE_AUDIT' | 'COMPOSITE';
  commandTriggers: string[];
  contractorNip?: string;
  templateId?: string;
  documentType?: DocumentType;
  siteId?: string;
  steps: PipelineStepSpec[];
  runCount: number;
  lastRunAtIso?: string;
  lastOutcomeSummary?: string;
  createdAtIso: string;
  createdByModel?: string;
}

export interface PipelineExecutionContext {
  records?: IncomingDocumentRecord[];
  siteName?: string;
  regions?: Array<{ label: string; bbox: BoundingBox }>;
  inkPixels?: number;
  nowMs?: number;
}

export interface PipelineStepResult {
  stepId: string;
  tool: PipelineToolId;
  status: 'OK' | 'SKIPPED' | 'ERROR';
  summary: string;
}

export interface PipelineExecutionTrace {
  fnId: string;
  fnName: string;
  stepsExecuted: PipelineStepResult[];
  outputs: Record<string, unknown>;
  expandedRegions?: Array<{ label: string; bbox: BoundingBox }>;
  auditResult?: SiteAuditResult;
  fallbackRecommended?: 'VISION_RESCAN';
}

const VALID_TOOLS: ReadonlySet<string> = new Set([
  'CROP_REGION_ADAPTIVE',
  'EXTRACT_SIGNATURE_SVG',
  'MATCH_EMPLOYEE_SIGNATURE',
  'RETRIEVE_SITE_DOCS',
  'EVALUATE_SITE_RULE',
  'CALL_SAVED_FUNCTION',
]);

const VALID_DOMAINS: ReadonlySet<string> = new Set(['LOUPE_VISUAL', 'SITE_AUDIT', 'COMPOSITE']);

const MAX_PIPELINE_STEPS = 8;
const MAX_CALL_DEPTH = 3;

/**
 * Czysty helper (bez `pdfjs-dist`) rozszerzający bbox [ymin, xmin, ymax, xmax] (0..1000)
 * o adaptacyjny margines, z przycięciem do `[0..1000]`.
 */
export function expandBoundingBoxNormalized(
  bbox: BoundingBox,
  paddingFrac = 0.18
): BoundingBox {
  const safePad = Math.max(0, Math.min(0.35, paddingFrac));
  const [rawYmin, rawXmin, rawYmax, rawXmax] = bbox;
  const h = Math.max(10, rawYmax - rawYmin);
  const w = Math.max(10, rawXmax - rawXmin);
  const padY = Math.round(h * safePad);
  const padX = Math.round(w * safePad);
  return [
    Math.max(0, Math.round(rawYmin - padY)),
    Math.max(0, Math.round(rawXmin - padX)),
    Math.min(1000, Math.round(rawYmax + padY)),
    Math.min(1000, Math.round(rawXmax + padX)),
  ];
}

export function validateSavedPipelineFunction(
  raw: unknown
):
  | {
      ok: true;
      value: Omit<SavedPipelineFunction, 'id' | 'runCount' | 'createdAtIso'> & { id?: string };
    }
  | { ok: false; error: string } {
  if (!raw || typeof raw !== 'object') {
    return { ok: false, error: 'Nieprawidłowy obiekt funkcji pipeline JSON.' };
  }
  const obj = raw as Record<string, unknown>;
  const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 120) : '';
  if (!name) {
    return { ok: false, error: 'Wymagana nazwa funkcji.' };
  }

  const domain = String(obj.domain || 'COMPOSITE').toUpperCase();
  if (!VALID_DOMAINS.has(domain)) {
    return { ok: false, error: `Nieprawidłowa domena funkcji: ${domain}` };
  }

  if (!Array.isArray(obj.steps) || obj.steps.length === 0) {
    return { ok: false, error: 'Funkcja musi zawierać co najmniej 1 krok w polu steps.' };
  }
  if (obj.steps.length > MAX_PIPELINE_STEPS) {
    return { ok: false, error: `Funkcja może mieć maksymalnie ${MAX_PIPELINE_STEPS} kroków.` };
  }

  const steps: PipelineStepSpec[] = [];
  for (let i = 0; i < obj.steps.length; i++) {
    const s = obj.steps[i] as Record<string, unknown>;
    if (!s || typeof s !== 'object') {
      return { ok: false, error: `Nieprawidłowy krok #${i + 1}.` };
    }
    const tool = String(s.tool || '').toUpperCase();
    if (!VALID_TOOLS.has(tool)) {
      return { ok: false, error: `Niedozwolone narzędzie w kroku #${i + 1}: ${tool}` };
    }
    const params =
      s.params && typeof s.params === 'object' ? { ...(s.params as Record<string, unknown>) } : {};

    if (tool === 'CROP_REGION_ADAPTIVE') {
      const rawPad = Number(params.paddingFrac ?? 0.18);
      if (!Number.isFinite(rawPad) || rawPad < 0 || rawPad > 0.35) {
        return { ok: false, error: `paddingFrac w kroku #${i + 1} musi być w zakresie 0..0.35.` };
      }
      params.paddingFrac = rawPad;
    }

    if (tool === 'CALL_SAVED_FUNCTION') {
      const targetId = String(params.functionId || '').trim();
      if (!targetId) {
        return { ok: false, error: `Krok CALL_SAVED_FUNCTION #${i + 1} wymaga params.functionId.` };
      }
      params.functionId = targetId;
    }

    steps.push({
      stepId: typeof s.stepId === 'string' && s.stepId.trim() ? s.stepId.trim() : `step_${i + 1}`,
      tool: tool as PipelineToolId,
      params,
    });
  }

  const triggers = Array.isArray(obj.commandTriggers)
    ? obj.commandTriggers.map((t) => String(t).trim().toLowerCase()).filter((t) => t.length >= 2)
    : [];

  return {
    ok: true,
    value: {
      ...(typeof obj.id === 'string' && obj.id.trim() ? { id: obj.id.trim() } : {}),
      name,
      summary: typeof obj.summary === 'string' ? obj.summary.trim().slice(0, 300) : name,
      domain: domain as SavedPipelineFunction['domain'],
      commandTriggers: triggers,
      ...(typeof obj.contractorNip === 'string' && obj.contractorNip.trim()
        ? { contractorNip: obj.contractorNip.trim() }
        : {}),
      ...(typeof obj.templateId === 'string' && obj.templateId.trim()
        ? { templateId: obj.templateId.trim() }
        : {}),
      ...(typeof obj.documentType === 'string' && obj.documentType.trim()
        ? { documentType: obj.documentType.trim() as DocumentType }
        : {}),
      ...(typeof obj.siteId === 'string' && obj.siteId.trim()
        ? { siteId: obj.siteId.trim() }
        : {}),
      steps,
      ...(typeof obj.createdByModel === 'string' && obj.createdByModel.trim()
        ? { createdByModel: obj.createdByModel.trim() }
        : {}),
    },
  };
}

/**
 * Deterministyczny Runner funkcji kompozytowych (0 zł AI).
 * Obsługuje zagnieżdżone wywołania `CALL_SAVED_FUNCTION` z twardym limitem głębokości (`maxDepth = 3`)
 * oraz wykrywaniem cykli.
 */
export function executeSavedPipelineFunction(
  fn: SavedPipelineFunction,
  context: PipelineExecutionContext,
  registryById: Record<string, SavedPipelineFunction>,
  depth = 0,
  visited: Set<string> = new Set()
): PipelineExecutionTrace {
  const trace: PipelineExecutionTrace = {
    fnId: fn.id,
    fnName: fn.name,
    stepsExecuted: [],
    outputs: {},
  };

  if (depth > MAX_CALL_DEPTH) {
    trace.stepsExecuted.push({
      stepId: 'guard_depth',
      tool: 'CALL_SAVED_FUNCTION',
      status: 'ERROR',
      summary: `Przekroczono maksymalną głębokość zagnieżdżenia (${MAX_CALL_DEPTH}).`,
    });
    return trace;
  }

  if (visited.has(fn.id)) {
    trace.stepsExecuted.push({
      stepId: 'guard_cycle',
      tool: 'CALL_SAVED_FUNCTION',
      status: 'ERROR',
      summary: `Wykryto cykl wywołań dla funkcji „${fn.name}” (${fn.id}).`,
    });
    return trace;
  }

  const nextVisited = new Set(visited);
  nextVisited.add(fn.id);

  let lastRetrieverOutput: SiteRetrieverOutput | undefined;

  for (const step of fn.steps) {
    if (step.tool === 'CROP_REGION_ADAPTIVE') {
      const paddingFrac = Number(step.params.paddingFrac ?? 0.18);
      const rawRegions = Array.isArray(step.params.regions)
        ? (step.params.regions as Array<{ label: string; bbox: BoundingBox }>)
        : context.regions ?? [];
      const expanded = rawRegions.map((r) => ({
        label: r.label,
        bbox: expandBoundingBoxNormalized(r.bbox, paddingFrac),
      }));
      trace.expandedRegions = expanded;
      trace.outputs[step.stepId] = { expandedRegions: expanded, paddingFrac };
      trace.stepsExecuted.push({
        stepId: step.stepId,
        tool: step.tool,
        status: expanded.length > 0 ? 'OK' : 'SKIPPED',
        summary: `Rozszerzono ${expanded.length} wycinków z marginesem ${Math.round(paddingFrac * 100)}%.`,
      });
      continue;
    }

    if (step.tool === 'EXTRACT_SIGNATURE_SVG' || step.tool === 'MATCH_EMPLOYEE_SIGNATURE') {
      const minInk = Number(step.params.minInkPixels ?? 40);
      const ink = context.inkPixels;
      if (typeof ink === 'number' && ink < minInk) {
        trace.fallbackRecommended = 'VISION_RESCAN';
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'SKIPPED',
          summary: `Wycinek prawie pusty (${ink} px tuszu < ${minInk}) — zalecany pełny skan gemini-3.5-flash.`,
        });
      } else {
        trace.outputs[step.stepId] = { readyForScaleInvariantMatch: true };
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'OK',
          summary: 'Gotowe do skalowalnego dopasowania SVG (RMS + ICP).',
        });
      }
      continue;
    }

    if (step.tool === 'RETRIEVE_SITE_DOCS') {
      const querySpec = step.params.querySpec as SiteRetrieverQuerySpec | undefined;
      if (!querySpec || !Array.isArray(context.records)) {
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'SKIPPED',
          summary: 'Brak querySpec lub rekordów do przeszukania.',
        });
        continue;
      }
      const effectiveSpec: SiteRetrieverQuerySpec = context.siteName
        ? { ...querySpec, siteName: context.siteName }
        : querySpec;
      lastRetrieverOutput = executeSiteDataRetriever(
        context.records,
        effectiveSpec,
        context.nowMs
      );
      trace.outputs[step.stepId] = lastRetrieverOutput;
      trace.stepsExecuted.push({
        stepId: step.stepId,
        tool: step.tool,
        status: 'OK',
        summary: `Pobrano ${lastRetrieverOutput.matchedDocCount} dok. / ${lastRetrieverOutput.matchedLineCount} poz.`,
      });
      continue;
    }

    if (step.tool === 'EVALUATE_SITE_RULE') {
      const evaluation = step.params.evaluation as SiteAuditEvaluationRule | undefined;
      const ruleText = String(step.params.ruleText || fn.summary || fn.name);
      if (!evaluation || !lastRetrieverOutput) {
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'SKIPPED',
          summary: 'Brak wyniku Pobieracza lub reguły oceny.',
        });
        continue;
      }
      const res = evaluateSiteAuditDeterministically(lastRetrieverOutput, evaluation, ruleText);
      if (res) {
        trace.auditResult = res;
        trace.outputs[step.stepId] = res;
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'OK',
          summary: res.summaryPl,
        });
      } else {
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'SKIPPED',
          summary: 'Reguła wymaga oceny semantycznej przez model AI.',
        });
      }
      continue;
    }

    if (step.tool === 'CALL_SAVED_FUNCTION') {
      const targetId = String(step.params.functionId || '');
      const targetFn = registryById[targetId];
      if (!targetFn) {
        trace.stepsExecuted.push({
          stepId: step.stepId,
          tool: step.tool,
          status: 'ERROR',
          summary: `Nie znaleziono zapisanej funkcji docelowej: ${targetId}.`,
        });
        continue;
      }
      const childTrace = executeSavedPipelineFunction(
        targetFn,
        context,
        registryById,
        depth + 1,
        nextVisited
      );
      trace.outputs[step.stepId] = childTrace;
      if (childTrace.expandedRegions) trace.expandedRegions = childTrace.expandedRegions;
      if (childTrace.auditResult) trace.auditResult = childTrace.auditResult;
      if (childTrace.fallbackRecommended) trace.fallbackRecommended = childTrace.fallbackRecommended;
      trace.stepsExecuted.push({
        stepId: step.stepId,
        tool: step.tool,
        status: childTrace.stepsExecuted.some((s) => s.status === 'ERROR') ? 'ERROR' : 'OK',
        summary: `Wywołano zapisaną funkcję „${targetFn.name}” (${childTrace.stepsExecuted.length} kroków).`,
      });
    }
  }

  return trace;
}
