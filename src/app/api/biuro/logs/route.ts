// src/app/api/biuro/logs/route.ts
//
// Endpoint do odczytu i czyszczenia logów diagnostycznych Biuro AI (`biuro_logs`)

import { NextResponse } from 'next/server';
import { BiuroLogger } from '@/lib/biuro/biuro-logger';

export const runtime = 'nodejs';

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const limitParam = parseInt(searchParams.get('limit') || '100', 10);
    const limit = Number.isFinite(limitParam) ? Math.min(Math.max(limitParam, 1), 300) : 100;

    const logs = await BiuroLogger.getRecent(limit);
    return NextResponse.json({ success: true, data: logs });
  } catch (err: any) {
    console.error('[API /api/biuro/logs GET] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd pobierania logów.' },
      { status: 500 }
    );
  }
}

export async function DELETE() {
  try {
    const deleted = await BiuroLogger.clearAll();
    return NextResponse.json({ success: true, deleted });
  } catch (err: any) {
    console.error('[API /api/biuro/logs DELETE] Error:', err);
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd czyszczenia logów.' },
      { status: 500 }
    );
  }
}
