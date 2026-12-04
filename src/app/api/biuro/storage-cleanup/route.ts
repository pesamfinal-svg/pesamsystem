// src/app/api/biuro/storage-cleanup/route.ts
// Endpoint do ręcznego lub cyklicznego (Cloud Scheduler) czyszczenia wygasłych skanów po 60 dniach.

import { NextResponse } from 'next/server';
import { cleanupExpiredBiuroOriginals } from '@/lib/biuro/storage-cleanup';

export const runtime = 'nodejs';

export async function POST(req: Request) {
  try {
    let force = false;
    let retentionDays = 60;
    try {
      const body = await req.json();
      if (typeof body?.force === 'boolean') force = body.force;
      if (typeof body?.retentionDays === 'number' && body.retentionDays > 0) {
        retentionDays = body.retentionDays;
      }
    } catch {
      // puste body jest OK
    }

    const result = await cleanupExpiredBiuroOriginals(retentionDays, force);
    return NextResponse.json({ success: true, ...result });
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || 'Błąd czyszczenia Storage.' },
      { status: 500 }
    );
  }
}
