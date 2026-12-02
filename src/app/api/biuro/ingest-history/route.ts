// src/app/api/biuro/ingest-history/route.ts
//
// Endpoint do odczytu i usuwania historii przetworzonych plików (`biuro_ingest_history`)
// Służy do wykrywania duplikatów przy masowym imporcie dokumentów WZ i Faktur.

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const snap = await adminDb
      .collection('biuro_ingest_history')
      .orderBy('processed_at', 'desc')
      .limit(200)
      .get();

    const data = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    return NextResponse.json({ success: true, count: data.length, data });
  } catch (err: any) {
    console.error('[API /api/biuro/ingest-history GET] Error:', err);
    return NextResponse.json(
      { success: false, count: 0, data: [], error: err?.message || 'Błąd odczytu historii plików.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr: id' }, { status: 400 });
    }
    await adminDb.collection('biuro_ingest_history').doc(id).delete();
    return NextResponse.json({ success: true });
  } catch (err: any) {
    return NextResponse.json(
      { error: err?.message || 'Błąd usuwania wpisu z historii.' },
      { status: 500 }
    );
  }
}
