// src/app/api/biuro/reconciled-deliveries/route.ts
// Endpoint do odczytu, aktualizacji budowy i usuwania dokumentów WZ w kolekcji `reconciled_deliveries`
// Czysta baza Firestore: brak sztucznych danych zastępczych.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { ReconciledDelivery } from '@/types/biuro/reconciledDelivery.types';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const snapshot = await adminDb
      .collection('reconciled_deliveries')
      .orderBy('metadata.created_at', 'desc')
      .limit(50)
      .get();

    const list: ReconciledDelivery[] = snapshot.docs.map(d => d.data() as ReconciledDelivery);

    return NextResponse.json({
      success: true,
      count: list.length,
      data: list,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries GET] Error:', err);
    return NextResponse.json({
      success: false,
      count: 0,
      data: [],
      error: err.message,
    }, { status: 500 });
  }
}

export async function PATCH(req: Request) {
  try {
    const body = await req.json();
    const { reconciliation_id, target_site_id, target_site, approve_hitl, signed_by } = body as {
      reconciliation_id: string;
      target_site_id?: string | null;
      target_site?: string;
      approve_hitl?: boolean;
      signed_by?: string;
    };

    if (!reconciliation_id) {
      return NextResponse.json({ error: 'Wymagane pole: reconciliation_id' }, { status: 400 });
    }

    const updates: Record<string, any> = {};
    if (target_site !== undefined) {
      updates['parties.target_site_id'] = target_site_id ?? null;
      updates['parties.target_site'] = target_site;
      updates['parties.site_match_status'] = target_site_id ? 'MATCHED' : 'UNMATCHED';
      updates['parties.site_resolution_source'] = target_site_id ? 'MANUAL' : null;
    }
    if (approve_hitl) {
      updates['metadata.status'] = 'AUTO_RECONCILED';
      updates['manager_signature'] = {
        is_signed: true,
        signed_at: new Date().toISOString(),
        signed_by: signed_by || 'Użytkownik (Biuro HITL)',
      };
    }

    await adminDb.collection('reconciled_deliveries').doc(reconciliation_id).update(updates);

    return NextResponse.json({
      success: true,
      message: approve_hitl
        ? `Zatwierdzono dokument WZ (${reconciliation_id}).`
        : `Zaktualizowano przypisanie budowy dla ${reconciliation_id}.`,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries PATCH] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr query: id' }, { status: 400 });
    }

    await adminDb.collection('reconciled_deliveries').doc(id).delete();

    return NextResponse.json({
      success: true,
      message: `Usunięto dokument WZ (${id}) z bazy Firestore.`,
    });
  } catch (err: any) {
    console.error('[API /api/biuro/reconciled-deliveries DELETE] Error:', err);
    return NextResponse.json({ error: err.message }, { status: 500 });
  }
}
