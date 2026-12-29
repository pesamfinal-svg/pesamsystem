// src/app/api/fintable/os/gatekeepers/route.ts
//
// API zarządzania kategoriami Modułu „Bramkarze” (kolekcja `gatekeeper_categories`):
// - GET: zwraca zawsze świeżą listę kategorii (zamrożone SYSTEM + własne USER).
// - POST:
//   * COMPILE_PREVIEW — kompilacja opisu wg Frameworku szuflady (Seria 4 + Google Search Grounding) bez zapisu.
//   * SAVE_CATEGORY — zapis zatwierdzonej kategorii USER do Firestore (twarda blokada nadpisania SYSTEM).
//   * COMPILE_AND_SAVE — kompilacja + natychmiastowy zapis (np. z Modalu Rozstrzygnięcia Bramkarza).
//   * DELETE_CATEGORY — usuwanie wyłącznie kategorii USER (kategorie SYSTEM są zablokowane).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  GATEKEEPER_COLLECTION,
  VALID_CONTEXT_DOC_TYPES,
  VALID_SYSTEM_DOC_TYPES,
} from '@/lib/fintable/gatekeeperEngine';
import {
  compileNewGatekeeperCategoryWithSeries4,
  loadFreshGatekeeperCategoriesFromFirestore,
} from '@/lib/fintable/server/gatekeeperServer';
import type {
  DocumentType,
  GatekeeperCategoryRecord,
  GatekeeperContextDocKind,
  GatekeeperDrawer,
} from '@/lib/fintable/types';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 120;

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

const VALID_DRAWERS: GatekeeperDrawer[] = [
  'DRAWER_1_SETTLEMENT_COST',
  'DRAWER_2_CONTRACTS_PROTOCOLS',
  'DRAWER_3_SITE_KNOWLEDGE',
];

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

export async function GET() {
  try {
    const categories = await loadFreshGatekeeperCategoriesFromFirestore();
    return NextResponse.json(
      { success: true, categories },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd pobierania kategorii Bramkarza.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  try {
    let createdBy: { uid: string; name: string } | undefined;
    if (req.headers.get('authorization')?.startsWith('Bearer ')) {
      const auth = await verifyApiRequestAuth(req).catch(() => null);
      if (auth && 'uid' in auth && typeof auth.uid === 'string') {
        createdBy = {
          uid: auth.uid,
          name: String(
            (auth as { fullName?: string; email?: string }).fullName ||
              (auth as { email?: string }).email ||
              'Biuro'
          ),
        };
      }
    }

    const body = (await req.json()) as {
      action?: 'COMPILE_PREVIEW' | 'SAVE_CATEGORY' | 'COMPILE_AND_SAVE' | 'DELETE_CATEGORY';
      label?: string;
      shortUserPrompt?: string;
      drawer?: GatekeeperDrawer;
      overrideSystemDocType?: DocumentType;
      overrideContextDocType?: GatekeeperContextDocKind;
      category?: GatekeeperCategoryRecord;
      categoryId?: string;
    };

    const action = body.action;
    if (!action) {
      return NextResponse.json(
        { success: false, error: 'Brak parametru action.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'DELETE_CATEGORY') {
      const rawId = String(body.categoryId || '').trim();
      const safeId = sanitizeId(rawId);
      if (!safeId || safeId.startsWith('sys_')) {
        return NextResponse.json(
          { success: false, error: 'Kategorie systemowe są zablokowane i nie można ich usunąć.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const ref = adminDb.collection(GATEKEEPER_COLLECTION).doc(safeId);
      const snap = await ref.get();
      if (snap.exists) {
        const data = snap.data() as Partial<GatekeeperCategoryRecord>;
        if (data.origin === 'SYSTEM' || data.locked === true) {
          return NextResponse.json(
            { success: false, error: 'Ta kategoria jest zamrożona i chroniona przed usunięciem.' },
            { status: 400, headers: NO_STORE_HEADERS }
          );
        }
        await ref.delete();
      }
      const categories = await loadFreshGatekeeperCategoriesFromFirestore();
      return NextResponse.json(
        { success: true, categories },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (action === 'SAVE_CATEGORY') {
      const cat = body.category;
      if (!cat || !cat.id || !cat.label || !VALID_DRAWERS.includes(cat.drawer)) {
        return NextResponse.json(
          { success: false, error: 'Niepełne dane kategorii do zapisu.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const safeId = sanitizeId(cat.id);
      if (safeId.startsWith('sys_') || cat.origin === 'SYSTEM') {
        return NextResponse.json(
          { success: false, error: 'Nie można nadpisywać kategorii systemowych.' },
          { status: 400, headers: NO_STORE_HEADERS }
        );
      }
      const cleanRecord: GatekeeperCategoryRecord = stripUndefinedDeep({
        ...cat,
        id: safeId,
        gatekeeperId: 'INGEST_DOCUMENT_GATEKEEPER',
        origin: 'USER',
        locked: false,
        ...(createdBy && !cat.createdBy ? { createdBy } : {}),
        createdAtIso: cat.createdAtIso || new Date().toISOString(),
      });
      await adminDb.collection(GATEKEEPER_COLLECTION).doc(safeId).set(cleanRecord, { merge: false });
      const categories = await loadFreshGatekeeperCategoriesFromFirestore();
      return NextResponse.json(
        { success: true, category: cleanRecord, categories },
        { headers: NO_STORE_HEADERS }
      );
    }

    // COMPILE_PREVIEW or COMPILE_AND_SAVE
    const label = String(body.label || '').trim();
    const shortUserPrompt = String(body.shortUserPrompt || '').trim();
    const drawer = body.drawer as GatekeeperDrawer;
    if (!label || !shortUserPrompt || !VALID_DRAWERS.includes(drawer)) {
      return NextResponse.json(
        {
          success: false,
          error: 'Podaj nazwę kategorii, szufladę docelową oraz krótki opis słowny.',
        },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const existingCategories = await loadFreshGatekeeperCategoriesFromFirestore();
    const compiled = await compileNewGatekeeperCategoryWithSeries4({
      label,
      shortUserPrompt,
      drawer,
      existingCategories,
      createdBy,
    });

    const finalCategory: GatekeeperCategoryRecord = {
      ...compiled,
      ...(drawer === 'DRAWER_1_SETTLEMENT_COST' &&
      body.overrideSystemDocType &&
      VALID_SYSTEM_DOC_TYPES.includes(body.overrideSystemDocType)
        ? { mappedSystemDocType: body.overrideSystemDocType }
        : {}),
      ...(drawer === 'DRAWER_2_CONTRACTS_PROTOCOLS' &&
      body.overrideContextDocType &&
      VALID_CONTEXT_DOC_TYPES.includes(body.overrideContextDocType)
        ? { mappedContextDocType: body.overrideContextDocType }
        : {}),
    };

    if (action === 'COMPILE_AND_SAVE') {
      const cleanRecord = stripUndefinedDeep(finalCategory);
      await adminDb
        .collection(GATEKEEPER_COLLECTION)
        .doc(cleanRecord.id)
        .set(cleanRecord, { merge: false });
      const categories = await loadFreshGatekeeperCategoriesFromFirestore();
      return NextResponse.json(
        { success: true, category: cleanRecord, categories },
        { headers: NO_STORE_HEADERS }
      );
    }

    return NextResponse.json(
      { success: true, category: finalCategory },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Błąd kompilacji kategorii Bramkarza.',
      },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
