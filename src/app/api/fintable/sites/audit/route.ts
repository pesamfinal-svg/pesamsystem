// src/app/api/fintable/sites/audit/route.ts
//
// Audyt zasad budowy na żądanie Szefa:
// 1. Pobieracz Danych (`executeSiteDataRetriever`) wykonuje 1 proste zapytanie do Firestore
//    (`fintable_documents`, bez Composite Index) i filtruje w RAM serwera.
// 2. Proste reguły (`MAX_TOTAL_NET`, `MAX_TOTAL_GROSS`, `FORBID_ANY_MATCH`, `MAX_UNIT_PRICE`)
//    wyliczają się deterministycznie za 0 zł.
// 3. Reguły złożone (`SEMANTIC_CHECK_LITE`) i kompilacja pytania na schemat JSON korzystają
//    z lekkiego `AI_MODELS.LITE_CLASSIFIER` (`gemini-2.5-flash-lite`) wyłącznie na kompaktowym wyniku Pobieracza.
// 4. Zapisane skille są ściśle walidowane przez `validateAndNormalizeSkillSpec` (zero dowolnego kodu JS).

import { NextResponse } from 'next/server';
import { Type } from '@google/genai';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { AI_MODELS, getVertexAiClient } from '@/lib/ai/ai-models.config';
import { generateContentWithRetry } from '@/lib/ai/gemini-retry';
import {
  evaluateSiteAuditDeterministically,
  executeSiteDataRetriever,
  validateAndNormalizeSkillSpec,
  type SiteAuditResult,
  type SiteAuditSkill,
  type SiteRetrieverOutput,
} from '@/lib/fintable/siteAuditSkills';
import type { IncomingDocumentRecord } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SKILLS_COLLECTION = 'site_audit_skills';
const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

