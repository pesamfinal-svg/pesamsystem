import { NextResponse } from 'next/server';
import { loadEquipmentCatalog } from '@/lib/plac/equipment-catalog';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const siteId = searchParams.get('siteId') || '';

    const items = await loadEquipmentCatalog(siteId);
    return NextResponse.json(
      {
        success: true,
        site_id: siteId || null,
        count: items.length,
        items,
      },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Błąd odczytu katalogu sprzętu.';
    console.error('[equipment-catalog GET] Błąd:', err);
    return NextResponse.json(
      { success: false, items: [], error: message },
      { status: 500 }
    );
  }
}
