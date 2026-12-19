import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import type { GrillSpecDraft } from '@/app/api/fintable/os/grill-interview/route';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE_HEADERS = { 'Cache-Control': 'no-store, max-age=0' };

export type FeatureRequestStatus = 'NOWE' | 'W_TRAKCIE' | 'WDROZONE' | 'ODRZUCONE';

export interface StoredOsFeatureRequest {
  id: string;
  status: FeatureRequestStatus;
  widgetKind: string;
  widgetTitle: string;
  requestedByUid: string;
  requestedByName: string;
  requestedByRole: string;
  transcript: Array<{ role: 'user' | 'ai'; text: string }>;
  spec: GrillSpecDraft;
  createdAtIso: string;
  updatedAtIso: string;
}

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const snap = await adminDb
      .collection('os_feature_requests')
      .limit(100)
      .get()
      .catch(() => null);

    const items: StoredOsFeatureRequest[] = [];
    if (snap) {
      for (const doc of snap.docs) {
        items.push(doc.data() as StoredOsFeatureRequest);
      }
    }
    items.sort((a, b) => (b.createdAtIso || '').localeCompare(a.createdAtIso || ''));

    return NextResponse.json(
      {
        success: true,
        items,
        openCount: items.filter((i) => i.status === 'NOWE' || i.status === 'W_TRAKCIE').length,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/feature-requests GET] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się pobrać listy zadań.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      widgetKind?: string;
      widgetTitle?: string;
      requestedByName?: string;
      requestedByRole?: string;
      transcript?: Array<{ role: 'user' | 'ai'; text: string }>;
      spec?: GrillSpecDraft;
    };

    if (!body.spec?.title) {
      return NextResponse.json(
        { success: false, error: 'Brak podsumowania zadania (spec.title).' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    const id = `req_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const record: StoredOsFeatureRequest = {
      id,
      status: 'NOWE',
      widgetKind: String(body.widgetKind || 'UNKNOWN'),
      widgetTitle: String(body.widgetTitle || 'Karta pulpitu'),
      requestedByUid: auth.actor.uid || 'unknown',
      requestedByName: String(body.requestedByName || auth.actor.name || auth.actor.email || 'Użytkownik'),
      requestedByRole: String(body.requestedByRole || 'BIURO'),
      transcript: Array.isArray(body.transcript) ? body.transcript.slice(-30) : [],
      spec: body.spec,
      createdAtIso: nowIso,
      updatedAtIso: nowIso,
    };

    await adminDb.collection('os_feature_requests').doc(id).set(record);

    return NextResponse.json(
      { success: true, item: record },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error('[API /api/fintable/os/feature-requests POST] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zapisać zadania z wywiadu.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}

export async function PATCH(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      id?: string;
      status?: FeatureRequestStatus;
    };
    const id = String(body.id || '').trim();
    if (!id || !body.status) {
      return NextResponse.json(
        { success: false, error: 'Wymagane id i status.' },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const nowIso = new Date().toISOString();
    await adminDb
      .collection('os_feature_requests')
      .doc(id)
      .set({ status: body.status, updatedAtIso: nowIso }, { merge: true });

    return NextResponse.json({ success: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error('[API /api/fintable/os/feature-requests PATCH] Error:', err);
    return NextResponse.json(
      { success: false, error: 'Nie udało się zmienić statusu zadania.' },
      { status: 500, headers: NO_STORE_HEADERS }
    );
  }
}