async function runSemanticAuditWithLite(
  output: SiteRetrieverOutput,
  ruleText: string
): Promise<SiteAuditResult> {
  const ai = getVertexAiClient();
  const compactPayload = {
    querySpec: output.querySpec,
    matchedDocCount: output.matchedDocCount,
    matchedLineCount: output.matchedLineCount,
    totalNet: output.totalNet,
    totalGross: output.totalGross,
    truncated: output.truncated,
    headers: output.headers,
    lineItems: output.lineItems,
  };

  const response = await generateContentWithRetry(
    ai,
    {
      model: AI_MODELS.LITE_CLASSIFIER,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Jesteś audytorem zasad zakupowych budowy PESAM.
Sprawdź poniższą zasadę WYŁĄCZNIE na podstawie dostarczonych danych z Pobieracza (nie zmyślaj liczb ani pozycji).

ZASADA: "${ruleText}"

DANE Z POBIERACZA (JSON):
${JSON.stringify(compactPayload).slice(0, 14_000)}

Zwróć zwięzłą ocenę po polsku: czy zasada została zachowana (passed), severity (OK / WARNING / VIOLATION), summaryPl oraz listę znalezionych naruszeń findings.`,
            },
          ],
        },
      ],
      config: {
        temperature: 0.1,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            passed: { type: Type.BOOLEAN },
            severity: { type: Type.STRING },
            summaryPl: { type: Type.STRING },
            findings: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  documentId: { type: Type.STRING },
                  documentNumber: { type: Type.STRING },
                  issueDate: { type: Type.STRING },
                  supplierName: { type: Type.STRING },
                  productName: { type: Type.STRING, nullable: true },
                  amountPln: { type: Type.NUMBER, nullable: true },
                  reason: { type: Type.STRING },
                },
                required: ['documentId', 'documentNumber', 'issueDate', 'supplierName', 'reason'],
              },
            },
          },
          required: ['passed', 'severity', 'summaryPl', 'findings'],
        },
      },
    },
    { label: 'site-audit-lite-eval' }
  );

  const parsed = JSON.parse(response.text || '{}') as Partial<SiteAuditResult>;
  const sev =
    parsed.severity === 'VIOLATION' || parsed.severity === 'WARNING' ? parsed.severity : 'OK';

  return {
    ruleText,
    passed: Boolean(parsed.passed),
    severity: parsed.passed ? 'OK' : sev === 'OK' ? 'WARNING' : sev,
    engineUsed: 'LITE_CLASSIFIER',
    summaryPl: String(parsed.summaryPl || 'Zakończono audyt semantyczny.'),
    retrieverStats: {
      matchedDocCount: output.matchedDocCount,
      matchedLineCount: output.matchedLineCount,
      totalNet: output.totalNet,
      totalGross: output.totalGross,
      truncated: output.truncated,
      projection: output.querySpec.projection,
    },
    findings: Array.isArray(parsed.findings) ? parsed.findings.slice(0, 20) : [],
  };
}

async function compileRuleToJsonSkillDraft(
  naturalRuleText: string,
  siteId: string,
  siteName: string
): Promise<Omit<SiteAuditSkill, 'id' | 'successCount' | 'createdAtIso'>> {
  const ai = getVertexAiClient();
  const response = await generateContentWithRetry(
    ai,
    {
      model: AI_MODELS.LITE_CLASSIFIER,
      contents: [
        {
          role: 'user',
          parts: [
            {
              text: `Przetłumacz poniższą zasadę kontroli budowy na BEZPIECZNY deklaratywny schemat JSON dla Pobieracza Danych (zero kodu JS).

Budowa: "${siteName}"
Zasada: "${naturalRuleText}"

Dostępne datePreset: TODAY, LAST_7_DAYS, THIS_MONTH, LAST_MONTH, LAST_90_DAYS, ALL
Dostępne projection:
- SUMMARY_ONLY (gdy wystarczy suma dokumentów / kwota łączna)
- HEADERS_ONLY (gdy wystarczą nagłówki dokumentów)
- LINE_ITEMS (gdy trzeba sprawdzić konkretne towary / ceny jednostkowe / słowa kluczowe)
Dostępne evaluation.kind:
- MAX_TOTAL_NET (limit sumy netto + thresholdPln)
- MAX_TOTAL_GROSS (limit sumy brutto + thresholdPln)
- FORBID_ANY_MATCH (czy istnieją jakiekolwiek pasujące pozycje/dokumenty)
- MAX_UNIT_PRICE (limit ceny jedn. netto + thresholdPln)
- SEMANTIC_CHECK_LITE (tylko jeśli zasada wymaga rozumienia kontekstu przez AI)

Zwróć poprawny JSON.`,
            },
          ],
        },
      ],
      config: {
        temperature: 0.05,
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            name: { type: Type.STRING },
            datePreset: { type: Type.STRING },
            projection: { type: Type.STRING },
            docTypes: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
            supplierQuery: { type: Type.STRING, nullable: true },
            itemKeywords: { type: Type.ARRAY, items: { type: Type.STRING }, nullable: true },
            onlyUnsettledWz: { type: Type.BOOLEAN, nullable: true },
            maxRows: { type: Type.NUMBER },
            evaluationKind: { type: Type.STRING },
            thresholdPln: { type: Type.NUMBER, nullable: true },
            semanticQuestion: { type: Type.STRING, nullable: true },
          },
          required: ['name', 'datePreset', 'projection', 'evaluationKind'],
        },
      },
    },
    { label: 'site-audit-compile-skill' }
  );

  const raw = JSON.parse(response.text || '{}') as Record<string, unknown>;
  const candidate = {
    siteId,
    siteName,
    name: raw.name || naturalRuleText.slice(0, 60),
    naturalRuleText,
    createdByModel: AI_MODELS.LITE_CLASSIFIER,
    querySpec: {
      siteName,
      datePreset: raw.datePreset || 'THIS_MONTH',
      projection: raw.projection || 'LINE_ITEMS',
      ...(Array.isArray(raw.docTypes) && raw.docTypes.length > 0 ? { docTypes: raw.docTypes } : {}),
      ...(raw.supplierQuery ? { supplierQuery: raw.supplierQuery } : {}),
      ...(Array.isArray(raw.itemKeywords) && raw.itemKeywords.length > 0
        ? { itemKeywords: raw.itemKeywords }
        : {}),
      ...(typeof raw.onlyUnsettledWz === 'boolean' ? { onlyUnsettledWz: raw.onlyUnsettledWz } : {}),
      maxRows: Number(raw.maxRows ?? 60),
    },
    evaluation: {
      kind: raw.evaluationKind || 'SEMANTIC_CHECK_LITE',
      ...(raw.thresholdPln !== null && raw.thresholdPln !== undefined
        ? { thresholdPln: Number(raw.thresholdPln) }
        : {}),
      ...(raw.semanticQuestion ? { semanticQuestion: String(raw.semanticQuestion) } : {}),
    },
  };

  const validated = validateAndNormalizeSkillSpec(candidate, siteId, siteName);
  if (validated.ok) return validated.value;

  // Bezpieczny deterministyczny fallback w razie nietypowej odpowiedzi modelu
  return {
    siteId,
    siteName,
    name: naturalRuleText.slice(0, 60) || 'Audyt budowy',
    naturalRuleText,
    createdByModel: 'fallback-safe',
    querySpec: {
      siteName,
      datePreset: 'THIS_MONTH',
      projection: 'LINE_ITEMS',
      maxRows: 60,
    },
    evaluation: {
      kind: 'SEMANTIC_CHECK_LITE',
      semanticQuestion: naturalRuleText,
    },
  };
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      siteId?: string;
      siteName?: string;
      skillId?: string;
      customRuleText?: string;
      autoSaveSkill?: boolean;
      records?: IncomingDocumentRecord[];
    };

    const siteId = String(body.siteId || '').trim();
    const siteName = String(body.siteName || '').trim();
    if (!siteName) {
      return NextResponse.json(
        { success: false, error: 'Wymagana nazwa budowy (siteName).' },
        { status: 400, headers: NO_STORE }
      );
    }

    // 1. Pojedyncze bezpieczne zapytanie do Firestore (zero Composite Index)
    const docsSnap = await adminDb
      .collection('fintable_documents')
      .limit(400)
      .get()
      .catch(() => null);

    const fsRecords: IncomingDocumentRecord[] = docsSnap
      ? docsSnap.docs.map((d) => d.data() as IncomingDocumentRecord)
      : [];

    const mergedById = new Map<string, IncomingDocumentRecord>();
    for (const r of fsRecords) {
      if (r?.meta?.documentId) mergedById.set(r.meta.documentId, r);
    }
    if (Array.isArray(body.records)) {
      for (const r of body.records) {
        if (r?.meta?.documentId && !mergedById.has(r.meta.documentId)) {
          mergedById.set(r.meta.documentId, r);
        }
      }
    }
    const allRecords = Array.from(mergedById.values());

    // 2. Tryb uruchomienia zapisanego skilla JSON
    if (body.skillId) {
      const skillSnap = await adminDb.collection(SKILLS_COLLECTION).doc(body.skillId).get();
      if (!skillSnap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono zapisanego skilla.' },
          { status: 404, headers: NO_STORE }
        );
      }
      const skill = { ...(skillSnap.data() as SiteAuditSkill), id: skillSnap.id };
      const output = executeSiteDataRetriever(allRecords, skill.querySpec);
      const det = evaluateSiteAuditDeterministically(
        output,
        skill.evaluation,
        skill.naturalRuleText || skill.name
      );
      const result: SiteAuditResult = det ?? (await runSemanticAuditWithLite(output, skill.naturalRuleText || skill.name));
      result.skillId = skill.id;

      const nowIso = new Date().toISOString();
      await adminDb
        .collection(SKILLS_COLLECTION)
        .doc(skill.id)
        .set(
          {
            successCount: Number(skill.successCount ?? 0) + 1,
            lastRunAtIso: nowIso,
            lastPassed: result.passed,
            lastSeverity: result.severity,
            lastSummaryPl: result.summaryPl.slice(0, 300),
          },
          { merge: true }
        )
        .catch(() => {});

      const updatedSkill: SiteAuditSkill = {
        ...skill,
        successCount: Number(skill.successCount ?? 0) + 1,
        lastRunAtIso: nowIso,
        lastPassed: result.passed,
        lastSeverity: result.severity,
        lastSummaryPl: result.summaryPl.slice(0, 300),
      };

      return NextResponse.json({ success: true, result, updatedSkill }, { headers: NO_STORE });
    }

    // 3. Tryb ad-hoc: zamień pytanie na bezpieczny schemat JSON i wykonaj Pobieracza
    const ruleText = String(body.customRuleText || '').trim();
    if (!ruleText) {
      return NextResponse.json(
        { success: false, error: 'Wpisz treść zasady lub wybierz zapisany skill.' },
        { status: 400, headers: NO_STORE }
      );
    }

    const draft = await compileRuleToJsonSkillDraft(ruleText, siteId, siteName);
    const output = executeSiteDataRetriever(allRecords, draft.querySpec);
    const det = evaluateSiteAuditDeterministically(output, draft.evaluation, ruleText);
    const result: SiteAuditResult = det ?? (await runSemanticAuditWithLite(output, ruleText));
    result.proposedSkill = draft;

    let savedSkill: SiteAuditSkill | undefined;
    if (body.autoSaveSkill) {
      const nowIso = new Date().toISOString();
      const id = `skill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      savedSkill = {
        id,
        ...draft,
        successCount: 1,
        lastRunAtIso: nowIso,
        lastPassed: result.passed,
        lastSeverity: result.severity,
        lastSummaryPl: result.summaryPl.slice(0, 300),
        createdAtIso: nowIso,
      };
      await adminDb.collection(SKILLS_COLLECTION).doc(id).set(savedSkill);
      result.skillId = id;
    }

    return NextResponse.json(
      { success: true, result, ...(savedSkill ? { savedSkill } : {}) },
      { headers: NO_STORE }
    );
  } catch (error) {
    console.error('[POST /api/fintable/sites/audit] Error:', error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : 'Błąd audytu zasad budowy.',
      },
      { status: 500, headers: NO_STORE }
    );
  }
}
