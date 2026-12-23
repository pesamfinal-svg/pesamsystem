// src/app/api/fintable/os/director-macros/route.ts
//
// CRUD dla zapisanych makr Dyrekcji/Szefa (`director_macros` — szybkie zakładki)
// oraz rejestru własnych kolumn (`director_custom_columns`).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  DirectorCustomColumnDefSchema,
  DirectorMacroRecordSchema,
  DirectorMacroStepSchema,
} from '@/lib/fintable/directorMacroSchema';
import type {
  DirectorCustomColumnDef,
  DirectorMacroRecord,
  DirectorMacroStep,
} from '@/lib/fintable/types';
import { z } from 'zod';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const MACROS_COL = 'director_macros';
const CUSTOM_COLS_COL = 'director_custom_columns';
const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

function sanitizeId(raw: string): string {
  return String(raw || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 120);
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const uid = auth.actor.uid || '';
  try {
    const [macrosSnap, colsSnap] = await Promise.all([
      adminDb.collection(MACROS_COL).limit(150).get(),
      adminDb.collection(CUSTOM_COLS_COL).limit(100).get(),
    ]);

    const macros: DirectorMacroRecord[] = macrosSnap.docs
      .map((d) => ({ ...(d.data() as DirectorMacroRecord), id: d.id }))
      .filter((m) => m.visibility !== 'PRIVATE' || m.createdByUid === uid)
      .sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        if ((a.pinOrder ?? 0) !== (b.pinOrder ?? 0)) return (a.pinOrder ?? 0) - (b.pinOrder ?? 0);
        return String(b.updatedAtIso || '').localeCompare(String(a.updatedAtIso || ''));
      });

    const customColumns: DirectorCustomColumnDef[] = colsSnap.docs
      .map((d) => ({ ...(d.data() as DirectorCustomColumnDef), key: d.id }))
      .filter((c) => c.visibility !== 'PRIVATE' || !c.createdByUid || c.createdByUid === uid)
      .sort((a, b) => String(a.createdAtIso || '').localeCompare(String(b.createdAtIso || '')));

    return NextResponse.json(
      { success: true, macros, customColumns },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/director-macros GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać makr i własnych kolumn Dyrekcji.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  const uid = auth.actor.uid || 'unknown';
  const actorName = String(auth.actor.name || auth.actor.email || 'Dyrektor').trim();

  try {
    const body = (await req.json()) as {
      action?:
        | 'SAVE_MACRO'
        | 'UPDATE_MACRO'
        | 'DELETE_MACRO'
        | 'REORDER_PINS'
        | 'UPSERT_CUSTOM_COLUMN'
        | 'DELETE_CUSTOM_COLUMN';
      macroId?: string;
      name?: string;
      tabGroup?: string;
      subGroup?: string;
      description?: string;
      pinned?: boolean;
      pinOrder?: number;
      visibility?: 'SHARED_MANAGEMENT' | 'PRIVATE';
      defaultScope?: 'SINGLE_REPORT' | 'SITE_MONTH' | 'ALL_REPORTS';
      steps?: DirectorMacroStep[];
      orderedIds?: string[];
      column?: Partial<DirectorCustomColumnDef>;
      columnKey?: string;
    };

    const nowIso = new Date().toISOString();

    if (body.action === 'SAVE_MACRO') {
      const stepsCheck = z.array(DirectorMacroStepSchema).max(20).safeParse(body.steps ?? []);
      if (!stepsCheck.success) {
        return NextResponse.json(
          {
            success: false,
            error: `Błędna receptura makra: ${stepsCheck.error.issues[0]?.message || 'nieprawidłowe kroki'}`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }

      const newId = sanitizeId(body.macroId || `dm_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`);
      const cleanTabGroup = String(body.tabGroup || '').trim();
      const cleanSubGroup = String(body.subGroup || '').trim();
      const candidate: DirectorMacroRecord = {
        id: newId,
        name: String(body.name || '').trim(),
        ...(cleanTabGroup ? { tabGroup: cleanTabGroup } : {}),
        ...(cleanSubGroup ? { subGroup: cleanSubGroup } : {}),
        description: String(body.description || '').trim(),
        pinned: body.pinned !== false,
        pinOrder: Number.isFinite(Number(body.pinOrder)) ? Math.max(0, Math.trunc(Number(body.pinOrder))) : 50,
        visibility: body.visibility === 'PRIVATE' ? 'PRIVATE' : 'SHARED_MANAGEMENT',
        ...(body.defaultScope ? { defaultScope: body.defaultScope } : {}),
        steps: stepsCheck.data as DirectorMacroStep[],
        createdByUid: uid,
        createdByName: actorName,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
        version: 1,
      };
      const parsed = DirectorMacroRecordSchema.safeParse(candidate);
      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            error: `Nieprawidłowe dane makra: ${parsed.error.issues[0]?.message || 'błąd walidacji'}`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      await adminDb.collection(MACROS_COL).doc(newId).set(parsed.data);
      return NextResponse.json({ success: true, macro: parsed.data }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'UPDATE_MACRO' && body.macroId) {
      const safeId = sanitizeId(body.macroId);
      const ref = adminDb.collection(MACROS_COL).doc(safeId);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json(
          { success: false, error: 'Nie znaleziono wskazanego makra.' },
          { status: 404, headers: NO_STORE_HEADERS }
        );
      }
      const prev = snap.data() as DirectorMacroRecord;
      if (prev.visibility === 'PRIVATE' && prev.createdByUid !== uid) {
        return NextResponse.json(
          { success: false, error: 'Brak uprawnień do edycji prywatnego makra innego użytkownika.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      const nextSteps = body.steps !== undefined ? body.steps : prev.steps;
      const stepsCheck = z.array(DirectorMacroStepSchema).max(20).safeParse(nextSteps);
      if (!stepsCheck.success) {
        return NextResponse.json(
          {
            success: false,
            error: `Błędna receptura makra: ${stepsCheck.error.issues[0]?.message || 'nieprawidłowe kroki'}`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const nextTabGroup =
        body.tabGroup !== undefined ? String(body.tabGroup).trim() : prev.tabGroup || '';
      const nextSubGroup =
        body.subGroup !== undefined ? String(body.subGroup).trim() : prev.subGroup || '';
      const updated: DirectorMacroRecord = {
        ...prev,
        id: safeId,
        name: body.name !== undefined ? String(body.name).trim() : prev.name,
        ...(nextTabGroup ? { tabGroup: nextTabGroup } : { tabGroup: undefined }),
        ...(nextSubGroup ? { subGroup: nextSubGroup } : { subGroup: undefined }),
        description: body.description !== undefined ? String(body.description).trim() : prev.description,
        pinned: body.pinned !== undefined ? Boolean(body.pinned) : prev.pinned,
        pinOrder:
          body.pinOrder !== undefined && Number.isFinite(Number(body.pinOrder))
            ? Math.max(0, Math.trunc(Number(body.pinOrder)))
            : prev.pinOrder,
        visibility:
          body.visibility !== undefined
            ? body.visibility === 'PRIVATE'
              ? 'PRIVATE'
              : 'SHARED_MANAGEMENT'
            : prev.visibility,
        ...(body.defaultScope !== undefined ? { defaultScope: body.defaultScope } : {}),
        steps: stepsCheck.data as DirectorMacroStep[],
        updatedAtIso: nowIso,
        version: (prev.version || 1) + 1,
      };
      const parsed = DirectorMacroRecordSchema.safeParse(updated);
      if (!parsed.success) {
        return NextResponse.json(
          { success: false, error: parsed.error.issues[0]?.message || 'Błąd walidacji makra.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      await ref.set(parsed.data);
      return NextResponse.json({ success: true, macro: parsed.data }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'DELETE_MACRO' && body.macroId) {
      const safeId = sanitizeId(body.macroId);
      const ref = adminDb.collection(MACROS_COL).doc(safeId);
      const snap = await ref.get();
      if (!snap.exists) {
        return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
      }
      const prev = snap.data() as DirectorMacroRecord;
      if (prev.visibility === 'PRIVATE' && prev.createdByUid !== uid) {
        return NextResponse.json(
          { success: false, error: 'Brak uprawnień do usunięcia tego makra.' },
          { status: 403, headers: NO_STORE_HEADERS }
        );
      }
      await ref.delete();
      return NextResponse.json({ success: true, deletedId: safeId }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'REORDER_PINS' && Array.isArray(body.orderedIds)) {
      const batch = adminDb.batch();
      body.orderedIds.slice(0, 50).forEach((rawId, idx) => {
        const ref = adminDb.collection(MACROS_COL).doc(sanitizeId(rawId));
        batch.set(ref, { pinOrder: idx, updatedAtIso: nowIso }, { merge: true });
      });
      await batch.commit();
      return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'UPSERT_CUSTOM_COLUMN' && body.column) {
      const parsed = DirectorCustomColumnDefSchema.safeParse({
        ...body.column,
        createdByUid: body.column.createdByUid || uid,
        createdBy: body.column.createdBy || actorName,
        createdAtIso: body.column.createdAtIso || nowIso,
      });
      if (!parsed.success) {
        return NextResponse.json(
          {
            success: false,
            error: `Nieprawidłowa definicja kolumny: ${parsed.error.issues[0]?.message || 'błąd walidacji'}`,
          },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const colData = parsed.data as DirectorCustomColumnDef;
      await adminDb.collection(CUSTOM_COLS_COL).doc(colData.key).set(colData, { merge: true });
      return NextResponse.json({ success: true, column: colData }, { headers: NO_STORE_HEADERS });
    }

    if (body.action === 'DELETE_CUSTOM_COLUMN' && body.columnKey) {
      const safeKey = sanitizeId(body.columnKey);
      await adminDb.collection(CUSTOM_COLS_COL).doc(safeKey).delete();
      return NextResponse.json({ success: true, deletedKey: safeKey }, { headers: NO_STORE_HEADERS });
    }

    return NextResponse.json(
      { success: false, error: 'Nieznana akcja w director-macros.' },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/director-macros POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Błąd zapisu makra lub kolumny.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
