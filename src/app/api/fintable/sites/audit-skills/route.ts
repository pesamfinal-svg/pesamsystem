// src/app/api/fintable/sites/audit-skills/route.ts
//
// CRUD dla zapisanych deklaratywnych skilli audytu budów (`site_audit_skills`).
// Wszystkie skille są ściśle walidowane przez `validateAndNormalizeSkillSpec` (zero dowolnego kodu JS).

import { NextResponse } from 'next/server';
import { adminDb } from '@/lib/firebase/admin';
import { verifyApiRequestAuth } from '@/lib/auth/api-auth';
import {
  validateAndNormalizeSkillSpec,
  type SiteAuditSkill,
} from '@/lib/fintable/siteAuditSkills';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const COLLECTION = 'site_audit_skills';
const NO_STORE = { 'Cache-Control': 'no-store, max-age=0' };

export async function GET(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const siteId = (searchParams.get('siteId') || '').trim();

    const snap = siteId
      ? await adminDb.collection(COLLECTION).where('siteId', '==', siteId).limit(100).get()
      : await adminDb.collection(COLLECTION).limit(200).get();

    const skills: SiteAuditSkill[] = snap.docs
      .map((d) => ({ ...(d.data() as SiteAuditSkill), id: d.id }))
      .sort((a, b) => String(b.createdAtIso || '').localeCompare(String(a.createdAtIso || '')));

    return NextResponse.json({ success: true, skills }, { headers: NO_STORE });
  } catch (error) {
    console.error('[GET /api/fintable/sites/audit-skills] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd pobierania skilli.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function POST(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const body = (await req.json()) as {
      siteId?: string;
      siteName?: string;
      skill?: unknown;
    };
    const siteId = String(body.siteId || '').trim();
    const siteName = String(body.siteName || '').trim();

    const validated = validateAndNormalizeSkillSpec(body.skill ?? body, siteId, siteName);
    if (!validated.ok) {
      return NextResponse.json(
        { success: false, error: validated.error },
        { status: 400, headers: NO_STORE }
      );
    }

    const nowIso = new Date().toISOString();
    const id = `skill_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const skill: SiteAuditSkill = {
      id,
      ...validated.value,
      successCount: 0,
      createdAtIso: nowIso,
    };

    await adminDb.collection(COLLECTION).doc(id).set(skill);
    return NextResponse.json({ success: true, skill }, { headers: NO_STORE });
  } catch (error) {
    console.error('[POST /api/fintable/sites/audit-skills] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd zapisu skilla.' },
      { status: 500, headers: NO_STORE }
    );
  }
}

export async function DELETE(req: Request) {
  const auth = await verifyApiRequestAuth(req);
  if (!auth.ok) return auth.response;

  try {
    const { searchParams } = new URL(req.url);
    const id = (searchParams.get('id') || '').trim();
    if (!id) {
      return NextResponse.json(
        { success: false, error: 'Wymagany parametr id.' },
        { status: 400, headers: NO_STORE }
      );
    }
    await adminDb.collection(COLLECTION).doc(id).delete();
    return NextResponse.json({ success: true }, { headers: NO_STORE });
  } catch (error) {
    console.error('[DELETE /api/fintable/sites/audit-skills] Error:', error);
    return NextResponse.json(
      { success: false, error: error instanceof Error ? error.message : 'Błąd usuwania skilla.' },
      { status: 500, headers: NO_STORE }
    );
  }
}
