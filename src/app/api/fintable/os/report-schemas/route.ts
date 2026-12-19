// src/app/api/fintable/os/report-schemas/route.ts
//
// CRUD dla personalizowanych Schematów Raportów Zarządczych (per użytkownik, globalne lub per budowa).

import { NextResponse } from 'next/server';
import { z } from 'zod';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import { buildDefaultReportSchema } from '@/lib/fintable/reportToolsEngine';
import type { ExecutiveReportSchema } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'executive_report_schemas';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

const requirementSchema = z.object({
  id: z.string().min(1).max(80),
  title: z.string().min(1).max(160),
  kind: z.enum([
    'CHECK_SIGNATURES',
    'COST_BY_SUPPLIER',
    'COST_BY_MATERIAL',
    'COST_BY_SITE',
    'DISCOUNTS_AND_ALERTS',
    'RETRIEVER_KEYWORD_CHECK',
    'SITE_EXPENSES_CHECK',
    'CUSTOM_ANALYSIS',
  ]),
  preferredVisual: z.enum(['AUTO', 'BAR_CHART', 'PIE_CHART', 'DATA_TABLE', 'CHECKLIST_AUDIT']),
  dataScope: z.enum(['CURRENT_SETTLEMENT', 'MONTH_ALL_DOCS', 'SITE_FULL_HISTORY']).optional(),
  includeSiteExpenses: z.boolean().optional(),
  keywords: z.array(z.string().max(60)).max(20).optional(),
  instructions: z.string().max(500).optional(),
});

const schemaPayloadValidator = z.object({
  id: z.string().max(120).optional(),
  name: z.string().min(2).max(120),
  description: z.string().max(500).optional(),
  scope: z.enum(['ALL_SITES', 'SELECTED_SITES']),
  siteNames: z.array(z.string().max(120)).max(50),
  isDefault: z.boolean(),
  tone: z.enum(['CONCISE', 'DETAILED']),
  requirements: z.array(requirementSchema).min(1).max(15),
  createdByModel: z.string().max(80).optional(),
});

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const ownerUid = auth.actor.uid || 'anonymous';
  const ownerName = auth.actor.name || auth.actor.email || 'Użytkownik';

  try {
    const snap = await adminDb.collection(COLLECTION).limit(150).get().catch(() => null);
    const saved: ExecutiveReportSchema[] = [];

    if (snap) {
      for (const doc of snap.docs) {
        const data = doc.data() as ExecutiveReportSchema;
        if (data.ownerUid === ownerUid) {
          saved.push({ ...data, id: doc.id });
        }
      }
    }

    saved.sort((a, b) => {
      if (a.isDefault !== b.isDefault) return a.isDefault ? -1 : 1;
      return String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || ''));
    });

    const defaultFallback = buildDefaultReportSchema(ownerUid, ownerName);
    const schemas = saved.length > 0 ? saved : [defaultFallback];

    return NextResponse.json({ success: true, schemas }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/report-schemas GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać schematów raportów.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const rawBody = (await req.json()) as { schema?: unknown };
    const parsed = schemaPayloadValidator.safeParse(rawBody?.schema);
    if (!parsed.success) {
      return NextResponse.json(
        {
          success: false,
          error: `Nieprawidłowy schemat raportu: ${parsed.error.issues[0]?.message || 'błąd walidacji'}`,
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const ownerUid = auth.actor.uid || 'anonymous';
    const ownerName = auth.actor.name || auth.actor.email || 'Użytkownik';
    const nowIso = new Date().toISOString();
    const input = parsed.data;
    const isExistingCustom = Boolean(
      input.id && input.id !== 'default_executive_schema' && !input.id.startsWith('draft_')
    );
    const safeId = sanitizeId(
      isExistingCustom && input.id ? input.id : `rs_${ownerUid.slice(0, 8)}_${Date.now().toString(36)}`
    );

    // Jeśli użytkownik ustawił isDefault=true, odznacz pozostałe jego schematy
    if (input.isDefault) {
      const existingSnap = await adminDb.collection(COLLECTION).limit(150).get().catch(() => null);
      if (existingSnap) {
        const batch = adminDb.batch();
        let changed = 0;
        for (const doc of existingSnap.docs) {
          const data = doc.data() as ExecutiveReportSchema;
          if (data.ownerUid === ownerUid && doc.id !== safeId && data.isDefault) {
            batch.set(doc.ref, { isDefault: false, updatedAtIso: nowIso }, { merge: true });
            changed += 1;
          }
        }
        if (changed > 0) await batch.commit().catch(() => {});
      }
    }

    const saved: ExecutiveReportSchema = {
      id: safeId,
      ownerUid,
      ownerName,
      name: input.name.trim(),
      ...(input.description?.trim() ? { description: input.description.trim() } : {}),
      scope: input.scope,
      siteNames: input.scope === 'SELECTED_SITES' ? input.siteNames : [],
      isDefault: input.isDefault,
      tone: input.tone,
      requirements: input.requirements,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
      createdByModel: input.createdByModel || 'user-manual',
    };

    await adminDb.collection(COLLECTION).doc(safeId).set(saved, { merge: true });

    return NextResponse.json({ success: true, schema: saved }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/report-schemas POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać schematu raportu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = sanitizeId(searchParams.get('id') || '');
    if (!id || id === 'default_executive_schema') {
      return NextResponse.json(
        { success: false, error: 'Nieprawidłowy identyfikator schematu.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const docRef = adminDb.collection(COLLECTION).doc(id);
    const snap = await docRef.get();
    if (!snap.exists) {
      return NextResponse.json(
        { success: false, error: 'Nie znaleziono schematu.' },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const data = snap.data() as ExecutiveReportSchema;
    if (data.ownerUid !== auth.actor.uid) {
      return NextResponse.json(
        { success: false, error: 'Brak uprawnień do usunięcia tego schematu.' },
        { status: 403, headers: NO_STORE_HEADERS }
      );
    }

    await docRef.delete();
    return NextResponse.json({ success: true, deletedId: id }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/report-schemas DELETE] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się usunąć schematu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
