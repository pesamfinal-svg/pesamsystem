// src/app/api/biuro/site-aliases/route.ts
// Lekki endpoint do podglądu i usuwania zapamiętanych aliasów budów (`biuro_site_aliases`)

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { loadSiteAliases } from '@/lib/biuro/site-aliases';

export const runtime = 'nodejs';

export async function GET() {
  try {
    const aliases = await loadSiteAliases();
    return NextResponse.json({
      success: true,
      count: aliases.length,
      data: aliases,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, count: 0, data: [], error: err?.message || 'Błąd odczytu aliasów.' },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Wymagany parametr query: id' }, { status: 400 });
    }
    await adminDb.collection('biuro_site_aliases').doc(id).delete();
    return NextResponse.json({
      success: true,
      message: `Usunięto alias budowy (${id}).`,
    });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd usuwania aliasu.' },
      { status: 500 }
    );
  }
}
