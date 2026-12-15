import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';

export async function PATCH(req: Request) {
  try {
    const body = (await req.json()) as {
      id?: string;
      event_date?: string;
      site_id?: string | null;
      site_name?: string | null;
    };
    if (!body.id) {
      return NextResponse.json({ error: 'Wymagane id.' }, { status: 400 });
    }

    // Update in documentAudits (Fintable) if present, else fallback to legacy biuro_recovery_queue
    const auditRef = adminDb.collection('documentAudits').doc(body.id);
    const auditSnap = await auditRef.get();
    if (auditSnap.exists) {
      await auditRef.set(
        {
          ...(body.event_date !== undefined ? { eventDate: body.event_date } : {}),
          ...(body.site_id !== undefined ? { siteId: body.site_id } : {}),
          ...(body.site_name !== undefined ? { siteName: body.site_name } : {}),
          updated_at_iso: new Date().toISOString(),
        },
        { merge: true }
      );
      return NextResponse.json({ success: true });
    }

    const legacyRef = adminDb.collection('biuro_recovery_queue').doc(body.id);
    const legacySnap = await legacyRef.get();
    if (legacySnap.exists) {
      await legacyRef.set(
        {
          ...(body.event_date !== undefined ? { 'draft_contract.issue_date': body.event_date } : {}),
          ...(body.site_id !== undefined ? { 'draft_contract.target_site_id': body.site_id } : {}),
          ...(body.site_name !== undefined ? { 'draft_contract.target_site_name': body.site_name } : {}),
          updated_at_iso: new Date().toISOString(),
        },
        { merge: true }
      );
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Nie znaleziono dokumentu.' }, { status: 404 });
  } catch (error) {
    console.error('[PATCH /api/plac/recovery-queue] Error:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Błąd aktualizacji dokumentu.' },
      { status: 500 }
    );
  }
}
