// src/app/api/fintable/os/pipeline-functions/route.ts
//
// Współdzielony rejestr bezpiecznych funkcji kompozytowych (`os_pipeline_functions`)
// oraz zakładek wizualnych Lupy AI (`visual_bookmarks`) w Firestore.
// Zapisanie zakładki Lupy automatycznie rejestruje też jej deklaratywną funkcję pipeline
// (`CROP_REGION_ADAPTIVE`), gotową do wywołania przez `CALL_SAVED_FUNCTION` za 0 zł AI.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  validateSavedPipelineFunction,
  type SavedPipelineFunction,
} from '@/lib/fintable/pipelineFunctions';
import type { VisualCommandBookmark } from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const PIPELINES_COL = 'os_pipeline_functions';
const BOOKMARKS_COL = 'visual_bookmarks';
const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const [pipesSnap, bmSnap] = await Promise.all([
      adminDb.collection(PIPELINES_COL).limit(200).get().catch(() => null),
      adminDb.collection(BOOKMARKS_COL).limit(200).get().catch(() => null),
    ]);

    const functions: SavedPipelineFunction[] = pipesSnap
      ? pipesSnap.docs
          .map((d) => ({ ...(d.data() as SavedPipelineFunction), id: d.id }))
          .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')))
      : [];

    const bookmarks: VisualCommandBookmark[] = bmSnap
      ? bmSnap.docs
          .map((d) => ({ ...(d.data() as VisualCommandBookmark), id: d.id }))
          .sort((a, b) =>
            String(b.updatedAtIso || b.createdAtIso || '').localeCompare(
              String(a.updatedAtIso || a.createdAtIso || '')
            )
          )
      : [];

    return NextResponse.json({ success: true, functions, bookmarks }, { headers: NO_STORE });
  } catch (error) {
    console.error('[GET /api/fintable/os/pipeline-functions] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd pobierania funkcji.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      kind?: 'BOOKMARK' | 'PIPELINE';
      bookmark?: VisualCommandBookmark;
      fn?: unknown;
    };

    const nowIso = new Date().toISOString();

    if (body.kind === 'BOOKMARK' && body.bookmark && body.bookmark.id) {
      const bm: VisualCommandBookmark = {
        ...body.bookmark,
        updatedAtIso: nowIso,
        createdAtIso: body.bookmark.createdAtIso || nowIso,
      };
      await adminDb.collection(BOOKMARKS_COL).doc(bm.id).set(bm, { merge: true });

      // Zarejestruj towarzyszącą bezpieczną funkcję pipeline JSON do wywołań za 0 zł
      const linkedPipe: SavedPipelineFunction = {
        id: bm.id,
        name: bm.name,
        summary: bm.summary,
        domain: 'LOUPE_VISUAL',
        commandTriggers: bm.commandTriggers ?? [],
        ...(bm.contractorNip ? { contractorNip: bm.contractorNip } : {}),
        ...(bm.templateId ? { templateId: bm.templateId } : {}),
        ...(bm.documentType ? { documentType: bm.documentType } : {}),
        steps: [
          {
            stepId: 'crop_adaptive',
            tool: 'CROP_REGION_ADAPTIVE',
            params: {
              paddingFrac: 0.18,
              regions: bm.defaultRegions ?? [],
            },
          },
          {
            stepId: 'match_sig',
            tool: 'EXTRACT_SIGNATURE_SVG',
            params: { minInkPixels: 40 },
          },
        ],
        runCount: 0,
        createdAtIso: bm.createdAtIso,
        createdByModel: 'loupe-bookmark',
      };
      await adminDb.collection(PIPELINES_COL).doc(linkedPipe.id).set(linkedPipe, { merge: true });

      return NextResponse.json(
        { success: true, bookmark: bm, fn: linkedPipe },
        { headers: NO_STORE }
      );
    }

    const validated = validateSavedPipelineFunction(body.fn ?? body);
    if (!validated.ok) {
      return NextResponse.json(
        { success: false, error: validated.error },
        { status: 400, headers: NO_STORE }
      );
    }

    const id =
      validated.value.id ||
      `pipe_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const fn: SavedPipelineFunction = {
      ...validated.value,
      id,
      runCount: 0,
      createdAtIso: nowIso,
    };

    await adminDb.collection(PIPELINES_COL).doc(id).set(fn, { merge: true });
    return NextResponse.json({ success: true, fn }, { headers: NO_STORE });
  } catch (error) {
    console.error('[POST /api/fintable/os/pipeline-functions] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd zapisu funkcji.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    const kind = (searchParams.get('kind') || 'PIPELINE').toUpperCase();
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Wymagany parametr id.' },
        { status: 400, headers: NO_STORE }
      );
    }

    if (kind === 'BOOKMARK') {
      await Promise.all([
        adminDb.collection(BOOKMARKS_COL).doc(id).delete().catch(() => {}),
        adminDb.collection(PIPELINES_COL).doc(id).delete().catch(() => {}),
      ]);
    } else {
      await adminDb.collection(PIPELINES_COL).doc(id).delete();
    }

    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    console.error('[DELETE /api/fintable/os/pipeline-functions] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd usuwania funkcji.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
